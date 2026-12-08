import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteProduct, getProduct } from "@/lib/products.functions";
import { updateVariation } from "@/lib/models.functions";
import { formatDateTime } from "@/lib/commercial-constants";
import { VariationForm, variationToFormValues } from "@/components/products/product-form";
import { ProductImages } from "@/components/products/product-images";
import { AdDialog } from "@/components/products/ad-dialog";
import { RecordDates } from "@/components/record-dates";
import { productStyles } from "@/lib/clothing";

const variationQueryOptions = (id: string) =>
  queryOptions({ queryKey: ["product", id], queryFn: () => getProduct({ data: { id } }) });

export const Route = createFileRoute("/_authenticated/produtos/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(variationQueryOptions(params.id)),
  component: VariationPage,
  errorComponent: ({ error }) => (
    <p role="alert" className="text-sm text-destructive">
      {(error as Error).message}
    </p>
  ),
  notFoundComponent: () => <p>Produto não encontrado.</p>,
  head: () => ({
    meta: [
      { title: "Editar variação - Nexus 360" },
      { name: "description", content: "Atualize cor, tamanho, estoque, preço e condição da variação." },
      { property: "og:title", content: "Editar variação - Nexus 360" },
      { property: "og:description", content: "Edição de uma cor e tamanho do modelo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function VariationPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(variationQueryOptions(id));
  const product = data.product;
  const modelId = product.model_id;
  const [error, setError] = useState<string | null>(null);
  const fromPurchases = !!data.movement && data.movement.entradas > 0;
  const back = () =>
    modelId ? navigate({ to: "/produtos/modelo/$id", params: { id: modelId } }) : navigate({ to: "/produtos" });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product", id] });
  };

  const update = useMutation({
    mutationFn: updateVariation,
    onSuccess: () => {
      refresh();
      toast.success("Variação atualizada.");
      back();
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : "Erro ao atualizar.";
      setError(message);
      toast.error(message);
    },
  });
  const remove = useMutation({
    mutationFn: deleteProduct,
    onSuccess: () => {
      refresh();
      toast.success("Variação excluída.");
      back();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao excluir."),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" asChild>
          {modelId ? (
            <Link to="/produtos/modelo/$id" params={{ id: modelId }}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar ao modelo
            </Link>
          ) : (
            <Link to="/produtos">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar
            </Link>
          )}
        </Button>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AdDialog product={product} />
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={remove.isPending}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir esta variação?</AlertDialogTitle>
                <AlertDialogDescription>
                  Remove só esta cor e tamanho. O modelo e as outras variações continuam.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate({ data: { id } })}>Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Estoque: entradas e saídas</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {data.movement && data.movement.entradas > 0 ? (
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-md border p-3">
                <p className="text-muted-foreground">Entradas (compras recebidas)</p>
                <p className="text-2xl font-semibold">{data.movement.entradas}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-muted-foreground">Saídas (vendas)</p>
                <p className="text-2xl font-semibold">{data.movement.saidas}</p>
              </div>
              <div className="rounded-md border bg-muted/40 p-3">
                <p className="text-muted-foreground">Em estoque</p>
                <p className="text-2xl font-bold">{data.movement.estoque}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">
              Nenhuma compra recebida lançada para esta variação. O estoque é o número digitado no cadastro
              {data.movement?.saidas ? `, já descontadas ${data.movement.saidas} peça(s) vendida(s)` : ""}. Lance a
              compra em Compras (status Recebido) para o estoque e o custo serem calculados sozinhos.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Editar variação</CardTitle>
          <p className="text-sm text-muted-foreground">
            {[product.product_type, product.material, productStyles(product).join(" + "), product.pattern]
              .filter(Boolean)
              .join(" · ")}
            {modelId ? " · dados do modelo, alterados na tela do modelo." : ""}
          </p>
          <RecordDates createdAt={product.created_at} />
          <p className="text-sm text-muted-foreground">Atualizado em: {formatDateTime(product.updated_at)}</p>
        </CardHeader>
        <CardContent>
          <VariationForm
            key={product.updated_at}
            initial={variationToFormValues(product)}
            sku={product.sku}
            fromPurchases={fromPurchases}
            pending={update.isPending}
            onCancel={back}
            error={error}
            onSubmit={(v) => {
              setError(null);
              update.mutate({ data: { ...v, id } });
            }}
          />
        </CardContent>
      </Card>

      <ProductImages productId={id} images={data.images} />
    </div>
  );
}
