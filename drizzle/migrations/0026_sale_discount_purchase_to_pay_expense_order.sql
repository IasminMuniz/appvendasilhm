ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD CONSTRAINT orders_discount_amount_nonneg CHECK (discount_amount >= 0);
COMMENT ON COLUMN public.orders.discount_amount IS 'Desconto da venda em R$. orders.total é o valor final cobrado; valor de tabela = total + discount_amount.';

ALTER TABLE public.purchases ADD COLUMN IF NOT EXISTS amount_to_pay numeric;
ALTER TABLE public.purchases ADD CONSTRAINT purchases_amount_to_pay_nonneg CHECK (amount_to_pay IS NULL OR amount_to_pay >= 0);
COMMENT ON COLUMN public.purchases.amount_to_pay IS 'Valor a pagar (ex.: cartão com juros). Nulo = igual ao valor real (amount). Saída do Caixa; não entra no custo médio.';

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS order_id uuid;
CREATE INDEX IF NOT EXISTS expenses_order_id_idx ON public.expenses(order_id);
COMMENT ON COLUMN public.expenses.order_id IS 'Venda à qual a despesa de frete pago pela loja se refere (sem chave estrangeira: a despesa sobrevive à exclusão da venda).';