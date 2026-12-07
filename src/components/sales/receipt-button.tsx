import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { issueReceipt } from "@/lib/receipts.functions";

/** Emite o recibo da venda (ou reabre o já emitido, com o mesmo número) e abre a tela dele. */
export function ReceiptButton({ orderId, compact = false }: { orderId: string; compact?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const issue = useServerFn(issueReceipt);
  const mutation = useMutation({
    mutationFn: () => issue({ data: { orderId } }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["receipts"] });
      navigate({ to: "/recibos/$id", params: { id: r.id } });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível gerar o recibo."),
  });
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="shrink-0"
      disabled={mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      <ReceiptText className={compact ? "h-4 w-4 sm:mr-2" : "mr-2 h-4 w-4"} />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>Gerar recibo</span>
    </Button>
  );
}
