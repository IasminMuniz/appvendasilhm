import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { ArrowLeft, Copy, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RecordDates } from "@/components/record-dates";
import { getReceipt, getReceiptPdf } from "@/lib/receipts.functions";
import {
  hasSeminovo, isCancelled, isMetroDelivery, itemDetails, money, receiptCode, receiptItems, receiptPayments, receiptText, receiptTotals,
} from "@/lib/receipt";
import { formatStoreDate, formatStoreDateTime } from "@/lib/store-dates";

const receiptQueryOptions = (id: string) =>
  queryOptions({ queryKey: ["receipt", id], queryFn: () => getReceipt({ data: { id } }) });

export const Route = createFileRoute("/_authenticated/recibos/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(receiptQueryOptions(params.id)),
  component: ReceiptPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : "Erro ao carregar."}</p>
  ),
  notFoundComponent: () => <p>Recibo não encontrado.</p>,
  head: () => ({
    meta: [
      { title: "Recibo de venda - Nexus 360" },
      { name: "description", content: "Recibo de venda para baixar, imprimir ou enviar à cliente." },
      { property: "og:title", content: "Recibo de venda - Nexus 360" },
      { property: "og:description", content: "Recibo de venda da loja." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function ReceiptPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(receiptQueryOptions(id));
  const { receipt: r, settings: s } = data;
  const cancelled = isCancelled(r);
  const pay = receiptPayments(r);

  // O PDF é preparado antes do clique, para o download funcionar também no celular.
  const pdf = useQuery({
    queryKey: ["receipt-pdf", id, r.total, r.discount, r.status, r.items.length, pay?.lines.join("|") ?? ""],
    queryFn: () => getReceiptPdf({ data: { id } }),
    staleTime: 0,
  });
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!pdf.data) return;
    const bytes = Uint8Array.from(atob(pdf.data.base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pdf.data]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" asChild>
          <Link to="/recibos">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Recibos
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          {pdfUrl ? (
            <Button asChild>
              <a href={pdfUrl} download={pdf.data?.fileName ?? "recibo.pdf"}>
                <Download className="mr-2 h-4 w-4" />
                Baixar PDF
              </a>
            </Button>
          ) : (
            <Button disabled>
              <Download className="mr-2 h-4 w-4" />
              {pdf.isError ? "PDF indisponível" : "Preparando PDF..."}
            </Button>
          )}
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Imprimir
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(receiptText(r, s));
              toast.success("Recibo copiado!");
            }}
          >
            <Copy className="mr-2 h-4 w-4" />
            Copiar texto
          </Button>
        </div>
      </div>

      <article className="space-y-6 rounded-lg border bg-card p-6 text-card-foreground sm:p-8 print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">RECIBO DE VENDA</h1>
            <p className="font-medium">{s.storeName}</p>
            {s.cnpj && <p className="text-sm text-muted-foreground">CNPJ: {s.cnpj}</p>}
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-semibold">Nº {receiptCode(r.number)}</p>
            <p className="text-sm text-muted-foreground">{formatStoreDateTime(r.saleDate)}</p>
            {r.saleCode && <p className="text-xs text-muted-foreground print:hidden">Venda {r.saleCode}</p>}
          </div>
        </header>

        {cancelled && (
          <p role="status" className="rounded-md border border-destructive py-2 text-center text-xl font-bold tracking-widest text-destructive">
            CANCELADO
          </p>
        )}
        {!r.orderId && (
          <p className="text-sm text-muted-foreground print:hidden">
            A venda deste recibo foi excluída; restam o número, a cliente e o valor registrados.
          </p>
        )}

        <section>
          <h2 className="text-xs font-semibold uppercase text-muted-foreground">Cliente</h2>
          <p className="font-medium">{r.customer.name || "-"}</p>
          {r.customer.phone && <p className="text-sm text-muted-foreground">Telefone: {r.customer.phone}</p>}
          {r.customer.cpf && <p className="text-sm text-muted-foreground">CPF: {r.customer.cpf}</p>}
        </section>

        {r.items.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold uppercase text-muted-foreground">Itens vendidos</h2>
            <ul className="divide-y">
              {receiptItems(r).map((i, idx) => (
                <li key={idx} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2">
                  <div className="min-w-0">
                    <p className="break-words font-medium">{i.name}</p>
                    <p className="text-sm text-muted-foreground">{itemDetails(i)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium">{money(i.total)}</p>
                    <p className="text-sm text-muted-foreground">Qtd. {i.quantity}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-1 border-t pt-4">
          {receiptTotals(r).map(([label, value], i, all) =>
            i === all.length - 1 ? (
              <div key={label} className="flex items-baseline justify-between">
                <span className="font-semibold">{label}</span>
                <span className="text-xl font-bold">{value}</span>
              </div>
            ) : (
              <div key={label} className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span>{value}</span>
              </div>
            ),
          )}
          {r.orderId && (
            <p className="text-sm">Forma de pagamento: {r.paymentMethod || "-"}</p>
          )}
          {pay && (
            <div className="text-sm">
              <p>Parcelamento: {pay.plan}</p>
              <ul className="text-muted-foreground">
                {pay.lines.map((text) => <li key={text}>{text}</li>)}
              </ul>
            </div>
          )}
        </section>

        {isMetroDelivery(r) && (r.deliveryPlace || r.deliveryDate) && (
          <section>
            <h2 className="text-xs font-semibold uppercase text-muted-foreground">Entrega combinada</h2>
            {r.deliveryPlace && <p className="text-sm">Local: {r.deliveryPlace}</p>}
            {r.deliveryDate && <p className="text-sm">Data: {formatStoreDate(r.deliveryDate)}</p>}
          </section>
        )}

        {hasSeminovo(r) && <p className="text-sm text-muted-foreground">Obs.: {s.seminovoNote}</p>}

      </article>

      <div className="print:hidden">
        <RecordDates createdAt={r.issuedAt} />
      </div>
    </div>
  );
}
