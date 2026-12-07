export type SearchField = string | number | boolean | null | undefined;

/** Normaliza texto para comparar sem acentos, maiúsculas ou diferenças de pontuação. */
function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Mantém apenas letras e números para localizar CNPJ, CEP, telefone e códigos formatados. */
function normalizeAlnum(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]/g, "");
}

/** Reúne todos os valores primitivos do registro, inclusive objetos relacionados e listas. */
export function recordSearchFields(record: unknown): string[] {
  const fields: string[] = [];
  const visited = new WeakSet<object>();

  const visit = (value: unknown) => {
    if (value == null) return;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      fields.push(String(value));
      return;
    }
    if (typeof value !== "object") return;
    if (visited.has(value)) return;
    visited.add(value);
    for (const nested of Object.values(value)) visit(nested);
  };

  visit(record);
  return fields;
}

function matchesTerm(fields: readonly SearchField[], term: string) {
  const text = normalizeText(term);
  if (!text) return true;
  const alnum = normalizeAlnum(term);
  return fields.some((field) => {
    if (field == null || field === "") return false;
    const value = String(field);
    if (normalizeText(value).includes(text)) return true;
    return alnum.length > 0 && normalizeAlnum(value).includes(alnum);
  });
}

/** Aceita palavras soltas ou várias palavras distribuídas por quaisquer campos do registro. */
export function matchesRecordSearch(fields: readonly SearchField[], query: string): boolean {
  const text = normalizeText(query);
  if (!text) return true;
  if (matchesTerm(fields, query)) return true;
  const terms = query.trim().split(/\s+/).filter(Boolean);
  return terms.length > 1 && terms.every((term) => matchesTerm(fields, term));
}
