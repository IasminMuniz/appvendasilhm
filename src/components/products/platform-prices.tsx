import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pick } from "@/components/products/model-form";
import { PLATFORMS, calcPlatformPrice, platformFee, type PlatformPrice } from "@/lib/platform-prices";
import { formatCurrency } from "@/lib/commercial-constants";

/** Linha de preço no formulário (valores digitados, ainda como texto). */
export interface PlatformPriceRow {
  platform: string;
  price: string;
  fee: string;
  ads: string;
  freight: string;
  other: string;
}

export const emptyPlatformRow = (platform = "Pessoal"): PlatformPriceRow => ({
  platform, price: "", fee: "", ads: "", freight: "", other: "",
});

const text = (n: number) => (n ? String(n) : "");
export const toPlatformRows = (list: PlatformPrice[]): PlatformPriceRow[] =>
  list.map((p) => ({
    platform: p.platform,
    price: text(p.price),
    fee: p.fee == null ? "" : String(p.fee),
    ads: text(p.ads),
    freight: text(p.freight),
    other: text(p.other),
  }));

const num = (s: string) => Math.max(Number(s || 0) || 0, 0);
export const fromPlatformRows = (rows: PlatformPriceRow[]): PlatformPrice[] =>
  rows.map((r) => ({
    platform: r.platform,
    price: num(r.price),
    fee: r.fee.trim() === "" ? null : num(r.fee),
    ads: num(r.ads),
    freight: num(r.freight),
    other: num(r.other),
  }));

/** Preço de venda por plataforma, com os custos de cada uma e a margem calculada na hora. */
export function PlatformPricesFields({ idPrefix, rows, cost, onChange }: {
  idPrefix: string;
  rows: PlatformPriceRow[];
  /** Custo da peça, usado no lucro e na margem de todas as plataformas. */
  cost: number;
  onChange: (rows: PlatformPriceRow[]) => void;
}) {
  const parsed = fromPlatformRows(rows);
  const patch = (i: number, p: Partial<PlatformPriceRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const options = (current: string) => {
    const base = PLATFORMS.map((p) => ({ value: p as string, label: p as string }));
    return base.some((o) => o.value === current) ? base : [...base, { value: current, label: current }];
  };
  const add = () => {
    const free = PLATFORMS.find((p) => !rows.some((r) => r.platform === p)) ?? "Pessoal";
    onChange([...rows, emptyPlatformRow(free)]);
  };
  const money = (i: number, key: "price" | "fee" | "ads" | "freight" | "other", label: string, placeholder?: string) => {
    // O primeiro preço mantém o id simples (ex.: "price"), usado como preço principal.
    const id = i === 0 && key === "price" ? idPrefix : `${idPrefix}-${key}-${i}`;
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder={placeholder}
          value={rows[i]?.[key] ?? ""}
          onChange={(e) => patch(i, { [key]: e.target.value })}
        />
      </div>
    );
  };
  return (
    <div className="space-y-3">
      {rows.map((r, i) => {
        const p = parsed[i];
        if (!p) return null;
        const calc = calcPlatformPrice(p, cost);
        const auto = platformFee(p.platform, p.price);
        return (
          <div key={i} className="space-y-3 rounded-md border p-3" data-testid="platform-price-row">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <Pick
                id={`${idPrefix}-platform-${i}`}
                label={i === 0 ? "Plataforma (preço principal)" : "Plataforma"}
                value={r.platform}
                options={options(r.platform)}
                onChange={(v) => patch(i, { platform: v })}
              />
              {i > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Remover preço de ${r.platform}`}
                  onClick={() => onChange(rows.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {money(i, "price", "Preço de venda (R$)")}
              {money(i, "fee", "Taxa da plataforma (R$)", auto.toFixed(2))}
              {money(i, "ads", "Publicidade (R$)", "0,00")}
              {money(i, "freight", "Frete (R$)", "0,00")}
              {money(i, "other", "Outros custos (R$)", "0,00")}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span className="text-muted-foreground">
                Taxa {r.fee.trim() === "" ? "automática" : "digitada"}: {formatCurrency(calc.fee)}
              </span>
              <span className="text-muted-foreground">Lucro: {formatCurrency(calc.profit)}</span>
              <span className={`text-lg font-semibold ${calc.margin < 0 ? "text-destructive" : ""}`} data-testid="platform-margin">
                Margem {calc.margin.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
              </span>
            </div>
          </div>
        );
      })}
      <Button type="button" variant="outline" size="sm" onClick={add}>
        <Plus className="mr-1 h-4 w-4" />
        Adicionar preço em outra plataforma
      </Button>
      <p className="text-xs text-muted-foreground">
        O primeiro preço é o principal: é ele que a venda puxa. A taxa é calculada sozinha pela plataforma; digite um valor só se quiser corrigir.
        Publicidade, frete e outros custos são por peça e entram só nesta estimativa de margem.
      </p>
    </div>
  );
}
