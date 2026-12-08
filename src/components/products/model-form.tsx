import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COLORS, DEFAULT_PRODUCT_TYPE, MATERIALS, PATTERNS, PRODUCT_TYPES, SIZES,
  type ProductType, calcMargin, isShoe, normalizeStyle, productStyles, stylesFor,
} from "@/lib/clothing";

export interface ModelFormValues {
  name: string;
  model_code: string;
  product_type: ProductType;
  material: string;
  /** Primeiro estilo: é o que entra no SKU. */
  style: string;
  /** Estilos adicionais (só no Sapato). */
  style_extras: string[];
  pattern: string;
  description: string;
  active: boolean;
}

export const emptyModel: ModelFormValues = {
  name: "", model_code: "", product_type: DEFAULT_PRODUCT_TYPE, material: "",
  style: "", style_extras: [], pattern: "", description: "", active: true,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function modelToFormValues(m: any): ModelFormValues {
  return {
    name: m.name ?? "",
    model_code: m.model_code ?? "",
    product_type: (PRODUCT_TYPES as readonly string[]).includes(m.product_type) ? m.product_type : DEFAULT_PRODUCT_TYPE,
    material: m.material ?? "",
    style: normalizeStyle(m.style),
    style_extras: productStyles(m).slice(1),
    pattern: m.pattern ?? "",
    description: m.description ?? "",
    active: m.active ?? true,
  };
}

/** Uma cor do modelo com os tamanhos marcados (tamanho → quantidade em estoque). */
export interface BatchFormValues {
  color: string;
  sizes: Record<string, string>;
  price: string;
  cost: string;
  condition: "novo" | "seminovo";
  condition_notes: string;
}

export const emptyBatch: BatchFormValues = {
  color: "", sizes: {}, price: "", cost: "", condition: "novo", condition_notes: "",
};

export function toBatchInput(b: BatchFormValues) {
  return {
    color: b.color,
    sizes: SIZES.filter((s) => s in b.sizes).map((s) => ({ size: s, quantity: Number(b.sizes[s] || 0) })),
    price: Number(b.price || 0),
    cost: Number(b.cost || 0),
    condition: b.condition,
    condition_notes: b.condition_notes,
  };
}

export function Pick({ id, label, value, options, onChange }: {
  id: string; label: string; value: string;
  options: readonly { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

const withCode = (l: readonly { value: string; code: string }[]) =>
  l.map((i) => ({ value: i.value, label: `${i.value} (${i.code})` }));

/** Dados do modelo: o que é igual em todas as cores e tamanhos. */
export function ModelFields({ value, onChange }: { value: ModelFormValues; onChange: (v: ModelFormValues) => void }) {
  const set = (patch: Partial<ModelFormValues>) => onChange({ ...value, ...patch });
  const shoe = isShoe(value.product_type);
  const styleOptions = stylesFor(value.product_type);
  const chosen = productStyles(value);
  /** Troca o tipo e limpa os estilos que não pertencem a ele. */
  const setType = (type: ProductType) => {
    const allowed = stylesFor(type).map((s) => s.value);
    const kept = productStyles({ ...value, product_type: "Sapato" }).filter((s) => allowed.includes(s));
    set({ product_type: type, style: kept[0] ?? "", style_extras: isShoe(type) ? kept.slice(1) : [] });
  };
  const toggleShoeStyle = (v: string) => {
    const next = chosen.includes(v) ? chosen.filter((s) => s !== v) : [...chosen, v];
    set({ style: next[0] ?? "", style_extras: next.slice(1) });
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="space-y-2">
          <Label htmlFor="model-name">Nome do modelo *</Label>
          <Input id="model-name" required value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex.: Vestido Longo Bordado VL07" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="model-code">Código do modelo</Label>
          <Input id="model-code" maxLength={20} value={value.model_code} onChange={(e) => set({ model_code: e.target.value.toUpperCase() })} placeholder="Ex.: VL07" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick id="product_type" label="Tipo de produto *" value={value.product_type} options={PRODUCT_TYPES.map((t) => ({ value: t, label: t }))} onChange={(v) => setType(v as ProductType)} />
        <Pick id="material" label="Material" value={value.material} options={MATERIALS.map((m) => ({ value: m, label: m }))} onChange={(v) => set({ material: v })} />
        {!shoe && (
          <Pick id="style" label="Estilo" value={value.style} options={withCode(styleOptions)} onChange={(v) => set({ style: v, style_extras: [] })} />
        )}
        <Pick id="pattern" label="Padrão" value={value.pattern} options={withCode(PATTERNS)} onChange={(v) => set({ pattern: v })} />
      </div>
      {shoe && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Estilo do calçado</legend>
          <p className="text-xs text-muted-foreground">
            Marque todas as características. A primeira marcada entra no SKU{chosen[0] ? `: ${chosen[0]}` : ""}.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {styleOptions.map((o) => {
              const pos = chosen.indexOf(o.value);
              return (
                <label key={o.value} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <Checkbox checked={pos >= 0} onCheckedChange={() => toggleShoeStyle(o.value)} />
                  <span className="min-w-0 flex-1">{o.value} ({o.code})</span>
                  {pos >= 0 && <span className="shrink-0 text-xs text-muted-foreground">{pos === 0 ? "1ª · no SKU" : `${pos + 1}ª`}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <div className="space-y-2">
        <Label htmlFor="model-description">Observações</Label>
        <Input id="model-description" value={value.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="model-active" checked={value.active} onCheckedChange={(c) => set({ active: c === true })} />
        <Label htmlFor="model-active" className="font-normal">Modelo ativo</Label>
      </div>
    </div>
  );
}

/** Uma cor com os tamanhos e a quantidade de cada um: vira uma variação por tamanho marcado. */
export function BatchFields({ value, onChange }: { value: BatchFormValues; onChange: (v: BatchFormValues) => void }) {
  const set = (patch: Partial<BatchFormValues>) => onChange({ ...value, ...patch });
  const toggle = (size: string) => {
    const next = { ...value.sizes };
    if (size in next) delete next[size];
    else next[size] = "1";
    set({ sizes: next });
  };
  const margin = calcMargin(Number(value.price || 0), Number(value.cost || 0));
  const count = Object.keys(value.sizes).length;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick id="batch-color" label="Cor *" value={value.color} options={withCode(COLORS)} onChange={(v) => set({ color: v })} />
        <Pick
          id="batch-condition"
          label="Condição"
          value={value.condition}
          options={[{ value: "novo", label: "Novo" }, { value: "seminovo", label: "Seminovo" }]}
          onChange={(v) => set({ condition: v as "novo" | "seminovo" })}
        />
      </div>
      {value.condition === "seminovo" && (
        <div className="space-y-2">
          <Label htmlFor="batch-condition-notes">Estado da peça</Label>
          <Input id="batch-condition-notes" maxLength={300} placeholder="Ex.: usada 2 vezes, sem defeitos" value={value.condition_notes} onChange={(e) => set({ condition_notes: e.target.value })} />
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Tamanhos e quantidade em estoque *</legend>
        <p className="text-xs text-muted-foreground">
          Marque os tamanhos desta cor e informe quantas peças tem de cada um. Cada tamanho marcado vira uma variação com SKU próprio.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SIZES.map((s) => {
            const on = s in value.sizes;
            return (
              <div key={s} className={`flex items-center gap-2 rounded-md border p-2 text-sm ${on ? "border-primary bg-muted/40" : ""}`}>
                <Checkbox id={`size-${s}`} checked={on} onCheckedChange={() => toggle(s)} />
                <Label htmlFor={`size-${s}`} className="min-w-0 flex-1 font-normal">{s}</Label>
                {on && (
                  <Input
                    aria-label={`Quantidade do tamanho ${s}`}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    className="h-8 w-16 px-2"
                    value={value.sizes[s] ?? ""}
                    onChange={(e) => set({ sizes: { ...value.sizes, [s]: e.target.value } })}
                  />
                )}
              </div>
            );
          })}
        </div>
        {count > 0 && <p className="text-xs text-muted-foreground">{count} variação(ões) serão criadas.</p>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="batch-price">Preço de venda (R$)</Label>
          <Input id="batch-price" type="number" min="0" step="0.01" value={value.price} onChange={(e) => set({ price: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="batch-cost">Custo inicial (R$)</Label>
          <Input id="batch-cost" type="number" min="0" step="0.01" value={value.cost} onChange={(e) => set({ cost: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Margem</Label>
          <p className={`flex h-9 items-center text-lg font-semibold ${margin < 0 ? "text-destructive" : ""}`}>
            {margin.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        O custo inicial vale só até você lançar a compra: depois, o custo passa a ser a média das compras recebidas, e o fornecedor fica registrado na compra.
      </p>
    </div>
  );
}
