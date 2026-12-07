import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COLORS, DEFAULT_PRODUCT_TYPE, MATERIALS, PATTERNS, PRODUCT_TYPES, SIZES,
  type ProductType, buildSku, calcMargin, isShoe, normalizeStyle, productStyles, stylesFor,
} from "@/lib/clothing";
import { getNextModelNumber, listSuppliers } from "@/lib/store.functions";
import { useDraft } from "@/hooks/use-draft";
import { DraftNotice } from "@/components/draft-notice";

export interface ProductFormValues {
  name: string;
  description: string;
  price: number;
  cost: number;
  stock: number;
  active: boolean;
  supplier: string;
  product_type: ProductType;
  material: string;
  /** Primeiro estilo: é o que entra no SKU. */
  style: string;
  /** Estilos adicionais (só no Sapato). */
  style_extras: string[];
  color: string;
  pattern: string;
  size: string;
  model_number: number | null;
  /** Novo (revenda) ou seminovo (peça própria). */
  condition: "novo" | "seminovo";
  /** Estado da peça seminova: uso, marcas, defeitos. */
  condition_notes: string;
}

export const emptyProduct: ProductFormValues = {
  name: "", description: "", price: 0, cost: 0, stock: 0, active: true,
  supplier: "", product_type: DEFAULT_PRODUCT_TYPE, material: "", style: "", style_extras: [], color: "", pattern: "", size: "", model_number: null,
  condition: "novo", condition_notes: "",
};

/** Converte um produto do banco nos valores do formulário (usado em editar e duplicar). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function productToFormValues(p: any): ProductFormValues {
  return {
    name: p.name ?? "",
    description: p.description ?? "",
    price: Number(p.price ?? 0),
    cost: Number(p.cost ?? 0),
    stock: Number(p.stock ?? 0),
    active: p.active ?? true,
    supplier: p.supplier ?? "",
    product_type: (PRODUCT_TYPES as readonly string[]).includes(p.product_type)
      ? p.product_type
      : DEFAULT_PRODUCT_TYPE,
    material: p.material ?? "",
    style: normalizeStyle(p.style),
    style_extras: productStyles(p).slice(1),
    color: p.color ?? "",
    pattern: p.pattern ?? "",
    size: p.size ?? "",
    model_number: p.model_number ?? null,
    condition: p.condition === "seminovo" ? "seminovo" : "novo",
    condition_notes: p.condition_notes ?? "",
  };
}

export function newProductFormValues(source?: ProductFormValues): ProductFormValues {
  return { ...(source ?? emptyProduct), supplier: "", model_number: null };
}

function Pick({ id, label, value, options, onChange }: {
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

export const suppliersQueryOptions = { queryKey: ["suppliers"], queryFn: () => listSuppliers() };

export function ProductForm({ initial, submitLabel, pending, error, onSubmit, productId, stockLocked = false, draftKey }: {
  initial: ProductFormValues; submitLabel: string; pending: boolean; error: string | null;
  onSubmit: (v: ProductFormValues) => void;
  /** Id do produto em edição (para não contar ele mesmo no próximo Modelo nº). */
  productId?: string;
  /** Estoque calculado pelas entradas e saídas (campo bloqueado). */
  stockLocked?: boolean;
  /** Guarda rascunho automático com esta chave (cadastro novo). */
  draftKey?: string;
}) {
  const { data: supplierRows } = useQuery(suppliersQueryOptions);
  const suppliers = (supplierRows ?? []).map((x) => ({ value: x.name, code: x.code }));
  const blank = {
    ...initial,
    price: String(initial.price ?? 0),
    cost: String(initial.cost ?? 0),
    stock: String(initial.stock ?? 0),
    model_number: initial.model_number == null ? "" : String(initial.model_number),
  };
  const [f, setF] = useState(blank);
  const draft = useDraft(draftKey ?? null, f, {
    onRestore: (d) => setF({ ...blank, ...d }),
    isEmpty: (v) => JSON.stringify(v) === JSON.stringify(blank),
  });
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));
  // Preenche o Modelo nº sozinho em produtos novos ou quando a combinação muda (editável).
  const autoModel = useRef(initial.model_number == null);
  const setCombo = (patch: Partial<typeof f>) => { autoModel.current = true; set(patch); };
  useEffect(() => {
    if (!autoModel.current || !f.supplier || !f.style || !f.color || !f.pattern) return;
    let cancelled = false;
    getNextModelNumber({ data: { supplier: f.supplier, style: f.style, color: f.color, pattern: f.pattern, excludeId: productId } })
      .then((r) => { if (!cancelled && autoModel.current) set({ model_number: String(r.next) }); })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.supplier, f.style, f.color, f.pattern, productId]);
  const price = Number(f.price || 0);
  const cost = Number(f.cost || 0);
  const model = f.model_number === "" ? null : Number(f.model_number);
  const sku = buildSku({ ...f, model_number: model }, suppliers);
  const shoe = isShoe(f.product_type);
  const styleOptions = stylesFor(f.product_type);
  const chosenStyles = productStyles(f);
  /** Troca o tipo e limpa os estilos que não pertencem a ele. */
  const setType = (type: ProductType) => {
    const allowed = stylesFor(type).map((s) => s.value);
    const kept = productStyles({ ...f, product_type: "Sapato" }).filter((s) => allowed.includes(s));
    setCombo({
      product_type: type,
      style: kept[0] ?? "",
      style_extras: isShoe(type) ? kept.slice(1) : [],
    });
  };
  /** Marca/desmarca um estilo de calçado, mantendo a ordem em que foram escolhidos. */
  const toggleShoeStyle = (value: string) => {
    const next = chosenStyles.includes(value)
      ? chosenStyles.filter((s) => s !== value)
      : [...chosenStyles, value];
    setCombo({ style: next[0] ?? "", style_extras: next.slice(1) });
  };
  const margin = calcMargin(price, cost);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...f, price, cost, stock: Number(f.stock || 0), model_number: model });
      }}
    >
      {draft.restored && (
        <DraftNotice
          onDiscard={() => {
            draft.clear();
            setF(blank);
          }}
        />
      )}
      <div className="space-y-2">
        <Label htmlFor="name">Nome do produto *</Label>
        <Input id="name" required value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Pick
          id="product_type"
          label="Tipo de produto *"
          value={f.product_type}
          options={PRODUCT_TYPES.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setType(v as ProductType)}
        />
        <Pick
          id="material"
          label="Material"
          value={f.material}
          options={MATERIALS.map((m) => ({ value: m, label: m }))}
          onChange={(v) => set({ material: v })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Pick
          id="condition"
          label="Condição"
          value={f.condition}
          options={[
            { value: "novo", label: "Novo" },
            { value: "seminovo", label: "Seminovo" },
          ]}
          onChange={(v) => set({ condition: v as "novo" | "seminovo" })}
        />
        {f.condition === "seminovo" && (
          <div className="space-y-2">
            <Label htmlFor="condition_notes">Estado da peça</Label>
            <Input
              id="condition_notes"
              maxLength={300}
              placeholder="Ex.: usada 2 vezes, sem defeitos"
              value={f.condition_notes}
              onChange={(e) => set({ condition_notes: e.target.value })}
            />
          </div>
        )}
      </div>
      {f.condition === "seminovo" && (
        <p className="text-xs text-muted-foreground">
          Peça própria: deixe o custo em R$ 0 (ou o valor que você pagou) e o estoque em 1.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Pick id="supplier" label="Fornecedor" value={f.supplier} options={withCode(suppliers)} onChange={(v) => setCombo({ supplier: v })} />
        {!shoe && (
          <Pick id="style" label="Estilo" value={f.style} options={withCode(styleOptions)} onChange={(v) => setCombo({ style: v, style_extras: [] })} />
        )}
        <Pick id="color" label="Cor" value={f.color} options={withCode(COLORS)} onChange={(v) => setCombo({ color: v })} />
        <Pick id="pattern" label="Padrão" value={f.pattern} options={withCode(PATTERNS)} onChange={(v) => setCombo({ pattern: v })} />
        <Pick id="size" label="Tamanho" value={f.size} options={SIZES.map((s) => ({ value: s, label: s }))} onChange={(v) => set({ size: v })} />
        <div className="space-y-2">
          <Label htmlFor="model">Modelo nº</Label>
          <Input id="model" type="number" min="0" max="99" value={f.model_number} onChange={(e) => { autoModel.current = false; set({ model_number: e.target.value }); }} />
          <p className="text-xs text-muted-foreground">Preenchido sozinho com o próximo número livre para peças com o mesmo fornecedor, estilo, cor e padrão.</p>
        </div>
      </div>

      {shoe && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Estilo do calçado</legend>
          <p className="text-xs text-muted-foreground">
            Marque todas as características. A primeira marcada entra no SKU
            {chosenStyles[0] ? `: ${chosenStyles[0]}` : ""}.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {styleOptions.map((o) => {
              const pos = chosenStyles.indexOf(o.value);
              return (
                <label key={o.value} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <Checkbox checked={pos >= 0} onCheckedChange={() => toggleShoeStyle(o.value)} />
                  <span className="min-w-0 flex-1">{o.value} ({o.code})</span>
                  {pos >= 0 && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {pos === 0 ? "1ª · no SKU" : `${pos + 1}ª`}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="rounded-md border bg-muted/40 p-3">
        <p className="text-xs text-muted-foreground">SKU gerado automaticamente</p>
        <p className="font-mono text-lg font-semibold">{sku ?? "Preencha fornecedor, estilo, cor, padrão, modelo e tamanho"}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="cost">Custo (R$)</Label>
          <Input id="cost" type="number" min="0" step="0.01" value={f.cost} onChange={(e) => set({ cost: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="price">Preço de venda (R$)</Label>
          <Input id="price" type="number" min="0" step="0.01" value={f.price} onChange={(e) => set({ price: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Margem</Label>
          <p className={`flex h-9 items-center text-lg font-semibold ${margin < 0 ? "text-destructive" : ""}`}>
            {margin.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="stock">Estoque</Label>
        <Input
          id="stock"
          type="number"
          min="0"
          value={f.stock}
          disabled={stockLocked}
          onChange={(e) => set({ stock: e.target.value })}
        />
        {stockLocked && (
          <p className="text-xs text-muted-foreground">
            Calculado sozinho: compras recebidas − vendas. Para mudar, ajuste a compra ou a venda.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Observações</Label>
        <Input id="description" value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </div>

      <div className="flex items-center gap-2">
        <Checkbox id="active" checked={f.active} onCheckedChange={(c) => set({ active: c === true })} />
        <Label htmlFor="active" className="font-normal">Produto ativo</Label>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Salvando..." : submitLabel}</Button>
    </form>
  );
}
