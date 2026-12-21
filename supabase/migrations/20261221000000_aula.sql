-- Aula: esquema, seguridad (RLS) y funciones.
-- Profes: usuarios con correo y contraseña. Alumnos: usuarios anónimos de Supabase
-- (sin correo), que entran a una clase con código + nombre y esperan a ser aceptados.

create extension if not exists unaccent with schema extensions;

-- ---------- Tablas ----------

create table public.clases (
  id uuid primary key default gen_random_uuid(),
  profe_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  color text not null default 'teal' check (color in ('teal','azul','morado','verde','fucsia','pizarra')),
  codigo text not null unique,
  creada_en timestamptz not null default now()
);
create index on public.clases (profe_id);

create table public.miembros (
  clase_id uuid not null references public.clases(id) on delete cascade,
  alumno_id uuid not null references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  estado text not null default 'pendiente' check (estado in ('pendiente','aceptado','rechazado')),
  creado_en timestamptz not null default now(),
  primary key (clase_id, alumno_id)
);
create index on public.miembros (alumno_id);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null references public.clases(id) on delete cascade,
  tipo text not null check (tipo in ('material','tarea')),
  titulo text not null check (char_length(titulo) between 1 and 120),
  url text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  fuente text,                      -- YouTube, Drive, Página...
  vence date,                       -- solo tareas
  problema text check (problema in ('drive_privado','no_abre')),
  revisado_en timestamptz,
  creado_en timestamptz not null default now()
);
create index on public.items (clase_id, creado_en desc);

create table public.entregas (
  item_id uuid not null references public.items(id) on delete cascade,
  alumno_id uuid not null references auth.users(id) on delete cascade,
  clase_id uuid not null references public.clases(id) on delete cascade,
  tipo text not null check (tipo in ('foto','enlace')),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 2000)),
  foto_path text,
  entregada_en timestamptz not null default now(),
  primary key (item_id, alumno_id),
  check ((tipo = 'foto' and foto_path is not null) or (tipo = 'enlace' and url is not null))
);
create index on public.entregas (clase_id);

create table public.comentarios (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  clase_id uuid not null references public.clases(id) on delete cascade,
  autor_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autor_nombre text not null default '',
  es_profe boolean not null default false,
  texto text not null check (char_length(texto) between 1 and 500),
  creado_en timestamptz not null default now()
);
create index on public.comentarios (item_id, creado_en);

-- ---------- Ayudantes (security definer para evitar recursión de RLS) ----------

create or replace function public.es_profe_de(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clases where id = c and profe_id = auth.uid());
$$;

create or replace function public.es_alumno_de(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros
                 where clase_id = c and alumno_id = auth.uid() and estado = 'aceptado');
$$;

create or replace function public.es_profe() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false and auth.uid() is not null;
$$;

-- ---------- RLS ----------

alter table public.clases enable row level security;
alter table public.miembros enable row level security;
alter table public.items enable row level security;
alter table public.entregas enable row level security;
alter table public.comentarios enable row level security;

-- clases: el profe ve y edita las suyas; el alumno ve las clases donde pidió entrar.
create policy clases_profe_select on public.clases for select to authenticated
  using (profe_id = auth.uid());
create policy clases_alumno_select on public.clases for select to authenticated
  using (exists (select 1 from public.miembros m where m.clase_id = clases.id and m.alumno_id = auth.uid()
                 and m.estado <> 'rechazado'));
create policy clases_profe_update on public.clases for update to authenticated
  using (profe_id = auth.uid()) with check (profe_id = auth.uid());
create policy clases_profe_delete on public.clases for delete to authenticated
  using (profe_id = auth.uid());
-- (se crean con la función crear_clase)

-- miembros: el profe ve y cambia el estado; el alumno ve su propia fila.
create policy miembros_select on public.miembros for select to authenticated
  using (alumno_id = auth.uid() or public.es_profe_de(clase_id));
create policy miembros_profe_update on public.miembros for update to authenticated
  using (public.es_profe_de(clase_id)) with check (public.es_profe_de(clase_id));
create policy miembros_profe_delete on public.miembros for delete to authenticated
  using (public.es_profe_de(clase_id));
-- (los alumnos piden entrar con la función pedir_entrar)

-- items: el profe hace todo; el alumno aceptado solo lee.
create policy items_select on public.items for select to authenticated
  using (public.es_profe_de(clase_id) or public.es_alumno_de(clase_id));
create policy items_insert on public.items for insert to authenticated
  with check (public.es_profe_de(clase_id));
create policy items_update on public.items for update to authenticated
  using (public.es_profe_de(clase_id)) with check (public.es_profe_de(clase_id));
create policy items_delete on public.items for delete to authenticated
  using (public.es_profe_de(clase_id));

-- entregas: el alumno ve y cambia la suya; el profe ve las de su clase.
create policy entregas_select on public.entregas for select to authenticated
  using (alumno_id = auth.uid() or public.es_profe_de(clase_id));
create policy entregas_insert on public.entregas for insert to authenticated
  with check (alumno_id = auth.uid() and public.es_alumno_de(clase_id)
              and exists (select 1 from public.items i where i.id = item_id and i.clase_id = entregas.clase_id and i.tipo = 'tarea'));
create policy entregas_update on public.entregas for update to authenticated
  using (alumno_id = auth.uid() and public.es_alumno_de(clase_id))
  with check (alumno_id = auth.uid() and public.es_alumno_de(clase_id)
              and exists (select 1 from public.items i where i.id = item_id and i.clase_id = entregas.clase_id and i.tipo = 'tarea'));

-- comentarios: un solo hilo por tarea, visible para el profe y la clase. Sin mensajes privados.
create policy comentarios_select on public.comentarios for select to authenticated
  using (public.es_profe_de(clase_id) or public.es_alumno_de(clase_id));
create policy comentarios_insert on public.comentarios for insert to authenticated
  with check (autor_id = auth.uid()
              and (public.es_profe_de(clase_id) or public.es_alumno_de(clase_id))
              and exists (select 1 from public.items i where i.id = item_id and i.clase_id = comentarios.clase_id));
create policy comentarios_delete on public.comentarios for delete to authenticated
  using (autor_id = auth.uid() or public.es_profe_de(clase_id));

-- Nombre del autor de un comentario: lo pone el servidor, no el cliente.
create or replace function public.comentario_autor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.autor_id := auth.uid();
  if exists (select 1 from public.clases where id = new.clase_id and profe_id = auth.uid()) then
    new.es_profe := true;
    new.autor_nombre := 'Profe';
  else
    new.es_profe := false;
    select nombre into new.autor_nombre from public.miembros
      where clase_id = new.clase_id and alumno_id = auth.uid();
  end if;
  new.creado_en := now();
  return new;
end $$;
create trigger comentario_autor before insert on public.comentarios
  for each row execute function public.comentario_autor();

-- La fecha de entrega la pone el servidor.
create or replace function public.entrega_fecha() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.entregada_en := now();
  return new;
end $$;
create trigger entrega_fecha before insert or update on public.entregas
  for each row execute function public.entrega_fecha();

-- ---------- Funciones que llama la app ----------

-- Crea una clase con un código fácil de dictar, p. ej. MAT-4821.
create or replace function public.crear_clase(p_nombre text, p_color text default 'teal')
returns public.clases
language plpgsql security definer set search_path = '' as $$
declare
  pref text;
  cod text;
  fila public.clases;
begin
  if auth.uid() is null or not public.es_profe() then
    raise exception 'Solo un profe con cuenta puede crear clases' using errcode = '42501';
  end if;
  if (select count(*) from public.clases where profe_id = auth.uid()) >= 30 then
    raise exception 'Máximo 30 clases por profe' using errcode = '54000';
  end if;
  pref := upper(left(regexp_replace(extensions.unaccent(coalesce(p_nombre, '')), '[^A-Za-z]', '', 'g'), 3));
  if char_length(pref) < 3 then pref := rpad(pref, 3, 'X'); end if;
  for i in 1..20 loop
    cod := pref || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
    begin
      insert into public.clases (profe_id, nombre, color, codigo)
        values (auth.uid(), trim(p_nombre), coalesce(p_color, 'teal'), cod)
        returning * into fila;
      return fila;
    exception when unique_violation then
      -- probar otro número
    end;
  end loop;
  raise exception 'No se pudo generar un código, intenta otra vez';
end $$;

-- El alumno pide entrar con el código y su nombre. Devuelve la clase (nombre y color)
-- sin dejar ver otras clases. Si ya estaba aceptado, no cambia nada.
create or replace function public.pedir_entrar(p_codigo text, p_nombre text)
returns table (clase_id uuid, nombre text, color text, estado text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  c public.clases;
  limpio text;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  limpio := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  select * into c from public.clases
    where replace(codigo, '-', '') = limpio;
  if not found then
    raise exception 'codigo_no_existe' using errcode = 'P0002';
  end if;
  if char_length(trim(coalesce(p_nombre, ''))) = 0 then
    raise exception 'Falta el nombre' using errcode = '22023';
  end if;
  if (select count(*) from public.miembros m where m.clase_id = c.id and m.estado = 'pendiente') >= 100 then
    raise exception 'La clase tiene demasiadas solicitudes pendientes' using errcode = '54000';
  end if;
  insert into public.miembros (clase_id, alumno_id, nombre, estado)
    values (c.id, auth.uid(), left(trim(p_nombre), 40), 'pendiente')
  on conflict (clase_id, alumno_id) do update
    set nombre = case when public.miembros.estado = 'aceptado' then public.miembros.nombre else excluded.nombre end,
        estado = case when public.miembros.estado = 'aceptado' then 'aceptado' else 'pendiente' end;
  return query select c.id, c.nombre, c.color,
    (select m.estado from public.miembros m where m.clase_id = c.id and m.alumno_id = auth.uid());
end $$;

revoke all on function public.crear_clase(text, text) from public, anon;
revoke all on function public.pedir_entrar(text, text) from public, anon;
grant execute on function public.crear_clase(text, text) to authenticated;
grant execute on function public.pedir_entrar(text, text) to authenticated;

-- Las tablas solo para usuarios con sesión (profes o alumnos anónimos).
revoke all on public.clases, public.miembros, public.items, public.entregas, public.comentarios from anon;

-- ---------- Fotos de entregas (Storage) ----------
-- Ruta: <clase_id>/<item_id>/<alumno_id>.jpg  · máximo 1 MB · solo JPEG.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entregas', 'entregas', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

create policy entregas_foto_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'entregas'
              and storage.filename(name) = auth.uid()::text || '.jpg'
              and public.es_alumno_de(((storage.foldername(name))[1])::uuid));
create policy entregas_foto_update on storage.objects for update to authenticated
  using (bucket_id = 'entregas' and storage.filename(name) = auth.uid()::text || '.jpg')
  with check (bucket_id = 'entregas'
              and storage.filename(name) = auth.uid()::text || '.jpg'
              and public.es_alumno_de(((storage.foldername(name))[1])::uuid));
create policy entregas_foto_select on storage.objects for select to authenticated
  using (bucket_id = 'entregas'
         and (storage.filename(name) = auth.uid()::text || '.jpg'
              or public.es_profe_de(((storage.foldername(name))[1])::uuid)));
create policy entregas_foto_delete on storage.objects for delete to authenticated
  using (bucket_id = 'entregas' and public.es_profe_de(((storage.foldername(name))[1])::uuid));

-- ---------- Mantener despierto el proyecto gratuito ----------
-- Supabase pausa los proyectos gratis tras 7 días sin uso (vacaciones).
-- Una tarea de GitHub llama a ping() dos veces por semana.
create or replace function public.ping() returns integer
language sql stable set search_path = '' as $$ select 1 $$;
grant execute on function public.ping() to anon, authenticated;
