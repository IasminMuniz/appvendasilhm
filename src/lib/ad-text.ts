/** Texto de anúncio da loja, em texto puro, nos dois modelos: venda informal e plataforma. */
import { productStyles } from "@/lib/clothing";

export interface AdProduct {
  name: string;
  product_type?: string | null;
  material?: string | null;
  style?: string | null;
  style_extras?: readonly string[] | null;
  color?: string | null;
  pattern?: string | null;
  size?: string | null;
  condition?: string | null;
}

/** informal: Marketplace do Facebook, Instagram, WhatsApp. plataforma: Shopee, Mercado Livre e afins. */
export type AdKind = "informal" | "plataforma";
export const AD_KINDS: readonly { value: AdKind; label: string }[] = [
  { value: "informal", label: "Venda informal (Facebook, Instagram, WhatsApp)" },
  { value: "plataforma", label: "Venda em plataforma (Shopee, Mercado Livre)" },
];

export interface AdSettings {
  /** Uma estação/linha do Metrô por linha de texto. */
  metroStations: string;
}
export const DEFAULT_AD_SETTINGS: AdSettings = {
  metroStations: "Linha 3-Vermelha: Belém ou Tatuapé.",
};

export function normalizeAdSettings(raw: unknown): AdSettings {
  const v = (raw ?? {}) as { metroStations?: unknown };
  const text = typeof v.metroStations === "string" ? v.metroStations.trim() : "";
  return { metroStations: text || DEFAULT_AD_SETTINGS.metroStations };
}

export const conditionPhrase = (condition?: string | null) =>
  condition === "seminovo"
    ? "♻️ Peça seminova em ótimo estado, com poucos sinais de uso."
    : "♻️ Peça nova em ótimo estado, nunca usado, sem defeitos.";

export function buildAdText(
  p: AdProduct,
  kind: AdKind = "informal",
  settings: AdSettings = DEFAULT_AD_SETTINGS,
): string {
  const traits = [
    p.material?.trim(),
    p.color?.trim() && `Cor ${p.color.trim().toLowerCase()}`,
    p.pattern?.trim(),
    ...productStyles(p),
  ].filter(Boolean) as string[];

  const lines = [p.name, "", conditionPhrase(p.condition)];
  if (traits.length > 0 || p.size) lines.push("");
  if (traits.length > 0) lines.push("👗 Características:", ...traits.map((t) => `• ${t}`));
  if (p.size) lines.push(`📏 Tamanho: ${p.size}`);

  if (kind === "informal") {
    const stations = settings.metroStations
      .split("\n")
      .map((l) => l.replace(/^[•\-\s]+/, "").trim())
      .filter(Boolean);
    lines.push(
      "",
      "🚇 Entrega no Metrô:",
      ...stations.map((l) => `• ${l}`),
      "📅 Data e horário combinados previamente",
      "",
      "💳 Pagamento: Pix (Não aceito dinheiro).",
    );
  }
  return lines.join("\n");
}
