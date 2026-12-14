-- ============================================================================
-- Estoq — schema base (tabelas, índices, constraints, triggers)
-- Multi-tenant: toda tabela de negócio tem org_id. FKs compostas (id, org_id)
-- impedem referências entre organizações diferentes.
-- ============================================================================

create type public.member_role   as enum ('owner', 'admin', 'operator');
create type public.order_status  as enum ('draft', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled');
create type public.movement_type as enum ('entry', 'exit', 'adjustment', 'return', 'loss');

-- ---------- organizações e pessoas ----------
create table public.organizations (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (char_length(btrim(name)) between 2 and 80),
  currency             text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  allow_negative_stock boolean not null default false,
  default_min_stock    numeric(14,3) not null default 0 check (default_min_stock >= 0),
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text check (char_length(full_name) <= 120),
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.members (
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.member_role not null default 'operator',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index members_user_idx on public.members (user_id);

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  email       text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.member_role not null default 'operator' check (role <> 'owner'),
  invited_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);
create unique index invites_open_unique on public.invites (org_id, email) where accepted_at is null;
create index invites_email_idx on public.invites (email) where accepted_at is null;

-- ---------- catálogo ----------
create table public.categories (
  id     uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name   text not null check (char_length(btrim(name)) between 1 and 60),
  unique (id, org_id),
  unique (org_id, name)
);

create table public.units (
  id     uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  code   text not null check (char_length(btrim(code)) between 1 and 10),
  name   text not null check (char_length(btrim(name)) between 1 and 40),
  unique (org_id, code)
);

create table public.products (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 160),
  sku           text check (sku is null or char_length(sku) <= 60),
  barcode       text check (barcode is null or char_length(barcode) <= 64),
  category_id   uuid,
  unit          text not null default 'un' check (char_length(unit) between 1 and 10),
  cost          numeric(14,2) not null default 0 check (cost >= 0),
  price         numeric(14,2) not null default 0 check (price >= 0),
  stock         numeric(14,3) not null default 0,  -- derivado das movimentações (ver triggers)
  min_stock     numeric(14,3) not null default 0 check (min_stock >= 0),
  location      text check (location is null or char_length(location) <= 80),
  photo_path    text,
  active        boolean not null default true,
  parent_id     uuid,                               -- variação simples (opcional)
  variant_label text check (variant_label is null or char_length(variant_label) <= 60),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, org_id),
  foreign key (category_id, org_id) references public.categories (id, org_id) on delete set null (category_id),
  foreign key (parent_id, org_id)   references public.products (id, org_id)   on delete set null (parent_id)
);
create unique index products_org_sku_uq on public.products (org_id, lower(sku)) where sku is not null and sku <> '';
create index products_org_barcode_idx on public.products (org_id, barcode) where barcode is not null;
create index products_org_name_idx    on public.products (org_id, lower(name));
create index products_org_active_idx  on public.products (org_id, active);

create table public.stock_movements (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  product_id    uuid not null,
  type          public.movement_type not null,
  quantity      numeric(14,3) not null check (quantity <> 0),  -- com sinal: + entra, − sai
  balance_after numeric(14,3),
  reason        text not null check (char_length(btrim(reason)) >= 3 and char_length(reason) <= 200),
  user_id       uuid references auth.users(id) on delete set null default auth.uid(),
  order_id      uuid,
  created_at    timestamptz not null default now(),
  foreign key (product_id, org_id) references public.products (id, org_id) on delete restrict,
  check (
    (type in ('entry', 'return') and quantity > 0) or
    (type in ('exit', 'loss')    and quantity < 0) or
    type = 'adjustment'
  )
);
create index movements_org_product_idx on public.stock_movements (org_id, product_id, created_at desc);
create index movements_org_created_idx on public.stock_movements (org_id, created_at desc);
create index movements_order_idx       on public.stock_movements (order_id) where order_id is not null;

-- ---------- clientes e pedidos ----------
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  phone      text check (phone is null or char_length(phone) <= 30),
  email      text check (email is null or char_length(email) <= 160),
  address    text check (address is null or char_length(address) <= 300),
  notes      text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  unique (id, org_id)
);
create index customers_org_name_idx on public.customers (org_id, lower(name));

create table public.order_counters (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  last   bigint not null default 0
);

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  number         bigint not null,
  customer_id    uuid,
  status         public.order_status not null default 'draft',
  channel        text check (channel is null or char_length(channel) <= 40),
  payment_method text check (payment_method is null or char_length(payment_method) <= 40),
  delivery_date  date,
  shipping       numeric(14,2) not null default 0 check (shipping >= 0),
  notes          text check (notes is null or char_length(notes) <= 1000),
  subtotal       numeric(14,2) not null default 0,
  total          numeric(14,2) not null default 0,
  stock_reserved boolean not null default false,
  created_by     uuid references auth.users(id) on delete set null default auth.uid(),
  confirmed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, number),
  foreign key (customer_id, org_id) references public.customers (id, org_id) on delete set null (customer_id)
);
create index orders_org_status_idx   on public.orders (org_id, status);
create index orders_org_created_idx  on public.orders (org_id, created_at desc);
create index orders_org_delivery_idx on public.orders (org_id, delivery_date) where status in ('confirmed', 'picking', 'shipped');
create index orders_customer_idx     on public.orders (customer_id) where customer_id is not null;

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  order_id     uuid not null,
  product_id   uuid not null,
  product_name text not null,
  sku          text,
  quantity     numeric(14,3) not null check (quantity > 0),
  unit_price   numeric(14,2) not null check (unit_price >= 0),
  discount_pct numeric(5,2)  not null default 0 check (discount_pct between 0 and 100),
  total        numeric(14,2) not null check (total >= 0),
  foreign key (order_id, org_id)   references public.orders (id, org_id)   on delete cascade,
  foreign key (product_id, org_id) references public.products (id, org_id) on delete restrict
);
create index order_items_order_idx   on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  order_id    uuid not null,
  kind        text not null check (kind in ('created', 'status', 'edit')),
  from_status public.order_status,
  to_status   public.order_status,
  note        text check (note is null or char_length(note) <= 500),
  user_id     uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  foreign key (order_id, org_id) references public.orders (id, org_id) on delete cascade
);
create index order_events_order_idx on public.order_events (order_id, created_at);

-- ============================================================================
-- Triggers
-- ============================================================================

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger orders_touch   before update on public.orders   for each row execute function public.touch_updated_at();

-- perfil automático ao criar usuário no Auth
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- número sequencial por organização
create function public.assign_order_number() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.order_counters (org_id, last) values (new.org_id, 1)
  on conflict (org_id) do update set last = public.order_counters.last + 1
  returning last into new.number;
  return new;
end $$;
create trigger orders_number before insert on public.orders for each row execute function public.assign_order_number();

-- ---- saldo de estoque: SOMENTE via movimentações ----
create function public.guard_product_stock() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.stock_write', true), '') <> '1' then
    if tg_op = 'INSERT' and new.stock <> 0 then
      raise exception 'saldo_inicial_via_movimentacao: crie o produto e registre uma entrada';
    elsif tg_op = 'UPDATE' and new.stock is distinct from old.stock then
      raise exception 'saldo_somente_por_movimentacao: o saldo só muda por meio de movimentações';
    end if;
  end if;
  return new;
end $$;
create trigger products_guard_stock before insert or update on public.products for each row execute function public.guard_product_stock();

create function public.apply_stock_movement() returns trigger language plpgsql security definer set search_path = public as $$
declare v_stock numeric; v_name text; v_allow boolean;
begin
  select p.stock, p.name into v_stock, v_name
    from public.products p where p.id = new.product_id and p.org_id = new.org_id for update;
  select o.allow_negative_stock into v_allow from public.organizations o where o.id = new.org_id;

  if new.quantity < 0 and v_stock + new.quantity < 0 and not coalesce(v_allow, false) then
    raise exception 'estoque_insuficiente: % (saldo %, necessário %)', v_name, v_stock, -new.quantity;
  end if;

  if auth.uid() is not null then new.user_id := auth.uid(); end if;  -- impede forjar autoria
  new.balance_after := v_stock + new.quantity;

  perform set_config('app.stock_write', '1', true);
  update public.products set stock = new.balance_after where id = new.product_id and org_id = new.org_id;
  perform set_config('app.stock_write', '', true);
  return new;
end $$;
create trigger movements_apply before insert on public.stock_movements for each row execute function public.apply_stock_movement();

-- movimentações são um livro-razão imutável
create function public.movements_immutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if; -- cascata da exclusão da organização
  raise exception 'movimentacoes_imutaveis: lance uma movimentação de ajuste para corrigir';
end $$;
create trigger movements_no_update before update or delete on public.stock_movements for each row execute function public.movements_immutable();

-- nunca deixar a organização sem dono
create function public.guard_last_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return coalesce(new, old); end if; -- cascata
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') then
    if not exists (select 1 from public.members m where m.org_id = old.org_id and m.role = 'owner' and m.user_id <> old.user_id) then
      raise exception 'ultimo_dono: a organização precisa de ao menos um dono';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger members_guard_owner before update or delete on public.members for each row execute function public.guard_last_owner();
