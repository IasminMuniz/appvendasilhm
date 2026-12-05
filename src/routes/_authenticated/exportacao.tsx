import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  BACKUP_TABLES,
  TAB_EXPORT_KEYS,
  exportFullBackup,
  exportTabCsv,
  getBackupPreviewCounts,
  type TabExportKey,
  type TableCountInfo,
} from "@/lib/exports.functions";

export const Route = createFileRoute("/_authenticated/exportacao")({
  component: ExportacaoPage,
  head: () => ({ meta: [
    { title: "Exportação - Nexus 360" },
    { name: "description", content: "Exporte os cadastros e registros da loja em CSV ou backup completo." },
    { property: "og:title", content: "Exportação - Nexus 360" },
    { property: "og:description", content: "Exportação e backup dos registros comerciais." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

const TAB_LABELS: Record<TabExportKey, string> = {
  caixa: "Caixa",
  clientes: "Clientes",
  produtos: "Produtos",
  vendas: "Vendas",
  compras: "Compras",
  fornecedores: "Fornecedores",
  despesas: "Despesas",
  codigos: "Códigos",
};

function downloadFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ExportacaoPage() {
  const [counts, setCounts] = useState<TableCountInfo[]>([]);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageUrls, setImageUrls] = useState<string[]>([]);

  const loadCounts = async () => {
    setLoadingCounts(true);
    setErrorMsg(null);
    try {
      const data = await getBackupPreviewCounts();
      setCounts(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao carregar contagem das tabelas.",
      );
    } finally {
      setLoadingCounts(false);
    }
  };

  useEffect(() => {
    loadCounts();
  }, []);

  const handleFullBackup = async () => {
    setBusyAction("full");
    setErrorMsg(null);
    try {
      const res = await exportFullBackup();
      setImageUrls(res.productImageUrls ?? []);
      downloadFile(res.content, res.fileName, "application/json;charset=utf-8");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao gerar backup completo.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTabCsv = async (tab: TabExportKey) => {
    setBusyAction(`tab-${tab}`);
    setErrorMsg(null);
    try {
      const res = await exportTabCsv({ data: { tab } });
      downloadFile(res.content, res.fileName, "text/csv;charset=utf-8");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Erro ao exportar CSV da aba ${TAB_LABELS[tab]}.`,
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadImageUrls = () => {
    if (!imageUrls.length) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      imageUrls.join("\n"),
      `urls-imagens-produtos-${dateStamp}.txt`,
      "text/plain;charset=utf-8",
    );
  };

  const totalRows = counts.reduce((acc, item) => acc + item.rowCount, 0);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Exportação</h1>
          <p className="text-sm text-muted-foreground">
            Somente leitura nas tabelas exportadas. Nenhum dado é apagado ou alterado.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadCounts}
            disabled={loadingCounts || busyAction !== null}
            className="px-4 py-2 rounded border text-sm font-medium disabled:opacity-50"
          >
            {loadingCounts ? "Atualizando..." : "Atualizar contagem"}
          </button>

          <button
            type="button"
            onClick={handleFullBackup}
            disabled={loadingCounts || busyAction !== null}
            className="px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
          >
            {busyAction === "full" ? "Gerando JSON..." : "Baixar Backup Completo (JSON)"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded border border-destructive text-destructive text-sm">
          {errorMsg}
        </div>
      )}

      <section className="space-y-3 border rounded-lg p-4">
        <h2 className="text-base font-semibold">CSV por aba do menu</h2>
        <div className="flex flex-wrap gap-2">
          {TAB_EXPORT_KEYS.map((tab) => (
            <button
              key={tab}
              type="button"
              disabled={loadingCounts || busyAction !== null}
              onClick={() => handleTabCsv(tab)}
              className="px-3 py-2 rounded border text-sm hover:bg-muted disabled:opacity-50"
            >
              {busyAction === `tab-${tab}` ? `Baixando ${TAB_LABELS[tab]}...` : `CSV - ${TAB_LABELS[tab]}`}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3 border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">URLs das fotos dos produtos</h2>
          <p className="text-sm text-muted-foreground">
            As URLs vão dentro do JSON completo e também podem ser baixadas em lista (.txt) após gerar o backup.
          </p>
        </div>
        <button
          type="button"
          disabled={imageUrls.length === 0 || busyAction !== null}
          onClick={handleDownloadImageUrls}
          className="px-3 py-2 rounded border text-sm font-medium hover:bg-muted disabled:opacity-50"
        >
          Baixar URLs das fotos ({imageUrls.length})
        </button>
      </section>

      <section className="space-y-3 border rounded-lg p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            Contagem de linhas por tabela ({BACKUP_TABLES.length} tabelas)
          </h2>
          <span className="text-sm font-medium">Total de linhas: {totalRows}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-4">Tabela</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Linhas</th>
              </tr>
            </thead>
            <tbody>
              {BACKUP_TABLES.map((table) => {
                const info = counts.find((c) => c.table === table);
                const exists = info?.exists ?? true;
                const rowCount = info?.rowCount ?? 0;

                return (
                  <tr key={table} className="border-b last:border-b-0">
                    <td className="py-2 pr-4 font-mono text-xs">{table}</td>
                    <td className="py-2 pr-4 text-xs">
                      {loadingCounts ? (
                        "Verificando..."
                      ) : !exists ? (
                        <span className="text-muted-foreground">Não existe (ignorada)</span>
                      ) : info?.error ? (
                        <span className="text-destructive">{info.error}</span>
                      ) : (
                        <span>OK</span>
                      )}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {loadingCounts ? "—" : rowCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
