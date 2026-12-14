-- ============================================================================
-- Storage (fotos de produtos) e Realtime
-- ============================================================================

-- Bucket público para leitura (nomes de arquivo são UUIDs não adivinháveis); escrita restrita por organização.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- caminho do arquivo: <org_id>/<arquivo>
create policy "fotos: admin envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));
create policy "fotos: admin altera" on storage.objects for update to authenticated
  using (bucket_id = 'product-photos' and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));
create policy "fotos: admin remove" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and public.has_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));

-- Realtime respeita RLS: cada usuário só recebe eventos das suas organizações.
alter publication supabase_realtime add table public.orders, public.order_items, public.products, public.stock_movements, public.customers;
