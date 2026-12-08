import { createServerFn } from "@tanstack/react-start";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import { z } from "zod";
import { recountStock } from "@/lib/stock.server";

export const listProducts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    // Estoque sempre conferido: entradas (compras recebidas) − saídas (vendas).
    await recountStock(context.supabase);
    const { data, error } = await context.supabase.from("products").select("*").order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: roles } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId);
  if (!roles?.some((r: { role: string }) => r.role === "admin")) {
    throw new Error("Apenas administradores podem gerenciar produtos.");
  }
}

/** Apenas produtos ativos (usado em pedidos e orçamentos). */
export const listActiveProducts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("products")
      .select("*")
      .eq("active", true)
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listPriceHistory = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("product_price_history")
      .select("*")
      .eq("product_id", data.id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getProduct = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const counts = await recountStock(context.supabase);
    const movement = counts.get(data.id) ?? null;
    const [productRes, imagesRes, docsRes] = await Promise.all([
      context.supabase.from("products").select("*").eq("id", data.id).single(),
      context.supabase
        .from("product_images")
        .select("*")
        .eq("product_id", data.id)
        .order("position")
        .order("created_at"),
      context.supabase.from("product_documents").select("*").eq("product_id", data.id),
    ]);
    if (productRes.error) throw new Error(productRes.error.message);

    async function resolve(url: string) {
      if (url.startsWith("http")) return url;
      const { data: signed } = await context.supabase.storage
        .from("product-assets")
        .createSignedUrl(url, 60 * 60);
      return signed?.signedUrl ?? url;
    }

    const images = await Promise.all(
      (imagesRes.data ?? []).map(async (i) => ({ ...i, signedUrl: await resolve(i.url) })),
    );
    const documents = await Promise.all(
      (docsRes.data ?? []).map(async (d) => ({ ...d, signedUrl: await resolve(d.url) })),
    );

    return { product: productRes.data, images, documents, movement };
  });

export const addProductAsset = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { product_id: string; kind: string; url: string; name?: string }) =>
    z
      .object({
        product_id: z.string().uuid(),
        kind: z.enum(["image", "document"]),
        url: z.string().min(1).max(1000),
        name: z.string().max(200).optional().or(z.literal("")),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.kind === "image") {
      const { count } = await context.supabase
        .from("product_images")
        .select("id", { count: "exact", head: true })
        .eq("product_id", data.product_id);
      const { error } = await context.supabase.from("product_images").insert({
        product_id: data.product_id,
        url: data.url,
        caption: data.name || null,
        position: count ?? 0,
      });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await context.supabase
        .from("product_documents")
        .insert({ product_id: data.product_id, url: data.url, name: data.name || "Documento" });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const removeProductAsset = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string; kind: string }) =>
    z.object({ id: z.string().uuid(), kind: z.enum(["image", "document"]) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const table = data.kind === "image" ? "product_images" : "product_documents";
    const { data: row } = await context.supabase
      .from(table)
      .select("url")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.supabase.from(table).delete().eq("id", data.id);
    if (!error && row?.url && !row.url.startsWith("http")) {
      await context.supabase.storage.from("product-assets").remove([row.url]);
    }
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Exclui um produto e seus anexos (apenas administradores). */
export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await context.supabase.from("product_images").delete().eq("product_id", data.id);
    await context.supabase.from("product_documents").delete().eq("product_id", data.id);
    const { error } = await context.supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Define a foto principal (posição 0) e reordena as demais. */
export const setPrimaryProductImage = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((data: { product_id: string; image_id: string }) =>
    z.object({ product_id: z.string().uuid(), image_id: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: imgs, error } = await context.supabase
      .from("product_images")
      .select("id, position, created_at")
      .eq("product_id", data.product_id)
      .order("position")
      .order("created_at");
    if (error) throw new Error(error.message);
    const ordered = [
      ...(imgs ?? []).filter((i) => i.id === data.image_id),
      ...(imgs ?? []).filter((i) => i.id !== data.image_id),
    ];
    for (const [pos, img] of ordered.entries()) {
      await context.supabase.from("product_images").update({ position: pos }).eq("id", img.id);
    }
    return { ok: true };
  });

/** Foto principal de cada produto (para a lista), com link assinado. */
export const listPrimaryImages = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("product_images")
      .select("product_id, url, position, created_at")
      .order("position")
      .order("created_at");
    if (error) return {} as Record<string, string>;
    const first: Record<string, string> = {};
    for (const img of data ?? []) if (!(img.product_id in first)) first[img.product_id] = img.url;
    // Variação sem foto própria usa a foto do modelo (de outra variação do mesmo modelo).
    const { data: prods } = await context.supabase.from("products").select("id, model_id");
    const byModel: Record<string, string> = {};
    for (const p of prods ?? []) {
      const url = first[p.id];
      if (p.model_id && url && !(p.model_id in byModel)) byModel[p.model_id] = url;
    }
    for (const p of prods ?? []) {
      const url = p.model_id ? byModel[p.model_id] : undefined;
      if (!(p.id in first) && url) first[p.id] = url;
    }
    const out: Record<string, string> = {};
    await Promise.all(
      Object.entries(first).map(async ([pid, url]) => {
        if (url.startsWith("http")) {
          out[pid] = url;
          return;
        }
        const { data: signed } = await context.supabase.storage
          .from("product-assets")
          .createSignedUrl(url, 60 * 60);
        if (signed?.signedUrl) out[pid] = signed.signedUrl;
      }),
    );
    return out;
  });
