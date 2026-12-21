-- XVII Torneo San Jorge 2027 · instalación completa (generado)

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
create function es_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where user_id = auth.uid() and rol = 'superadmin')
$$;
create function campo_delegado() returns int
language sql stable security definer set search_path = public as $$
  select campo_id from perfiles where user_id = auth.uid() and rol = 'delegado'
$$;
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
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;
alter publication supabase_realtime add table partidos, avisos, equipos;
insert into categorias (id,nombre,orden,plazas)
select x->>0,x->>1,(x->>2)::int,(x->>3)::int from jsonb_array_elements('[["A14","Alevín 2014",1,1],["A15","Alevín 2015",2,1],["B16","Benjamín 2016",3,1],["B17","Benjamín 2017",4,1],["AF14","Alevín Femenino 2014",5,2]]') x;
insert into campos (id,nombre) select i,'Campo '||i from generate_series(1,8) i;
insert into equipos (id,categoria_id,grupo,nombre,vestuario)
select x->>0,x->>1,x->>2,x->>3,(x->>4)::int from jsonb_array_elements('[["A14A1","A14","A14A","Montecarlo",1],["A14A2","A14","A14A","Unión",1],["A14A3","A14","A14A","Marianistas",2],["A14A4","A14","A14A","Sta. Isabel",2],["A14B1","A14","A14B","Valdefierro",3],["A14B2","A14","A14B","H. Cortés",3],["A14B3","A14","A14B","Silos",4],["A14B4","A14","A14B","Alfindén",4],["A14C1","A14","A14C","Cuarte",5],["A14C2","A14","A14C","Escalerillas",5],["A14C3","A14","A14C","Villamayor",6],["A14C4","A14","A14C","Garrapinillos",6],["A14D1","A14","A14D","Olivar",7],["A14D2","A14","A14D","San Agustín",7],["A14D3","A14","A14D","Casetas",8],["A14D4","A14","A14D","Helios",8],["B16A1","B16","B16A","Montecarlo",1],["B16A2","B16","B16A","Giner",1],["B16A3","B16","B16A","Helios",2],["B16A4","B16","B16A","Miralbueno",2],["B16B1","B16","B16B","Juventud",3],["B16B2","B16","B16B","H. Cortés",3],["B16B3","B16","B16B","San José",4],["B16B4","B16","B16B","Alfindén",4],["B16C1","B16","B16C","San Agustín",5],["B16C2","B16","B16C","Sta. Isabel",5],["B16C3","B16","B16C","Garrapinillos",6],["B16C4","B16","B16C","Silos",6],["B16D1","B16","B16D","Valdefierro",7],["B16D2","B16","B16D","Stadium",7],["B16D3","B16","B16D","Quarte Atº",8],["B16D4","B16","B16D","Villamayor",8],["A14E1","A14","A14E","Juventud",1],["A14E2","A14","A14E","EFO",1],["A14E3","A14","A14E","Quarte Atº",2],["A14E4","A14","A14E","Giner",2],["A14F1","A14","A14F","Amistad",3],["A14F2","A14","A14F","Tarazona",3],["A14F3","A14","A14F","Huracán",4],["A14F4","A14","A14F","Cariñena",4],["A14G1","A14","A14G","Venecia",5],["A14G2","A14","A14G","Stadium",5],["A14G3","A14","A14G","Épila",6],["A14G4","A14","A14G","San José",6],["A14H1","A14","A14H","R. Zaragoza",7],["A14H2","A14","A14H","Alcañiz",7],["A14H3","A14","A14H","Miralbueno",8],["A14H4","A14","A14H","Alfajarín",8],["B16E1","B16","B16E","Cuarte",1],["B16E2","B16","B16E","Marianistas",1],["B16E3","B16","B16E","EFO",2],["B16E4","B16","B16E","Binéfar",2],["B16F1","B16","B16F","Olivar",3],["B16F2","B16","B16F","Unión",3],["B16F3","B16","B16F","Alcañiz",4],["B16F4","B16","B16F","Huracán",4],["B16G1","B16","B16G","Venecia",5],["B16G2","B16","B16G","Escalerillas",5],["B16G3","B16","B16G","Cariñena",6],["B16G4","B16","B16G","Prados Rey",6],["B16H1","B16","B16H","Amistad",7],["B16H2","B16","B16H","Casetas",7],["B16H3","B16","B16H","Tarazona",8],["B16H4","B16","B16H","Alfajarín",8],["A15A1","A15","A15A","Amistad",1],["A15A2","A15","A15A","Alfindén",1],["A15A3","A15","A15A","San José",2],["A15A4","A15","A15A","Alfajarín",2],["A15B1","A15","A15B","Stadium",3],["A15B2","A15","A15B","Cuarte",3],["A15B3","A15","A15B","Giner",4],["A15B4","A15","A15B","EFO",4],["A15C1","A15","A15C","H. Cortés",5],["A15C2","A15","A15C","Sta. Isabel",5],["A15C3","A15","A15C","San Agustín",6],["A15C4","A15","A15C","Miralbueno",6],["A15D1","A15","A15D","Juventud",7],["A15D2","A15","A15D","Venecia",7],["A15D3","A15","A15D","Quarte Atº",8],["A15D4","A15","A15D","Épila",8],["B17A1","B17","B17A","Amistad",1],["B17A2","B17","B17A","Marianistas",1],["B17A3","B17","B17A","San Gregorio",2],["B17A4","B17","B17A","San José",2],["B17B1","B17","B17B","Cuarte",3],["B17B2","B17","B17B","San Agustín",3],["B17B3","B17","B17B","Huracán",4],["B17B4","B17","B17B","Silos",4],["B17C1","B17","B17C","Racing Zgz",5],["B17C2","B17","B17C","Sta. Isabel",5],["B17C3","B17","B17C","Quarte Atº",6],["B17C4","B17","B17C","El Gancho",6],["B17D1","B17","B17D","Juventud",7],["B17D2","B17","B17D","Unión",7],["B17D3","B17","B17D","Alfindén",8],["B17D4","B17","B17D","Montalbán",8],["A15E1","A15","A15E","Unión",1],["A15E2","A15","A15E","Huracán",1],["A15E3","A15","A15E","Casetas",1],["A15F1","A15","A15F","Montecarlo",2],["A15F2","A15","A15F","Cariñena",2],["A15F3","A15","A15F","Escalerillas",2],["A15G1","A15","A15G","Olivar",3],["A15G2","A15","A15G","Valdefierro",3],["A15G3","A15","A15G","Alcañiz",3],["A15H1","A15","A15H","R. Zaragoza",4],["A15H2","A15","A15H","Helios",4],["A15H3","A15","A15H","Marianistas",4],["B17E1","B17","B17E","Valdefierro",5],["B17E2","B17","B17E","Utebo",5],["B17E3","B17","B17E","Épila",5],["B17F1","B17","B17F","Olivar",6],["B17F2","B17","B17F","Venecia",6],["B17F3","B17","B17F","Ejea",6],["B17G1","B17","B17G","Stadium",7],["B17G2","B17","B17G","EFO",7],["B17G3","B17","B17G","Giner",7],["B17H1","B17","B17H","Montecarlo",8],["B17H2","B17","B17H","H. Cortés",8],["B17H3","B17","B17H","Escalerillas",8],["AF14A1","AF14","AF14A","San Gregorio",7],["AF14A2","AF14","AF14A","Utebo",7],["AF14A3","AF14","AF14A","Venecia",7],["AF14B1","AF14","AF14B","Cuarte",8],["AF14B2","AF14","AF14B","Stadium",8],["AF14B3","AF14","AF14B","Escalerillas",8]]') x;
insert into partidos (id,hora,duracion,campo_id,categoria_id,fase,grupo,eliminatoria,
 local_id,visitante_id,local_fuente,visitante_fuente,vestuario_local,vestuario_visitante)
select 'P'||lpad(x->>0,3,'0'),(x->>1)::time,(x->>2)::int,(x->>3)::int,x->>4,
 case x->>5 when 'G' then 'Grupos' when 'C' then 'Cuartos' when 'S' then 'Semifinal' else 'Final' end,
 case when x->>5='G' then x->>6 end, case when x->>5<>'G' then x->>6 end,
 case when x->>5='G' then x->>7 end, case when x->>5='G' then x->>8 end,
 case when x->>5<>'G' then x->>7 end, case when x->>5<>'G' then x->>8 end,
 (x->>9)::int,(x->>10)::int
from jsonb_array_elements('[[1,"08:00",15,1,"A14","G","A14A","A14A1","A14A2",1,1],[2,"08:00",15,2,"A14","G","A14A","A14A3","A14A4",2,2],[7,"08:00",15,3,"A14","G","A14B","A14B1","A14B2",3,3],[8,"08:00",15,4,"A14","G","A14B","A14B3","A14B4",4,4],[13,"08:00",15,5,"A14","G","A14C","A14C1","A14C2",5,5],[14,"08:00",15,6,"A14","G","A14C","A14C3","A14C4",6,6],[19,"08:00",15,7,"A14","G","A14D","A14D1","A14D2",7,7],[20,"08:00",15,8,"A14","G","A14D","A14D3","A14D4",8,8],[3,"08:20",15,1,"A14","G","A14A","A14A1","A14A3",1,2],[4,"08:20",15,2,"A14","G","A14A","A14A2","A14A4",1,2],[9,"08:20",15,3,"A14","G","A14B","A14B1","A14B3",3,4],[10,"08:20",15,4,"A14","G","A14B","A14B2","A14B4",3,4],[15,"08:20",15,5,"A14","G","A14C","A14C1","A14C3",5,6],[16,"08:20",15,6,"A14","G","A14C","A14C2","A14C4",5,6],[21,"08:20",15,7,"A14","G","A14D","A14D1","A14D3",7,8],[22,"08:20",15,8,"A14","G","A14D","A14D2","A14D4",7,8],[5,"08:40",15,1,"A14","G","A14A","A14A1","A14A4",1,2],[6,"08:40",15,2,"A14","G","A14A","A14A2","A14A3",1,2],[11,"08:40",15,3,"A14","G","A14B","A14B1","A14B4",3,4],[12,"08:40",15,4,"A14","G","A14B","A14B2","A14B3",3,4],[17,"08:40",15,5,"A14","G","A14C","A14C1","A14C4",5,6],[18,"08:40",15,6,"A14","G","A14C","A14C2","A14C3",5,6],[23,"08:40",15,7,"A14","G","A14D","A14D1","A14D4",7,8],[24,"08:40",15,8,"A14","G","A14D","A14D2","A14D3",7,8],[25,"09:00",15,1,"B16","G","B16A","B16A1","B16A2",1,1],[26,"09:00",15,2,"B16","G","B16A","B16A3","B16A4",2,2],[31,"09:00",15,3,"B16","G","B16B","B16B1","B16B2",3,3],[32,"09:00",15,4,"B16","G","B16B","B16B3","B16B4",4,4],[37,"09:00",15,5,"B16","G","B16C","B16C1","B16C2",5,5],[38,"09:00",15,6,"B16","G","B16C","B16C3","B16C4",6,6],[43,"09:00",15,7,"B16","G","B16D","B16D1","B16D2",7,7],[44,"09:00",15,8,"B16","G","B16D","B16D3","B16D4",8,8],[27,"09:20",15,1,"B16","G","B16A","B16A1","B16A3",1,2],[28,"09:20",15,2,"B16","G","B16A","B16A2","B16A4",1,2],[33,"09:20",15,3,"B16","G","B16B","B16B1","B16B3",3,4],[34,"09:20",15,4,"B16","G","B16B","B16B2","B16B4",3,4],[39,"09:20",15,5,"B16","G","B16C","B16C1","B16C3",5,6],[40,"09:20",15,6,"B16","G","B16C","B16C2","B16C4",5,6],[45,"09:20",15,7,"B16","G","B16D","B16D1","B16D3",7,8],[46,"09:20",15,8,"B16","G","B16D","B16D2","B16D4",7,8],[29,"09:40",15,1,"B16","G","B16A","B16A1","B16A4",1,2],[30,"09:40",15,2,"B16","G","B16A","B16A2","B16A3",1,2],[35,"09:40",15,3,"B16","G","B16B","B16B1","B16B4",3,4],[36,"09:40",15,4,"B16","G","B16B","B16B2","B16B3",3,4],[41,"09:40",15,5,"B16","G","B16C","B16C1","B16C4",5,6],[42,"09:40",15,6,"B16","G","B16C","B16C2","B16C3",5,6],[47,"09:40",15,7,"B16","G","B16D","B16D1","B16D4",7,8],[48,"09:40",15,8,"B16","G","B16D","B16D2","B16D3",7,8],[49,"10:00",15,1,"A14","G","A14E","A14E1","A14E2",1,1],[50,"10:00",15,2,"A14","G","A14E","A14E3","A14E4",2,2],[55,"10:00",15,3,"A14","G","A14F","A14F1","A14F2",3,3],[56,"10:00",15,4,"A14","G","A14F","A14F3","A14F4",4,4],[61,"10:00",15,5,"A14","G","A14G","A14G1","A14G2",5,5],[62,"10:00",15,6,"A14","G","A14G","A14G3","A14G4",6,6],[67,"10:00",15,7,"A14","G","A14H","A14H1","A14H2",7,7],[68,"10:00",15,8,"A14","G","A14H","A14H3","A14H4",8,8],[51,"10:20",15,1,"A14","G","A14E","A14E1","A14E3",1,2],[52,"10:20",15,2,"A14","G","A14E","A14E2","A14E4",1,2],[57,"10:20",15,3,"A14","G","A14F","A14F1","A14F3",3,4],[58,"10:20",15,4,"A14","G","A14F","A14F2","A14F4",3,4],[63,"10:20",15,5,"A14","G","A14G","A14G1","A14G3",5,6],[64,"10:20",15,6,"A14","G","A14G","A14G2","A14G4",5,6],[69,"10:20",15,7,"A14","G","A14H","A14H1","A14H3",7,8],[70,"10:20",15,8,"A14","G","A14H","A14H2","A14H4",7,8],[53,"10:40",15,1,"A14","G","A14E","A14E1","A14E4",1,2],[54,"10:40",15,2,"A14","G","A14E","A14E2","A14E3",1,2],[59,"10:40",15,3,"A14","G","A14F","A14F1","A14F4",3,4],[60,"10:40",15,4,"A14","G","A14F","A14F2","A14F3",3,4],[65,"10:40",15,5,"A14","G","A14G","A14G1","A14G4",5,6],[66,"10:40",15,6,"A14","G","A14G","A14G2","A14G3",5,6],[71,"10:40",15,7,"A14","G","A14H","A14H1","A14H4",7,8],[72,"10:40",15,8,"A14","G","A14H","A14H2","A14H3",7,8],[73,"11:00",15,1,"B16","G","B16E","B16E1","B16E2",1,1],[74,"11:00",15,2,"B16","G","B16E","B16E3","B16E4",2,2],[79,"11:00",15,3,"B16","G","B16F","B16F1","B16F2",3,3],[80,"11:00",15,4,"B16","G","B16F","B16F3","B16F4",4,4],[85,"11:00",15,5,"B16","G","B16G","B16G1","B16G2",5,5],[86,"11:00",15,6,"B16","G","B16G","B16G3","B16G4",6,6],[91,"11:00",15,7,"B16","G","B16H","B16H1","B16H2",7,7],[92,"11:00",15,8,"B16","G","B16H","B16H3","B16H4",8,8],[75,"11:20",15,1,"B16","G","B16E","B16E1","B16E3",1,2],[76,"11:20",15,2,"B16","G","B16E","B16E2","B16E4",1,2],[81,"11:20",15,3,"B16","G","B16F","B16F1","B16F3",3,4],[82,"11:20",15,4,"B16","G","B16F","B16F2","B16F4",3,4],[87,"11:20",15,5,"B16","G","B16G","B16G1","B16G3",5,6],[88,"11:20",15,6,"B16","G","B16G","B16G2","B16G4",5,6],[93,"11:20",15,7,"B16","G","B16H","B16H1","B16H3",7,8],[94,"11:20",15,8,"B16","G","B16H","B16H2","B16H4",7,8],[77,"11:40",15,1,"B16","G","B16E","B16E1","B16E4",1,2],[78,"11:40",15,2,"B16","G","B16E","B16E2","B16E3",1,2],[83,"11:40",15,3,"B16","G","B16F","B16F1","B16F4",3,4],[84,"11:40",15,4,"B16","G","B16F","B16F2","B16F3",3,4],[89,"11:40",15,5,"B16","G","B16G","B16G1","B16G4",5,6],[90,"11:40",15,6,"B16","G","B16G","B16G2","B16G3",5,6],[95,"11:40",15,7,"B16","G","B16H","B16H1","B16H4",7,8],[96,"11:40",15,8,"B16","G","B16H","B16H2","B16H3",7,8],[97,"12:00",15,1,"A15","G","A15A","A15A1","A15A2",1,1],[98,"12:00",15,2,"A15","G","A15A","A15A3","A15A4",2,2],[103,"12:00",15,3,"A15","G","A15B","A15B1","A15B2",3,3],[104,"12:00",15,4,"A15","G","A15B","A15B3","A15B4",4,4],[109,"12:00",15,5,"A15","G","A15C","A15C1","A15C2",5,5],[110,"12:00",15,6,"A15","G","A15C","A15C3","A15C4",6,6],[115,"12:00",15,7,"A15","G","A15D","A15D1","A15D2",7,7],[116,"12:00",15,8,"A15","G","A15D","A15D3","A15D4",8,8],[99,"12:20",15,1,"A15","G","A15A","A15A1","A15A3",1,2],[100,"12:20",15,2,"A15","G","A15A","A15A2","A15A4",1,2],[105,"12:20",15,3,"A15","G","A15B","A15B1","A15B3",3,4],[106,"12:20",15,4,"A15","G","A15B","A15B2","A15B4",3,4],[111,"12:20",15,5,"A15","G","A15C","A15C1","A15C3",5,6],[112,"12:20",15,6,"A15","G","A15C","A15C2","A15C4",5,6],[117,"12:20",15,7,"A15","G","A15D","A15D1","A15D3",7,8],[118,"12:20",15,8,"A15","G","A15D","A15D2","A15D4",7,8],[101,"12:40",15,1,"A15","G","A15A","A15A1","A15A4",1,2],[102,"12:40",15,2,"A15","G","A15A","A15A2","A15A3",1,2],[107,"12:40",15,3,"A15","G","A15B","A15B1","A15B4",3,4],[108,"12:40",15,4,"A15","G","A15B","A15B2","A15B3",3,4],[113,"12:40",15,5,"A15","G","A15C","A15C1","A15C4",5,6],[114,"12:40",15,6,"A15","G","A15C","A15C2","A15C3",5,6],[119,"12:40",15,7,"A15","G","A15D","A15D1","A15D4",7,8],[120,"12:40",15,8,"A15","G","A15D","A15D2","A15D3",7,8],[121,"13:00",15,1,"B17","G","B17A","B17A1","B17A2",1,1],[122,"13:00",15,2,"B17","G","B17A","B17A3","B17A4",2,2],[127,"13:00",15,3,"B17","G","B17B","B17B1","B17B2",3,3],[128,"13:00",15,4,"B17","G","B17B","B17B3","B17B4",4,4],[133,"13:00",15,5,"B17","G","B17C","B17C1","B17C2",5,5],[134,"13:00",15,6,"B17","G","B17C","B17C3","B17C4",6,6],[139,"13:00",15,7,"B17","G","B17D","B17D1","B17D2",7,7],[140,"13:00",15,8,"B17","G","B17D","B17D3","B17D4",8,8],[123,"13:20",15,1,"B17","G","B17A","B17A1","B17A3",1,2],[124,"13:20",15,2,"B17","G","B17A","B17A2","B17A4",1,2],[129,"13:20",15,3,"B17","G","B17B","B17B1","B17B3",3,4],[130,"13:20",15,4,"B17","G","B17B","B17B2","B17B4",3,4],[135,"13:20",15,5,"B17","G","B17C","B17C1","B17C3",5,6],[136,"13:20",15,6,"B17","G","B17C","B17C2","B17C4",5,6],[141,"13:20",15,7,"B17","G","B17D","B17D1","B17D3",7,8],[142,"13:20",15,8,"B17","G","B17D","B17D2","B17D4",7,8],[125,"13:40",15,1,"B17","G","B17A","B17A1","B17A4",1,2],[126,"13:40",15,2,"B17","G","B17A","B17A2","B17A3",1,2],[131,"13:40",15,3,"B17","G","B17B","B17B1","B17B4",3,4],[132,"13:40",15,4,"B17","G","B17B","B17B2","B17B3",3,4],[137,"13:40",15,5,"B17","G","B17C","B17C1","B17C4",5,6],[138,"13:40",15,6,"B17","G","B17C","B17C2","B17C3",5,6],[143,"13:40",15,7,"B17","G","B17D","B17D1","B17D4",7,8],[144,"13:40",15,8,"B17","G","B17D","B17D2","B17D3",7,8],[145,"14:00",15,1,"A15","G","A15E","A15E1","A15E2",1,1],[148,"14:00",15,2,"A15","G","A15F","A15F1","A15F2",2,2],[151,"14:00",15,3,"A15","G","A15G","A15G1","A15G2",3,3],[154,"14:00",15,4,"A15","G","A15H","A15H1","A15H2",4,4],[157,"14:00",15,5,"B17","G","B17E","B17E1","B17E2",5,5],[160,"14:00",15,6,"B17","G","B17F","B17F1","B17F2",6,6],[163,"14:00",15,7,"B17","G","B17G","B17G1","B17G2",7,7],[166,"14:00",15,8,"B17","G","B17H","B17H1","B17H2",8,8],[146,"14:20",15,1,"A15","G","A15E","A15E2","A15E3",1,1],[149,"14:20",15,2,"A15","G","A15F","A15F2","A15F3",2,2],[152,"14:20",15,3,"A15","G","A15G","A15G2","A15G3",3,3],[155,"14:20",15,4,"A15","G","A15H","A15H2","A15H3",4,4],[158,"14:20",15,5,"B17","G","B17E","B17E2","B17E3",5,5],[161,"14:20",15,6,"B17","G","B17F","B17F2","B17F3",6,6],[164,"14:20",15,7,"B17","G","B17G","B17G2","B17G3",7,7],[167,"14:20",15,8,"B17","G","B17H","B17H2","B17H3",8,8],[147,"14:40",15,1,"A15","G","A15E","A15E3","A15E1",1,1],[150,"14:40",15,2,"A15","G","A15F","A15F3","A15F1",2,2],[153,"14:40",15,3,"A15","G","A15G","A15G3","A15G1",3,3],[156,"14:40",15,4,"A15","G","A15H","A15H3","A15H1",4,4],[159,"14:40",15,5,"B17","G","B17E","B17E3","B17E1",5,5],[162,"14:40",15,6,"B17","G","B17F","B17F3","B17F1",6,6],[165,"14:40",15,7,"B17","G","B17G","B17G3","B17G1",7,7],[168,"14:40",15,8,"B17","G","B17H","B17H3","B17H1",8,8],[169,"15:00",15,7,"AF14","G","AF14A","AF14A1","AF14A2",7,7],[172,"15:00",15,8,"AF14","G","AF14B","AF14B1","AF14B2",8,8],[170,"15:20",15,7,"AF14","G","AF14A","AF14A2","AF14A3",7,7],[173,"15:20",15,8,"AF14","G","AF14B","AF14B2","AF14B3",8,8],[171,"15:40",15,7,"AF14","G","AF14A","AF14A3","AF14A1",7,7],[174,"15:40",15,8,"AF14","G","AF14B","AF14B3","AF14B1",8,8],[175,"16:00",20,1,"B16","C","B16-AB","G:B16A:1","G:B16B:1",1,1],[176,"16:00",20,2,"B16","C","B16-CD","G:B16C:1","G:B16D:1",2,2],[177,"16:00",20,3,"B16","C","B16-EF","G:B16E:1","G:B16F:1",3,3],[178,"16:00",20,4,"B16","C","B16-GH","G:B16G:1","G:B16H:1",4,4],[179,"16:00",20,5,"A14","C","A14-AB","G:A14A:1","G:A14B:1",5,5],[180,"16:00",20,6,"A14","C","A14-CD","G:A14C:1","G:A14D:1",6,6],[181,"16:00",20,7,"A14","C","A14-EF","G:A14E:1","G:A14F:1",7,7],[182,"16:00",20,8,"A14","C","A14-GH","G:A14G:1","G:A14H:1",8,8],[183,"16:30",20,1,"B17","C","B17-AB","G:B17A:1","G:B17B:1",1,1],[184,"16:30",20,2,"B17","C","B17-CD","G:B17C:1","G:B17D:1",2,2],[185,"16:30",20,3,"B17","C","B17-EF","G:B17E:1","G:B17F:1",3,3],[186,"16:30",20,4,"B17","C","B17-GH","G:B17G:1","G:B17H:1",4,4],[187,"16:30",20,5,"A15","C","A15-AB","G:A15A:1","G:A15B:1",5,5],[188,"16:30",20,6,"A15","C","A15-CD","G:A15C:1","G:A15D:1",6,6],[189,"16:30",20,7,"A15","C","A15-EF","G:A15E:1","G:A15F:1",7,7],[190,"16:30",20,8,"A15","C","A15-GH","G:A15G:1","G:A15H:1",8,8],[191,"17:00",35,1,"B16","S","B16-ABCD","W:B16-AB","W:B16-CD",1,1],[192,"17:00",35,2,"B16","S","B16-EFGH","W:B16-EF","W:B16-GH",2,2],[193,"17:00",35,3,"A14","S","A14-ABCD","W:A14-AB","W:A14-CD",3,3],[194,"17:00",35,4,"A14","S","A14-EFGH","W:A14-EF","W:A14-GH",4,4],[195,"17:00",35,7,"AF14","S","AF14-S1","G:AF14A:1","G:AF14B:2",7,7],[196,"17:00",35,8,"AF14","S","AF14-S2","G:AF14B:1","G:AF14A:2",8,8],[197,"17:45",35,1,"B17","S","B17-ABCD","W:B17-AB","W:B17-CD",1,1],[198,"17:45",35,2,"B17","S","B17-EFGH","W:B17-EF","W:B17-GH",2,2],[199,"17:45",35,3,"A15","S","A15-ABCD","W:A15-AB","W:A15-CD",3,3],[200,"17:45",35,4,"A15","S","A15-EFGH","W:A15-EF","W:A15-GH",4,4],[201,"18:45",35,1,"B16","F","B16-FINAL","W:B16-ABCD","W:B16-EFGH",1,1],[202,"18:45",35,2,"A14","F","A14-FINAL","W:A14-ABCD","W:A14-EFGH",2,2],[203,"19:30",35,1,"AF14","F","AF14-FINAL","W:AF14-S1","W:AF14-S2",1,1],[204,"20:15",35,1,"B17","F","B17-FINAL","W:B17-ABCD","W:B17-EFGH",1,1],[205,"20:15",35,2,"A15","F","A15-FINAL","W:A15-ABCD","W:A15-EFGH",2,2]]') x;
