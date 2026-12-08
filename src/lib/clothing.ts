/** Catálogo de códigos da loja de roupas e regras de SKU/margem. */
/** Fornecedor padrão, usado enquanto a tabela de fornecedores não estiver disponível. */
export const SUPPLIERS: readonly { value: string; code: string }[] = [{ value: "PML Fashion", code: "F01" }];

/** Próximo código de fornecedor livre: F01, F02, F03... */
export function nextSupplierCode(codes: readonly string[]): string {
  const max = codes.reduce((m, c) => {
    const n = /^F(\d+)$/i.exec(c.trim())?.[1];
    return n ? Math.max(m, Number(n)) : m;
  }, 0);
  return `F${String(max + 1).padStart(2, "0")}`;
}

/** Próximo Modelo nº livre entre os números já usados na mesma combinação. */
export function nextModelNumber(used: readonly (number | null | undefined)[]): number {
  return used.reduce<number>((m, n) => (n != null && n > m ? n : m), 0) + 1;
}

export const STYLES = [
  { value: "Mini/Curto", code: "MI" },
  { value: "Midi", code: "MD" },
  { value: "Longo", code: "LG" },
  { value: "Camadas/Babados", code: "CM" },
  { value: "Tubinho", code: "TB" },
  { value: "Chemise", code: "CH" },
  { value: "Envelope", code: "EV" },
  { value: "Tomara que caia", code: "TQ" },
  { value: "Ombro a ombro", code: "OB" },
  { value: "Macacão", code: "MA" },
  { value: "Sapato boneca", code: "SB" },
] as const;

/** Tipos de produto do cadastro. Produtos antigos sem tipo contam como Vestido. */
export const PRODUCT_TYPES = [
  "Vestido", "Saia", "Sapato", "Blusa", "Calça", "Conjunto", "Bolsa", "Acessório",
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export const DEFAULT_PRODUCT_TYPE: ProductType = "Vestido";

export const MATERIALS = [
  "Alfaiataria", "Alfaiataria e Linho", "Camurça", "Algodão", "Linho", "Viscose", "Couro", "Sintético", "Renda", "Leise",
] as const;

/** Estilos de calçado: só aparecem quando o tipo é Sapato (escolha múltipla). */
export const SHOE_STYLES = [
  { value: "Salto grosso", code: "SG" },
  { value: "Salto fino", code: "SF" },
  { value: "Meia pata", code: "MP" },
  { value: "Plataforma", code: "PL" },
  { value: "Anabela", code: "AN" },
  { value: "Rasteira", code: "RA" },
  { value: "Sapatilha", code: "ST" },
  { value: "Boneca", code: "SB" },
  { value: "Scarpin", code: "SC" },
  { value: "Tênis", code: "TN" },
  { value: "Pedraria", code: "PD" },
  { value: "Fivela", code: "FV" },
  { value: "Tira no peito do pé", code: "TP" },
] as const;

/** Nome antigo do estilo de calçado, mantido para os produtos já salvos (mesmo código SB). */
export const LEGACY_SHOE_STYLE = "Sapato boneca";

export const isShoe = (type?: string | null) => type === "Sapato";

/** Converte o nome antigo do estilo de calçado no atual. */
export const normalizeStyle = (style?: string | null) =>
  style === LEGACY_SHOE_STYLE ? "Boneca" : (style ?? "");

/** Opções de estilo conforme o tipo: calçados para Sapato, as de roupa para os demais. */
export function stylesFor(type?: string | null): readonly { value: string; code: string }[] {
  return isShoe(type) ? SHOE_STYLES : STYLES.filter((s) => s.value !== LEGACY_SHOE_STYLE);
}

/**
- Estilos escolhidos, em ordem e sem repetição: o primeiro vai no SKU.
- Só o Sapato aceita mais de um; nos outros tipos vale apenas o primeiro.
 */
export function productStyles(p: {
  product_type?: string | null;
  style?: string | null;
  style_extras?: readonly string[] | null;
}): string[] {
  const first = normalizeStyle(p.style);
  if (!first) return [];
  if (!isShoe(p.product_type)) return [first];
  const all = [first, ...(p.style_extras ?? []).map((s) => normalizeStyle(s))];
  return all.filter((s, i) => s && all.indexOf(s) === i);
}

export const COLORS = [
  { value: "Amarelo", code: "AM" },
  { value: "Areia", code: "AR" },
  { value: "Azul", code: "AZ" },
  { value: "Bege", code: "BG" },
  { value: "Branco", code: "BR" },
  { value: "Laranja", code: "LJ" },
  { value: "Lilás", code: "LL" },
  { value: "Marrom", code: "MR" },
  { value: "Multicolor", code: "MC" },
  { value: "Off-white", code: "OF" },
  { value: "Preto", code: "PT" },
  { value: "Rosa", code: "RS" },
  { value: "Terracota", code: "TC" },
  { value: "Verde", code: "VD" },
  { value: "Vermelho", code: "VM" },
] as const;

export const PATTERNS = [
  { value: "Liso", code: "L" },
  { value: "Estampado", code: "E" },
  { value: "Bordado", code: "B" },
] as const;

export const SIZES = [
  "Único", "PP", "P", "M", "G", "GG", "XG", "G1", "G2", "G3",
  "34", "36", "38", "40", "42", "44", "46", "48",
  "35", "37", "39", "41", "43",
] as const;

type Coded = readonly { value: string; code: string }[];
const codeOf = (list: Coded, v?: string | null) => list.find((i) => i.value === v)?.code;

export interface SkuInput {
  supplier?: string | null;
  style?: string | null;
  color?: string | null;
  pattern?: string | null;
  model_number?: number | null;
  size?: string | null;
}

/**
- VE-[estilo]-[cor]-[padrão][modelo 2 dígitos]-[tamanho]; null se incompleto.
- O fornecedor não faz mais parte do SKU: só entra (VE-[fornecedor]-...) quando informado,
- que é o formato dos SKUs antigos.
 */
export function buildSku(i: SkuInput, suppliers: Coded = SUPPLIERS): string | null {
  const s = i.supplier ? codeOf(suppliers, i.supplier) : "";
  const st = codeOf(STYLES, i.style) ?? codeOf(SHOE_STYLES, i.style);
  const c = codeOf(COLORS, i.color);
  const p = codeOf(PATTERNS, i.pattern);
  const m = i.model_number;
  if (s === undefined || !st || !c || !p || !i.size || m == null || !Number.isInteger(m) || m < 0)
    return null;
  const size = i.size === "Único" ? "U" : i.size;
  return `VE-${s ? `${s}-` : ""}${st}-${c}-${p}${String(m).padStart(2, "0")}-${size}`;
}

/** Margem sobre o preço de venda, em %, arredondada a 2 casas. */
export function calcMargin(price: number, cost: number): number {
  if (!price || price <= 0) return 0;
  return Math.round(((price - cost) / price) * 10000) / 100;
}
