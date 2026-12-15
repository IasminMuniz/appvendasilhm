import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getPlatformFees, savePlatformFees } from "@/lib/store.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pick } from "@/components/products/model-form";
import {
  DEFAULT_PLATFORM_FEES, PLATFORMS, calcPlatformPrice, platformFee, type PlatformFees, type PlatformPrice,
} from "@/lib/platform-prices";
import { formatCurrency } from "@/lib/commercial-constants";

/** Linha de preço no formulário (valores digitados, ainda como texto). */
export interface PlatformPriceRow {
  platform: string;
  price: string;
  fee: string;
  ads: string;
  freight: string;
  other: string;
  otherDescription?: string;
}

export const emptyPlatformRow = (platform = "Pessoal"): PlatformPriceRow => ({
  platform, price: "", fee: "", ads: "", freight: "", other: "", otherDescription: "",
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
    otherDescription: p.otherDescription ?? "",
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
    otherDescription: r.otherDescription?.trim() ?? "",
  }));

/** Preço de venda por plataforma, com os custos de cada uma e a margem calculada na hora. */
export function PlatformPricesFields({ idPrefix, rows, cost, onChange }: {
  idPrefix: string;
  rows: PlatformPriceRow[];
  /** Custo da peça, usado no lucro e na margem de todas as plataformas. */
  cost: number;
  onChange: (rows: PlatformPriceRow[]) => void;
}) {
  const fees = usePlatformFees();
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
  const money = (i: number, key: "price" | "fee" | "freight" | "other", label: string, placeholder?: string) => {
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
        const calc = calcPlatformPrice(p, cost, fees);
        const auto = platformFee(p.platform, p.price, fees);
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
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {money(i, "price", "Preço de venda (R$)")}
              {money(i, "fee", "Taxa da plataforma (R$)", auto.toFixed(2))}
              {money(i, "other", "Outros custos (R$)", "0,00")}
              {money(i, "freight", "Frete (R$)", "0,00")}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-other-description-${i}`}>Descrição dos outros custos</Label>
              <Input
                id={`${idPrefix}-other-description-${i}`}
                maxLength={300}
                placeholder="Ex.: parcelamento no Mercado Pago"
                value={r.otherDescription ?? ""}
                onChange={(e) => patch(i, { otherDescription: e.target.value })}
              />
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
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar preço em outra plataforma
        </Button>
        <PlatformFeesDialog fees={fees} />
      </div>
      <p className="text-xs text-muted-foreground">
        O primeiro preço é o principal: é ele que a venda puxa. A taxa é calculada sozinha pela plataforma; digite um valor só se quiser corrigir.
        Frete e outros custos são por peça e entram só nesta estimativa de margem. Publicidade deve ser lançada somente em Despesas.
      </p>
    </div>
  );
}

const platformFeesQuery = { queryKey: ["platform-fees"], staleTime: 60_000 };

/** Taxas do Mercado Livre salvas nas configurações; enquanto carrega, usa as taxas padrão. */
export function usePlatformFees(): PlatformFees {
  const fetchFees = useServerFn(getPlatformFees);
  const { data } = useQuery({ ...platformFeesQuery, queryFn: () => fetchFees() });
  return data ?? DEFAULT_PLATFORM_FEES;
}

/** Edição das taxas do Mercado Livre: valem para todos os produtos, na hora. */
function PlatformFeesDialog({ fees }: { fees: PlatformFees }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ mlClassicoPct: "", mlPremiumPct: "", mlFixed: "", mlFixedBelow: "" });
  useEffect(() => {
    if (open) {
      setF({
        mlClassicoPct: String(fees.mlClassicoPct),
        mlPremiumPct: String(fees.mlPremiumPct),
        mlFixed: String(fees.mlFixed),
        mlFixedBelow: String(fees.mlFixedBelow),
      });
    }
  }, [open, fees]);
  const saveFees = useServerFn(savePlatformFees);
  const save = useMutation({
    mutationFn: () => saveFees({ data: f }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-fees"] });
      toast.success("Taxas do Mercado Livre atualizadas.");
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const field = (key: keyof typeof f, label: string) => (
    <div className="space-y-2">
      <Label htmlFor={`fees-${key}`}>{label}</Label>
      <Input
        id={`fees-${key}`}
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        value={f[key]}
        onChange={(e) => setF((p) => ({ ...p, [key]: e.target.value }))}
      />
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Settings2 className="mr-1 h-4 w-4" />
          Taxas do Mercado Livre
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Taxas do Mercado Livre</DialogTitle>
          <DialogDescription>
            Valem para todos os produtos: ao escolher o Mercado Livre, a taxa é calculada com estes valores. O anúncio Grátis não tem taxa.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {field("mlClassicoPct", "Clássico (%)")}
          {field("mlPremiumPct", "Premium (%)")}
          {field("mlFixed", "Custo fixo por peça (R$)")}
          {field("mlFixedBelow", "Custo fixo abaixo de (R$)")}
        </div>
        <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Salvando..." : "Salvar taxas"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
