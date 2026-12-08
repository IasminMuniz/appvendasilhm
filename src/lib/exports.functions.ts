import { createServerFn } from "@tanstack/react-start";
import { purchaseInterest, purchasePayable } from "@/lib/purchases";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import { z } from "zod";

const datasetSchema = z.enum(["customers", "leads", "products", "orders", "quotes"]);

export const BACKUP_TABLES = [
  "capital_contributions",
  "commercial_alerts",
  "commercial_events",
  "customer_contacts",
  "customer_interactions",
  "customer_next_actions",
  "customer_owner_history",
  "customers",
  "discount_policies",
  "expenses",
  "export_jobs",
  "goals",
  "integrations",
  "lead_stage_history",
  "leads",
  "opportunities",
  "order_items",
  "order_payments",
  "order_status_history",
  "orders",
  "product_documents",
  "product_images",
  "product_price_history",
  "products",
  "profiles",
  "purchase_items",
  "purchases",
  "quote_approvals",
  "quote_items",
  "quote_sends",
  "quotes",
  "store_settings",
  "suppliers",
  "team_members",
  "teams",
  "user_roles",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export type TableCountInfo = {
  table: BackupTable;
  exists: boolean;
  rowCount: number;
  error?: string;
};

export const TAB_EXPORT_KEYS = [
  "caixa",
  "clientes",
  "produtos",
  "vendas",
  "compras",
  "fornecedores",
  "despesas",
  "codigos",
] as const;

export type TabExportKey = (typeof TAB_EXPORT_KEYS)[number];
const tabSchema = z.enum(TAB_EXPORT_KEYS);
const EXPORT_ROW_LIMIT = 50_000;

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const escape = (value: unknown) => {
    if (value === null || value === undefined) return "";
    const str = typeof value === "object" ? JSON.stringify(value) : String(value);
    return `"${str.replace(/"/g, '""')}"`;
  };
  return [
    headers.join(";"),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(";")),
  ].join("\n");
}

function isMissingTable(error: { code?: string; message: string }) {
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|could not find the table/i.test(error.message)
  );
}

export const listExportJobs = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("export_jobs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getBackupPreviewCounts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }): Promise<TableCountInfo[]> => {
    return Promise.all(
      BACKUP_TABLES.map(async (table): Promise<TableCountInfo> => {
        const { count, error } = await context.supabase
          .from(table)
          .select("*", { count: "exact", head: true });
        if (!error) return { table, exists: true, rowCount: count ?? 0 };
        if (isMissingTable(error)) return { table, exists: false, rowCount: 0 };
        return { table, exists: true, rowCount: 0, error: error.message };
      }),
    );
  });

/** Exporta um conjunto de dados em CSV ou JSON e registra o job. */
export const exportDataset = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { dataset: string; format: string }) =>
    z.object({ dataset: datasetSchema, format: z.enum(["csv", "json"]) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const selects: Record<string, string> = {
      customers: "*",
      leads: "*",
      products: "*",
      orders: "*, order_items(*)",
      quotes: "*, quote_items(*)",
    };

    const { data: rows, error } = await context.supabase
      .from(data.dataset)
      .select(selects[data.dataset]!)
      .limit(EXPORT_ROW_LIMIT);
    if (error) throw new Error(error.message);

    const list = (rows ?? []) as unknown as Record<string, unknown>[];
    const content = data.format === "json" ? JSON.stringify(list, null, 2) : toCsv(list);
    const fileName = `${data.dataset}-${new Date().toISOString().slice(0, 10)}.${data.format}`;

    await context.supabase.from("export_jobs").insert({
      user_id: context.userId,
      dataset: data.dataset,
      format: data.format,
      file_name: fileName,
      row_count: list.length,
    });

    return { fileName, content, rowCount: list.length };
  });

/** Exporta os dados apresentados em cada aba da loja, com seus registros relacionados. */
export const exportTabCsv = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { tab: TabExportKey }) => z.object({ tab: tabSchema }).parse(data))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    let rows: Record<string, unknown>[] = [];

    if (data.tab === "caixa") {
      const [ordersRes, paymentsRes, purchasesRes, expensesRes, contributionsRes] =
        await Promise.all([
          sb.from("orders").select("*, customers(name)").limit(EXPORT_ROW_LIMIT),
          sb
            .from("order_payments")
            .select("*, orders(order_number, total, channel_fee, payment_method, customers(name))")
            .limit(EXPORT_ROW_LIMIT),
          sb.from("purchases").select("*").limit(EXPORT_ROW_LIMIT),
          sb.from("expenses").select("*").limit(EXPORT_ROW_LIMIT),
          sb.from("capital_contributions").select("*").limit(EXPORT_ROW_LIMIT),
        ]);
      for (const result of [ordersRes, paymentsRes, purchasesRes, expensesRes, contributionsRes]) {
        if (result.error) throw new Error(result.error.message);
      }

      const orders = ordersRes.data ?? [];
      const payments = paymentsRes.data ?? [];
      const orderIdsWithPayments = new Set(payments.map((payment) => payment.order_id));
      const saleRows = orders
        .filter(
          (order) =>
            (order.status === "pago" || order.status === "entregue") &&
            !orderIdsWithPayments.has(order.id),
        )
        .map((order) => ({
          tipo: "Recebimento de venda",
          data: String(order.created_at).slice(0, 10),
          descricao: (order.customers as { name?: string } | null)?.name ?? "Cliente",
          referencia: order.order_number ? `Venda #${order.order_number}` : order.id,
          status: order.status,
          metodo: order.payment_method,
          valor: Number(order.total ?? 0) - Number(order.channel_fee ?? 0),
        }));
      const paymentRows = payments
        .filter((payment) => payment.status === "Pago")
        .map((payment) => {
          const order = payment.orders;
          const total = Number(order?.total ?? 0);
          const netRate = total > 0 ? (total - Number(order?.channel_fee ?? 0)) / total : 1;
          return {
            tipo: "Recebimento de parcela",
            data: payment.paid_at || payment.due_date,
            descricao:
              (order?.customers as { name?: string } | null)?.name ?? "Cliente",
            referencia: order?.order_number
              ? `Venda #${order.order_number} · Parcela ${payment.number}`
              : payment.order_id,
            status: payment.status,
            metodo: payment.method || order?.payment_method,
            valor: Number(payment.amount ?? 0) * netRate,
          };
        });
      const purchaseRows = (purchasesRes.data ?? [])
        .filter((purchase) => purchase.status !== "Cancelado")
        .map((purchase) => ({
          tipo: "Compra",
          data: purchase.purchase_date,
          descricao: purchase.description,
          referencia: purchase.purchase_number ? `Compra #${purchase.purchase_number}` : purchase.id,
          status: purchase.status,
          metodo: purchase.payment_method,
          valor: -purchasePayable(purchase),
        }));
      const expenseRows = (expensesRes.data ?? [])
        .filter((expense) => expense.status === "Pago")
        .map((expense) => ({
          tipo: "Despesa",
          data: expense.paid_at || expense.expense_date,
          descricao: expense.description,
          referencia: expense.category,
          status: expense.status,
          metodo: expense.payment_method,
          valor: -Number(expense.amount ?? 0),
        }));
      const contributionRows = (contributionsRes.data ?? []).map((contribution) => ({
        tipo: "Aporte",
        data: contribution.contribution_date,
        descricao: contribution.description || "Aporte de capital",
        referencia: contribution.id,
        status: "Recebido",
        metodo: null,
        valor: Number(contribution.amount ?? 0),
      }));
      rows = [...saleRows, ...paymentRows, ...purchaseRows, ...expenseRows, ...contributionRows]
        .sort((a, b) => String(b.data).localeCompare(String(a.data)));
    } else {
      const result = await (async () => {
        switch (data.tab) {
          case "clientes":
            return sb
              .from("customers")
              .select("*, customer_contacts(*), customer_next_actions(*)")
              .limit(EXPORT_ROW_LIMIT);
          case "produtos":
            return sb
              .from("products")
              .select("*, product_images(*), product_documents(*)")
              .limit(EXPORT_ROW_LIMIT);
          case "vendas":
            return sb
              .from("orders")
              .select("*, customers(name), order_items(*, products(name, sku)), order_payments(*)")
              .limit(EXPORT_ROW_LIMIT);
          case "compras":
            return sb
              .from("purchases")
              .select("*, purchase_items(*, products(name, sku))")
              .limit(EXPORT_ROW_LIMIT);
          case "fornecedores":
            return sb.from("suppliers").select("*").limit(EXPORT_ROW_LIMIT);
          case "despesas":
            return sb.from("expenses").select("*").limit(EXPORT_ROW_LIMIT);
          case "codigos":
            return sb
              .from("products")
              .select("id, name, sku, code, supplier, style, color, pattern, size, model_number")
              .limit(EXPORT_ROW_LIMIT);
        }
      })();
      if (!result) throw new Error("Aba de exportação inválida.");
      if (result.error) throw new Error(result.error.message);
      rows = (result.data ?? []) as unknown as Record<string, unknown>[];
      // Vendas: desconto em R$ e valor de tabela ao lado do valor final (total).
      if (data.tab === "vendas")
        rows = rows.map((o) => ({
          ...o,
          desconto: Number(o["discount_amount"] ?? 0),
          valor_tabela:
            Math.round((Number(o["total"] ?? 0) + Number(o["discount_amount"] ?? 0)) * 100) / 100,
          valor_final: Number(o["total"] ?? 0),
        }));
      // Compras: valor real, valor a pagar e juros.
      if (data.tab === "compras")
        rows = rows.map((p) => {
          const i = purchaseInterest({
            amount: Number(p["amount"] ?? 0),
            amount_to_pay: (p["amount_to_pay"] as number | null) ?? null,
          });
          return {
            ...p,
            valor_real: i.real,
            valor_a_pagar: i.payable,
            juros: i.interest,
            juros_percentual: i.percent,
          };
        });
    }

    const fileName = `${data.tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    await sb.from("export_jobs").insert({
      user_id: context.userId,
      dataset: data.tab,
      format: "csv",
      file_name: fileName,
      row_count: rows.length,
    });
    return { fileName, content: toCsv(rows), rowCount: rows.length };
  });

/** Backup completo em JSON das tabelas acessíveis ao usuário. */
export const exportFullBackup = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const supabase = context.supabase;
    const backup: Record<string, unknown> = { generated_at: new Date().toISOString() };
    let rowCount = 0;
    let productImageUrls: string[] = [];

    // Pequenos lotes evitam sobrecarregar o banco sem tornar o backup sequencial.
    for (let offset = 0; offset < BACKUP_TABLES.length; offset += 6) {
      const batch = BACKUP_TABLES.slice(offset, offset + 6);
      const results = await Promise.all(
        batch.map(async (table) => {
          const { data, error } = await supabase
            .from(table)
            .select("*")
            .limit(EXPORT_ROW_LIMIT);
          if (error && !isMissingTable(error)) throw new Error(`${table}: ${error.message}`);
          return { table, rows: (data ?? []) as unknown as Record<string, unknown>[] };
        }),
      );
      for (const result of results) {
        backup[result.table] = result.rows;
        rowCount += result.rows.length;
        if (result.table === "product_images") {
          productImageUrls = [
            ...new Set(
              result.rows
                .map((row) => row.url)
                .filter((url): url is string => typeof url === "string" && url.length > 0),
            ),
          ];
        }
      }
    }

    backup.product_image_urls = productImageUrls;
    const fileName = `backup-comercial-${new Date().toISOString().slice(0, 10)}.json`;
    await supabase.from("export_jobs").insert({
      user_id: context.userId,
      dataset: "backup_completo",
      format: "json",
      file_name: fileName,
      row_count: rowCount,
    });

    return {
      fileName,
      content: JSON.stringify(backup, null, 2),
      rowCount,
      productImageUrls,
    };
  });
