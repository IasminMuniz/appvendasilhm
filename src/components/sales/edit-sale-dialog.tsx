import { Suspense, useState } from "react";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RecordDates } from "@/components/record-dates";
import { listCustomers } from "@/lib/customers.functions";
import { listProducts } from "@/lib/products.functions";
import { getOrder, updateOrder } from "@/lib/orders.functions";
import { OrderPaymentsCard } from "@/components/sales/payment-plan";
import { ProductPicker } from "@/components/sales/product-picker";
import { selectSaleProduct } from "@/lib/sales";
import { SaleFields, SaleSummary, isDiscountValid, toSaleInput, type SaleInfoValues } from "./sale-fields";

type Order = Awaited<ReturnType<typeof getOrder>>["order"];
type Item = { id?: string; product_id: string; quantity: number; unit_price: number };
export function EditSaleDialog({ order, initiallyOpen = false }: { order: Order; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return <Dialog open={open} onOpenChange={setOpen}>
    <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil className="mr-2 h-4 w-4" />Editar venda</Button>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader><DialogTitle>Editar venda</DialogTitle></DialogHeader>
      {open && <Suspense fallback={<p className="text-muted-foreground">Carregando...</p>}>
        <EditSaleForm key={order.updated_at} order={order} onClose={() => setOpen(false)} />
        {/* Fora do formulário: parcelas e recebimentos são gravados na hora, pelos próprios botões. */}
        <OrderPaymentsCard orderId={order.id} total={Number(order.total ?? 0)} method={order.payment_method ?? null} />
      </Suspense>}
    </DialogContent>
  </Dialog>;
}

function EditSaleForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const { data: customers } = useSuspenseQuery(queryOptions({ queryKey: ["customers"], queryFn: () => listCustomers() }));
  const { data: products } = useSuspenseQuery(queryOptions({ queryKey: ["products"], queryFn: () => listProducts() }));
  const qc = useQueryClient();
  const [customer, setCustomer] = useState(order.customer_id);
  const [notes, setNotes] = useState(order.notes ?? "");
  const [items, setItems] = useState<Item[]>((order.order_items ?? []).map(i => ({ id: i.id, product_id: i.product_id, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })));
  const [sale, setSale] = useState<SaleInfoValues>({ channel: order.channel ?? "", payment_method: order.payment_method ?? "", delivery_method: order.delivery_method ?? "", delivery_place: order.delivery_place ?? "", delivery_date: order.delivery_date ?? "", discount: String(order.discount_amount ?? 0) });
  const gross = Math.round(items.reduce((s, i) => s + i.quantity * i.unit_price, 0) * 100) / 100;
  const cost = items.reduce((s, i) => s + Number(products.find(p => p.id === i.product_id)?.cost ?? 0) * i.quantity, 0);
  const save = useMutation({ mutationFn: updateOrder, onSuccess: async () => {
    await Promise.all(["orders", "order", "products", "order-payments", "cash-flow", "store-dashboard", "dashboard", "receipts"].map(k => qc.invalidateQueries({ queryKey: [k] })));
    toast.success("Venda atualizada."); onClose();
  }, onError: (e: Error) => toast.error(e.message) });
  const change = (index: number, patch: Partial<Item>) => setItems(prev => prev.map((i, n) => n === index ? { ...i, ...patch } : i));
  return <form className="space-y-5" onSubmit={e => {
    e.preventDefault();
    if (!customer || !items.length || items.some(i => !i.product_id || i.quantity < 1 || i.unit_price < 0) || !isDiscountValid(sale, gross)) return;
    save.mutate({ data: { id: order.id, expected_updated_at: order.updated_at, customer_id: customer, notes, items, ...toSaleInput(sale, gross) } });
  }}>
    <RecordDates createdAt={order.created_at} />
    <div className="space-y-2"><Label htmlFor="edit-sale-customer">Cliente</Label><Select value={customer} onValueChange={setCustomer}><SelectTrigger id="edit-sale-customer"><SelectValue /></SelectTrigger><SelectContent>{customers.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-3">
      {items.map((i, index) => <div key={i.id ?? `new-${index}`} className="grid min-w-0 gap-2 border-b pb-3 sm:grid-cols-[minmax(0,1fr)_80px_110px_36px]">
        <div className="min-w-0 space-y-1"><Label>Produto / variação</Label><ProductPicker label={`Produto ${index + 1}`} value={i.product_id} products={products.filter(p => p.active || p.id === i.product_id)} onChange={id => setItems(prev => prev.map((item, n) => n === index ? selectSaleProduct(item, id, products) : item))} /></div>
        <div className="space-y-1"><Label htmlFor={`edit-qty-${index}`}>Quantidade</Label><Input id={`edit-qty-${index}`} type="number" min="1" step="1" required value={i.quantity} onChange={e => change(index, { quantity: Number(e.target.value) })} /></div>
        <div className="space-y-1"><Label htmlFor={`edit-price-${index}`}>Preço (R$)</Label><Input id={`edit-price-${index}`} type="number" min="0" step="0.01" required value={i.unit_price} onChange={e => change(index, { unit_price: Number(e.target.value) })} /></div>
        <Button className="self-end" type="button" variant="ghost" size="icon" aria-label={`Remover item ${index + 1}`} disabled={items.length === 1} onClick={() => setItems(prev => prev.filter((_, n) => n !== index))}><Trash2 className="h-4 w-4" /></Button>
      </div>)}
      <Button type="button" variant="outline" onClick={() => setItems(prev => [...prev, { product_id: "", quantity: 1, unit_price: 0 }])}><Plus className="mr-2 h-4 w-4" />Adicionar item</Button>
    </div>
    <SaleFields value={sale} onChange={setSale} gross={gross} />
    <div className="space-y-2"><Label htmlFor="edit-sale-notes">Observações</Label><Input id="edit-sale-notes" maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></div>
    <SaleSummary items={items} channel={sale.channel} discount={Number(sale.discount || 0)} productCost={cost} legacyOtherCosts={Number(order.other_costs ?? 0)} legacyPackaging={order.uses_packaging ? Number(order.packaging_cost ?? 0) : 0} />
    <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button><Button type="submit" disabled={save.isPending || !isDiscountValid(sale, gross) || items.some(i => !i.product_id)}>{save.isPending ? "Salvando..." : "Salvar alterações"}</Button></div>
  </form>;
}