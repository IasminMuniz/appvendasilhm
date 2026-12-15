import { usePlatformFees } from "@/components/products/platform-prices";
import { calcPlatformPrice, normalizePlatformPrices } from "@/lib/platform-prices";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  BatchFields, ModelFields, emptyBatch, modelToFormValues, toBatchInput,
} from "@/components/products/model-form";
import { ProductImages } from "@/components/products/product-images";
import { AdDialog } from "@/components/products/ad-dialog";
import { RecordDates } from "@/components/record-dates";
import { addModelVariations, deleteModels, getModel, updateModel } from "@/lib/models.functions";
import { modelStock } from "@/lib/catalog";
import { formatCurrency, formatDate } from "@/lib/commercial-constants";

const modelQueryOptions = (id: string) =>
  queryOptions({ queryKey: ["products", "model", id], queryFn: () => getModel({ data: { id } }) });

export const Route = createFileRoute("/_authenticated/produtos/modelo/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(modelQueryOptions(params.id)),
  component: ModelPage,
  errorComponent: ({ error }) => (
    <p role="alert" className="text-sm text-destructive">
      {(error as Error).message}
    </p>
  ),
  notFoundComponent: () => <p>Modelo não encontrado.</p>,
  head: () => ({
    meta: [
      { title: "Modelo - Nexus 360" },
      { name: "description", content: "Cores, tamanhos, estoque, fotos e custo por fornecedor do modelo." },
      { property: "og:title", content: "Modelo - Nexus 360" },
      { property: "og:description", content: "Modelo da loja com suas variações de cor e tamanho." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ModelPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(modelQueryOptions(id));
  const { model, variations } = data;
  const [form, setForm] = useState(() => modelToFormValues(model));
  const [batch, setBatch] = useState(emptyBatch);
  const [adding, setAdding] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  const save = useMutation({
    mutationFn: updateModel,
    onSuccess: () => {
      refresh();
      toast.success("Modelo atualizado.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar o modelo."),
  });
  const add = useMutation({
    mutationFn: addModelVariations,
    onSuccess: (r) => {
      refresh();
      setAdding(false);
      setBatch(emptyBatch);
      toast.success(`${r.created} variação(ões) adicionada(s).`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao adicionar a cor."),
  });
  const remove = useMutation({
    mutationFn: deleteModels,
    onSuccess: (r) => {
      refresh();
      if (r.deleted) {
        toast.success("Modelo excluído.");
        navigate({ to: "/produtos" });
      } else toast.error("Este modelo tem venda ou orçamento ligado e não pode ser excluído.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao excluir o modelo."),
  });

  const colors = [...new Set(variations.map((v) => v.color ?? "Sem cor"))];
  const firstCreated = variations.map((v) => v.created_at).sort()[0] ?? model.created_at;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" asChild>
          <Link to="/produtos">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Dialog open={adding} onOpenChange={setAdding}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Adicionar cor
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Adicionar cor ou tamanhos</DialogTitle>
                <DialogDescription>
                  Novas variações de {model.name}. O modelo não é recriado.
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!batch.color) return void toast.error("Escolha a cor.");
                  if (!Object.keys(batch.sizes).length) return void toast.error("Marque pelo menos um tamanho.");
                  add.mutate({ data: { model_id: id, batch: toBatchInput(batch) } });
                }}
              >
                <BatchFields value={batch} onChange={setBatch} />
                <Button type="submit" className="w-full" disabled={add.isPending}>
                  {add.isPending ? "Salvando..." : "Criar variações"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={remove.isPending}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir modelo?</AlertDialogTitle>
                <AlertDialogDescription>
                  Remove o modelo e todas as suas cores e tamanhos. Modelos com venda ligada não são excluídos.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate({ data: { ids: [id] } })}>Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold tracking-tight">{model.name}</h1>
        <p className="text-muted-foreground">
          {[model.model_code && `Código ${model.model_code}`, `${variations.length} variação(ões)`, `${modelStock(variations)} peça(s) em estoque`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <RecordDates createdAt={firstCreated} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cores e tamanhos</CardTitle>
        </CardHeader>
        <CardContent>
          {variations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma variação. Use "Adicionar cor".</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">Cor</th>
                    <th className="px-2 py-1.5 text-left font-medium">Tam.</th>
                    <th className="px-2 py-1.5 text-left font-medium">SKU</th>
                    <th className="px-2 py-1.5 text-left font-medium">Condição</th>
                    <th className="px-2 py-1.5 text-right font-medium">Estoque</th>
                    <th className="px-2 py-1.5 text-right font-medium">Preço</th>
                    <th className="px-2 py-1.5 text-right font-medium">Custo</th>
                    <th className="px-2 py-1.5 text-right font-medium">Margem</th>
                    <th className="px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {variations.map((v) => (
                    <tr key={v.id} data-testid="variation-row">
                      <td className="px-2 py-1.5 font-medium">
                        {v.color ?? "Sem cor"}
                        {!v.active && <Badge variant="secondary" className="ml-2">Inativa</Badge>}
                      </td>
                      <td className="px-2 py-1.5">{v.size ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-muted-foreground">{v.sku ?? "Sem SKU"}</td>
                      <td className="px-2 py-1.5">{v.condition === "seminovo" ? "Seminovo" : "Novo"}</td>
                      <td className="px-2 py-1.5 text-right font-medium">{Number(v.stock ?? 0)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right"><PlatformCells variation={v} show="price" /></td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        {formatCurrency(Number(v.cost ?? 0))}
                        {data.purchased.includes(v.id) && <span className="block text-xs text-muted-foreground">médio</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right"><PlatformCells variation={v} show="margin" /></td>
                      <td className="px-2 py-1.5">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link to="/produtos/$id" params={{ id: v.id }}>
                              <Pencil className="mr-1 h-3.5 w-3.5" />
                              Editar
                            </Link>
                          </Button>
                          <AdDialog product={v} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t text-xs">
                  <tr>
                    <td className="px-2 py-1.5 font-medium" colSpan={4}>Total do modelo</td>
                    <td className="px-2 py-1.5 text-right font-medium">{modelStock(variations)}</td>
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Custo por fornecedor</CardTitle>
          <p className="text-sm text-muted-foreground">
            Das compras recebidas deste modelo. A margem e o lucro das vendas usam o custo médio de cada variação.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {data.costs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma compra recebida lançada para este modelo. Lance em Compras para comparar os fornecedores.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">Fornecedor</th>
                    <th className="px-2 py-1.5 text-right font-medium">Peças compradas</th>
                    <th className="px-2 py-1.5 text-right font-medium">Custo médio</th>
                    <th className="px-2 py-1.5 text-right font-medium">Última compra</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.costs.map((c) => (
                    <tr key={c.supplier} data-testid="supplier-cost-row">
                      <td className="px-2 py-1.5 font-medium">
                        {c.supplier}
                        {c.cheapest && <Badge className="ml-2">Mais barato</Badge>}
                      </td>
                      <td className="px-2 py-1.5 text-right">{c.quantity}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-medium">{formatCurrency(c.average)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        {formatCurrency(c.lastUnit)} · {formatDate(c.lastDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.origins.length > 0 && (
            <div className="text-sm">
              <p className="font-medium">Fornecedor de origem (peças sem compra lançada)</p>
              <ul className="mt-1 space-y-1 text-muted-foreground">
                {data.origins.map((o) => (
                  <li key={o.supplier}>
                    {o.supplier} · {o.quantity} variação(ões) · custo salvo {formatCurrency(o.cost)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dados do modelo</CardTitle>
          <p className="text-sm text-muted-foreground">
            Valem para todas as cores e tamanhos. Os SKUs já existentes não mudam.
          </p>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ data: { ...form, id } });
            }}
          >
            <ModelFields value={form} onChange={setForm} />
            <Button type="submit" className="w-full" disabled={save.isPending}>
              {save.isPending ? "Salvando..." : "Salvar alterações"}
            </Button>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setForm(modelToFormValues(model))}>Cancelar</Button>
          </form>
        </CardContent>
      </Card>

      {colors.map((color) => {
        const ofColor = variations.filter((v) => (v.color ?? "Sem cor") === color);
        const ids = ofColor.map((v) => v.id);
        const owner = ofColor.find((v) => data.images.some((i) => i.product_id === v.id)) ?? ofColor[0];
        if (!owner) return null;
        return (
          <ProductImages
            key={color}
            title={`Fotos: ${color}`}
            productId={owner.id}
            images={data.images.filter((i) => ids.includes(i.product_id))}
          />
        );
      })}
    </div>
  );
}

/** Preço ou margem de cada plataforma da variação, uma por linha. */
function PlatformCells({ variation, show }: {
  variation: { price: number | null; cost: number | null; platform_prices: unknown };
  show: "price" | "margin";
}) {
  const rows = normalizePlatformPrices(variation.platform_prices, Number(variation.price ?? 0));
  const cost = Number(variation.cost ?? 0);
  const fees = usePlatformFees();
  return (
    <>
      {rows.map((r, i) => {
        const margin = calcPlatformPrice(r, cost, fees).margin;
        return (
          <span key={i} className={`block ${show === "margin" && margin < 0 ? "text-destructive" : ""}`}>
            {show === "price" ? formatCurrency(r.price) : `${margin.toLocaleString("pt-BR")}%`}
            <span className="ml-1 text-xs text-muted-foreground">{r.platform}</span>
          </span>
        );
      })}
    </>
  );
}
