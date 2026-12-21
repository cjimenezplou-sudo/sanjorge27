// Clasificación de grupos según el reglamento del Torneo San Jorge (dossier, punto 4.1):
//   3 puntos por victoria, 1 por empate, 0 por derrota.
//   Empate a puntos:
//     1.º diferencia general de goles
//     2.º resultado particular entre los empatados (si se han enfrentado)
//     3.º mayor número de goles a favor
//     4.º tanda de 3 penaltis o sorteo → lo registra el superadmin en equipos.desempate
// Si tras todo eso sigue el empate, la fila se marca como "sinResolver".

import type { Equipo, Partido } from './tipos'

export interface FilaClasificacion {
  equipo: Equipo
  pos: number
  pj: number
  pg: number
  pe: number
  pp: number
  gf: number
  gc: number
  dg: number
  pts: number
  restantes: number
  sinResolver: boolean
  /** El orden del grupo lo ha fijado la organización a mano. */
  manual?: boolean
}

export type EstadoEquipo = 'clasificado' | 'eliminado' | 'en_juego' | 'pendiente_desempate'

const cuenta = (p: Partido, enVivo: boolean) =>
  p.estado === 'finalizado' || (enVivo && (p.estado === 'en_juego' || p.estado === 'descanso'))

interface Stats {
  pj: number; pg: number; pe: number; pp: number; gf: number; gc: number; pts: number
}

function estadisticas(ids: Set<string>, partidos: Partido[], enVivo: boolean) {
  const s = new Map<string, Stats>()
  for (const id of ids) s.set(id, { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, pts: 0 })
  for (const p of partidos) {
    if (!cuenta(p, enVivo) || !p.local_id || !p.visitante_id) continue
    const l = s.get(p.local_id)
    const v = s.get(p.visitante_id)
    if (!l || !v) continue
    l.pj++; v.pj++
    l.gf += p.goles_local; l.gc += p.goles_visitante
    v.gf += p.goles_visitante; v.gc += p.goles_local
    if (p.goles_local > p.goles_visitante) { l.pg++; v.pp++; l.pts += 3 }
    else if (p.goles_local < p.goles_visitante) { v.pg++; l.pp++; v.pts += 3 }
    else { l.pe++; v.pe++; l.pts++; v.pts++ }
  }
  return s
}

/** Parte una lista ya ordenada en bloques de valores iguales según `clave`. */
function bloques<T>(xs: T[], clave: (x: T) => number): T[][] {
  const out: T[][] = []
  for (const x of xs) {
    const ult = out[out.length - 1]
    if (ult && clave(ult[0]) === clave(x)) ult.push(x)
    else out.push([x])
  }
  return out
}

export function clasificar(
  equipos: Equipo[],
  partidos: Partido[],
  opciones: { enVivo?: boolean } = {},
): FilaClasificacion[] {
  const enVivo = opciones.enVivo ?? false
  const ids = new Set(equipos.map((e) => e.id))
  const delGrupo = partidos.filter(
    (p) => p.fase === 'Grupos' && p.estado !== 'anulado' &&
      p.local_id && p.visitante_id && ids.has(p.local_id) && ids.has(p.visitante_id),
  )
  const st = estadisticas(ids, delGrupo, enVivo)
  const S = (e: Equipo) => st.get(e.id)!
  const sinResolver = new Set<string>()

  // Desempata un bloque de equipos con los mismos puntos.
  const resolver = (empatados: Equipo[]): Equipo[] => {
    if (empatados.length < 2) return empatados
    const out: Equipo[] = []
    // 1.º diferencia general de goles
    const porDg = [...empatados].sort((a, b) => (S(b).gf - S(b).gc) - (S(a).gf - S(a).gc))
    for (const b1 of bloques(porDg, (e) => S(e).gf - S(e).gc)) {
      if (b1.length < 2) { out.push(...b1); continue }
      out.push(...particular(b1))
    }
    return out
  }

  // 2.º resultado particular, aplicado de nuevo si el bloque se reduce; luego 3.º y 4.º.
  const particular = (b: Equipo[]): Equipo[] => {
    const sub = estadisticas(new Set(b.map((e) => e.id)), delGrupo, enVivo)
    const jugados = [...sub.values()].some((x) => x.pj > 0)
    const ord = [...b].sort((x, y) => sub.get(y.id)!.pts - sub.get(x.id)!.pts)
    const bs = jugados ? bloques(ord, (e) => sub.get(e.id)!.pts) : [ord]
    const out: Equipo[] = []
    for (const b2 of bs) {
      if (b2.length < 2) { out.push(...b2); continue }
      if (b2.length < b.length && jugados) { out.push(...particular(b2)); continue }
      // 3.º goles a favor
      const porGf = [...b2].sort((x, y) => S(y).gf - S(x).gf)
      for (const b3 of bloques(porGf, (e) => S(e).gf)) {
        if (b3.length < 2) { out.push(...b3); continue }
        // 4.º desempate manual (penaltis o sorteo)
        const conManual = b3.every((e) => e.desempate != null)
        if (conManual) out.push(...[...b3].sort((x, y) => x.desempate! - y.desempate!))
        else {
          b3.forEach((e) => sinResolver.add(e.id))
          out.push(...[...b3].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')))
        }
      }
    }
    return out
  }

  const porPts = [...equipos].sort((a, b) => S(b).pts - S(a).pts)
  let orden = bloques(porPts, (e) => S(e).pts).flatMap(resolver)
  // Orden fijado a mano por la organización: manda sobre todo lo demás.
  const manual = equipos.length > 0 && equipos.every((e) => e.posicion_manual != null)
  if (manual) {
    orden = [...equipos].sort((a, b) => a.posicion_manual! - b.posicion_manual!)
    sinResolver.clear()
  }

  return orden.map((e, i) => {
    const s = S(e)
    const restantes = delGrupo.filter(
      (p) => !cuenta(p, false) && (p.local_id === e.id || p.visitante_id === e.id),
    ).length
    return {
      equipo: e, pos: i + 1, ...s, dg: s.gf - s.gc, restantes,
      sinResolver: sinResolver.has(e.id), manual,
    }
  })
}

/** Situación de cada equipo respecto a las plazas de clasificación del grupo. */
export function estadoEquipos(filas: FilaClasificacion[], plazas: number): Map<string, EstadoEquipo> {
  const res = new Map<string, EstadoEquipo>()
  const terminado = filas.every((f) => f.restantes === 0)
  for (const f of filas) {
    if (terminado) {
      const enCorte = f.sinResolver && filas.some(
        (o) => o.sinResolver && o.pts === f.pts && (o.pos <= plazas) !== (f.pos <= plazas),
      )
      res.set(f.equipo.id, enCorte ? 'pendiente_desempate' : f.pos <= plazas ? 'clasificado' : 'eliminado')
      continue
    }
    const max = f.pts + 3 * f.restantes
    const otros = filas.filter((o) => o !== f)
    if (otros.filter((o) => o.pts > max).length >= plazas) res.set(f.equipo.id, 'eliminado')
    else if (otros.filter((o) => o.pts + 3 * o.restantes >= f.pts).length < plazas) res.set(f.equipo.id, 'clasificado')
    else res.set(f.equipo.id, 'en_juego')
  }
  return res
}

/** Ganador de una eliminatoria (null si no ha terminado o empate sin penaltis). */
export function ganador(p: Partido): string | null {
  if (p.estado !== 'finalizado') return null
  if (p.goles_local !== p.goles_visitante) return p.goles_local > p.goles_visitante ? p.local_id : p.visitante_id
  if (p.penaltis_local == null || p.penaltis_visitante == null || p.penaltis_local === p.penaltis_visitante) return null
  return p.penaltis_local > p.penaltis_visitante ? p.local_id : p.visitante_id
}

/** Hora real de inicio prevista, sumando el retraso acumulado del campo. */
export function horaPrevista(p: Partido): string {
  const [h, m] = p.hora.split(':').map(Number)
  const t = h * 60 + m + p.retraso_min
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
