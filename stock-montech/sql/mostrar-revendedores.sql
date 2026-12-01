-- Mostrar en el catalogo los equipos que tiene un revendedor.
--
-- A veces un revendedor se lleva un equipo para mostrarlo pero la venta no es segura. Con
-- "Mostrar en el catalogo" (en la pestana Revendedores o en el stock del panel) el equipo sigue en
-- la cuenta del revendedor, pero el catalogo publico lo muestra como disponible.
--
-- 1. Agrega la columna mostrar_catalogo (false = no se muestra, como hasta ahora).
-- 2. Deja que el catalogo publico lea esa columna y las unidades de revendedores marcadas.
--
-- Mientras no se corra, el panel avisa que falta y el catalogo muestra solo lo disponible.
-- Se puede correr dos veces sin romper nada.

alter table public.celulares add column if not exists mostrar_catalogo boolean not null default false;
alter table public.accesorios add column if not exists mostrar_catalogo boolean not null default false;

-- Si el publico tiene permisos por columna, se le suma esta (con permiso de toda la tabla no cambia nada)
grant select (mostrar_catalogo) on public.celulares to anon;
grant select (mostrar_catalogo) on public.accesorios to anon;

-- Si la regla del publico solo deja leer lo disponible, esta le suma las unidades de revendedores
-- marcadas para mostrar. Las reglas de lectura se suman: no cierra nada de lo que ya se ve.
drop policy if exists "publico_lee_revendedor_mostrado" on public.celulares;
create policy "publico_lee_revendedor_mostrado" on public.celulares
  for select to anon using (estado = 'revendedor' and mostrar_catalogo);
drop policy if exists "publico_lee_revendedor_mostrado" on public.accesorios;
create policy "publico_lee_revendedor_mostrado" on public.accesorios
  for select to anon using (estado = 'revendedor' and mostrar_catalogo);
