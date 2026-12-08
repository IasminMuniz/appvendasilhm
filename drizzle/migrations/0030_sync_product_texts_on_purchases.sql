-- Mirrors variationLabel() in src/lib/catalog.ts: name · color · Tam. size · sku
CREATE OR REPLACE FUNCTION public.product_label(_p public.products)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT concat_ws(' · ', nullif(_p.name, ''), nullif(_p.color, ''),
                   'Tam. ' || nullif(_p.size, ''), nullif(_p.sku, ''))
$$;

CREATE OR REPLACE FUNCTION public.sync_product_texts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.purchase_items SET description = left(public.product_label(NEW), 200)
   WHERE product_id = NEW.id AND description IS DISTINCT FROM left(public.product_label(NEW), 200);
  UPDATE public.purchases pu
     SET description = left(s.summary, 300)
    FROM (SELECT purchase_id, string_agg(quantity || '× ' || description, ', ' ORDER BY created_at, id) AS summary
            FROM public.purchase_items
           WHERE purchase_id IN (SELECT purchase_id FROM public.purchase_items WHERE product_id = NEW.id)
           GROUP BY purchase_id) s
   WHERE pu.id = s.purchase_id AND pu.description IS DISTINCT FROM left(s.summary, 300);
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.sync_product_texts() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS products_sync_texts ON public.products;
CREATE TRIGGER products_sync_texts
AFTER UPDATE OF name, color, size, sku ON public.products
FOR EACH ROW
WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.color IS DISTINCT FROM NEW.color
   OR OLD.size IS DISTINCT FROM NEW.size OR OLD.sku IS DISTINCT FROM NEW.sku)
EXECUTE FUNCTION public.sync_product_texts();

-- Backfill: purchases already recorded follow the current registration.
UPDATE public.purchase_items pi SET description = left(public.product_label(p), 200)
  FROM public.products p
 WHERE p.id = pi.product_id AND pi.description IS DISTINCT FROM left(public.product_label(p), 200);

UPDATE public.purchases pu
   SET description = left(s.summary, 300)
  FROM (SELECT purchase_id, string_agg(quantity || '× ' || description, ', ' ORDER BY created_at, id) AS summary
          FROM public.purchase_items GROUP BY purchase_id) s
 WHERE pu.id = s.purchase_id AND pu.description IS DISTINCT FROM left(s.summary, 300);