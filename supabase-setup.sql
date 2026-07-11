-- Ejecutar una sola vez en Supabase > SQL Editor.
-- Asegura permisos y políticas RLS para las cuatro tablas.

alter table public.hermanos enable row level security;
alter table public.ausencias enable row level security;
alter table public.programas enable row level security;
alter table public.cuentas enable row level security;

grant select, insert, update, delete on public.hermanos to authenticated;
grant select, insert, update, delete on public.ausencias to authenticated;
grant select, insert, update, delete on public.programas to authenticated;
grant select, insert, update, delete on public.cuentas to authenticated;

-- Las políticas se crean solamente si no existen.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='hermanos' and policyname='authenticated_all_hermanos') then
    create policy authenticated_all_hermanos on public.hermanos for all to authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ausencias' and policyname='authenticated_all_ausencias') then
    create policy authenticated_all_ausencias on public.ausencias for all to authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='programas' and policyname='authenticated_all_programas') then
    create policy authenticated_all_programas on public.programas for all to authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cuentas' and policyname='authenticated_all_cuentas') then
    create policy authenticated_all_cuentas on public.cuentas for all to authenticated using (true) with check (true);
  end if;
end $$;
