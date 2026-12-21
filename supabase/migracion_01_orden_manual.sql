-- Migración 01 (21-12-2026): orden manual de los grupos desde el panel.
alter table equipos add column if not exists posicion_manual smallint;

-- Los cambios de orden llegan al momento a la web.
do $$ begin
  alter publication supabase_realtime add table equipos;
exception when duplicate_object then null; end $$;

-- «Reiniciar torneo» también quita el orden manual.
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
