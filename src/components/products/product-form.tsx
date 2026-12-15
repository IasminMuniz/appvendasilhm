import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COLORS, SIZES } from "@/lib/clothing";
import { type PlatformPrice, normalizePlatformPrices } from "@/lib/platform-prices";
import { PlatformPricesFields, fromPlatformRows, toPlatformRows } from "@/components/products/platform-prices";
import { listSuppliers } from "@/lib/store.functions";
import { Pick } from "@/components/products/model-form";

export const suppliersQueryOptions = { queryKey: ["suppliers"], queryFn: () => listSuppliers() };

export interface VariationFormValues {
  name: string;
  color: string;
  size: string;
  price: number;
  /** Preços por plataforma; o primeiro é o principal (igual a `price`). */
  platform_prices: PlatformPrice[];
  cost: number;
  stock: number;
  condition: "novo" | "seminovo";
  condition_notes: string;
  description: string;
  active: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function variationToFormValues(p: any): VariationFormValues {
  return {
    name: p.name ?? "",
    color: p.color ?? "",
    size: p.size ?? "",
    price: Number(p.price ?? 0),
    platform_prices: normalizePlatformPrices(p.platform_prices, Number(p.price ?? 0)),
    cost: Number(p.cost ?? 0),
    stock: Number(p.stock ?? 0),
    condition: p.condition === "seminovo" ? "seminovo" : "novo",
    condition_notes: p.condition_notes ?? "",
    description: p.description ?? "",
    active: p.active ?? true,
  };
}

/** Edição de uma variação (cor + tamanho): estoque, preço, condição e nome usado na venda. */
export function VariationForm({ initial, sku, pending, error, onSubmit, onCancel, fromPurchases = false }: {
  initial: VariationFormValues; sku: string | null; pending: boolean; error: string | null;
  onSubmit: (v: VariationFormValues) => void;
  onCancel?: () => void;
  /** Estoque e custo calculados pelas compras recebidas (campos bloqueados). */
  fromPurchases?: boolean;
}) {
  const [f, setF] = useState({ ...initial, prices: toPlatformRows(initial.platform_prices), cost: String(initial.cost), stock: String(initial.stock) });
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));
  const cost = Number(f.cost || 0);
  const withCode = COLORS.map((c) => ({ value: c.value, label: `${c.value} (${c.code})` }));
  const colorOptions = !f.color || COLORS.some((c) => c.value === f.color) ? withCode : [...withCode, { value: f.color, label: f.color }];
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const { prices, ...rest } = f;
        const platform_prices = fromPlatformRows(prices);
        onSubmit({ ...rest, price: platform_prices[0]?.price ?? 0, platform_prices, cost, stock: Number(f.stock || 0) });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="name">Nome na venda, no anúncio e no recibo *</Label>
        <Input id="name" required value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick id="color" label="Cor" value={f.color} options={colorOptions} onChange={(v) => set({ color: v })} />
        <Pick id="size" label="Tamanho" value={f.size} options={SIZES.map((s) => ({ value: s, label: s }))} onChange={(v) => set({ size: v })} />
        <Pick
          id="condition"
          label="Condição"
          value={f.condition}
          options={[{ value: "novo", label: "Novo" }, { value: "seminovo", label: "Seminovo" }]}
          onChange={(v) => set({ condition: v as "novo" | "seminovo" })}
        />
        {f.condition === "seminovo" && (
          <div className="space-y-2">
            <Label htmlFor="condition_notes">Estado da peça</Label>
            <Input id="condition_notes" maxLength={300} placeholder="Ex.: usada 2 vezes, sem defeitos" value={f.condition_notes} onChange={(e) => set({ condition_notes: e.target.value })} />
          </div>
        )}
      </div>

      <div className="rounded-md border bg-muted/40 p-3">
        <p className="text-xs text-muted-foreground">Código do produto (SKU)</p>
        <p className="break-all font-mono text-lg font-semibold">{sku ?? "Gerado ao salvar, com estilo, cor, padrão e tamanho"}</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="cost">{fromPurchases ? "Custo médio (R$)" : "Custo (R$)"}</Label>
        <Input id="cost" type="number" min="0" step="0.01" className="sm:max-w-48" value={f.cost} disabled={fromPurchases} onChange={(e) => set({ cost: e.target.value })} />
      </div>
      <PlatformPricesFields idPrefix="price" rows={f.prices} cost={cost} onChange={(prices) => set({ prices })} />
      <div className="space-y-2">
        <Label htmlFor="stock">Estoque</Label>
        <Input id="stock" type="number" min="0" value={f.stock} disabled={fromPurchases} onChange={(e) => set({ stock: e.target.value })} />
        <p className="text-xs text-muted-foreground">
          {fromPurchases
            ? "Estoque e custo vêm das compras recebidas: estoque = compras − vendas; custo = média ponderada das compras. Para mudar, ajuste a compra."
            : "Sem compra lançada: vale o estoque e o custo digitados aqui. Ao lançar a compra, os dois passam a ser calculados por ela."}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Observações</Label>
        <Input id="description" value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="active" checked={f.active} onCheckedChange={(c) => set({ active: c === true })} />
        <Label htmlFor="active" className="font-normal">Variação ativa (aparece nas vendas)</Label>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Salvando..." : "Salvar alterações"}</Button>
      {onCancel && <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>Cancelar</Button>}
    </form>
  );
}
