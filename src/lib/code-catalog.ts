import { matchesRecordSearch, recordSearchFields } from "./search";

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

export function matchesCodeSearch(fields: readonly (string | null | undefined)[], query: string): boolean {
  return matchesRecordSearch(fields, query);
}

export function productCodeFields(product: CodedProduct): string[] {
  return [...recordSearchFields(product), ...productModelCodes(product)];
}