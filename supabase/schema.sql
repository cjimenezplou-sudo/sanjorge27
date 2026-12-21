-- XVII Torneo San Jorge 2027 · Esquema de base de datos (Supabase / PostgreSQL)
-- Desarrollado por Patito Feo Estudio
--
-- Roles:
--   · público (anon): solo lectura de torneo, equipos, partidos y avisos.
--   · delegado: solo puede cambiar marcador, penaltis y estado de los partidos de SU campo.
--   · superadmin: puede cambiarlo todo.
-- Los permisos se aplican en la base de datos (RLS + trigger), no solo en la interfaz.

-- ---------------------------------------------------------------- tablas
create table categorias (
  id      text primary key,          -- A14, A15, B16, B17, AF14
  nombre  text not null,
  orden   int  not null,
  plazas  int  not null default 1    -- clasificados por grupo a la fase final
);

create table campos (
  id        int primary key,         -- 1..8
  nombre    text not null,
  direccion text,
  lat       double precision,
  lng       double precision,
  notas     text
);

create table equipos (
  id           text primary key,     -- A14A1 ...
  categoria_id text not null references categorias,
  grupo        text not null,        -- A14A ...
  nombre       text not null,
  escudo_url   text,
  vestuario    int,
  desempate    int,                  -- orden manual tras sorteo/penaltis (1 = mejor)
  posicion_manual smallint           -- orden del grupo fijado a mano por la organización
);

create type estado_partido as enum
  ('programado', 'en_juego', 'descanso', 'finalizado', 'aplazado', 'anulado');

create table partidos (
  id                  text primary key,     -- P001 ...
  hora                time not null,        -- hora prevista
  duracion            int  not null,        -- minutos de juego
  campo_id            int  not null references campos,
  categoria_id        text not null references categorias,
  fase                text not null check (fase in ('Grupos', 'Cuartos', 'Semifinal', 'Final')),
  grupo               text,                 -- solo fase de grupos
  eliminatoria        text unique,          -- solo eliminatorias: A14-AB, A14-ABCD, A14-FINAL ...
  local_id            text references equipos,
  visitante_id        text references equipos,
  local_fuente        text,                 -- 'G:A14A:1' (1.º del grupo) o 'W:A14-AB' (ganador)
  visitante_fuente    text,
  goles_local         int  not null default 0 check (goles_local >= 0),
  goles_visitante     int  not null default 0 check (goles_visitante >= 0),
  penaltis_local      int  check (penaltis_local >= 0),
  penaltis_visitante  int  check (penaltis_visitante >= 0),
  estado              estado_partido not null default 'programado',
  incomparecencia     text check (incomparecencia in ('local', 'visitante')), -- solo marca; el resultado lo pone el superadmin
  retraso_min         int  not null default 0,
  vestuario_local     int,
  vestuario_visitante int,
  iniciado_en         timestamptz,
  finalizado_en       timestamptz,
  actualizado_en      timestamptz not null default now(),
  actualizado_por     uuid
);
create index partidos_campo_hora on partidos (campo_id, hora);
create index partidos_categoria on partidos (categoria_id);
create index partidos_actualizado on partidos (actualizado_en);

create table perfiles (
  user_id  uuid primary key references auth.users on delete cascade,
  nombre   text,
  rol      text not null check (rol in ('superadmin', 'delegado')),
  campo_id int references campos,
  check (rol = 'superadmin' or campo_id is not null)
);

create table avisos (
  id        bigint generated always as identity primary key,
  texto     text not null,
  activo    boolean not null default true,
  creado_en timestamptz not null default now()
);

create table auditoria (
  id         bigint generated always as identity primary key,
  partido_id text,
  user_id    uuid,
  antes      jsonb,
  despues    jsonb,
  en         timestamptz not null default now()
);

-- ---------------------------------------------------------------- funciones de rol
create function es_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where user_id = auth.uid() and rol = 'superadmin')
$$;

create function campo_delegado() returns int
language sql stable security definer set search_path = public as $$
  select campo_id from perfiles where user_id = auth.uid() and rol = 'delegado'
$$;

-- ---------------------------------------------------------------- RLS
alter table categorias enable row level security;
alter table campos     enable row level security;
alter table equipos    enable row level security;
alter table partidos   enable row level security;
alter table perfiles   enable row level security;
alter table avisos     enable row level security;
alter table auditoria  enable row level security;

create policy lectura_publica on categorias for select using (true);
create policy lectura_publica on campos     for select using (true);
create policy lectura_publica on equipos    for select using (true);
create policy lectura_publica on partidos   for select using (true);
create policy lectura_publica on avisos     for select using (true);

create policy admin_todo on categorias for all using (es_superadmin()) with check (es_superadmin());
create policy admin_todo on campos     for all using (es_superadmin()) with check (es_superadmin());
create policy admin_todo on equipos    for all using (es_superadmin()) with check (es_superadmin());
create policy admin_todo on partidos   for all using (es_superadmin()) with check (es_superadmin());
create policy admin_todo on avisos     for all using (es_superadmin()) with check (es_superadmin());
create policy admin_todo on perfiles   for all using (es_superadmin()) with check (es_superadmin());
create policy admin_lee  on auditoria  for select using (es_superadmin());

create policy propio_perfil on perfiles for select using (user_id = auth.uid());

create policy delegado_su_campo on partidos for update
  using (campo_id = campo_delegado())
  with check (campo_id = campo_delegado());

-- ---------------------------------------------------------------- triggers de partidos
-- Antes de actualizar: limita lo que puede tocar un delegado y sella la actualización.
create function partidos_antes() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('sj.interno', true), '') <> '1' and not es_superadmin() then
    if (new.id, new.hora, new.duracion, new.campo_id, new.categoria_id, new.fase,
        new.grupo, new.eliminatoria, new.local_id, new.visitante_id,
        new.local_fuente, new.visitante_fuente, new.incomparecencia, new.retraso_min,
        new.vestuario_local, new.vestuario_visitante)
       is distinct from
       (old.id, old.hora, old.duracion, old.campo_id, old.categoria_id, old.fase,
        old.grupo, old.eliminatoria, old.local_id, old.visitante_id,
        old.local_fuente, old.visitante_fuente, old.incomparecencia, old.retraso_min,
        old.vestuario_local, old.vestuario_visitante) then
      raise exception 'Un delegado solo puede cambiar el marcador, los penaltis y el estado';
    end if;
    if new.estado in ('aplazado', 'anulado') then
      raise exception 'Solo el superadministrador puede aplazar o anular un partido';
    end if;
  end if;

  if new.estado = 'en_juego' and old.estado = 'programado' and new.iniciado_en is null then
    new.iniciado_en := now();
  end if;
  if new.estado = 'finalizado' and old.estado <> 'finalizado' then
    new.finalizado_en := now();
  end if;

  new.actualizado_en  := now();
  new.actualizado_por := auth.uid();
  return new;
end $$;

create trigger partidos_antes before update on partidos
  for each row execute function partidos_antes();

-- Ganador de una eliminatoria (null si empate sin penaltis o sin terminar).
create function ganador(p partidos) returns text
language sql immutable as $$
  select case
    when p.estado <> 'finalizado' then null
    when p.goles_local > p.goles_visitante then p.local_id
    when p.goles_visitante > p.goles_local then p.visitante_id
    when coalesce(p.penaltis_local, -1) > coalesce(p.penaltis_visitante, -1) then p.local_id
    when coalesce(p.penaltis_visitante, -1) > coalesce(p.penaltis_local, -1) then p.visitante_id
    else null end
$$;

-- Después de actualizar: auditoría y avance automático de ganadores.
create function partidos_despues() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  g text;
begin
  insert into auditoria (partido_id, user_id, antes, despues)
  values (new.id, auth.uid(), to_jsonb(old), to_jsonb(new));

  if new.eliminatoria is not null then
    g := ganador(new);
    if g is distinct from ganador(old) then
      perform set_config('sj.interno', '1', true);
      update partidos set local_id = g
        where local_fuente = 'W:' || new.eliminatoria and local_id is distinct from g;
      update partidos set visitante_id = g
        where visitante_fuente = 'W:' || new.eliminatoria and visitante_id is distinct from g;
      perform set_config('sj.interno', '', true);
    end if;
  end if;
  return new;
end $$;

create trigger partidos_despues after update on partidos
  for each row execute function partidos_despues();

-- ---------------------------------------------------------------- acciones del superadmin
-- Retrasa todos los partidos pendientes de un campo.
create function retrasar_campo(p_campo int, p_minutos int) returns int
language plpgsql set search_path = public as $$
declare n int;
begin
  if not es_superadmin() then raise exception 'No autorizado'; end if;
  update partidos set retraso_min = retraso_min + p_minutos
    where campo_id = p_campo and estado = 'programado';
  get diagnostics n = row_count;
  return n;
end $$;

-- Coloca a los clasificados de un grupo en sus plazas del cuadro (tras validarlo el superadmin).
-- p_orden: ids de equipo en orden de clasificación, p. ej. '{A14A3,A14A1,A14A2,A14A4}'.
create function confirmar_grupo(p_grupo text, p_orden text[]) returns int
language plpgsql set search_path = public as $$
declare n int := 0; i int; c int;
begin
  if not es_superadmin() then raise exception 'No autorizado'; end if;
  for i in 1 .. array_length(p_orden, 1) loop
    update partidos set local_id = p_orden[i]
      where local_fuente = 'G:' || p_grupo || ':' || i;
    get diagnostics c = row_count; n := n + c;
    update partidos set visitante_id = p_orden[i]
      where visitante_fuente = 'G:' || p_grupo || ':' || i;
    get diagnostics c = row_count; n := n + c;
  end loop;
  return n;
end $$;

-- Deja el torneo como al principio (para las pruebas): resultados, cruces, desempates, avisos y registro.
create or replace function reiniciar_torneo() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not es_superadmin() then raise exception 'No autorizado'; end if;
  perform set_config('sj.interno', '1', true);
  update partidos set goles_local = 0, goles_visitante = 0, penaltis_local = null, penaltis_visitante = null,
    estado = 'programado', incomparecencia = null, retraso_min = 0, iniciado_en = null, finalizado_en = null,
    local_id = case when fase = 'Grupos' then local_id end,
    visitante_id = case when fase = 'Grupos' then visitante_id end;
  get diagnostics n = row_count;
  perform set_config('sj.interno', '', true);
  update equipos set desempate = null, posicion_manual = null;
  update avisos set activo = false;
  delete from auditoria;
  return n;
end $$;
revoke execute on function reiniciar_torneo() from anon;
grant execute on function reiniciar_torneo() to authenticated;

-- ---------------------------------------------------------------- acceso desde la API
-- Las tablas se exponen a la API; quién puede leer o escribir lo deciden las políticas RLS.
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- ---------------------------------------------------------------- tiempo real
alter publication supabase_realtime add table partidos, avisos, equipos;
