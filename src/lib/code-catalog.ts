export interface CodedProduct {
  id: string;
  name: string;
  sku?: string | null;
  code?: string | null;
  description?: string | null;
  supplier?: string | null;
  style?: string | null;
  color?: string | null;
  pattern?: string | null;
  size?: string | null;
  model_number?: number | null;
}

/** Only explicit model codes already stored in a name or note, never the SKU sequence. */
export function productModelCodes(product: CodedProduct): string[] {
  const nameCode = /\b([A-Z]{2}\d{2})\s*$/i.exec(product.name)?.[1];
  const noteCodes = [...(product.description ?? "").matchAll(/\bModelo\s+([A-Z]{2}\d{2})\b/gi)]
    .flatMap((match) => match[1] ? [match[1]] : []);
  return [...new Set([...(nameCode ? [nameCode] : []), ...noteCodes].map((code) => code.toUpperCase()))];
}

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function matchesCodeSearch(fields: readonly (string | null | undefined)[], query: string): boolean {
  const text = normalize(fields.filter(Boolean).join(" "));
  return normalize(query).trim().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export function productCodeFields(product: CodedProduct): (string | null | undefined)[] {
  return [product.name, product.sku, product.code, ...productModelCodes(product), product.description,
    product.supplier, product.style, product.color, product.pattern, product.size,
    product.model_number == null ? null : String(product.model_number).padStart(2, "0")];
}