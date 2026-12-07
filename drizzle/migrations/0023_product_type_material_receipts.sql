ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'Vestido',
  ADD COLUMN IF NOT EXISTS material text,
  ADD COLUMN IF NOT EXISTS style_extras text[] NOT NULL DEFAULT '{}';

UPDATE public.products SET product_type = 'Sapato' WHERE style = 'Sapato boneca';

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_place text,
  ADD COLUMN IF NOT EXISTS delivery_date date;

CREATE TABLE public.sale_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number integer NOT NULL UNIQUE,
  order_id uuid UNIQUE REFERENCES public.orders(id) ON DELETE SET NULL,
  seller_id uuid NOT NULL,
  customer_name text NOT NULL DEFAULT '',
  total numeric NOT NULL DEFAULT 0,
  sale_date timestamptz NOT NULL,
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.sale_receipts TO authenticated;
GRANT ALL ON public.sale_receipts TO service_role;

ALTER TABLE public.sale_receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sale receipts read" ON public.sale_receipts
  FOR SELECT TO authenticated
  USING (public.can_access(auth.uid(), seller_id));

CREATE OR REPLACE FUNCTION public.issue_receipt(_order_id uuid)
RETURNS public.sale_receipts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.sale_receipts;
  o record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;
  SELECT ord.id, ord.seller_id, ord.total, ord.created_at, c.name AS customer_name
    INTO o
    FROM public.orders ord
    LEFT JOIN public.customers c ON c.id = ord.customer_id
   WHERE ord.id = _order_id;
  IF NOT FOUND OR NOT public.can_access(auth.uid(), o.seller_id) THEN
    RAISE EXCEPTION 'Venda não encontrada';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('sale_receipts_number'));

  SELECT * INTO r FROM public.sale_receipts WHERE order_id = _order_id;
  IF FOUND THEN
    RETURN r;
  END IF;

  INSERT INTO public.sale_receipts (receipt_number, order_id, seller_id, customer_name, total, sale_date, issued_by)
  VALUES (
    (SELECT COALESCE(MAX(receipt_number), 0) + 1 FROM public.sale_receipts),
    _order_id, o.seller_id, COALESCE(o.customer_name, ''), o.total, o.created_at, auth.uid()
  )
  RETURNING * INTO r;
  RETURN r;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.issue_receipt(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.issue_receipt(uuid) TO authenticated, service_role;