-- ============================================================================
-- Funções auxiliares de autorização + RPCs transacionais
-- Todas SECURITY DEFINER validam auth.uid() e o papel dentro da função.
-- ============================================================================

create function public.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.org_id = p_org and m.user_id = auth.uid());
$$;

create function public.has_role(p_org uuid, p_roles public.member_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where m.org_id = p_org and m.user_id = auth.uid() and m.role = any (p_roles));
$$;

create function public.my_role(p_org uuid) returns public.member_role
language sql stable security definer set search_path = public as $$
  select m.role from public.members m where m.org_id = p_org and m.user_id = auth.uid();
$$;

-- ---------- organização ----------
create function public.create_organization(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'nao_autenticado' using errcode = '28000'; end if;
  insert into public.organizations (name, created_by) values (btrim(p_name), auth.uid()) returning id into v_org;
  insert into public.members (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  insert into public.units (org_id, code, name) values
    (v_org, 'un', 'Unidade'), (v_org, 'kg', 'Quilo'), (v_org, 'g', 'Grama'),
    (v_org, 'l', 'Litro'), (v_org, 'cx', 'Caixa'), (v_org, 'pct', 'Pacote');
  return v_org;
end $$;

-- convites pendentes para o e-mail do usuário logado viram membership
create function public.accept_pending_invites() returns integer
language plpgsql security definer set search_path = public as $$
declare v_email text; v_n integer := 0; r record;
begin
  if auth.uid() is null then return 0; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  for r in select * from public.invites i where i.email = v_email and i.accepted_at is null and i.expires_at > now() loop
    insert into public.members (org_id, user_id, role) values (r.org_id, auth.uid(), r.role) on conflict do nothing;
    update public.invites set accepted_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------- estoque ----------
create function public.record_movement(p_product uuid, p_type public.movement_type, p_qty numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid; v_signed numeric;
begin
  select org_id into v_org from public.products where id = p_product;
  if v_org is null or not public.is_member(v_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  if p_type <> 'adjustment' and p_qty <= 0 then raise exception 'quantidade_invalida: informe um valor positivo'; end if;
  v_signed := case when p_type in ('entry', 'return') then abs(p_qty)
                   when p_type in ('exit', 'loss') then -abs(p_qty)
                   else p_qty end;
  insert into public.stock_movements (org_id, product_id, type, quantity, reason)
  values (v_org, p_product, p_type, v_signed, p_reason) returning id into v_id;
  return v_id;
end $$;

-- Ajuste por contagem: informa o saldo contado; a função gera a movimentação de diferença
create function public.count_stock(p_product uuid, p_counted numeric, p_reason text default 'Contagem de inventário')
returns numeric language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_stock numeric; v_diff numeric;
begin
  select org_id, stock into v_org, v_stock from public.products where id = p_product for update;
  if v_org is null or not public.is_member(v_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  if p_counted < 0 then raise exception 'quantidade_invalida'; end if;
  v_diff := p_counted - v_stock;
  if v_diff <> 0 then
    insert into public.stock_movements (org_id, product_id, type, quantity, reason)
    values (v_org, p_product, 'adjustment', v_diff, p_reason);
  end if;
  return v_diff;
end $$;

-- ---------- pedidos ----------
-- Cria/edita o pedido (cabeçalho + itens) em uma transação e recalcula os totais NO BANCO.
-- Itens só mudam enquanto o pedido é rascunho. Operador: preço = catálogo e desconto = 0.
create function public.save_order(p_order jsonb, p_items jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid := (p_order ->> 'org_id')::uuid;
  v_id uuid := nullif(p_order ->> 'id', '')::uuid;
  v_role public.member_role := public.my_role((p_order ->> 'org_id')::uuid);
  v_ship numeric := coalesce(nullif(p_order ->> 'shipping', '')::numeric, 0);
  v_status public.order_status;
  v_cust uuid := nullif(p_order ->> 'customer_id', '')::uuid;
  it record; pr record; v_price numeric; v_disc numeric; v_line numeric; v_sub numeric;
begin
  if v_role is null then raise exception 'acesso_negado' using errcode = '42501'; end if;
  if v_ship < 0 then raise exception 'frete_invalido'; end if;
  if v_cust is not null and not exists (select 1 from public.customers c where c.id = v_cust and c.org_id = v_org) then
    raise exception 'cliente_invalido';
  end if;

  if v_id is null then
    insert into public.orders (org_id, customer_id, channel, payment_method, delivery_date, shipping, notes)
    values (v_org, v_cust, nullif(p_order ->> 'channel', ''), nullif(p_order ->> 'payment_method', ''),
            nullif(p_order ->> 'delivery_date', '')::date, v_ship, nullif(p_order ->> 'notes', ''))
    returning id into v_id;
    insert into public.order_events (org_id, order_id, kind, to_status, note) values (v_org, v_id, 'created', 'draft', 'Pedido criado');
  else
    select status into v_status from public.orders where id = v_id and org_id = v_org for update;
    if v_status is null then raise exception 'pedido_nao_encontrado'; end if;
    update public.orders set customer_id = v_cust, channel = nullif(p_order ->> 'channel', ''),
      payment_method = nullif(p_order ->> 'payment_method', ''), delivery_date = nullif(p_order ->> 'delivery_date', '')::date,
      notes = nullif(p_order ->> 'notes', ''),
      shipping = case when v_status = 'draft' then v_ship else shipping end
    where id = v_id and org_id = v_org;
    insert into public.order_events (org_id, order_id, kind, note) values (v_org, v_id, 'edit', 'Pedido editado');
    if v_status <> 'draft' then return v_id; end if;
    delete from public.order_items where order_id = v_id and org_id = v_org;
  end if;

  v_sub := 0;
  for it in select * from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric, unit_price numeric, discount_pct numeric) loop
    select * into pr from public.products p where p.id = it.product_id and p.org_id = v_org;
    if not found then raise exception 'produto_invalido'; end if;
    if it.quantity is null or it.quantity <= 0 then raise exception 'quantidade_invalida: %', pr.name; end if;
    v_price := coalesce(it.unit_price, pr.price);
    v_disc  := coalesce(it.discount_pct, 0);
    if v_role = 'operator' then v_price := pr.price; v_disc := 0; end if;
    v_line := round(it.quantity * v_price * (1 - v_disc / 100), 2);
    insert into public.order_items (org_id, order_id, product_id, product_name, sku, quantity, unit_price, discount_pct, total)
    values (v_org, v_id, pr.id, pr.name, pr.sku, it.quantity, v_price, v_disc, v_line);
    v_sub := v_sub + v_line;
  end loop;

  update public.orders set subtotal = v_sub, total = v_sub + v_ship where id = v_id;
  return v_id;
end $$;

-- Máquina de estados + baixa/estorno de estoque (tudo na mesma transação)
create function public.change_order_status(p_order uuid, p_to public.order_status, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; it record; v_ok boolean; v_from public.order_status;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.is_member(o.org_id) then raise exception 'acesso_negado' using errcode = '42501'; end if;

  v_from := o.status;
  v_ok := (o.status = 'draft'     and p_to in ('confirmed', 'cancelled'))
       or (o.status = 'confirmed' and p_to in ('picking', 'cancelled'))
       or (o.status = 'picking'   and p_to in ('shipped', 'cancelled'))
       or (o.status = 'shipped'   and p_to in ('delivered', 'cancelled'));
  if not v_ok then raise exception 'transicao_invalida: % → %', o.status, p_to; end if;

  if p_to = 'confirmed' then
    if not exists (select 1 from public.order_items where order_id = o.id) then raise exception 'pedido_sem_itens'; end if;
    for it in select product_id, sum(quantity) as qty from public.order_items where order_id = o.id group by product_id order by product_id loop
      insert into public.stock_movements (org_id, product_id, type, quantity, reason, order_id)
      values (o.org_id, it.product_id, 'exit', -it.qty, 'Pedido #' || o.number, o.id);
    end loop;
    o.stock_reserved := true; o.confirmed_at := now();
  elsif p_to = 'cancelled' and o.stock_reserved then
    for it in select product_id, sum(quantity) as qty from public.order_items where order_id = o.id group by product_id order by product_id loop
      insert into public.stock_movements (org_id, product_id, type, quantity, reason, order_id)
      values (o.org_id, it.product_id, 'return', it.qty, 'Estorno do pedido #' || o.number || ' (cancelado)', o.id);
    end loop;
    o.stock_reserved := false;
  end if;

  update public.orders set status = p_to, stock_reserved = o.stock_reserved, confirmed_at = o.confirmed_at where id = o.id
  returning * into o;
  insert into public.order_events (org_id, order_id, kind, from_status, to_status, note)
  values (o.org_id, o.id, 'status', v_from, p_to, p_note);
  return o;
end $$;

-- ---------- relatórios / dashboard (agregações no banco) ----------
create function public.dashboard_data(p_org uuid, p_days integer default 7, p_tz text default 'America/Sao_Paulo')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := (now() at time zone p_tz)::date;
  v_from date; v_pfrom date; v_res jsonb;
  c_active public.order_status[] := array['confirmed', 'picking', 'shipped', 'delivered']::public.order_status[];
begin
  if not public.is_member(p_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  p_days := least(greatest(p_days, 1), 365);
  v_from := v_today - (p_days - 1);
  v_pfrom := v_from - p_days;

  select jsonb_build_object(
    'orders_today', (select count(*) from public.orders where org_id = p_org and status <> 'cancelled' and (created_at at time zone p_tz)::date = v_today),
    'revenue', (select coalesce(sum(total), 0) from public.orders where org_id = p_org and status = any (c_active) and (confirmed_at at time zone p_tz)::date between v_from and v_today),
    'revenue_prev', (select coalesce(sum(total), 0) from public.orders where org_id = p_org and status = any (c_active) and (confirmed_at at time zone p_tz)::date between v_pfrom and v_from - 1),
    'orders_count', (select count(*) from public.orders where org_id = p_org and status = any (c_active) and (confirmed_at at time zone p_tz)::date between v_from and v_today),
    'orders_prev', (select count(*) from public.orders where org_id = p_org and status = any (c_active) and (confirmed_at at time zone p_tz)::date between v_pfrom and v_from - 1),
    'pending', (select count(*) from public.orders where org_id = p_org and status in ('draft', 'confirmed', 'picking')),
    'low_stock', (select count(*) from public.products where org_id = p_org and active and min_stock > 0 and stock < min_stock),
    'stock_value', (select coalesce(sum(stock * cost), 0) from public.products where org_id = p_org and active and stock > 0),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.r, 0)) order by d), '[]'::jsonb)
      from generate_series(v_from, v_today, interval '1 day') d
      left join (
        select (confirmed_at at time zone p_tz)::date as day, count(*) as n, sum(total) as r
        from public.orders where org_id = p_org and status = any (c_active) and (confirmed_at at time zone p_tz)::date between v_from and v_today
        group by 1) x on x.day = d::date),
    'top_products', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select i.product_name as name, sum(i.quantity) as quantity, sum(i.total) as revenue
        from public.order_items i join public.orders o on o.id = i.order_id
        where o.org_id = p_org and o.status = any (c_active) and (o.confirmed_at at time zone p_tz)::date between v_from and v_today
        group by i.product_name order by sum(i.total) desc limit 5) t),
    'by_status', (
      select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (
        select status, count(*) as n from public.orders where org_id = p_org and (created_at at time zone p_tz)::date between v_from and v_today group by status) s),
    'low_stock_items', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select id, name, sku, stock, min_stock, unit from public.products
        where org_id = p_org and active and min_stock > 0 and stock < min_stock order by (stock / min_stock) limit 10) t),
    'late_orders', (
      select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select o.id, o.number, o.delivery_date, o.status, c.name as customer_name
        from public.orders o left join public.customers c on c.id = o.customer_id
        where o.org_id = p_org and o.status in ('confirmed', 'picking', 'shipped') and o.delivery_date < v_today
        order by o.delivery_date limit 10) t)
  ) into v_res;
  return v_res;
end $$;

create function public.report_sales(p_org uuid, p_from date, p_to date, p_group text default 'day', p_tz text default 'America/Sao_Paulo')
returns table (key text, label text, orders bigint, quantity numeric, revenue numeric)
language plpgsql stable security definer set search_path = public as $$
declare c_active public.order_status[] := array['confirmed', 'picking', 'shipped', 'delivered']::public.order_status[];
begin
  if not public.is_member(p_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  if p_group = 'day' then
    return query select to_char((o.confirmed_at at time zone p_tz)::date, 'YYYY-MM-DD'), to_char((o.confirmed_at at time zone p_tz)::date, 'DD/MM/YYYY'),
      count(*)::bigint, coalesce((select sum(i.quantity) from public.order_items i where i.order_id = any (array_agg(o.id))), 0), sum(o.total)
      from public.orders o where o.org_id = p_org and o.status = any (c_active) and (o.confirmed_at at time zone p_tz)::date between p_from and p_to
      group by (o.confirmed_at at time zone p_tz)::date order by 1;
  elsif p_group = 'product' then
    return query select i.product_id::text, i.product_name, count(distinct o.id)::bigint, sum(i.quantity), sum(i.total)
      from public.order_items i join public.orders o on o.id = i.order_id
      where o.org_id = p_org and o.status = any (c_active) and (o.confirmed_at at time zone p_tz)::date between p_from and p_to
      group by i.product_id, i.product_name order by sum(i.total) desc;
  elsif p_group = 'customer' then
    return query select coalesce(o.customer_id::text, '-'), coalesce(c.name, 'Sem cliente'), count(*)::bigint,
      coalesce((select sum(i.quantity) from public.order_items i where i.order_id = any (array_agg(o.id))), 0), sum(o.total)
      from public.orders o left join public.customers c on c.id = o.customer_id
      where o.org_id = p_org and o.status = any (c_active) and (o.confirmed_at at time zone p_tz)::date between p_from and p_to
      group by o.customer_id, c.name order by sum(o.total) desc;
  else
    raise exception 'agrupamento_invalido';
  end if;
end $$;

create function public.customer_stats(p_org uuid)
returns table (customer_id uuid, orders bigint, total_spent numeric, last_order timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  return query select o.customer_id, count(*)::bigint, coalesce(sum(o.total), 0), max(o.created_at)
    from public.orders o where o.org_id = p_org and o.customer_id is not null and o.status in ('confirmed', 'picking', 'shipped', 'delivered')
    group by o.customer_id;
end $$;

create function public.products_without_turnover(p_org uuid, p_days integer default 60)
returns table (id uuid, name text, sku text, stock numeric, unit text, last_exit timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_org) then raise exception 'acesso_negado' using errcode = '42501'; end if;
  return query select p.id, p.name, p.sku, p.stock, p.unit, (select max(m.created_at) from public.stock_movements m where m.product_id = p.id and m.type = 'exit')
    from public.products p
    where p.org_id = p_org and p.active and p.stock > 0
      and not exists (select 1 from public.stock_movements m where m.product_id = p.id and m.type = 'exit' and m.created_at > now() - make_interval(days => p_days))
    order by p.stock * p.cost desc limit 100;
end $$;

-- Privilégios: apenas usuários autenticados executam as RPCs
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('is_member', 'has_role', 'my_role', 'create_organization', 'accept_pending_invites',
             'record_movement', 'count_stock', 'save_order', 'change_order_status', 'dashboard_data', 'report_sales', 'customer_stats', 'products_without_turnover')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
