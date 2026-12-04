import { formatStoreDate } from "@/lib/store-dates";

export function RecordDates({ createdAt, updatedAt }: {
  createdAt?: string | null;
  updatedAt?: string | null;
}) {
  return (
    <p className="text-xs text-muted-foreground">
      Cadastro: {formatStoreDate(createdAt)}
      {updatedAt && updatedAt !== createdAt && ` · Atualização: ${formatStoreDate(updatedAt)}`}
    </p>
  );
}