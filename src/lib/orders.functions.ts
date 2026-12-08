import { createServerFn } from "@tanstack/react-start";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import { z } from "zod";
import { calcSale, takesStock, type SaleItem } from "@/lib/sales";
import { fetchCashPlan, fetchPackagingCost } from "@/lib/store.functions";
import { effectivePackaging, profitOf, saleCode } from "@/lib/sales";
import { saleDeductionsOf } from "@/lib/order-recalc";
import { insertOrderPayments, paymentPlanSchema } from "@/lib/payments.functions";
import { rebalanceInstallments } from "@/lib/payments";

type LiveOrder = {
  total: number | null;
  channel_fee: number | null;
  other_costs: number | null;
  packaging_cost: number | null;
  created_at?: string | null;
  uses_packaging?: boolean | null;
  order_items?: { quantity: number | null; products: { cost: number | null } | null }[] | null;
};

/** Custo dos produtos (custo atual do cadastro) e lucro da venda. */
function liveProfit(o: LiveOrder, ded: { reservePct: number; taxPerSale: number }) {
  const productCost =
    Math.round(
      (o.order_items ?? []).reduce(
        (s, i) => s + Number(i.quantity ?? 0) * Number(i.products?.cost ?? 0),
        0,
      ) * 100,
    ) / 100;
  return {
    productCost,
    ...profitOf({
      total: Number(o.total ?? 0),
      channelFee: Number(o.channel_fee ?? 0),
      otherCosts: Number(o.other_costs ?? 0),
      productCost,
      packaging: effectivePackaging(o),
      ...ded,
    }),
  };
}

const orderStatusSchema = z.enum([
  "pendente",
  "em_andamento",
  "concluido",
  "cancelado",
  "criado",
  "aguardando_aprovacao",
  "aprovado",
  "processamento",
  "faturado",
  "finalizado",
  "novo",
  "entregue",
  "reservado",
  "pago",
]);

const saleInfoSchema = z.object({
  channel: z.string().max(60).optional().or(z.literal("")),
  payment_method: z.string().max(60).optional().or(z.literal("")),
  delivery_method: z.string().max(80).optional().or(z.literal("")),
  /** Local e data combinados, usados na entrega no Metrô e no recibo. */
  delivery_place: z.string().max(120).optional().or(z.literal("")),
  delivery_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  /** Desconto em R$ sobre a soma dos itens. */
  discount_amount: z.coerce.number().min(0, "O desconto não pode ser negativo").default(0),
});

type SaleInfo = z.infer<typeof saleInfoSchema>;

const grossOf = (items: SaleItem[]) =>
  Math.round(items.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0) * 100) / 100;

/**
 * Colunas calculadas da venda. `total` é o valor final cobrado (tabela − desconto).
 * Outros custos e embalagem não são mais lançados na venda: `legacy` traz o que
 * uma venda antiga já tinha gravado, só para continuar entrando no lucro dela.
 */
function saleColumns(
  info: SaleInfo,
  items: SaleItem[],
  productCost: number,
  legacy: { otherCosts: number; packaging: number },
  ded: { reservePct: number; taxPerSale: number },
) {
  if (info.discount_amount > grossOf(items))
    throw new Error("O desconto não pode ser maior que o valor da venda.");
  const r = calcSale({
    items,
    channel: info.channel,
    discount: info.discount_amount,
    otherCosts: legacy.otherCosts,
    productCost,
    packagingTotal: legacy.packaging,
    ...ded,
  });
  return {
    channel: info.channel || null,
    payment_method: info.payment_method || null,
    delivery_method: info.delivery_method || null,
    delivery_place: info.delivery_place || null,
    delivery_date: info.delivery_date || null,
    discount_amount: r.discount,
    total: r.price,
    channel_fee: r.channelFee,
    product_cost: productCost,
    profit: r.profit,
    margin_percent: r.margin,
  };
}

async function productCostOf(supabase: any, items: { product_id: string; quantity: number }[]) {
  const ids = [...new Set(items.map((i) => i.product_id))];
  if (ids.length === 0) return 0;
  const { data } = await supabase.from("products").select("id, cost").in("id", ids);
  const cost = Object.fromEntries(
    (data ?? []).map((p: { id: string; cost: number }) => [p.id, Number(p.cost ?? 0)]),
  );
  return (
    Math.round(items.reduce((s, i) => s + (cost[i.product_id] ?? 0) * i.quantity, 0) * 100) / 100
  );
}

/** Ajusta estoque dos itens da venda: sign -1 baixa, +1 devolve. */
export async function adjustStock(supabase: any, orderId: string, sign: 1 | -1) {
  const { data: items } = await supabase
    .from("order_items")
    .select("product_id, quantity")
    .eq("order_id", orderId);
  for (const it of items ?? []) {
    const { data: prod } = await supabase
      .from("products")
      .select("stock")
      .eq("id", it.product_id)
      .single();
    if (!prod) continue;
    await supabase
      .from("products")
      .update({ stock: Math.max(0, Number(prod.stock ?? 0) + sign * Number(it.quantity)) })
      .eq("id", it.product_id);
  }
}

const orderItemSchema = z.object({
  id: z.string().uuid().optional(),
  product_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1"),
  unit_price: z.coerce.number().min(0),
});

const createOrderSchema = saleInfoSchema.merge(paymentPlanSchema).extend({
  customer_id: z.string().uuid(),
  notes: z.string().max(2000).optional().or(z.literal("")),
  items: z.array(orderItemSchema).min(1, "Adicione pelo menos um item"),
});

export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select("*, customers(*), order_items(*, products(*))")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    // Vendas lançadas antes desta regra ainda não tiraram a peça do estoque: tira agora (uma vez só).
    for (const o of data ?? []) {
      if (takesStock(o.status) && !o.stock_deducted) {
        await adjustStock(context.supabase, o.id, -1);
        await context.supabase.from("orders").update({ stock_deducted: true }).eq("id", o.id);
        o.stock_deducted = true;
      }
    }
    // Lucro sempre calculado na hora, com o custo atual dos produtos e o % para outros fins.
    const ded = await saleDeductionsOf(context.supabase);
    return (data ?? []).map((o) => ({
      ...o,
      packaging_cost: effectivePackaging(o),
      profit: liveProfit(o, ded).profit,
    }));
  });

export const getOrder = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const [orderRes, historyRes, profilesRes] = await Promise.all([
      context.supabase
        .from("orders")
        .select("*, customers(*), order_items(*, products(name, cost))")
        .eq("id", data.id)
        .single(),
      context.supabase
        .from("order_status_history")
        .select("*")
        .eq("order_id", data.id)
        .order("created_at", { ascending: false }),
      context.supabase.from("profiles").select("id, full_name, email"),
    ]);

    if (orderRes.error) throw new Error(orderRes.error.message);

    const profileMap = Object.fromEntries(
      (profilesRes.data ?? []).map((p) => [p.id, p.full_name || p.email || "Usuário"]),
    );

    // Número da venda: do banco (order_number); até a migration, pela ordem de cadastro.
    let orderNumber = (orderRes.data as { order_number?: number | null }).order_number ?? null;
    if (orderNumber == null) {
      const { count } = await context.supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .lte("created_at", orderRes.data.created_at);
      orderNumber = count ?? null;
    }

    const live = liveProfit(orderRes.data, await saleDeductionsOf(context.supabase));

    return {
      order: {
        ...orderRes.data,
        packaging_cost: effectivePackaging(orderRes.data),
        product_cost: live.productCost,
        profit: live.profit,
      },
      orderCode: orderNumber ? saleCode(orderNumber) : "",
      history: (historyRes.data ?? []).map((h) => ({
        ...h,
        changed_by_name: profileMap[h.changed_by] ?? "Usuário",
      })),
    };
  });

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data) => createOrderSchema.parse(data))
  .handler(async ({ data, context }) => {
    const productCost = await productCostOf(context.supabase, data.items);
    const cols = saleColumns(
      data,
      data.items,
      productCost,
      { otherCosts: 0, packaging: 0 },
      await saleDeductionsOf(context.supabase),
    );
    const total = cols.total;

    const insertRow = {
      customer_id: data.customer_id,
      seller_id: context.userId,
      notes: data.notes || null,
      status: "novo" as const,
      ...cols,
    };
    const res = await context.supabase.from("orders").insert(insertRow).select().single();
    const { data: order, error: orderError } = res;

    if (orderError) throw new Error(orderError.message);

    const itemsToInsert = data.items.map((item) => ({
      order_id: order.id,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total: item.quantity * item.unit_price,
    }));

    const { error: itemsError } = await context.supabase.from("order_items").insert(itemsToInsert);

    if (itemsError) {
      await context.supabase.from("orders").delete().eq("id", order.id);
      throw new Error(itemsError.message);
    }

    await context.supabase.from("order_status_history").insert({
      order_id: order.id,
      from_status: null,
      to_status: "novo",
      changed_by: context.userId,
      note: "Venda criada",
    });

    // A peça vendida sai do estoque na hora.
    await adjustStock(context.supabase, order.id, -1);
    await context.supabase.from("orders").update({ stock_deducted: true }).eq("id", order.id);

    await insertOrderPayments(
      context.supabase,
      order.id,
      total,
      data.payment_method,
      data,
      context.userId,
    );

    return order;
  });

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string; status: string; note?: string }) =>
    z
      .object({
        id: z.string().uuid(),
        status: orderStatusSchema,
        note: z.string().max(500).optional().or(z.literal("")),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: current, error: readError } = await context.supabase
      .from("orders")
      .select("status, stock_deducted")
      .eq("id", data.id)
      .single();
    if (readError) throw new Error(readError.message);

    // Baixa de estoque uma única vez; devolve ao cancelar.
    const shouldDeduct = takesStock(data.status);
    let stockDeducted = current.stock_deducted;
    if (shouldDeduct && !stockDeducted) {
      await adjustStock(context.supabase, data.id, -1);
      stockDeducted = true;
    } else if (!shouldDeduct && stockDeducted) {
      await adjustStock(context.supabase, data.id, 1);
      stockDeducted = false;
    }

    const { data: order, error } = await context.supabase
      .from("orders")
      .update({ status: data.status, stock_deducted: stockDeducted })
      .eq("id", data.id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    await context.supabase.from("order_status_history").insert({
      order_id: data.id,
      from_status: current.status,
      to_status: data.status,
      changed_by: context.userId,
      note: data.note || null,
    });

    const { touchCustomerActivity } = await import("@/lib/activity.server");
    await touchCustomerActivity(context.supabase, order.customer_id, context.userId);

    const { recordEvent } = await import("@/lib/events.server");
    const done = ["pago", "entregue", "faturado", "finalizado", "concluido"];
    await recordEvent(context.supabase, {
      eventType: done.includes(data.status) ? "VENDA_FECHADA" : "PEDIDO_STATUS_ALTERADO",
      entityType: "order",
      entityId: data.id,
      payload: {
        cliente_id: order.customer_id,
        valor_vendido: Number(order.total ?? 0),
        responsavel_id: order.seller_id,
        status_anterior: current.status,
        novo_status: data.status,
        alterado_por: context.userId,
        data_venda: new Date().toISOString(),
        origem: "pedido",
      },
      userId: context.userId,
    });

    return order;
  });

/** Exclui um pedido e todos os seus itens/histórico. */
export const deleteOrder = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // Excluir a venda devolve as peças ao estoque.
    const { data: current } = await context.supabase
      .from("orders")
      .select("stock_deducted")
      .eq("id", data.id)
      .maybeSingle();
    if (current?.stock_deducted) await adjustStock(context.supabase, data.id, 1);
    const { error } = await context.supabase.from("orders").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Atualiza canal, pagamento, entrega e desconto, recalculando valor final, taxa, lucro e margem.
 * Outros custos e embalagem gravados em vendas antigas são preservados.
 */
const editOrderSchema = saleInfoSchema.extend({
  id: z.string().uuid(),
  expected_updated_at: z.string(),
  customer_id: z.string().uuid(),
  notes: z.string().max(2000).optional().or(z.literal("")),
  items: z.array(orderItemSchema).min(1, "Adicione pelo menos um item"),
});

export const updateOrder = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data) => editOrderSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase.from("orders").select("*").eq("id", data.id).single();
    if (error) throw new Error(error.message);
    const cols = saleColumns(data, data.items, await productCostOf(context.supabase, data.items),
      { otherCosts: Number(order.other_costs ?? 0), packaging: effectivePackaging(order) },
      await saleDeductionsOf(context.supabase));
    const result = await context.supabase.rpc("edit_sale_atomic", {
      _id: data.id, _expected: data.expected_updated_at,
      _cols: { ...cols, customer_id: data.customer_id, notes: data.notes ?? "" },
      _items: data.items,
    });
    if (result.error) throw new Error(result.error.message);
    return { ok: true };
  });

export const updateOrderSaleInfo = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data) => saleInfoSchema.extend({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: order, error: readError } = await context.supabase
      .from("orders")
      .select("*, order_items(id, product_id, quantity, unit_price)")
      .eq("id", data.id)
      .single();
    if (readError) throw new Error(readError.message);
    const items = (order.order_items ?? []).map((i) => ({
      unit_price: Number(i.unit_price ?? 0),
      quantity: Number(i.quantity ?? 0),
    }));
    const productCost = await productCostOf(context.supabase, order.order_items ?? []);
    const cols = saleColumns(
      data,
      items,
      productCost,
      { otherCosts: Number(order.other_costs ?? 0), packaging: effectivePackaging(order) },
      await saleDeductionsOf(context.supabase),
    );

    const { error } = await context.supabase.rpc("edit_sale_atomic", {
      _id: data.id, _expected: order.updated_at, _cols: cols,
      _items: order.order_items ?? [],
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Registra troca ou devolução: guarda tipo e motivo, cancela a venda
 * (o estoque volta e a venda sai do faturamento, do lucro e do caixa).
 * Na troca, a peça nova é lançada como uma venda nova.
 */
export const registerOrderReturn = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data) =>
    z
      .object({
        id: z.string().uuid(),
        return_type: z.enum(["devolucao", "troca"]),
        return_reason: z.string().min(1, "Escolha o motivo").max(80),
        return_notes: z.string().max(500).optional().or(z.literal("")),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: current, error: readError } = await context.supabase
      .from("orders")
      .select("status, stock_deducted")
      .eq("id", data.id)
      .single();
    if (readError) throw new Error(readError.message);

    // Grava o motivo primeiro: se o banco ainda não tem as colunas, nada é alterado.
    const { error: retError } = await context.supabase
      .from("orders")
      .update({
        return_type: data.return_type,
        return_reason: data.return_reason,
        return_notes: data.return_notes || null,
        returned_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (retError) {
      if (/return_/.test(retError.message))
        throw new Error(
          "Trocas e devoluções ainda não estão ativas no banco. Peça ao Lovable para aplicar a migração 0019_order_returns.",
        );
      throw new Error(retError.message);
    }

    if (current.stock_deducted) await adjustStock(context.supabase, data.id, 1);
    const { error } = await context.supabase
      .from("orders")
      .update({ status: "cancelado", stock_deducted: false })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    const label = data.return_type === "troca" ? "Troca" : "Devolução";
    await context.supabase.from("order_status_history").insert({
      order_id: data.id,
      from_status: current.status,
      to_status: "cancelado",
      changed_by: context.userId,
      note: `${label}: ${data.return_reason}${data.return_notes ? ` – ${data.return_notes}` : ""}`,
    });
    return { ok: true };
  });
