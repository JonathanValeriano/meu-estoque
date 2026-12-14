-- ============================================================================
-- Seed de DESENVOLVIMENTO LOCAL (supabase db reset). Dados 100% fictícios.
-- NÃO execute em produção: cria um usuário de demonstração com senha conhecida.
--   login: demo@example.com   senha: demo1234
-- ============================================================================

do $seed$
declare
  v_user uuid := '11111111-1111-4111-8111-111111111111';
  v_org  uuid;
  c_cafe uuid; c_acucar uuid; c_azeite uuid; c_arroz uuid; c_feijao uuid; c_cat_merc uuid; c_cat_beb uuid;
  p record; v_cust uuid[]; v_ord uuid; i int; v_prods uuid[];
begin
  -- usuário de demonstração (GoTrue)
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@example.com',
          extensions.crypt('demo1234', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Usuário Demo"}', now(), now())
  on conflict (id) do nothing;
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_user, v_user::text, 'email', jsonb_build_object('sub', v_user::text, 'email', 'demo@example.com'), now(), now(), now())
  on conflict do nothing;

  -- as RPCs usam auth.uid(): simula o usuário dentro da transação do seed
  perform set_config('request.jwt.claim.sub', v_user::text, true);

  v_org := public.create_organization('Mercearia Exemplo');
  update public.organizations set default_min_stock = 5 where id = v_org;

  insert into public.categories (org_id, name) values (v_org, 'Mercearia') returning id into c_cat_merc;
  insert into public.categories (org_id, name) values (v_org, 'Bebidas') returning id into c_cat_beb;

  -- produtos (saldo entra por movimentação, como no app)
  insert into public.products (org_id, name, sku, barcode, category_id, unit, cost, price, min_stock, location) values
    (v_org, 'Café torrado 500g',     'CAF-500', '7890000000017', c_cat_merc, 'un', 18.90, 29.90, 8,  'Corredor 1'),
    (v_org, 'Açúcar refinado 1kg',   'ACU-001', '7890000000024', c_cat_merc, 'un',  3.20,  5.90, 20, 'Corredor 1'),
    (v_org, 'Azeite extravirgem 500ml','AZE-500','7890000000031', c_cat_merc, 'un', 22.00, 39.90, 10, 'Corredor 2'),
    (v_org, 'Arroz agulhinha 5kg',   'ARR-005', '7890000000048', c_cat_merc, 'un', 21.00, 32.50, 12, 'Corredor 2'),
    (v_org, 'Feijão carioca 1kg',    'FEI-001', '7890000000055', c_cat_merc, 'un',  5.40,  9.80, 15, 'Corredor 2'),
    (v_org, 'Macarrão espaguete 500g','MAC-500','7890000000062', c_cat_merc, 'un',  2.80,  5.20, 20, 'Corredor 3'),
    (v_org, 'Farinha de trigo 1kg',  'FAR-001', '7890000000079', c_cat_merc, 'un',  3.50,  6.40, 10, 'Corredor 3'),
    (v_org, 'Suco de uva integral 1l','SUC-001','7890000000086', c_cat_beb,  'un',  7.90, 14.90, 6,  'Geladeira'),
    (v_org, 'Água mineral 1,5l',     'AGU-015', '7890000000093', c_cat_beb,  'un',  1.20,  3.00, 30, 'Corredor 4'),
    (v_org, 'Refrigerante cola 2l',  'REF-002', '7890000000109', c_cat_beb,  'un',  5.50,  9.90, 12, 'Corredor 4'),
    (v_org, 'Sal refinado 1kg',      'SAL-001', '7890000000116', c_cat_merc, 'un',  1.60,  3.50, 10, 'Corredor 3'),
    (v_org, 'Biscoito cream cracker','BIS-001', '7890000000123', c_cat_merc, 'un',  3.10,  5.90, 10, 'Corredor 3');

  for p in select id from public.products where org_id = v_org loop
    perform public.record_movement(p.id, 'entry', 40 + (random() * 60)::int, 'Saldo inicial');
  end loop;
  -- dois itens abaixo do mínimo, para o alerta aparecer
  perform public.count_stock((select id from public.products where sku = 'CAF-500' and org_id = v_org), 3, 'Contagem de inventário');
  perform public.count_stock((select id from public.products where sku = 'AZE-500' and org_id = v_org), 4, 'Contagem de inventário');

  insert into public.customers (org_id, name, phone, email, address) values
    (v_org, 'Cliente Exemplo 01', '(11) 99999-0001', 'cliente01@example.com', 'Rua Exemplo, 100 - Bairro Teste'),
    (v_org, 'Cliente Exemplo 02', '(11) 99999-0002', 'cliente02@example.com', 'Av. Modelo, 200 - Bairro Teste'),
    (v_org, 'Cliente Exemplo 03', '(11) 99999-0003', null, null),
    (v_org, 'Restaurante Exemplo', '(11) 99999-0004', 'compras@example.com', 'Travessa Fictícia, 5'),
    (v_org, 'Empório Exemplo', null, 'contato@example.com', null);
  select array_agg(id order by name) into v_cust from public.customers where org_id = v_org;
  select array_agg(id order by sku) into v_prods from public.products where org_id = v_org and sku in ('ACU-001','ARR-005','FEI-001','MAC-500','FAR-001','SUC-001','AGU-015','REF-002');

  -- pedidos em vários status e datas
  for i in 1..16 loop
    v_ord := public.save_order(
      jsonb_build_object('org_id', v_org, 'customer_id', v_cust[1 + (i % 5)], 'channel', (array['Balcão','WhatsApp','Site','Telefone'])[1 + (i % 4)],
        'payment_method', (array['Pix','Dinheiro','Cartão de crédito'])[1 + (i % 3)], 'shipping', (i % 3) * 5,
        'delivery_date', (current_date + (i % 6) - 3)::text),
      jsonb_build_array(
        jsonb_build_object('product_id', v_prods[1 + (i % 8)], 'quantity', 1 + (i % 4), 'unit_price', (select price from public.products where id = v_prods[1 + (i % 8)]), 'discount_pct', (i % 3) * 5),
        jsonb_build_object('product_id', v_prods[1 + ((i + 3) % 8)], 'quantity', 2, 'unit_price', (select price from public.products where id = v_prods[1 + ((i + 3) % 8)]), 'discount_pct', 0)));
    if i > 2 then perform public.change_order_status(v_ord, 'confirmed'); end if;
    if i > 5 then perform public.change_order_status(v_ord, 'picking'); end if;
    if i > 8 then perform public.change_order_status(v_ord, 'shipped'); end if;
    if i > 11 and i <> 14 then perform public.change_order_status(v_ord, 'delivered'); end if;
    if i = 14 then perform public.change_order_status(v_ord, 'cancelled', 'Cliente desistiu'); end if;
    -- espalha as datas nos últimos 30 dias para o dashboard ficar com histórico
    update public.orders set created_at = now() - make_interval(days => 16 - i, hours => i),
           confirmed_at = case when confirmed_at is null then null else now() - make_interval(days => (16 - i) * 2 % 30, hours => i) end
     where id = v_ord;
  end loop;
end
$seed$;
