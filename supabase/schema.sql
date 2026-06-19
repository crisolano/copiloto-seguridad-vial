-- Esquema Supabase para COPILOTO (Fase 4). Ejecútalo en el SQL Editor de tu
-- proyecto Supabase. Para la hackathon usamos RLS permisivo.
-- TODO: endurecer RLS antes de cualquier uso en producción.

create table if not exists usuarios (
  id uuid primary key,
  nombre text not null,
  rol text not null check (rol in ('conductor','controlador')),
  grupo_id uuid,
  created_at timestamptz default now()
);

create table if not exists grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  creador_id uuid,
  codigo_union text unique not null,
  created_at timestamptz default now()
);

create table if not exists solicitudes (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null,
  usuario_id uuid not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','aceptada','rechazada')),
  created_at timestamptz default now()
);

create table if not exists mensajes (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null,
  de_usuario uuid,
  para_usuario uuid,               -- null = broadcast a todo el grupo
  texto text not null,
  tipo text not null default 'normal' check (tipo in ('normal','emergencia')),
  leido boolean default false,
  created_at timestamptz default now()
);

create table if not exists estados_conductor (
  usuario_id uuid primary key,
  grupo_id uuid,
  nombre text,
  gasolina text,
  aceite text,
  estado_fisico text,
  velocidad int,
  lat double precision,
  lng double precision,
  tiempo_conduccion_min int,
  en_emergencia boolean default false,
  actualizado_en timestamptz default now()
);

-- Realtime: publicar las tablas que la app escucha
alter publication supabase_realtime add table mensajes;
alter publication supabase_realtime add table estados_conductor;
alter publication supabase_realtime add table solicitudes;

-- RLS permisivo para el demo (TODO: endurecer en producción)
alter table usuarios enable row level security;
alter table grupos enable row level security;
alter table solicitudes enable row level security;
alter table mensajes enable row level security;
alter table estados_conductor enable row level security;

do $$
declare t text;
begin
  foreach t in array array['usuarios','grupos','solicitudes','mensajes','estados_conductor']
  loop
    execute format('drop policy if exists demo_all on %I', t);
    execute format('create policy demo_all on %I for all using (true) with check (true)', t);
  end loop;
end $$;
