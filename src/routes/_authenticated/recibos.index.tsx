import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RecordSearch, useRecordSearch } from "@/components/record-search";
import { getReceiptSettings, listReceipts, saveReceiptSettings } from "@/lib/receipts.functions";
import { DEFAULT_RECEIPT_SETTINGS, money } from "@/lib/receipt";
import { recordSearchFields } from "@/lib/search";
import { formatStoreDate, formatStoreDateTime, storeToday } from "@/lib/store-dates";

const receiptsQueryOptions = () =>
  queryOptions({ queryKey: ["receipts"], queryFn: () => listReceipts() });

export const Route = createFileRoute("/_authenticated/recibos/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(receiptsQueryOptions()),
  component: ReceiptsPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : "Erro ao carregar."}</p>
  ),
  notFoundComponent: () => <p>Página não encontrada.</p>,
  head: () => ({
    meta: [
      { title: "Recibos - Nexus 360" },
      { name: "description", content: "Histórico dos recibos de venda emitidos, com busca por cliente e data." },
      { property: "og:title", content: "Recibos - Nexus 360" },
      { property: "og:description", content: "Histórico dos recibos de venda da loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

/** Dia (no fuso da loja) de um instante, no formato AAAA-MM-DD. */
const dayOf = (iso: string) => storeToday(new Date(iso));

function ReceiptsPage() {
  const { data: receipts } = useSuspenseQuery(receiptsQueryOptions());
  const [date, setDate] = useState("");
  const search = useRecordSearch(receipts, (r) => [
    `Recibo ${r.code}`,
    formatStoreDate(r.saleDate),
    r.cancelled ? "Cancelado" : "",
    ...recordSearchFields(r),
  ]);
  const visible = search.results.filter((r) => !date || dayOf(r.saleDate) === date);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Recibos</h1>
        <p className="text-muted-foreground">
          Histórico dos recibos emitidos. Para emitir um novo, use "Gerar recibo" na venda.
        </p>
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <CardTitle>Recibos emitidos</CardTitle>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <RecordSearch
              placeholder="Pesquisar por cliente, número ou qualquer palavra..."
              query={search.query}
              onQueryChange={search.setQuery}
              suggestions={[]}
            />
            <div className="flex items-center gap-2">
              <Label htmlFor="receipt-date" className="shrink-0">Data da venda</Label>
              <Input id="receipt-date" type="date" className="w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
              {date && <Button variant="ghost" size="sm" onClick={() => setDate("")}>Limpar</Button>}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {search.isSearching || date ? "Nenhum recibo para a pesquisa." : "Nenhum recibo emitido ainda."}
            </p>
          ) : (
            <ul className="divide-y">
              {visible.map((r) => (
                <li key={r.id}>
                  <Link
                    to="/recibos/$id"
                    params={{ id: r.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 hover:bg-accent/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        <span className="mr-2 font-mono text-xs text-muted-foreground">Nº {r.code}</span>
                        {r.customerName || "Cliente"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Venda {r.saleCode ? `${r.saleCode} · ` : ""}{formatStoreDateTime(r.saleDate)}
                      </p>
                      <p className="text-xs text-muted-foreground">Emitido em {formatStoreDateTime(r.issuedAt)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {r.cancelled && <Badge variant="destructive">Cancelado</Badge>}
                      {r.saleRemoved && <Badge variant="outline">Venda excluída</Badge>}
                      <span className="font-semibold">{money(r.total)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ReceiptSettingsCard />
    </div>
  );
}

function ReceiptSettingsCard() {
  const queryClient = useQueryClient();
  const fetchSettings = useServerFn(getReceiptSettings);
  const { data } = useQuery({ queryKey: ["receipt-settings"], queryFn: () => fetchSettings() });
  const [f, setF] = useState(DEFAULT_RECEIPT_SETTINGS);
  useEffect(() => {
    if (data) setF(data);
  }, [data]);
  const save = useServerFn(saveReceiptSettings);
  const mutation = useMutation({
    mutationFn: () => save({ data: f }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["receipt-settings"] });
      queryClient.invalidateQueries({ queryKey: ["receipt"] });
      toast.success("Configurações do recibo salvas.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Configurações do recibo</CardTitle>
        <CardDescription>Valem para todos os recibos, inclusive os já emitidos.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="store-name">Nome da loja</Label>
            <Input id="store-name" required maxLength={80} value={f.storeName} onChange={(e) => setF({ ...f, storeName: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="store-cnpj">CNPJ do MEI (opcional)</Label>
            <Input id="store-cnpj" maxLength={20} placeholder="00.000.000/0000-00" value={f.cnpj} onChange={(e) => setF({ ...f, cnpj: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="seminovo-note">Observação para peças seminovas</Label>
            <Textarea id="seminovo-note" required rows={2} maxLength={300} value={f.seminovoNote} onChange={(e) => setF({ ...f, seminovoNote: e.target.value })} />
            <p className="text-xs text-muted-foreground">Aparece só quando a venda tem item Seminovo.</p>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Salvando..." : "Salvar configurações"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
