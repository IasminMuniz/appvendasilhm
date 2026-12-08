CREATE TABLE public.product_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type text NOT NULL DEFAULT 'Vestido',
  name text NOT NULL,
  model_code text,
  style text,
  style_extras text[] NOT NULL DEFAULT '{}',
  pattern text,
  material text,
  description text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_models TO authenticated;
GRANT ALL ON public.product_models TO service_role;
ALTER TABLE public.product_models ENABLE ROW LEVEL SECURITY;
CREATE POLICY "product models readable by staff" ON public.product_models
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "product models manageable by admin" ON public.product_models
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE TRIGGER product_models_updated_at BEFORE UPDATE ON public.product_models
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.products ADD COLUMN model_id uuid REFERENCES public.product_models(id) ON DELETE SET NULL;
CREATE INDEX products_model_id_idx ON public.products (model_id);
COMMENT ON COLUMN public.products.supplier IS 'Fornecedor de origem (histórico). O fornecedor atual vem das compras; o app não grava mais aqui.';
COMMENT ON COLUMN public.products.model_id IS 'Modelo ao qual esta variação (cor + tamanho) pertence.';