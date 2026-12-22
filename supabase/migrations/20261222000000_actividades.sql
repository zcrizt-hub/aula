-- Actividades sin enlace (texto y/o foto), "Revisado" en entregas y fotos de material.
-- Se puede correr más de una vez sin problema.

-- 1. Actividades: el enlace pasa a ser opcional; se suma texto y foto.
alter table public.items alter column url drop not null;
alter table public.items add column if not exists descripcion text;
alter table public.items add column if not exists foto_path text;
alter table public.items drop constraint if exists items_url_check;
alter table public.items drop constraint if exists items_contenido_check;
alter table public.items add constraint items_url_check
  check (url is null or (url ~* '^https?://' and char_length(url) <= 2000));
alter table public.items drop constraint if exists items_descripcion_check;
alter table public.items add constraint items_descripcion_check
  check (descripcion is null or char_length(descripcion) <= 2000);

-- 2. Entregas: el profe puede marcar "Revisado". Si el alumno vuelve a entregar, se quita.
alter table public.entregas add column if not exists revisada_en timestamptz;

create or replace function public.entrega_fecha() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() = new.alumno_id then
    new.entregada_en := now();
    new.revisada_en := null;
  elsif tg_op = 'UPDATE' then
    -- el profe solo cambia revisada_en
    new.entregada_en := old.entregada_en;
    new.tipo := old.tipo; new.url := old.url; new.foto_path := old.foto_path;
  end if;
  return new;
end $$;

create or replace function public.marcar_revisada(p_item uuid, p_alumnos uuid[], p_revisada boolean default true)
returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not exists (select 1 from public.items i join public.clases c on c.id = i.clase_id
                 where i.id = p_item and c.profe_id = auth.uid()) then
    raise exception 'Solo el profe de la clase' using errcode = '42501';
  end if;
  update public.entregas set revisada_en = case when p_revisada then now() else null end
    where item_id = p_item and alumno_id = any(p_alumnos);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.marcar_revisada(uuid, uuid[], boolean) from public, anon;
grant execute on function public.marcar_revisada(uuid, uuid[], boolean) to authenticated;

-- 3. Fotos de material (pizarra, libro): <clase_id>/<item_id>.jpg, 1 MB, solo JPEG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('material', 'material', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists material_foto_insert on storage.objects;
drop policy if exists material_foto_update on storage.objects;
drop policy if exists material_foto_delete on storage.objects;
drop policy if exists material_foto_select on storage.objects;
create policy material_foto_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'material' and public.es_profe_de(((storage.foldername(name))[1])::uuid));
create policy material_foto_update on storage.objects for update to authenticated
  using (bucket_id = 'material' and public.es_profe_de(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'material' and public.es_profe_de(((storage.foldername(name))[1])::uuid));
create policy material_foto_delete on storage.objects for delete to authenticated
  using (bucket_id = 'material' and public.es_profe_de(((storage.foldername(name))[1])::uuid));
create policy material_foto_select on storage.objects for select to authenticated
  using (bucket_id = 'material' and (public.es_profe_de(((storage.foldername(name))[1])::uuid)
                                     or public.es_alumno_de(((storage.foldername(name))[1])::uuid)));
