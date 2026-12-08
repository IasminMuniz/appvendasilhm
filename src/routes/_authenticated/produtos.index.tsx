import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, ImageIcon, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OptionsMenu, bulkDeleteToastMessage, useBulkSelection } from "@/components/bulk-select";
import { RecordSearch, useRecordSearch } from "@/components/record-search";
import { RecordDates } from "@/components/record-dates";
import { listPrimaryImages } from "@/lib/products.functions";
import { type ModelWithVariations, deleteModels, listModels } from "@/lib/models.functions";
import { COLORS, PRODUCT_TYPES, SIZES, productStyles } from "@/lib/clothing";
import { modelStock } from "@/lib/catalog";
import { recordSearchFields } from "@/lib/search";
import { formatCurrency } from "@/lib/commercial-constants";

export const modelsQueryOptions = () =>
  queryOptions({ queryKey: ["products", "models"], queryFn: () => listModels() });

export const Route = createFileRoute("/_authenticated/produtos/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(modelsQueryOptions()),
  component: ModelsPage,
  errorComponent: ({ error }) => (
    <p role="alert" className="text-sm text-destructive">
      {(error as Error).message}
    </p>
  ),
  notFoundComponent: () => <p>Nenhum produto encontrado.</p>,
  head: () => ({
    meta: [
      { title: "Produtos - Nexus 360" },
      { name: "description", content: "Modelos da loja com cores, tamanhos, estoque, preço e SKU." },
      { property: "og:title", content: "Produtos - Nexus 360" },
      { property: "og:description", content: "Catálogo por modelo, com as variações de cor e tamanho." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const ALL = "__all__";
const conditionOf = (v: { condition?: string | null }) => (v.condition === "seminovo" ? "seminovo" : "novo");
const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter(Boolean) as string[])];

function Filter({ label, value, options, onChange }: {
  label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={`Filtrar por ${label.toLowerCase()}`} className="w-full sm:w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: todos</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function priceRange(model: ModelWithVariations) {
  const prices = model.variations.map((v) => Number(v.price ?? 0));
  if (!prices.length) return "—";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} a ${formatCurrency(max)}`;
}

function ModelsPage() {
  const { data: models } = useSuspenseQuery(modelsQueryOptions());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: photos } = useQuery({ queryKey: ["product-primary-images"], queryFn: () => listPrimaryImages() });
  const [type, setType] = useState(ALL);
  const [color, setColor] = useState(ALL);
  const [size, setSize] = useState(ALL);
  const [condition, setCondition] = useState(ALL);
  const [open, setOpen] = useState<string[]>([]);

  const search = useRecordSearch(models, (m) => [
    m.active ? "Ativo" : "Inativo",
    ...m.variations.map((v) => (conditionOf(v) === "seminovo" ? "Seminovo" : "Novo")),
    ...m.variations.map((v) => v.size && `Tam ${v.size}`),
    ...recordSearchFields(m),
  ]);
  const filtering = [type, color, size, condition].some((f) => f !== ALL);
  /** Variações do modelo que passam nos filtros de cor, tamanho e condição. */
  const matching = (m: ModelWithVariations) =>
    m.variations.filter(
      (v) =>
        (color === ALL || v.color === color) &&
        (size === ALL || v.size === size) &&
        (condition === ALL || conditionOf(v) === condition),
    );
  const visible = search.results.filter(
    (m) =>
      (type === ALL || m.product_type === type) &&
      ((color === ALL && size === ALL && condition === ALL) || matching(m).length > 0),
  );
  const selectable = visible.filter((m) => !m.orphan).map((m) => m.id);
  const selection = useBulkSelection(selectable);
  const toggleOpen = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const openModel = (m: ModelWithVariations) =>
    m.orphan
      ? navigate({ to: "/produtos/$id", params: { id: m.id } })
      : navigate({ to: "/produtos/modelo/$id", params: { id: m.id } });

  const removeMany = useMutation({
    mutationFn: deleteModels,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      selection.clear();
      toast.success(bulkDeleteToastMessage(result));
      if (result.skipped > 0) toast.info("Modelos com venda ou orçamento ligado não são excluídos.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao excluir produtos."),
  });

  const handleEdit = () => {
    const only = models.find((m) => m.id === selection.selected[0]);
    if (selection.selected.length === 1 && only) return void openModel(only);
    toast.info("Selecione apenas um modelo para abrir a edição.");
  };

  const pieces = visible.reduce((s, m) => s + modelStock(m.variations), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight">Produtos</h1>
          <p className="text-muted-foreground">
            Uma linha por modelo. Abra o modelo para ver as cores e os tamanhos com o estoque de cada um.
          </p>
        </div>
        <Button asChild>
          <Link to="/produtos/novo">
            <Plus className="mr-2 h-4 w-4" />
            Novo modelo
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-row items-center justify-between gap-3">
            <CardTitle>
              Catálogo{" "}
              <span className="text-sm font-normal text-muted-foreground">
                {visible.length} modelo(s) · {pieces} peça(s) em estoque
              </span>
            </CardTitle>
            <OptionsMenu
              total={selectable.length}
              count={selection.selected.length}
              onSelectAll={selection.selectAll}
              onClearAll={selection.clear}
              onEdit={handleEdit}
              onDelete={() => removeMany.mutate({ data: { ids: selection.selected } })}
              isPending={removeMany.isPending}
              entityLabel="modelo(s)"
              description="Os modelos selecionados e todas as suas cores e tamanhos serão removidos permanentemente."
            />
          </div>
          <RecordSearch
            query={search.query}
            onQueryChange={search.setQuery}
            suggestions={visible.map((m) => ({
              id: m.id,
              label: m.name,
              sublabel: [m.model_code, unique(m.variations.map((v) => v.color)).join(", ")].filter(Boolean).join(" · "),
            }))}
            onSelect={(id) => {
              const m = models.find((x) => x.id === id);
              if (m) openModel(m);
            }}
            placeholder="Pesquisar por qualquer palavra ou informação..."
          />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Filtros">
            <Filter label="Tipo" value={type} onChange={setType} options={PRODUCT_TYPES.map((t) => ({ value: t, label: t }))} />
            <Filter label="Cor" value={color} onChange={setColor} options={COLORS.map((c) => ({ value: c.value, label: c.value }))} />
            <Filter label="Tamanho" value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s, label: s }))} />
            <Filter
              label="Condição"
              value={condition}
              onChange={setCondition}
              options={[{ value: "novo", label: "Novo" }, { value: "seminovo", label: "Seminovo" }]}
            />
          </div>
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {search.isSearching || filtering ? "Nenhum resultado para a pesquisa." : "Nenhum produto cadastrado."}
            </p>
          ) : (
            <div className="divide-y">
              {visible.map((m) => {
                const expanded = open.includes(m.id);
                const photo = m.variations.map((v) => photos?.[v.id]).find(Boolean);
                const colors = unique(m.variations.map((v) => v.color));
                const sizes = unique(m.variations.map((v) => v.size));
                const firstCreated = m.variations.map((v) => v.created_at).sort()[0] ?? m.created_at;
                const shown = filtering ? matching(m) : m.variations;
                return (
                  <div key={m.id} className="py-3" data-testid="model-row">
                    <div className="flex flex-wrap items-center gap-3">
                      {m.orphan ? (
                        <span className="w-4" />
                      ) : (
                        <Checkbox
                          checked={selection.isSelected(m.id)}
                          onCheckedChange={() => selection.toggle(m.id)}
                          aria-label={`Selecionar ${m.name}`}
                        />
                      )}
                      <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
                        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-2 break-words text-left hover:opacity-80"
                        aria-expanded={expanded}
                        onClick={() => toggleOpen(m.id)}
                      >
                        {expanded ? <ChevronDown className="mt-1 h-4 w-4 shrink-0" /> : <ChevronRight className="mt-1 h-4 w-4 shrink-0" />}
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {m.name}
                            {m.variations.some((v) => conditionOf(v) === "seminovo") && (
                              <Badge variant="outline" className="ml-2 align-middle">Seminovo</Badge>
                            )}
                          </span>
                          <span className="block text-sm text-muted-foreground">
                            {[m.product_type, m.material, productStyles(m).join(" + "), m.pattern, `${colors.length} cor(es)`, `${sizes.length} tamanho(s)`]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          <RecordDates createdAt={firstCreated} />
                        </span>
                      </button>
                      <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
                        <div className="text-right text-sm">
                          <p className="font-medium">{modelStock(m.variations)} em estoque</p>
                          <p className="text-muted-foreground">{priceRange(m)}</p>
                        </div>
                        <Badge variant={m.active ? "default" : "secondary"}>{m.active ? "Ativo" : "Inativo"}</Badge>
                        <Button size="sm" variant="outline" onClick={() => openModel(m)}>
                          Abrir
                        </Button>
                      </div>
                    </div>
                    {expanded && (
                      <div className="mt-3 overflow-x-auto rounded-md border sm:ml-10">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                              <th className="px-2 py-1.5 text-left font-medium">Cor</th>
                              <th className="px-2 py-1.5 text-left font-medium">Tamanho</th>
                              <th className="px-2 py-1.5 text-left font-medium">SKU</th>
                              <th className="px-2 py-1.5 text-left font-medium">Condição</th>
                              <th className="px-2 py-1.5 text-right font-medium">Estoque</th>
                              <th className="px-2 py-1.5 text-right font-medium">Preço</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {shown.map((v) => (
                              <tr key={v.id}>
                                <td className="px-2 py-1.5">
                                  <Link to="/produtos/$id" params={{ id: v.id }} className="text-primary hover:underline">
                                    {v.color ?? "Sem cor"}
                                  </Link>
                                </td>
                                <td className="px-2 py-1.5">{v.size ?? "—"}</td>
                                <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-muted-foreground">{v.sku ?? "Sem SKU"}</td>
                                <td className="px-2 py-1.5">{conditionOf(v) === "seminovo" ? "Seminovo" : "Novo"}</td>
                                <td className="px-2 py-1.5 text-right font-medium">{Number(v.stock ?? 0)}</td>
                                <td className="whitespace-nowrap px-2 py-1.5 text-right">{formatCurrency(Number(v.price ?? 0))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
