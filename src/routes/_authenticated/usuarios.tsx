import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RecordSearch, useRecordSearch } from "@/components/record-search";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  bulkDeleteUsers,
  createUser,
  getAccessProfile,
  listUsers,
  runInactiveCustomersCheck,
  setUserRole,
  setUserSupervisor,
} from "@/lib/admin.functions";
import { Checkbox } from "@/components/ui/checkbox";
import { OptionsMenu, bulkDeleteToastMessage, useBulkSelection } from "@/components/bulk-select";
import { ROLE_LABELS } from "@/lib/commercial-constants";
import { RecordDates } from "@/components/record-dates";
import { recordSearchFields } from "@/lib/search";

const usersQueryOptions = () =>
  queryOptions({
    queryKey: ["users"],
    queryFn: async () => {
      const [users, me] = await Promise.all([listUsers(), getAccessProfile()]);
      return { users, me };
    },
  });

export const Route = createFileRoute("/_authenticated/usuarios")({
  loader: ({ context }) => context.queryClient.ensureQueryData(usersQueryOptions()),
  component: UsersPage,
  errorComponent: ({ error }) => (
    <p className="text-sm text-destructive">Não foi possível carregar os usuários: {(error as Error).message}</p>
  ),
  notFoundComponent: () => <p className="text-sm text-muted-foreground">Página não encontrada.</p>,
  head: () => ({
    meta: [
      { title: "Usuários e permissões - Nexus 360" },
      {
        name: "description",
        content: "Gerencie perfis de acesso, responsáveis comerciais e permissões dos usuários.",
      },
      { property: "og:title", content: "Usuários e permissões - Nexus 360" },
      {
        property: "og:description",
        content: "Controle de acesso por perfil: administrador, gestor, supervisor e vendedor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const ROLES = ["admin", "gerente", "supervisor", "vendedor"] as const;

const newUserSchema = z.object({
  full_name: z.string().trim().min(1, "Informe o nome completo").max(160),
  email: z.string().trim().email("Informe um e-mail válido").max(255),
  password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres"),
  role: z.enum(ROLES),
  supervisor_id: z.string().optional(),
});

function UsersPage() {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(usersQueryOptions());
  const userSearch = useRecordSearch(data.users, (u) => [
    ...u.roles.map((role) => ROLE_LABELS[role] ?? role),
    ...recordSearchFields(u),
  ]);
  const isAdmin = data.me.isAdmin;
  const visibleUsers = userSearch.results;
  const selection = useBulkSelection(visibleUsers.map((u) => u.id));

  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bulkRoleOpen, setBulkRoleOpen] = useState(false);
  const [bulkRole, setBulkRole] = useState<string>("vendedor");
  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    role: "vendedor",
    supervisor_id: "",
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["users"] });

  const removeMany = useMutation({
    mutationFn: (ids: string[]) => bulkDeleteUsers({ data: { ids } }),
    onSuccess: (result) => {
      selection.clear();
      invalidate();
      toast.success(bulkDeleteToastMessage(result));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const bulkRoleMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await setUserRole({ data: { user_id: id, role: bulkRole } });
    },
    onSuccess: () => {
      setBulkRoleOpen(false);
      selection.clear();
      invalidate();
      toast.success("Perfil de acesso atualizado para os usuários selecionados");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleBulkEdit = () => {
    if (!isAdmin) {
      toast.info("Apenas o administrador pode editar perfis de acesso.");
      return;
    }
    setBulkRoleOpen(true);
  };


  const roleMutation = useMutation({
    mutationFn: (vars: { user_id: string; role: string }) => setUserRole({ data: vars }),
    onSuccess: () => {
      toast.success("Perfil de acesso atualizado");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const supervisorMutation = useMutation({
    mutationFn: (vars: { user_id: string; supervisor_id?: string }) =>
      setUserSupervisor({ data: vars }),
    onSuccess: () => {
      toast.success("Responsável comercial atualizado");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createMutation = useMutation({
    mutationFn: () => createUser({ data: form }),
    onSuccess: () => {
      toast.success("Usuário criado");
      setForm({ email: "", password: "", full_name: "", role: "vendedor", supervisor_id: "" });
      setOpen(false);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const inactiveMutation = useMutation({
    mutationFn: () => runInactiveCustomersCheck({ data: { days: 90 } }),
    onSuccess: (res) => toast.success(`${res.created} evento(s) de cliente inativo gerados`),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Usuários e permissões</h1>
        <p className="text-muted-foreground">
          Perfis de acesso e vínculo de cada vendedor com seu responsável comercial.
        </p>
      </div>

      {!isAdmin && (
        <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
          Você está visualizando apenas os usuários da sua hierarquia. Alterações de perfil e
          responsável são exclusivas do administrador.
        </p>
      )}

      {isAdmin && (
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setFormError(null); }}>
          <DialogTrigger asChild>
            <Button type="button">Adicionar usuário</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo usuário</DialogTitle>
            </DialogHeader>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = newUserSchema.safeParse(form);
                if (!parsed.success) {
                  setFormError(parsed.error.issues[0]?.message ?? "Verifique os campos.");
                  return;
                }
                setFormError(null);
                createMutation.mutate();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="full_name">Nome completo</Label>
                <Input
                  id="full_name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Perfil de acesso</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Responsável comercial</Label>
                <Select
                  value={form.supervisor_id || "none"}
                  onValueChange={(v) => setForm({ ...form, supervisor_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sem responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem responsável</SelectItem>
                    {data.users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.full_name || u.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {formError && <p className="text-sm text-destructive">{formError}</p>}

              <DialogFooter>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Salvando..." : "Salvar usuário"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}


      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Usuários</CardTitle>
            <OptionsMenu
              total={visibleUsers.length}
              count={selection.selected.length}
              onSelectAll={selection.selectAll}
              onClearAll={selection.clear}
              onEdit={handleBulkEdit}
              onDelete={() => removeMany.mutate(selection.selected)}
              isPending={removeMany.isPending || bulkRoleMutation.isPending}
              entityLabel="usuário(s)"
              description="Os usuários selecionados serão removidos permanentemente do sistema, incluindo o acesso."
            />
          </div>
          <RecordSearch
            query={userSearch.query}
            onQueryChange={userSearch.setQuery}
            suggestions={[]}
            placeholder="Pesquisar por qualquer palavra ou informação..."
          />
        </CardHeader>
        <CardContent className="space-y-3">
          {visibleUsers.map((u) => (
            <div
              key={u.id}
              className="flex flex-col gap-3 rounded-lg border p-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selection.isSelected(u.id)}
                  onCheckedChange={() => selection.toggle(u.id)}
                  aria-label={`Selecionar ${u.full_name || u.email}`}
                />
                <div>
                <p className="font-medium">{u.full_name || u.email}</p>
                <p className="text-sm text-muted-foreground">{u.email}</p>
                <RecordDates createdAt={u.created_at} />

                <div className="mt-1 flex flex-wrap gap-1">
                  {u.roles.length ? (
                    u.roles.map((r) => (
                      <Badge key={r} variant="secondary">
                        {ROLE_LABELS[r] ?? r}
                      </Badge>
                    ))
                  ) : (
                    <Badge variant="outline">Sem perfil</Badge>
                  )}
                  {u.supervisor_name && (
                    <Badge variant="outline">Responsável: {u.supervisor_name}</Badge>
                  )}
                </div>
                </div>
              </div>


              {isAdmin && (
                <div className="flex flex-col gap-2 md:flex-row">
                  <Select
                    value={u.roles[0] ?? ""}
                    onValueChange={(v) => roleMutation.mutate({ user_id: u.id, role: v })}
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="Perfil de acesso" />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={u.supervisor_id ?? "none"}
                    onValueChange={(v) =>
                      supervisorMutation.mutate({
                        user_id: u.id,
                        supervisor_id: v === "none" ? "" : v,
                      })
                    }
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="Responsável comercial" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sem responsável</SelectItem>
                      {data.users
                        .filter((o) => o.id !== u.id)
                        .map((o) => (
                          <SelectItem key={o.id} value={o.id}>
                            {o.full_name || o.email}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={bulkRoleOpen} onOpenChange={setBulkRoleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar {selection.selected.length} usuário(s)</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Perfil de acesso</Label>
            <Select value={bulkRole} onValueChange={setBulkRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => bulkRoleMutation.mutate(selection.selected)}
              disabled={bulkRoleMutation.isPending || selection.selected.length === 0}
            >
              {bulkRoleMutation.isPending ? "Salvando..." : "Aplicar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>



      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Rotinas do sistema</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => inactiveMutation.mutate()}
              disabled={inactiveMutation.isPending}
            >
              Verificar clientes inativos (90 dias)
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
