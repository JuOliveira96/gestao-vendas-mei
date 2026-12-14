-- =====================================================================
-- Imagem dos produtos: coluna com o endereço da foto e pasta de arquivos no Storage
-- Rode no SQL Editor do projeto Supabase do sistema (uma vez só; pode repetir sem problema).
-- =====================================================================

-- Endereço da imagem (arquivo enviado pelo sistema ou link externo)
alter table public.produtos add column if not exists imagem text;

-- Pasta "produtos" no Storage: leitura pública (a foto aparece pelo link), até 5 MB, só imagens
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada usuário envia, troca e apaga só os arquivos da própria subpasta (<id do usuário>/arquivo.jpg)
drop policy if exists "produtos_imagem_envia" on storage.objects;
create policy "produtos_imagem_envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "produtos_imagem_altera" on storage.objects;
create policy "produtos_imagem_altera" on storage.objects for update to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "produtos_imagem_apaga" on storage.objects;
create policy "produtos_imagem_apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Apagar e trocar arquivo pela API também exige leitura do próprio arquivo
drop policy if exists "produtos_imagem_le" on storage.objects;
create policy "produtos_imagem_le" on storage.objects for select to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);
