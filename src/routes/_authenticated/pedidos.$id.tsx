import { createFileRoute, Link, useParams, useNavigate } from "@tanstack/react-router";
import { ReceiptButton } from "@/components/sales/receipt-button";
import { EditSaleDialog } from "@/components/sales/edit-sale-dialog";
import { useSuspenseQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { ArrowLeft, History, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  deleteOrder,
  getOrder,
  updateOrderSaleInfo,
  updateOrderStatus,
} from "@/lib/orders.functions";
import {
  SaleFields,
  type SaleInfoValues,
  SaleSummary,
  isDiscountValid,
  toSaleInput,
} from "@/components/sales/sale-fields";
import { OrderPaymentsCard } from "@/components/sales/payment-plan";
import { OrderReturnCard } from "@/components/sales/return-card";
import { returnTypeLabel } from "@/lib/returns";
import { useEffect, useState } from "react";
import { RecordDates } from "@/components/record-dates";
import { formatStoreDateTime } from "@/lib/store-dates";

import { ORDER_STATUSES, ORDER_STATUS_LABELS, formatCurrency } from "@/lib/commercial-constants";

const orderQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ["orders", id],
    queryFn: () => getOrder({ data: { id } }),
  });

export const Route = createFileRoute("/_authenticated/pedidos/$id")({
  validateSearch: (search: Record<string, unknown>): { edit?: boolean } =>
    search["edit"] === true || search["edit"] === "true" ? { edit: true } : {},
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(orderQueryOptions(params.id)),
  component: OrderDetailPage,
  head: () => ({
    meta: [
      { title: "Detalhes da venda - Nexus 360" },
      {
        name: "description",
        content: "Itens, canal, lucro, status e histórico da venda.",
      },
      { property: "og:title", content: "Detalhes da venda - Nexus 360" },
      { property: "og:description", content: "Datas, pagamentos, entrega e devolução da venda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function OrderDetailPage() {
  const { id } = useParams({ from: "/_authenticated/pedidos/$id" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(orderQueryOptions(id));
  const order = data.order;
  const saleItems = (order.order_items ?? []).map((i) => ({
    unit_price: Number(i.unit_price ?? 0),
    quantity: Number(i.quantity ?? 0),
  }));
  const gross = Math.round(saleItems.reduce((s, i) => s + i.unit_price * i.quantity, 0) * 100) / 100;
  const savedDiscount = Number(order.discount_amount ?? 0);

  const mutation = useMutation({
    mutationFn: updateOrderStatus,
    onSuccess: () => {
      toast.success("Status atualizado");
      queryClient.invalidateQueries({ queryKey: ["order", id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const [sale, setSale] = useState<SaleInfoValues>({
    channel: order.channel ?? "",
    payment_method: order.payment_method ?? "",
    delivery_method: order.delivery_method ?? "",
    delivery_place: order.delivery_place ?? "",
    delivery_date: order.delivery_date ?? "",
    discount: Number(order.discount_amount ?? 0) > 0 ? String(order.discount_amount) : "",
  });
  const saveSale = useMutation({
    mutationFn: updateOrderSaleInfo,
    onSuccess: () => {
      toast.success("Dados da venda atualizados");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["order-payments", id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  useEffect(() => {
    setSale({ channel: order.channel ?? "", payment_method: order.payment_method ?? "", delivery_method: order.delivery_method ?? "", delivery_place: order.delivery_place ?? "", delivery_date: order.delivery_date ?? "", discount: String(order.discount_amount ?? 0) });
  }, [order.updated_at]);

  const remove = useMutation({
    mutationFn: deleteOrder,
    onSuccess: () => {
      toast.success("Venda excluída");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate({ to: "/pedidos" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" asChild>
          <Link to="/pedidos">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar
          </Link>
        </Button>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" disabled={remove.isPending}>
              <Trash2 className="mr-2 h-4 w-4" />
              Excluir venda
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir venda?</AlertDialogTitle>
              <AlertDialogDescription>
                Os itens e o histórico de status serão removidos permanentemente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => remove.mutate({ data: { id } })}>
                Excluir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Venda {data.orderCode}</h1>
          <RecordDates createdAt={order.created_at} />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <EditSaleDialog order={order} initiallyOpen={Route.useSearch().edit ?? false} />
          <ReceiptButton orderId={order.id} />
          <Button variant="outline" size="sm" asChild>
            <Link
              to="/frete"
              search={{
                cep: (order.customers as any)?.postal_code ?? undefined,
                valor: Number(order.total ?? 0) || undefined,
                pedido: order.id,
              }}
            >
              Cotar frete
            </Link>
          </Button>
          <Badge variant="outline">
            {returnTypeLabel(order.return_type) ??
              ORDER_STATUS_LABELS[order.status] ??
              order.status}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cliente</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          <p className="font-medium">
            {order.customers?.company_name || order.customers?.name || "Cliente"}
          </p>
          {order.customers?.email && (
            <p className="text-sm text-muted-foreground">{order.customers.email}</p>
          )}
          {order.customers?.phone && (
            <p className="text-sm text-muted-foreground">{order.customers.phone}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Itens</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            {order.order_items?.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">{item.products?.name ?? "Produto"}</p>
                  <p className="text-sm text-muted-foreground">
                    {item.quantity} x {formatCurrency(Number(item.unit_price ?? 0))}
                  </p>
                </div>
                <span className="font-semibold">{formatCurrency(Number(item.total ?? 0))}</span>
              </div>
            ))}
          </div>
          {savedDiscount > 0 && (
            <div className="mt-4 space-y-1 border-t pt-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Valor da venda (tabela)</span>
                <span>{formatCurrency(gross)}</span>
              </div>
              <div className="flex items-center justify-between text-destructive">
                <span>Desconto</span>
                <span>{formatCurrency(-savedDiscount)}</span>
              </div>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between border-t pt-4">
            <span className="text-lg font-semibold">
              {savedDiscount > 0 ? "Valor final cobrado" : "Total"}
            </span>
            <span className="text-2xl font-bold">{formatCurrency(Number(order.total ?? 0))}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Canal, pagamento e lucro</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SaleFields value={sale} onChange={setSale} gross={gross} />
          <SaleSummary
            items={saleItems}
            channel={sale.channel}
            discount={Number(sale.discount || 0)}
            productCost={Number(order.product_cost ?? 0)}
            legacyOtherCosts={Number(order.other_costs ?? 0)}
            legacyPackaging={Number(order.packaging_cost ?? 0)}
          />
          <Button
            disabled={saveSale.isPending || !isDiscountValid(sale, gross)}
            onClick={() => saveSale.mutate({ data: { id: order.id, ...toSaleInput(sale, gross) } })}
          >
            {saveSale.isPending ? "Salvando..." : "Salvar dados da venda"}
          </Button>
        </CardContent>
      </Card>

      <OrderPaymentsCard
        orderId={order.id}
        total={Number(order.total ?? 0)}
        method={order.payment_method ?? null}
      />

      <Card>
        <CardHeader>
          <CardTitle>Atualizar status</CardTitle>
          <p className="text-sm text-muted-foreground">
            Ao marcar como Pago, o estoque dos produtos é baixado.
          </p>
        </CardHeader>
        <CardContent>
          <Select
            value={order.status}
            onValueChange={(value) => mutation.mutate({ data: { id: order.id, status: value } })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Selecione o status" />
            </SelectTrigger>
            <SelectContent>
              {ORDER_STATUSES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <OrderReturnCard order={order} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4" />
            Histórico de status
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada.</p>
          ) : (
            <div className="space-y-3">
              {data.history.map((entry) => (
                <div key={entry.id} className="border-l-2 border-primary/40 pl-3">
                  <p className="text-sm font-medium">
                    {entry.from_status
                      ? `${ORDER_STATUS_LABELS[entry.from_status] ?? entry.from_status} → `
                      : ""}
                    {ORDER_STATUS_LABELS[entry.to_status] ?? entry.to_status}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entry.changed_by_name} · {formatStoreDateTime(entry.created_at)}
                  </p>
                  {entry.note && <p className="text-xs text-muted-foreground">{entry.note}</p>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {order.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Observações</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{order.notes}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
