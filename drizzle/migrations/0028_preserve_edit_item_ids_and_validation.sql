DO $migration$
DECLARE f text; oldblock text; newblock text;
BEGIN
 f:=pg_get_functiondef('public.edit_sale_atomic(uuid,timestamptz,jsonb,jsonb)'::regprocedure);
 oldblock:=$old$ -- Keep item identities and registration dates when the product at that position is unchanged.
 FOR it IN SELECT x.*,ord FROM jsonb_array_elements(_items) WITH ORDINALITY AS a(x,ord) LOOP
  SELECT id INTO p FROM public.order_items WHERE order_id=_id ORDER BY created_at,id OFFSET (it.ord-1) LIMIT 1;
 END LOOP;
 DELETE FROM public.order_items WHERE order_id=_id;
 INSERT INTO public.order_items(order_id,product_id,quantity,unit_price,total) SELECT _id,product_id,quantity,unit_price,round(quantity*unit_price,2) FROM jsonb_to_recordset(_items) AS x(product_id uuid,quantity integer,unit_price numeric);$old$;
 newblock:=$new$ -- Existing lines retain their ids and created_at, including when their variation changes.
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE x.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.order_items i WHERE i.id=x.id AND i.order_id=_id)) THEN RAISE EXCEPTION 'Item não pertence à venda'; END IF;
 IF EXISTS(SELECT id FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE id IS NOT NULL GROUP BY id HAVING count(*)>1) THEN RAISE EXCEPTION 'Item repetido'; END IF;
 DELETE FROM public.order_items i WHERE i.order_id=_id AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE x.id=i.id);
 FOR it IN SELECT * FROM jsonb_to_recordset(_items) AS x(id uuid,product_id uuid,quantity integer,unit_price numeric) LOOP
  IF it.id IS NULL THEN
   INSERT INTO public.order_items(order_id,product_id,quantity,unit_price,total) VALUES(_id,it.product_id,it.quantity,it.unit_price,round(it.quantity*it.unit_price,2));
  ELSE
   UPDATE public.order_items SET product_id=it.product_id,quantity=it.quantity,unit_price=it.unit_price,total=round(it.quantity*it.unit_price,2) WHERE id=it.id AND order_id=_id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para editar item'; END IF;
  END IF;
 END LOOP;$new$;
 IF position(oldblock IN f)=0 THEN RAISE EXCEPTION 'Trecho da venda não encontrado'; END IF;
 f:=replace(f,oldblock,newblock);
 f:=replace(f,' PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;',$check$ IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(product_id uuid) WHERE NOT EXISTS(SELECT 1 FROM public.products p WHERE p.id=x.product_id)) THEN RAISE EXCEPTION 'Produto não encontrado ou sem permissão'; END IF;
 PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;$check$);
 EXECUTE f;
 f:=pg_get_functiondef('public.edit_purchase_atomic(uuid,timestamptz,jsonb,jsonb)'::regprocedure);
 f:=replace(f,'affected uuid[]; amount numeric;','affected uuid[]; realamount numeric;');
 f:=replace(f,' amount:=(SELECT',' realamount:=(SELECT');
 f:=replace(f,'amount=amount,amount_to_pay=','amount=realamount,amount_to_pay=');
 oldblock:=$old$ DELETE FROM public.purchase_items WHERE purchase_id=_id;
 INSERT INTO public.purchase_items(purchase_id,product_id,description,quantity,amount) SELECT _id,product_id,description,quantity,amount FROM jsonb_to_recordset(_items) AS x(product_id uuid,description text,quantity integer,amount numeric);$old$;
 newblock:=$new$ IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE x.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.purchase_items i WHERE i.id=x.id AND i.purchase_id=_id)) THEN RAISE EXCEPTION 'Item não pertence à compra'; END IF;
 IF EXISTS(SELECT id FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE id IS NOT NULL GROUP BY id HAVING count(*)>1) THEN RAISE EXCEPTION 'Item repetido'; END IF;
 DELETE FROM public.purchase_items i WHERE i.purchase_id=_id AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(id uuid) WHERE x.id=i.id);
 FOR it IN SELECT * FROM jsonb_to_recordset(_items) AS x(id uuid,product_id uuid,description text,quantity integer,amount numeric) LOOP
  IF it.id IS NULL THEN
   INSERT INTO public.purchase_items(purchase_id,product_id,description,quantity,amount) VALUES(_id,it.product_id,it.description,it.quantity,it.amount);
  ELSE
   UPDATE public.purchase_items SET product_id=it.product_id,description=it.description,quantity=it.quantity,amount=it.amount WHERE id=it.id AND purchase_id=_id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para editar item'; END IF;
  END IF;
 END LOOP;$new$;
 IF position(oldblock IN f)=0 THEN RAISE EXCEPTION 'Trecho da compra não encontrado'; END IF;
 f:=replace(f,oldblock,newblock);
 f:=replace(f,' PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;',$check$ IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_items) AS x(product_id uuid) WHERE x.product_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.products p WHERE p.id=x.product_id)) THEN RAISE EXCEPTION 'Produto não encontrado ou sem permissão'; END IF;
 PERFORM id FROM public.products WHERE id=ANY(affected) ORDER BY id FOR UPDATE;$check$);
 EXECUTE f;
END;
$migration$;

CREATE OR REPLACE FUNCTION public.reconcile_record_stock(_ids uuid[]) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE p record; target integer; n integer;
BEGIN
 FOR p IN SELECT id,stock,stock_baseline FROM public.products WHERE id=ANY(_ids) AND stock_baseline IS NOT NULL ORDER BY id FOR UPDATE LOOP
  target:=greatest(0,p.stock_baseline+coalesce((SELECT sum(i.quantity) FROM public.purchase_items i JOIN public.purchases b ON b.id=i.purchase_id WHERE i.product_id=p.id AND b.status='Recebido'),0)-coalesce((SELECT sum(i.quantity) FROM public.order_items i JOIN public.orders o ON o.id=i.order_id WHERE i.product_id=p.id AND o.status<>'cancelado'),0));
  IF p.stock<>target THEN
   UPDATE public.products SET stock=target WHERE id=p.id;
   GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Sem permissão para ajustar estoque'; END IF;
  END IF;
 END LOOP;
END; $$;