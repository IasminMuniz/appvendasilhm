import { RecordOptions } from "@/components/record-options";
import { createFileRoute } from "@tanstack/react-router";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDraft } from "@/hooks/use-draft";
import { DraftNotice, PendingDraftBanner } from "@/components/draft-notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { purchaseInterest, purchasePayable } from "@/lib/purchases";
import {
  PURCHASE_STATUSES,
  deletePurchase,
  listPurchases,
  savePurchase,
} from "@/lib/finance.functions";
import { listProducts } from "@/lib/products.functions";
import { listModels } from "@/lib/models.functions";
import { saveSupplier } from "@/lib/store.functions";
import { variationLabel } from "@/lib/catalog";
import { suppliersQueryOptions } from "@/components/products/product-form";
import { PAYMENT_METHODS } from "@/lib/sales";
import { formatCurrency, formatDate } from "@/lib/commercial-constants";
import { RecordSearch, useRecordSearch } from "@/components/record-search";
import { recordSearchFields } from "@/lib/search";
import { COLORS, DEFAULT_PRODUCT_TYPE, PATTERNS, PRODUCT_TYPES, SIZES, stylesFor } from "@/lib/clothing";
import { RecordDates } from "@/components/record-dates";
import { storeToday } from "@/lib/store-dates";

const purchasesQuery = () =>
  queryOptions({ queryKey: ["purchases"], queryFn: () => listPurchases() });
const productsQuery = () => queryOptions({ queryKey: ["products"], queryFn: () => listProducts() });
const modelsQuery = () => queryOptions({ queryKey: ["products", "models"], queryFn: () => listModels() });
const NEW_MODEL = "__new_model__";

export const Route = createFileRoute("/_authenticated/compras")({
  loader: ({ context }) => context.queryClient.ensureQueryData(purchasesQuery()),
  component: PurchasesPage,
  head: () => ({
    meta: [
      { title: "Compras - Nexus 360" },
      { name: "description", content: "Registre as compras de mercadorias e embalagens da loja." },
      { property: "og:title", content: "Compras - Nexus 360" },
      { property: "og:description", content: "Compras, itens, estoque e total investido." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

/** unit = preço de UMA peça; o total do item é calculado (unit × quantidade). */
type NewProductForm = {
  /** Modelo já cadastrado; vazio = modelo novo. */
  model_id: string;
  name: string;
  product_type: (typeof PRODUCT_TYPES)[number];
  style: string;
  color: string;
  pattern: string;
  size: string;
  price: string;
};
type ItemForm = {
  id?: string;
  product_id: string;
  description: string;
  quantity: string;
  unit: string;
  /** Variação que ainda não existe: será cadastrada ao salvar a compra (o fornecedor fica só na compra). */
  new_product?: NewProductForm | null;
};
type Form = {
  id?: string;
  expected_updated_at?: string;
  purchase_date: string;
  supplier: string;
  status: (typeof PURCHASE_STATUSES)[number];
  payment_method: string;
  freight: string;
  /** Valor a pagar (ex.: cartão com juros). Em branco = valor real. */
  amount_to_pay?: string;
  notes: string;
  items: ItemForm[];
};

const NO_PRODUCT = "__none__";
const NEW_PRODUCT = "__new__";
const emptyNewProduct = (): NewProductForm => ({
  model_id: "",
  name: "",
  product_type: DEFAULT_PRODUCT_TYPE,
  style: "",
  color: "",
  pattern: "Liso",
  size: "Único",
  price: "",
});
const today = storeToday;
const emptyItem = (): ItemForm => ({ product_id: "", description: "", quantity: "1", unit: "" });
const itemTotal = (i: ItemForm) =>
  Math.round(Number(i.unit || 0) * Number(i.quantity || 1) * 100) / 100;
const unitOf = (amount: number, qty: number) =>
  String(Math.round((amount / Math.max(1, qty)) * 100) / 100);
const empty = (): Form => ({
  purchase_date: today(),
  supplier: "PML Fashion",
  status: "Pedido",
  payment_method: "Pix",
  freight: "0",
  amount_to_pay: "",
  notes: "",
  items: [emptyItem()],
});

const pct2 = (n: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "Juros R$ 30,00 (10,00%)" ou "Desconto na compra R$ ..." para a lista; vazio sem diferença. */
const interestLabel = (p: { amount: number | null; amount_to_pay?: number | null }) => {
  const i = purchaseInterest(p);
  if (i.kind === "nenhum") return "";
  return `${i.kind === "juros" ? "Juros" : "Desconto na compra"} ${formatCurrency(Math.abs(i.interest))} (${pct2(Math.abs(i.percent))}%)`;
};

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive"> = {
  Recebido: "default",
  Pedido: "secondary",
  Cancelado: "destructive",
};

function PurchasesPage() {
  const { data } = useSuspenseQuery(purchasesQuery());
  const { data: products } = useQuery(productsQuery());
  const { data: suppliers } = useQuery(suppliersQueryOptions);
  const { data: models } = useQuery(modelsQuery());
  const qc = useQueryClient();
  const [newSupplier, setNewSupplier] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  // Rascunho do cadastro novo: volta se a tela fechar antes de salvar.
  const draft = useDraft<Form>("compra-nova", form && !form.id ? form : null, {
    isEmpty: (v) => JSON.stringify(v) === JSON.stringify(empty()),
  });
  const [fromDraft, setFromDraft] = useState(false);
  const openNew = () => {
    const d = draft.readDraft();
    setFromDraft(!!d);
    setForm(d ? { ...empty(), ...d } : empty());
  };
  const done = () => {
    for (const k of ["purchases", "store-dashboard", "products", "orders", "order", "cash-flow", "dashboard", "receipts"])
      qc.invalidateQueries({ queryKey: [k] });
  };
  const save = useMutation({
    mutationFn: savePurchase,
    onSuccess: () => {
      done();
      if (!form?.id) draft.clear();
      setForm(null);
      toast.success("Compra salva.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const addSupplier = useMutation({
    mutationFn: (name: string) => saveSupplier({ data: { name } }),
    onSuccess: async (_r, name) => {
      // Espera a lista recarregar: o campo só aceita um fornecedor que já esteja nas opções.
      await qc.invalidateQueries({ queryKey: ["suppliers"] });
      setForm((f) => (f ? { ...f, supplier: name } : f));
      setNewSupplier(null);
      toast.success("Fornecedor cadastrado.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: deletePurchase,
    onSuccess: () => {
      done();
      toast.success("Compra excluída.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const purchases = data.purchases;
  // Número da compra: vem do banco (purchase_number); até a migration ser aplicada, usa a ordem de cadastro.
  const codes = new Map<string, string>();
  [...purchases]
    .sort((a, b) =>
      `${a.purchase_date}${a.created_at}`.localeCompare(`${b.purchase_date}${b.created_at}`),
    )
    .forEach((p, i) => {
      const n = (p as { purchase_number?: number | null }).purchase_number ?? i + 1;
      codes.set(p.id, `C-${String(n).padStart(4, "0")}`);
    });
  const code = (id: string) => codes.get(id) ?? "";
  const search = useRecordSearch(purchases, (p) => [code(p.id), ...recordSearchFields(p)]);
  const visible = search.results;
  const total = purchases
    .filter((p) => p.status !== "Cancelado")
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  const edit = (p: (typeof purchases)[number]) =>
    setForm({
      id: p.id,
      expected_updated_at: p.updated_at,
      purchase_date: p.purchase_date,
      supplier: p.supplier ?? "",
      status: (PURCHASE_STATUSES as readonly string[]).includes(p.status)
        ? (p.status as Form["status"])
        : "Pedido",
      payment_method: p.payment_method ?? "",
      freight: String(p.freight ?? 0),
      amount_to_pay: p.amount_to_pay != null ? String(p.amount_to_pay) : "",
      notes: p.notes ?? "",
      items: p.purchase_items.length
        ? p.purchase_items.map((i) => ({
            id: i.id,
            product_id: i.product_id ?? "",
            description: i.description,
            quantity: String(i.quantity),
            unit: unitOf(Number(i.amount), Number(i.quantity)),
          }))
        : [{ product_id: "", description: p.description, quantity: "1", unit: String(p.amount) }],
    });

  // O fornecedor fica na compra, não no produto: qualquer variação pode ser comprada de qualquer fornecedor.
  const supplierProducts = products ?? [];

  const setItem = (idx: number, patch: Partial<ItemForm>) =>
    form &&
    setForm({ ...form, items: form.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) });

  const formTotal = form
    ? Math.round((form.items.reduce((s, i) => s + itemTotal(i), 0) + Number(form.freight || 0)) * 100) / 100
    : 0;
  // Juros (ou desconto) da compra, calculado enquanto o valor a pagar é digitado.
  const formInterest = purchaseInterest({ amount: formTotal, amount_to_pay: form?.amount_to_pay ?? "" });

  return (
    <div className="space-y-6">
      {draft.hasDraft && !form && (
        <PendingDraftBanner label="uma compra" onContinue={openNew} onDiscard={draft.clear} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Compras</h1>
          <p className="text-muted-foreground">Total investido: {formatCurrency(total)}</p>
        </div>
        <Button onClick={openNew} disabled={data.migrationPending}>
          <Plus className="mr-2 h-4 w-4" />
          Nova compra
        </Button>
      </div>

      {data.migrationPending && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Atualização do banco pendente</AlertTitle>
          <AlertDescription>
            Para usar itens e estoque nas compras, peça no chat do Lovable: "Aplique as migrations
            pendentes da pasta drizzle/migrations".
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-3">
          <CardTitle>Compras registradas</CardTitle>
          <RecordSearch
            query={search.query}
            onQueryChange={search.setQuery}
            suggestions={[]}
            placeholder="Pesquisar por qualquer palavra ou informação..."
          />
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma compra registrada.</p>
          ) : (
            <div className="divide-y">
              {visible.map((p) => (
                <div key={p.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{code(p.id)}</span>
                      <p className="font-medium">{p.supplier || "Sem fornecedor"}</p>
                      {p.status && (
                        <Badge variant={STATUS_VARIANT[p.status] ?? "secondary"}>{p.status}</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[
                        `Compra: ${formatDate(p.purchase_date)}`,
                        p.payment_method,
                        Number(p.freight ?? 0) > 0 && `Frete ${formatCurrency(Number(p.freight))}`,
                        interestLabel(p),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <RecordDates createdAt={p.created_at} />
                    {p.purchase_items.length > 0 ? (
                      <div className="overflow-x-auto rounded-md border">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                              <th className="px-2 py-1.5 text-left font-medium">Produto</th>
                              <th className="px-2 py-1.5 text-left font-medium">SKU</th>
                              <th className="px-2 py-1.5 text-right font-medium">Qtd.</th>
                              <th className="px-2 py-1.5 text-right font-medium">
                                Preço de 1 peça
                              </th>
                              <th className="px-2 py-1.5 text-right font-medium">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {p.purchase_items.map((i) => (
                              <tr key={i.id}>
                                <td className="px-2 py-1.5">{i.products?.name ?? i.description}</td>
                                <td className="whitespace-nowrap px-2 py-1.5 font-mono text-xs text-muted-foreground">
                                  {i.products?.sku ?? "—"}
                                </td>
                                <td className="px-2 py-1.5 text-right">{i.quantity}</td>
                                <td className="whitespace-nowrap px-2 py-1.5 text-right">
                                  {formatCurrency(
                                    Number(i.amount) / Math.max(1, Number(i.quantity)),
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-2 py-1.5 text-right">
                                  {formatCurrency(Number(i.amount))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="border-t text-xs">
                            <tr>
                              <td className="px-2 py-1.5 font-medium" colSpan={2}>
                                Total
                              </td>
                              <td className="px-2 py-1.5 text-right font-medium">
                                {p.purchase_items.reduce((t, i) => t + Number(i.quantity), 0)}
                              </td>
                              <td />
                              <td className="whitespace-nowrap px-2 py-1.5 text-right font-medium">
                                {formatCurrency(
                                  p.purchase_items.reduce((t, i) => t + Number(i.amount), 0),
                                )}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm">{p.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-right">
                      <span className="block font-semibold">
                        {formatCurrency(purchasePayable(p))}
                      </span>
                      {purchaseInterest(p).kind !== "nenhum" && (
                        <span className="block text-xs text-muted-foreground">
                          valor real {formatCurrency(Number(p.amount))}
                        </span>
                      )}
                    </span>
                    <RecordOptions disabled={data.migrationPending} onEdit={() => edit(p)} onDelete={() => {
                      if (confirm("Excluir esta compra? Se ela já foi recebida, o estoque será devolvido.")) remove.mutate({ data: { id: p.id } });
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? `Editar compra ${code(form.id)}` : "Nova compra"}</DialogTitle>
          </DialogHeader>
          {form && !form.id && fromDraft && (
            <DraftNotice
              onDiscard={() => {
                draft.clear();
                setFromDraft(false);
                setForm(empty());
              }}
            />
          )}
          {form && (
            <RecordDates createdAt={form.id ? purchases.find(p => p.id === form.id)?.created_at : undefined} />
          )}
          {form && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({
                  data: {
                    id: form.id,
                    ...(form.expected_updated_at ? { expected_updated_at: form.expected_updated_at } : {}),
                    purchase_date: form.purchase_date,
                    supplier: form.supplier,
                    status: form.status,
                    payment_method: form.payment_method,
                    freight: Number(form.freight || 0),
                    amount_to_pay: (form.amount_to_pay ?? "").trim() === "" ? null : formInterest.payable,
                    notes: form.notes,
                    items: form.items
                      .filter(
                        (i) => i.description.trim() || i.product_id || i.new_product?.name.trim(),
                      )
                      .map((i) => ({
                        ...(i.id ? { id: i.id } : {}),
                        product_id: i.product_id || null,
                        description: (i.new_product?.name || i.description).trim(),
                        quantity: Number(i.quantity || 1),
                        amount: itemTotal(i),
                        new_product:
                          !i.product_id && i.new_product
                            ? {
                                ...i.new_product,
                                model_id: i.new_product.model_id || null,
                                price: Number(i.new_product.price || 0),
                              }
                            : null,
                      })),
                  },
                });
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="pd">Data</Label>
                  <Input
                    id="pd"
                    type="date"
                    required
                    value={form.purchase_date}
                    onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="sup">Fornecedor</Label>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      onClick={() => setNewSupplier("")}
                    >
                      + Novo fornecedor
                    </Button>
                  </div>
                  <Select
                    key={(suppliers ?? []).length}
                    value={form.supplier || undefined}
                    onValueChange={(v) => v && setForm({ ...form, supplier: v })}
                  >
                    <SelectTrigger id="sup">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {(suppliers ?? []).map((s) => (
                        <SelectItem key={s.code} value={s.name}>
                          {s.name} ({s.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="st">Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(v) => setForm({ ...form, status: v as Form["status"] })}
                  >
                    <SelectTrigger id="st">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PURCHASE_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pay">Pagamento</Label>
                  <Select
                    value={form.payment_method || undefined}
                    onValueChange={(v) => setForm({ ...form, payment_method: v })}
                  >
                    <SelectTrigger id="pay">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Itens</Label>
                <div className="hidden gap-2 px-1 text-xs text-muted-foreground sm:grid sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_6.5rem_2.25rem]">
                  <span>Produto</span>
                  <span>Qtd.</span>
                  <span>Preço de 1 peça</span>
                  <span>Total</span>
                  <span />
                </div>
                {form.items.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid items-start gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_6.5rem_2.25rem] sm:border-0 sm:p-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <Select
                        value={it.product_id || (it.new_product ? NEW_PRODUCT : NO_PRODUCT)}
                        onValueChange={(v) => {
                          const prod = products?.find((p) => p.id === v);
                          setItem(
                            idx,
                            v === NO_PRODUCT
                              ? { product_id: "", description: "", new_product: null }
                              : v === NEW_PRODUCT
                                ? {
                                    product_id: "",
                                    description: "",
                                    new_product: emptyNewProduct(),
                                  }
                                : {
                                    product_id: v,
                                    new_product: null,
                                    description: prod ? variationLabel(prod) : "",
                                  },
                          );
                        }}
                      >
                        <SelectTrigger aria-label="Produto" className="min-w-0 [&>span]:truncate">
                          <SelectValue placeholder="Produto" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NEW_PRODUCT} disabled={!!form.id}>
                            + Produto novo (modelo, cor ou tamanho)
                          </SelectItem>
                          <SelectItem value={NO_PRODUCT}>Sem produto (ex.: embalagem)</SelectItem>
                          {supplierProducts.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {variationLabel(p)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!it.product_id && !it.new_product && (
                        <Input
                          placeholder="O que comprou (ex.: 10 envelopes)"
                          value={it.description}
                          onChange={(e) => setItem(idx, { description: e.target.value })}
                        />
                      )}
                    </div>
                    <Input
                      aria-label="Quantidade"
                      type="number"
                      min="1"
                      inputMode="numeric"
                      value={it.quantity}
                      onChange={(e) => setItem(idx, { quantity: e.target.value })}
                    />
                    <Input
                      aria-label="Preço de 1 peça (R$)"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0,00"
                      value={it.unit}
                      onChange={(e) => setItem(idx, { unit: e.target.value })}
                    />
                    <p className="flex h-10 items-center text-sm font-medium">
                      {formatCurrency(itemTotal(it))}
                    </p>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remover item"
                      disabled={form.items.length === 1}
                      onClick={() =>
                        setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })
                      }
                    >
                      <X className="h-4 w-4" />
                    </Button>
                    {it.new_product && (
                      <NewProductFields
                        value={it.new_product}
                        models={(models ?? []).filter((m) => !m.orphan)}
                        onChange={(np) => setItem(idx, { new_product: np })}
                      />
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setForm({ ...form, items: [...form.items, emptyItem()] })}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Adicionar item
                </Button>
                <p className="text-xs text-muted-foreground">
                  Coloque o preço de UMA peça; o total é calculado sozinho. Ao marcar como Recebido,
                  a compra entra no estoque da variação e o custo passa a ser a média das compras
                  recebidas (o lucro das vendas é recalculado).
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fr">Frete (R$)</Label>
                  <Input
                    id="fr"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.freight}
                    onChange={(e) => setForm({ ...form, freight: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Valor real da compra</Label>
                  <p className="flex h-9 items-center text-lg font-semibold" data-testid="purchase-real">
                    {formatCurrency(formTotal)}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="to_pay">Valor a pagar (R$)</Label>
                  <Input
                    id="to_pay"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={`Igual ao valor real (${formatCurrency(formTotal)})`}
                    value={form.amount_to_pay ?? ""}
                    onChange={(e) => setForm({ ...form, amount_to_pay: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Ex.: valor no cartão com juros. Em branco, é igual ao valor real. O custo das
                    peças usa sempre o valor real.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>
                    {formInterest.kind === "desconto" ? "Desconto na compra" : "Juros da compra"}
                  </Label>
                  <p
                    className={`flex h-9 items-center text-lg font-semibold ${formInterest.kind === "juros" ? "text-destructive" : ""}`}
                    data-testid="purchase-interest"
                  >
                    {formatCurrency(Math.abs(formInterest.interest))} (
                    {pct2(Math.abs(formInterest.percent))}%)
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Observações</Label>
                <Input
                  id="notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={save.isPending}>Cancelar</Button>
              <Button type="submit" className="w-full" disabled={save.isPending}>
                {save.isPending ? "Salvando..." : form.id ? "Salvar alterações" : "Salvar compra"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={newSupplier !== null} onOpenChange={(o) => !o && setNewSupplier(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo fornecedor</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (newSupplier?.trim()) addSupplier.mutate(newSupplier.trim());
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="new-supplier-name">Nome do fornecedor</Label>
              <Input
                id="new-supplier-name"
                autoFocus
                required
                maxLength={80}
                value={newSupplier ?? ""}
                onChange={(e) => setNewSupplier(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Endereço, contato e observações podem ser completados depois em Fornecedores.
              </p>
            </div>
            <Button type="submit" className="w-full" disabled={addSupplier.isPending}>
              {addSupplier.isPending ? "Salvando..." : "Cadastrar e usar nesta compra"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Campos da variação nova, cadastrada a partir da compra em um modelo existente ou novo (o SKU sai sozinho). */
function NewProductFields({
  value,
  models,
  onChange,
}: {
  value: NewProductForm;
  models: { id: string; name: string; product_type: string; style: string | null; pattern: string | null }[];
  onChange: (v: NewProductForm) => void;
}) {
  const existing = !!value.model_id;
  const set = (patch: Partial<NewProductForm>) => onChange({ ...value, ...patch });
  const pick = (
    key: "style" | "color" | "pattern" | "size",
    label: string,
    options: readonly string[],
  ) => (
    <label className="space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select value={value[key] || undefined} onValueChange={(v) => set({ [key]: v })}>
        <SelectTrigger>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
  return (
    <div className="grid gap-2 rounded-md bg-muted/40 p-2 sm:col-span-5 sm:grid-cols-6">
      <label className="space-y-1 sm:col-span-6">
        <span className="text-xs text-muted-foreground">Modelo</span>
        <Select
          value={value.model_id || NEW_MODEL}
          onValueChange={(v) => {
            const m = models.find((x) => x.id === v);
            set(
              m
                ? {
                    model_id: m.id,
                    name: m.name,
                    product_type: (PRODUCT_TYPES as readonly string[]).includes(m.product_type)
                      ? (m.product_type as NewProductForm["product_type"])
                      : DEFAULT_PRODUCT_TYPE,
                    style: m.style ?? "",
                    pattern: m.pattern ?? "",
                  }
                : { model_id: "", name: "" },
            );
          }}
        >
          <SelectTrigger aria-label="Modelo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NEW_MODEL}>+ Modelo novo</SelectItem>
            {models.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {!existing && (
        <label className="space-y-1 sm:col-span-6">
          <span className="text-xs text-muted-foreground">Nome do modelo novo</span>
          <Input
            placeholder="Ex.: Vestido Longo Três Marias com Bojo TM62"
            value={value.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
      )}
      {!existing && (
      <label className="space-y-1">
        <span className="text-xs text-muted-foreground">Tipo de produto</span>
        <Select
          value={value.product_type}
          onValueChange={(v) =>
            set({ product_type: v as NewProductForm["product_type"], style: "" })
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRODUCT_TYPES.map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      )}
      {!existing &&
        pick(
          "style",
          "Estilo",
          stylesFor(value.product_type).map((x) => x.value),
        )}
      {pick(
        "color",
        "Cor",
        COLORS.map((x) => x.value),
      )}
      {!existing &&
        pick(
          "pattern",
          "Padrão",
          PATTERNS.map((x) => x.value),
        )}
      {pick("size", "Tamanho", SIZES)}
      <label className="space-y-1 sm:col-span-2">
        <span className="text-xs text-muted-foreground">Preço de venda (R$)</span>
        <Input
          type="number"
          min="0"
          step="0.01"
          placeholder="139,90"
          value={value.price}
          onChange={(e) => set({ price: e.target.value })}
        />
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-6">
        Ao salvar a compra, a cor e o tamanho entram no modelo com SKU automático (sem fornecedor) e
        já aparecem em Produtos. O custo vem das compras recebidas.
      </p>
    </div>
  );
}
