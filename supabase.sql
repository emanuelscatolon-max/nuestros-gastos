-- GASTOS EMMA y MAQUI: tablas y reglas de seguridad para Supabase.
-- Pegar completo en Supabase > SQL Editor > Run. Antes, cambiar los dos mails del final.

create table public.miembros (
  email text primary key,
  persona text not null check (persona in ('emmanuel','macarena'))
);

create table public.docs (
  coleccion text not null,          -- 'gastos', 'ingresos', 'rubros', 'vencimientos', 'cuotas' o 'cierres'
  id text not null,
  data jsonb not null,
  fecha text,                       -- AAAA-MM-DD, para filtrar por mes
  updated_at timestamptz not null default now(),
  primary key (coleccion, id)
);
create index docs_coleccion_fecha on public.docs (coleccion, fecha);

alter table public.miembros enable row level security;
alter table public.docs enable row level security;

-- Permisos para usuarios con sesión (el proyecto no los da solos). "anon" no recibe ninguno.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.miembros to authenticated;

-- Solo los mails de la tabla "miembros" pueden leer y escribir gastos.
create function public.es_miembro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.miembros where lower(email) = lower(auth.jwt() ->> 'email'))
$$;
revoke execute on function public.es_miembro() from public, anon;
grant execute on function public.es_miembro() to authenticated;

create policy miembros_leer_propio on public.miembros
  for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

create policy docs_solo_miembros on public.docs
  for all to authenticated using (public.es_miembro()) with check (public.es_miembro());

-- Cambios en vivo entre los dos celulares.
alter publication supabase_realtime add table public.docs;

-- CAMBIAR por los mails reales con los que van a entrar:
insert into public.miembros (email, persona) values
  ('MAIL_DE_EMMANUEL@ejemplo.com', 'emmanuel'),
  ('MAIL_DE_MACARENA@ejemplo.com', 'macarena');

-- Resúmenes de tarjeta: archivos privados (PDF o foto, hasta 10 MB), solo para los miembros.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('resumenes','resumenes',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists resumenes_miembros on storage.objects;
create policy resumenes_miembros on storage.objects for all to authenticated
using (bucket_id='resumenes' and public.es_miembro())
with check (bucket_id='resumenes' and public.es_miembro());

-- Saldo que cada uno arrastra de los meses anteriores (ingresos menos gastos antes de la fecha "desde").
create or replace function public.arrastre(desde text)
returns table(persona text, saldo numeric)
language sql stable security invoker as $$
  select p, sum(case when coleccion='ingresos' then m else -m end)
  from (
    select coleccion, (data->>'monto')::numeric m,
           case when coleccion='ingresos' then data->>'quien' else data->>'pago' end p
    from public.docs
    where coleccion in ('gastos','ingresos') and fecha < desde
  ) t
  where p in ('emmanuel','macarena')
  group by p;
$$;
revoke all on function public.arrastre(text) from public, anon;
grant execute on function public.arrastre(text) to authenticated;
