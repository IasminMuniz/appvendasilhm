import { useQuery, queryOptions } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { getCashPlan } from "@/lib/store.functions";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/commercial-constants";
import {
  CHANNELS,
  DELIVERY_METHODS,
  SALE_PAYMENT_METHODS,
  calcSale,
  clampDiscount,
  discountPercent,
  type SaleItem,
} from "@/lib/sales";

export interface SaleInfoValues {
  channel: string;
  payment_method: string;
  delivery_method: string;
  /** Local e data combinados para a entrega no Metrô (aparecem no recibo). */
  delivery_place?: string;
  delivery_date?: string;
  /** Desconto em R$ sobre a soma dos itens. */
  discount: string;
}

export const emptySaleInfo: SaleInfoValues = {
  channel: "",
  payment_method: "",
  delivery_method: "",
  delivery_place: "",
  delivery_date: "",
  discount: "",
};

const pct = (n: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Pick({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={id}>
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
    </div>
  );
}

export function SaleFields({
  value,
  onChange,
  gross,
}: {
  value: SaleInfoValues;
  onChange: (v: SaleInfoValues) => void;
  /** Valor da venda (tabela): soma dos itens, base do desconto. */
  gross: number;
}) {
  const set = (patch: Partial<SaleInfoValues>) => onChange({ ...value, ...patch });
  const discount = Number(value.discount || 0);
  const invalidDiscount = discount < 0 || discount > gross + 0.001;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Pick
        id="channel"
        label="Canal"
        value={value.channel}
        options={CHANNELS}
        onChange={(v) => set({ channel: v })}
      />
      <Pick
        id="payment"
        label="Forma de pagamento"
        value={value.payment_method}
        options={SALE_PAYMENT_METHODS}
        onChange={(v) => set({ payment_method: v })}
      />
      <Pick
        id="delivery"
        label="Entrega"
        value={value.delivery_method}
        options={DELIVERY_METHODS}
        onChange={(v) => set({ delivery_method: v })}
      />
      <div />
      {value.delivery_method === "Estação do metrô" && (
        <>
          <div className="space-y-2">
            <Label htmlFor="delivery_place">Local de entrega</Label>
            <Input
              id="delivery_place"
              maxLength={120}
              placeholder="Ex.: Estação Tatuapé"
              value={value.delivery_place ?? ""}
              onChange={(e) => set({ delivery_place: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="delivery_date">Data de entrega combinada</Label>
            <Input
              id="delivery_date"
              type="date"
              value={value.delivery_date ?? ""}
              onChange={(e) => set({ delivery_date: e.target.value })}
            />
          </div>
        </>
      )}
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="discount">Desconto (R$)</Label>
        <div className="flex items-center gap-3">
          <Input
            id="discount"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="0,00"
            className="max-w-40"
            aria-invalid={invalidDiscount}
            value={value.discount}
            onChange={(e) => set({ discount: e.target.value })}
          />
          <span className="text-sm text-muted-foreground" data-testid="discount-percent">
            = {pct(discountPercent(gross, discount))}% do valor da venda
          </span>
        </div>
        {invalidDiscount && (
          <p className="text-sm text-destructive">
            {discount < 0
              ? "O desconto não pode ser negativo."
              : "O desconto não pode ser maior que o valor da venda."}
          </p>
        )}
      </div>
    </div>
  );
}

/** O desconto digitado é válido para esta venda? */
export const isDiscountValid = (v: SaleInfoValues, gross: number) => {
  const d = Number(v.discount || 0);
  return Number.isFinite(d) && d >= 0 && d <= gross + 0.001;
};

export const cashPlanQuery = queryOptions({
  queryKey: ["cash-plan"],
  queryFn: () => getCashPlan(),
});

export function SaleSummary({
  items,
  channel,
  discount,
  productCost,
  legacyOtherCosts = 0,
  legacyPackaging = 0,
}: {
  items: SaleItem[];
  channel: string | null | undefined;
  /** Desconto em R$. */
  discount: number;
  productCost: number;
  /** Só vendas antigas: outros custos e embalagem já gravados na venda. */
  legacyOtherCosts?: number;
  legacyPackaging?: number;
}) {
  const { data: plan } = useQuery(cashPlanQuery);
  const reservePct = plan?.otherPurposesPct ?? 10;
  const taxPerSale = plan?.taxPerSale ?? 0;
  const r = calcSale({
    items,
    channel,
    discount,
    otherCosts: legacyOtherCosts,
    productCost,
    packagingTotal: legacyPackaging,
    reservePct,
    taxPerSale,
  });
  const rows: [string, number][] = [
    ["Taxa do canal", -r.channelFee],
    ...(legacyOtherCosts > 0 ? ([["Outros custos", -legacyOtherCosts]] as [string, number][]) : []),
    ["Custo dos produtos", -productCost],
    ...(r.packaging > 0 ? ([["Embalagem", -r.packaging]] as [string, number][]) : []),
    ...(r.tax > 0 ? ([["Reserva para o DAS", -r.tax]] as [string, number][]) : []),
    [`Outros fins (${reservePct.toLocaleString("pt-BR")}% da venda)`, -r.reserve],
  ];
  return (
    <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Valor da venda (tabela)</span>
        <span>{formatCurrency(r.gross)}</span>
      </div>
      <div className="flex justify-between text-destructive">
        <span>Desconto{r.discount > 0 ? ` (${pct(discountPercent(r.gross, r.discount))}%)` : ""}</span>
        <span>{formatCurrency(-r.discount)}</span>
      </div>
      <div className="flex justify-between border-b pb-2 font-semibold">
        <span>Valor final cobrado do cliente</span>
        <span data-testid="sale-final">{formatCurrency(r.price)}</span>
      </div>
      {r.belowCost && (
        <p
          role="alert"
          className="rounded-md border border-destructive bg-destructive/10 px-3 py-2 font-semibold text-destructive"
        >
          Venda abaixo do custo
        </p>
      )}
      {rows.map(([l, v]) => (
        <div key={l} className="flex justify-between">
          <span className="text-muted-foreground">{l}</span>
          <span>{formatCurrency(v)}</span>
        </div>
      ))}
      <div className="flex justify-between border-t pt-2 text-base font-semibold">
        <span>Lucro</span>
        <span className={r.profit < 0 ? "text-destructive" : ""}>
          {formatCurrency(r.profit)} ({r.margin.toLocaleString("pt-BR")}%)
        </span>
      </div>
    </div>
  );
}

export const toSaleInput = (v: SaleInfoValues, gross: number) => ({
  channel: v.channel,
  payment_method: v.payment_method,
  delivery_method: v.delivery_method,
  delivery_place: v.delivery_method === "Estação do metrô" ? (v.delivery_place ?? "") : "",
  delivery_date: v.delivery_method === "Estação do metrô" ? (v.delivery_date ?? "") : "",
  discount_amount: clampDiscount(gross, Number(v.discount || 0)),
});
