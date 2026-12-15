-- ============================================================================
-- Row Level Security — menor privilégio, sempre filtrando por org_id via members
-- Papéis: owner > admin > operator
--   operator: lê tudo da org, cria/edita clientes, cria pedidos e movimenta estoque.
--             NÃO altera produtos/preços, NÃO exclui nada.
--   admin:    tudo do operador + produtos, categorias, unidades, convites, exclusões.
--   owner:    tudo + gerencia donos e a organização.
-- Escritas em pedidos/itens/eventos ocorrem apenas pelas RPCs (security definer).
-- ============================================================================

alter table public.organizations   enable row level security;
alter table public.profiles        enable row level security;
alter table public.members         enable row level security;
alter table public.invites         enable row level security;
alter table public.categories      enable row level security;
alter table public.units           enable row level security;
alter table public.products        enable row level security;
alter table public.stock_movements enable row level security;
alter table public.customers       enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.order_events    enable row level security;
alter table public.order_counters  enable row level security; -- sem policies: ninguém acessa direto

-- organizations
create policy org_select on public.organizations for select to authenticated using (public.is_member(id));
create policy org_update on public.organizations for update to authenticated
  using (public.has_role(id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(id, array['owner', 'admin']::public.member_role[]));
create policy org_delete on public.organizations for delete to authenticated using (public.has_role(id, array['owner']::public.member_role[]));

-- profiles: o próprio e quem divide organização
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from public.members a join public.members b on a.org_id = b.org_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- members (inserção só pelas RPCs create_organization / accept_pending_invites)
create policy members_select on public.members for select to authenticated using (public.is_member(org_id));
create policy members_update on public.members for update to authenticated
  using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]) and (role <> 'owner' or public.has_role(org_id, array['owner']::public.member_role[])))
  with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]) and (role <> 'owner' or public.has_role(org_id, array['owner']::public.member_role[])));
create policy members_delete on public.members for delete to authenticated using (
  user_id = auth.uid()
  or (public.has_role(org_id, array['owner', 'admin']::public.member_role[]) and (role <> 'owner' or public.has_role(org_id, array['owner']::public.member_role[]))));

-- invites
create policy invites_select on public.invites for select to authenticated using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));
create policy invites_insert on public.invites for insert to authenticated
  with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]) and invited_by = auth.uid());
create policy invites_delete on public.invites for delete to authenticated using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));

-- catálogo auxiliar
create policy categories_select on public.categories for select to authenticated using (public.is_member(org_id));
create policy categories_write  on public.categories for all to authenticated
  using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));
create policy units_select on public.units for select to authenticated using (public.is_member(org_id));
create policy units_write  on public.units for all to authenticated
  using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));

-- produtos: leitura para todos; escrita (incl. preço) só admin/owner
create policy products_select on public.products for select to authenticated using (public.is_member(org_id));
create policy products_insert on public.products for insert to authenticated with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));
create policy products_update on public.products for update to authenticated
  using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));
create policy products_delete on public.products for delete to authenticated using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));

-- movimentações: leitura e inserção por membros (trigger força user_id e saldo); sem update/delete
create policy movements_select on public.stock_movements for select to authenticated using (public.is_member(org_id));
create policy movements_insert on public.stock_movements for insert to authenticated with check (public.is_member(org_id) and order_id is null);

-- clientes
create policy customers_select on public.customers for select to authenticated using (public.is_member(org_id));
create policy customers_insert on public.customers for insert to authenticated with check (public.is_member(org_id));
create policy customers_update on public.customers for update to authenticated using (public.is_member(org_id)) with check (public.is_member(org_id));
create policy customers_delete on public.customers for delete to authenticated using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]));

-- pedidos: leitura por membros; exclusão (apenas rascunho/cancelado) por admin/owner; escrita via RPC
create policy orders_select on public.orders for select to authenticated using (public.is_member(org_id));
create policy orders_delete on public.orders for delete to authenticated
  using (public.has_role(org_id, array['owner', 'admin']::public.member_role[]) and status in ('draft', 'cancelled') and not stock_reserved);
create policy order_items_select  on public.order_items  for select to authenticated using (public.is_member(org_id));
create policy order_events_select on public.order_events for select to authenticated using (public.is_member(org_id));

-- privilégios de tabela: nada para anon; authenticated só o que as policies permitem
-- Concessão explícita (não depende da opção "Grant API access to new tables automatically" do painel).
-- A segurança real vem das policies RLS acima; aqui só liberamos o acesso à API para usuários logados.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.orders, public.order_items, public.order_events from authenticated;
grant delete on public.orders to authenticated;
revoke insert, update, delete, truncate on public.order_counters from authenticated;
revoke all on public.order_counters from authenticated;
revoke update, delete on public.stock_movements from authenticated;
