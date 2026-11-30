-- Informacion del catalogo publico: aviso destacado, recuadros (ubicacion, garantia...) y grupos
-- de WhatsApp.
--
-- El panel los cambia desde la pestana Catalogo; el catalogo publico solo los lee. Es una sola
-- fila (id = 1). Mientras la tabla no exista o no tenga la fila, el catalogo muestra los textos
-- iniciales que estan en src/infoCatalogo.js (con los tres grupos de WhatsApp), pero el panel no
-- puede guardar cambios.
--
-- Se puede correr dos veces sin romper nada: no pisa lo que ya se haya guardado.

create table if not exists public.catalogo_info (
  id int primary key default 1 check (id = 1),
  aviso text,      -- texto destacado arriba del catalogo (vacio = no se muestra)
  bloques jsonb,   -- [{ "titulo": "Garantia", "texto": "..." }]
  grupos jsonb,    -- [{ "nombre": "Grupo 1", "link": "https://chat.whatsapp.com/..." }]
  actualizado timestamptz not null default now()
);

-- El panel (con sesion iniciada) hace todo; el catalogo publico solo lee
alter table public.catalogo_info enable row level security;
drop policy if exists "panel_todo" on public.catalogo_info;
create policy "panel_todo" on public.catalogo_info for all to authenticated using (true) with check (true);
drop policy if exists "publico_lee" on public.catalogo_info;
create policy "publico_lee" on public.catalogo_info for select to anon using (true);
revoke all on public.catalogo_info from anon;
grant select on public.catalogo_info to anon;
grant select, insert, update, delete on public.catalogo_info to authenticated;

-- Misma traba que el resto de las tablas si ya se corrio cobro-mensualidad.sql: en solo lectura
-- no se puede cambiar la informacion
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'servicio_habilitado') then
    drop policy if exists "servicio_al_dia_alta" on public.catalogo_info;
    create policy "servicio_al_dia_alta" on public.catalogo_info as restrictive for insert to public
      with check (public.servicio_habilitado());
    drop policy if exists "servicio_al_dia_cambio" on public.catalogo_info;
    create policy "servicio_al_dia_cambio" on public.catalogo_info as restrictive for update to public
      using (public.servicio_habilitado()) with check (public.servicio_habilitado());
    drop policy if exists "servicio_al_dia_baja" on public.catalogo_info;
    create policy "servicio_al_dia_baja" on public.catalogo_info as restrictive for delete to public
      using (public.servicio_habilitado());
  end if;
end $$;
