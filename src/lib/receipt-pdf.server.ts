import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  type ReceiptData,
  type ReceiptSettings,
  hasSeminovo,
  isCancelled,
  isMetroDelivery,
  itemDetails,
  money,
  receiptCode,
  receiptTotals,
} from "@/lib/receipt";
import { formatStoreDate, formatStoreDateTime } from "@/lib/store-dates";

/** Remove caracteres fora do WinAnsi aceito pelas fontes padrão do PDF. */
const safe = (text: string) => (text ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, " ");

/** Recibo de venda em uma página A4. Não recebe nem mostra custo, margem ou lucro. */
export async function buildReceiptPdf(d: ReceiptData, s: ReceiptSettings): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595, 842]);
  const margin = 48;
  const right = 595 - margin;
  const ink = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.42, 0.45, 0.5);
  const line = rgb(0.85, 0.86, 0.88);
  let y = 842 - margin;

  const fit = (value: string, f: typeof font, size: number, max: number) => {
    let t = safe(value);
    while (t.length > 1 && f.widthOfTextAtSize(t, size) > max) t = `${t.replace(/\.+$/, "").slice(0, -1).trimEnd()}...`;
    return t;
  };
  const draw = (
    value: string,
    o: { x?: number; size?: number; f?: typeof font; color?: ReturnType<typeof rgb>; alignRight?: boolean; max?: number } = {},
  ) => {
    const size = o.size ?? 10;
    const f = o.f ?? font;
    const t = fit(value, f, size, o.max ?? right - margin);
    const x = o.alignRight ? right - f.widthOfTextAtSize(t, size) : (o.x ?? margin);
    page.drawText(t, { x, y, size, font: f, color: o.color ?? ink });
  };
  const rule = () => {
    page.drawLine({ start: { x: margin, y }, end: { x: right, y }, thickness: 0.7, color: line });
  };

  draw("RECIBO DE VENDA", { size: 18, f: bold });
  draw(`Nº ${receiptCode(d.number)}`, { size: 12, f: bold, alignRight: true });
  y -= 18;
  draw(s.storeName, { size: 11 });
  draw(formatStoreDateTime(d.saleDate), { size: 10, color: muted, alignRight: true });
  if (s.cnpj) {
    y -= 13;
    draw(`CNPJ: ${s.cnpj}`, { size: 9, color: muted });
  }
  if (isCancelled(d)) {
    y -= 24;
    draw("CANCELADO", { size: 16, f: bold, color: rgb(0.78, 0.15, 0.15) });
  }
  y -= 14;
  rule();

  y -= 20;
  draw("CLIENTE", { size: 8, f: bold, color: muted });
  y -= 14;
  draw(d.customer.name || "-", { size: 11, f: bold });
  const contact = [d.customer.phone && `Telefone: ${d.customer.phone}`, d.customer.cpf && `CPF: ${d.customer.cpf}`]
    .filter(Boolean)
    .join("   ");
  if (contact) {
    y -= 13;
    draw(contact, { size: 9, color: muted });
  }

  y -= 24;
  draw("ITEM", { size: 8, f: bold, color: muted });
  draw("QTD", { size: 8, f: bold, color: muted, x: 420 });
  draw("VALOR", { size: 8, f: bold, color: muted, alignRight: true });
  y -= 6;
  rule();
  // Uma página: com muitos itens as linhas ficam mais compactas.
  const compact = d.items.length > 12;
  for (const i of d.items.slice(0, 26)) {
    y -= compact ? 13 : 16;
    draw(i.name, { size: 10, max: 360 });
    draw(String(i.quantity), { size: 10, x: 420 });
    draw(money(i.total), { size: 10, alignRight: true });
    if (!compact) {
      y -= 11;
      draw(itemDetails(i), { size: 8, color: muted, max: 360 });
    }
    y -= 5;
    rule();
  }
  if (d.items.length > 26) {
    y -= 13;
    draw(`+ ${d.items.length - 26} outros itens`, { size: 9, color: muted });
  }

  y -= 6;
  const totals = receiptTotals(d);
  totals.forEach(([label, value], idx) => {
    const last = idx === totals.length - 1;
    y -= 16;
    draw(label.toUpperCase(), { size: last ? 11 : 9, f: bold, x: 380, ...(last ? {} : { color: muted }) });
    draw(value, { size: last ? 13 : 10, ...(last ? { f: bold } : {}), alignRight: true });
  });
  y -= 16;
  draw(`Forma de pagamento: ${d.paymentMethod || "-"}`, { size: 10 });

  if (isMetroDelivery(d) && (d.deliveryPlace || d.deliveryDate)) {
    y -= 20;
    draw("ENTREGA COMBINADA", { size: 8, f: bold, color: muted });
    if (d.deliveryPlace) {
      y -= 14;
      draw(`Local: ${d.deliveryPlace}`, { size: 10 });
    }
    if (d.deliveryDate) {
      y -= 14;
      draw(`Data: ${formatStoreDate(d.deliveryDate)}`, { size: 10 });
    }
  }

  if (hasSeminovo(d)) {
    y -= 22;
    draw(`Obs.: ${s.seminovoNote}`, { size: 9, color: muted });
  }

  // Assinaturas no pé da página.
  y = Math.min(y - 70, 150);
  y = Math.max(y, margin + 20);
  const half = (right - margin - 40) / 2;
  page.drawLine({ start: { x: margin, y }, end: { x: margin + half, y }, thickness: 0.7, color: ink });
  page.drawLine({ start: { x: right - half, y }, end: { x: right, y }, thickness: 0.7, color: ink });
  y -= 12;
  draw("Assinatura da vendedora", { size: 9, color: muted });
  draw("Assinatura do cliente", { size: 9, color: muted, x: right - half });

  return pdf.save();
}
