ALTER TABLE public.sale_receipts ADD COLUMN IF NOT EXISTS snapshot jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock_baseline integer;

CREATE OR REPLACE FUNCTION public.receipt_snapshot(_order_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object(
 'saleDate',o.created_at,'saleCode',CASE WHEN o.order_number IS NULL THEN '' ELSE 'V-'||lpad(o.order_number::text,4,'0') END,
 'status',o.status,'customer',jsonb_build_object('name',coalesce(c.name,''),'phone',coalesce(c.phone,''),'cpf',CASE WHEN length(regexp_replace(coalesce(c.document,''),'[^0-9]','','g'))=11 THEN c.document ELSE '' END),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('name',coalesce(p.name,'Produto'),'type',coalesce(p.product_type,'Vestido'),'size',coalesce(p.size,''),'condition',CASE WHEN p.condition='seminovo' THEN 'Seminovo' ELSE 'Novo' END,'quantity',i.quantity,'total',i.total) ORDER BY i.created_at,i.id) FROM public.order_items i LEFT JOIN public.products p ON p.id=i.product_id WHERE i.order_id=o.id),'[]'::jsonb),
 'discount',o.discount_amount,'total',o.total,'paymentMethod',coalesce(o.payment_method,''),'deliveryMethod',coalesce(o.delivery_method,''),'deliveryPlace',coalesce(o.delivery_place,''),'deliveryDate',coalesce(o.delivery_date::text,''),
 'settings',coalesce((SELECT value FROM public.store_settings WHERE key='receipt_settings'),'{}'::jsonb))
 FROM public.orders o LEFT JOIN public.customers c ON c.id=o.customer_id WHERE o.id=_order_id;
$$;
REVOKE ALL ON FUNCTION public.receipt_snapshot(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.capture_receipt_snapshot() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN NEW.snapshot:=public.receipt_snapshot(NEW.order_id); RETURN NEW; END; $$;
REVOKE ALL ON FUNCTION public.capture_receipt_snapshot() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_receipt_snapshot BEFORE INSERT ON public.sale_receipts FOR EACH ROW EXECUTE FUNCTION public.capture_receipt_snapshot();
UPDATE public.sale_receipts SET snapshot=public.receipt_snapshot(order_id) WHERE snapshot IS NULL AND order_id IS NOT NULL;

-- Preserve balances already saved, rather than replacing them with movement totals.
UPDATE public.products p SET stock_baseline=p.stock-coalesce((SELECT sum(i.quantity) FROM public.purchase_items i JOIN public.purchases b ON b.id=i.purchase_id WHERE i.product_id=p.id AND b.status='Recebido'),0)+coalesce((SELECT sum(i.quantity) FROM public.order_items i JOIN public.orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.status<>'cancelado'),0)
 WHERE p.stock_baseline IS NULL AND EXISTS(SELECT 1 FROM public.purchase_items i JOIN public.purchases b ON b.id=i.purchase_id WHERE i.product_id=p.id AND b.status='Recebido');
UPDATE public.orders o SET stock_deducted=true WHERE NOT o.stock_deducted AND o.status<>'cancelado' AND EXISTS(SELECT 1 FROM public.order_items i JOIN public.products p ON p.id=i.product_id WHERE i.order_id=o.id AND p.stock_baseline IS NOT NULL);

CREATE OR REPLACE FUNCTION public.reconcile_record_stock(_ids uuid[]) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE p record; n integer;
BEGIN
 FOR p IN SELECT id,stock_baseline FROM public.products WHERE id=ANY(_ids) AND stock_baseline IS NOT NULL ORDER BY id FOR UPDATE LOOP
  n:=greatest(0,p.stock_baseline+coalesce((SELECT sum(i.quantity) FROM public.purchase_items i JOIN public.purchases b ON b.id=i.purchase_id WHERE i.product_id=p.id AND b.status='Recebido'),0)-coalesce((SELECT sum(i.quantity) FROM public.order_items i JOIN public.orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.status<>'cancelado'),0));
  UPDATE public.products SET stock=n WHERE id=p.id AND stock IS DISTINCT FROM n;
 END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.reconcile_record_stock(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reconcile_record_stock(uuid[]) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.edit_sale_atomic(_id uuid,_expected timestamptz,_cols jsonb,_items jsonb) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE o public.orders; p record; it record; affected uuid[]; oldq integer; newq integer; received numeric; pending integer; newtotal numeric; cents bigint; base bigint; rest bigint; k integer:=0; n integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada ou sem permissão'; END IF;
 IF o.updated_at IS DISTINCT FROM _expected THEN RAISE EXCEPTION 'A venda mudou. Reabra antes de salvar.'; END IF;
 IF jsonb_array_length(_items)<1 THEN RAISE EXCEPTION 'Adicione pelo menos um item'; END IF;
 FOR it IN SELECT * FROM jsonb_to_recordset(_items) AS x(product_id uuid,quantity integer,unit_price numeric) LOOP
  IF it.product_id IS NULL OR it.quantity IS NULL OR it.quantity<1 OR it.unit_price IS NULL OR it.unit_price<0 THEN RAISE EXCEPTION 'Item inválido'; END IF;
 END LOOP;
 newtotal:=(_cols->>'total')::numeric;
 IF (_cols->>'discount_amount')::numeric<0 OR newtotal<0 OR round(newtotal+(_cols->>'discount_amount')::numeric,2)<> (SELECT round(sum(quantity*unit_price),2) FROM jsonb_to_recordset(_items) AS x(quantity integer,unit_price numeric)) THEN RAISE EXCEPTION 'Desconto ou total inválido'; END IF;
 PERFORM id FROM public.order_payments WHERE order_id=_id ORDER BY id FOR UPDATE;
 IF newtotal<>o.total THEN
  SELECT coalesce(sum(amount) FILTER(WHERE status='Pago'),0),count(*) FILTER(WHERE status<>'Pago') INTO received,pending FROM public.order_payments WHERE order_id=_id;
  IF received>newtotal THEN RAISE EXCEPTION 'O valor já recebido desta venda é maior que o novo valor final.'; END IF;
  IF pending=0 AND EXISTS(SELECT 1 FROM public.order_payments WHERE order_id=_id) AND received<>newtotal THEN RAISE EXCEPTION 'Todas as parcelas desta venda já foram pagas; o total não pode ser alterado.'; END IF;
 END IF;
 SELECT array_agg(DISTINCT product_id) INTO affected FROM (SELECT product_id FROM public.order_items WHERE order_id=_id UNION SELECT product_id FROM jsonb_to_recordset(_items) AS x(product_id uuid)) q;
 PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;
 FOR p IN SELECT id,stock_baseline FROM public.products WHERE id=ANY(affected) ORDER BY id LOOP
  SELECT coalesce(sum(quantity),0) INTO oldq FROM public.order_items WHERE order_id=_id AND product_id=p.id;
  SELECT coalesce(sum(quantity),0) INTO newq FROM jsonb_to_recordset(_items) AS x(product_id uuid,quantity integer) WHERE product_id=p.id;
  IF p.stock_baseline IS NULL THEN
   IF NOT o.stock_deducted THEN oldq:=0; END IF;
   IF o.status='cancelado' THEN newq:=0; END IF;
   IF oldq<>newq THEN
    UPDATE public.products SET stock=greatest(0,stock+oldq-newq) WHERE id=p.id;
    GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para ajustar estoque'; END IF;
   END IF;
  END IF;
 END LOOP;
 UPDATE public.orders SET customer_id=coalesce((_cols->>'customer_id')::uuid,o.customer_id),notes=CASE WHEN _cols?'notes' THEN nullif(_cols->>'notes','') ELSE o.notes END,
 channel=nullif(_cols->>'channel',''),payment_method=nullif(_cols->>'payment_method',''),delivery_method=nullif(_cols->>'delivery_method',''),delivery_place=nullif(_cols->>'delivery_place',''),delivery_date=nullif(_cols->>'delivery_date','')::date,
 discount_amount=(_cols->>'discount_amount')::numeric,total=newtotal,channel_fee=(_cols->>'channel_fee')::numeric,product_cost=(_cols->>'product_cost')::numeric,profit=(_cols->>'profit')::numeric,margin_percent=(_cols->>'margin_percent')::numeric,stock_deducted=(o.status<>'cancelado') WHERE id=_id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para editar venda'; END IF;
 -- Keep item identities and registration dates when the product at that position is unchanged.
 FOR it IN SELECT x.*,ord FROM jsonb_array_elements(_items) WITH ORDINALITY AS a(x,ord) LOOP
  SELECT id INTO p FROM public.order_items WHERE order_id=_id ORDER BY created_at,id OFFSET (it.ord-1) LIMIT 1;
 END LOOP;
 DELETE FROM public.order_items WHERE order_id=_id;
 INSERT INTO public.order_items(order_id,product_id,quantity,unit_price,total) SELECT _id,product_id,quantity,unit_price,round(quantity*unit_price,2) FROM jsonb_to_recordset(_items) AS x(product_id uuid,quantity integer,unit_price numeric);
 IF newtotal<>o.total AND pending>0 THEN
  cents:=round((newtotal-received)*100); base:=cents/pending; rest:=cents-base*pending;
  FOR p IN SELECT id FROM public.order_payments WHERE order_id=_id AND status<>'Pago' ORDER BY number,id LOOP
   UPDATE public.order_payments SET amount=(base+CASE WHEN k=0 THEN rest ELSE 0 END)::numeric/100 WHERE id=p.id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para ajustar parcelas'; END IF; k:=k+1;
  END LOOP;
 END IF;
 PERFORM public.reconcile_record_stock(affected);
END; $$;
REVOKE ALL ON FUNCTION public.edit_sale_atomic(uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.edit_sale_atomic(uuid,timestamptz,jsonb,jsonb) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.edit_purchase_atomic(_id uuid,_expected timestamptz,_row jsonb,_items jsonb) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE b public.purchases; p record; it record; affected uuid[]; amount numeric; avgcost numeric; oldq integer; newq integer; n integer; reservepct numeric;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
 SELECT * INTO b FROM public.purchases WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Compra não encontrada ou sem permissão'; END IF;
 IF b.updated_at IS DISTINCT FROM _expected THEN RAISE EXCEPTION 'A compra mudou. Reabra antes de salvar.'; END IF;
 IF jsonb_array_length(_items)<1 THEN RAISE EXCEPTION 'Adicione pelo menos um item'; END IF;
 IF _row->>'status' NOT IN ('Pedido','Recebido','Cancelado') OR (_row->>'freight')::numeric<0 OR (_row->>'amount_to_pay')::numeric<0 THEN RAISE EXCEPTION 'Compra inválida'; END IF;
 FOR it IN SELECT * FROM jsonb_to_recordset(_items) AS x(description text,quantity integer,amount numeric) LOOP
  IF coalesce(trim(it.description),'')='' OR it.quantity IS NULL OR it.quantity<1 OR it.amount IS NULL OR it.amount<0 THEN RAISE EXCEPTION 'Item inválido'; END IF;
 END LOOP;
 amount:=(SELECT round(sum(amount),2) FROM jsonb_to_recordset(_items) AS x(amount numeric))+(_row->>'freight')::numeric;
 SELECT array_agg(DISTINCT product_id) FILTER(WHERE product_id IS NOT NULL) INTO affected FROM (SELECT product_id FROM public.purchase_items WHERE purchase_id=_id UNION SELECT product_id FROM jsonb_to_recordset(_items) AS x(product_id uuid)) q;
 PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;
 FOR p IN SELECT id,stock_baseline FROM public.products WHERE id=ANY(affected) ORDER BY id LOOP
  SELECT coalesce(sum(quantity),0) INTO oldq FROM public.purchase_items WHERE purchase_id=_id AND product_id=p.id;
  SELECT coalesce(sum(quantity),0) INTO newq FROM jsonb_to_recordset(_items) AS x(product_id uuid,quantity integer) WHERE product_id=p.id;
  IF NOT b.stock_added THEN oldq:=0; END IF;
  IF _row->>'status'<>'Recebido' THEN newq:=0; END IF;
  IF p.stock_baseline IS NULL AND (oldq>0 OR newq>0) THEN
   UPDATE public.products SET stock_baseline=stock-coalesce((SELECT sum(i.quantity) FROM public.purchase_items i JOIN public.purchases q ON q.id=i.purchase_id WHERE i.product_id=p.id AND q.status='Recebido'),0)+coalesce((SELECT sum(i.quantity) FROM public.order_items i JOIN public.orders q ON q.id=i.order_id WHERE i.product_id=p.id AND q.status<>'cancelado'),0) WHERE id=p.id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para ajustar estoque'; END IF;
  END IF;
 END LOOP;
 UPDATE public.purchases SET purchase_date=(_row->>'purchase_date')::date,supplier=nullif(_row->>'supplier',''),description=_row->>'description',status=_row->>'status',payment_method=nullif(_row->>'payment_method',''),freight=(_row->>'freight')::numeric,notes=nullif(_row->>'notes',''),amount=amount,amount_to_pay=(_row->>'amount_to_pay')::numeric,stock_added=(_row->>'status'='Recebido') WHERE id=_id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para editar compra'; END IF;
 DELETE FROM public.purchase_items WHERE purchase_id=_id;
 INSERT INTO public.purchase_items(purchase_id,product_id,description,quantity,amount) SELECT _id,product_id,description,quantity,amount FROM jsonb_to_recordset(_items) AS x(product_id uuid,description text,quantity integer,amount numeric);
 PERFORM public.reconcile_record_stock(affected);
 -- Same weighted received-purchase cost as refreshAverageCost; interest never enters it.
 FOR p IN SELECT id,price FROM public.products WHERE id=ANY(affected) LOOP
  SELECT round(sum(i.amount+CASE WHEN t.total>0 THEN i.amount/t.total*q.freight ELSE 0 END)/nullif(sum(i.quantity),0),2) INTO avgcost
  FROM public.purchase_items i JOIN public.purchases q ON q.id=i.purchase_id JOIN LATERAL(SELECT sum(x.amount) AS total FROM public.purchase_items x WHERE x.purchase_id=q.id) t ON true WHERE i.product_id=p.id AND q.status='Recebido';
  IF avgcost IS NOT NULL THEN
   UPDATE public.products SET cost=avgcost,margin_percent=CASE WHEN p.price>0 THEN round((p.price-avgcost)/p.price*100,2) ELSE 0 END WHERE id=p.id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para ajustar custo médio'; END IF;
  END IF;
 END LOOP;
 SELECT coalesce((value->>'otherPurposesPct')::numeric,10) INTO reservepct FROM public.store_settings WHERE key='cash_plan'; reservepct:=coalesce(reservepct,10);
 FOR p IN SELECT o.*, (SELECT round(sum(i.quantity*r.cost),2) FROM public.order_items i JOIN public.products r ON r.id=i.product_id WHERE i.order_id=o.id) AS newcost FROM public.orders o WHERE o.status<>'cancelado' AND EXISTS(SELECT 1 FROM public.order_items i WHERE i.order_id=o.id AND i.product_id=ANY(affected)) ORDER BY o.id FOR UPDATE LOOP
  avgcost:=round(p.total-coalesce(p.other_costs,0)-coalesce(p.newcost,0)-CASE WHEN p.uses_packaging THEN coalesce(p.packaging_cost,0) ELSE 0 END-round(p.total*reservepct/100,2),2);
  UPDATE public.orders SET product_cost=coalesce(p.newcost,0),profit=avgcost,margin_percent=CASE WHEN p.total>0 THEN round(avgcost/p.total*100,2) ELSE 0 END WHERE id=p.id;
 END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.edit_purchase_atomic(uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.edit_purchase_atomic(uuid,timestamptz,jsonb,jsonb) TO authenticated,service_role;

ALTER POLICY "store settings read" ON public.store_settings TO authenticated USING(public.is_admin(auth.uid()));