-- Los proyectos nuevos de Supabase ya no dan permisos automáticos a las tablas nuevas.
-- La seguridad real la ponen las políticas RLS; esto solo permite que la app las use.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.clases, public.miembros, public.items, public.entregas, public.comentarios to authenticated;
