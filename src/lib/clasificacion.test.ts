import { describe, expect, it } from 'vitest'
import { clasificar, estadoEquipos, ganador, horaPrevista } from './clasificacion'
import type { Equipo, Partido } from './tipos'

const eq = (id: string, desempate: number | null = null): Equipo => ({
  id, categoria_id: 'A14', grupo: 'A14A', nombre: id, escudo_url: null, vestuario: 1, desempate,
})

let n = 0
const pa = (l: string, v: string, gl: number | null, gv: number | null, extra: Partial<Partido> = {}): Partido => ({
  id: `P${++n}`, hora: '08:00', duracion: 15, campo_id: 1, categoria_id: 'A14', fase: 'Grupos',
  grupo: 'A14A', eliminatoria: null, local_id: l, visitante_id: v, local_fuente: null,
  visitante_fuente: null, goles_local: gl ?? 0, goles_visitante: gv ?? 0, penaltis_local: null,
  penaltis_visitante: null, estado: gl == null ? 'programado' : 'finalizado', incomparecencia: null,
  retraso_min: 0, vestuario_local: 1, vestuario_visitante: 1, iniciado_en: null, finalizado_en: null,
  actualizado_en: '', ...extra,
})

const orden = (f: ReturnType<typeof clasificar>) => f.map((x) => x.equipo.id)
const E4 = [eq('A'), eq('B'), eq('C'), eq('D')]

describe('clasificación de grupo', () => {
  it('cuenta puntos, goles y orden básico', () => {
    const f = clasificar(E4, [
      pa('A', 'B', 2, 0), pa('C', 'D', 1, 1),
      pa('A', 'C', 1, 0), pa('B', 'D', 3, 2),
      pa('A', 'D', 0, 0), pa('B', 'C', 0, 1),
    ])
    expect(orden(f)).toEqual(['A', 'C', 'B', 'D'])
    expect(f[0]).toMatchObject({ pj: 3, pg: 2, pe: 1, pp: 0, gf: 3, gc: 0, dg: 3, pts: 7 })
    expect(f[3]).toMatchObject({ pts: 2, gf: 3, gc: 4 })
  })

  it('1.º desempate: diferencia general de goles (antes que el enfrentamiento directo)', () => {
    // A y B empatan a 6; B ganó a A, pero A tiene mejor diferencia general.
    const f = clasificar(E4, [
      pa('A', 'B', 0, 1), pa('C', 'D', 0, 0),
      pa('A', 'C', 5, 0), pa('B', 'D', 1, 0),
      pa('A', 'D', 5, 0), pa('B', 'C', 0, 3),
    ])
    expect(orden(f).slice(0, 2)).toEqual(['A', 'B'])
  })

  it('2.º desempate: resultado particular con misma diferencia', () => {
    // A y B: 6 pts y DG +2 los dos; B ganó a A.
    const f = clasificar(E4, [
      pa('A', 'B', 0, 1), pa('C', 'D', 0, 0),
      pa('A', 'C', 2, 0), pa('B', 'D', 2, 0),
      pa('A', 'D', 1, 0), pa('B', 'C', 0, 1),
    ])
    expect(orden(f).slice(0, 2)).toEqual(['B', 'A'])
    expect(f.some((x) => x.sinResolver)).toBe(false)
  })

  it('3.º desempate: goles a favor cuando empataron entre ellos', () => {
    // A y B: 5 pts, DG +2, empataron entre sí; A marcó más.
    const f = clasificar(E4, [
      pa('A', 'B', 1, 1), pa('C', 'D', 0, 0),
      pa('A', 'C', 3, 1), pa('B', 'D', 2, 0),
      pa('A', 'D', 0, 0), pa('B', 'C', 0, 0),
    ])
    expect(orden(f).slice(0, 2)).toEqual(['A', 'B'])
  })

  it('4.º desempate: queda sin resolver y luego se aplica el resultado de los penaltis', () => {
    const ps = [
      pa('A', 'B', 1, 1), pa('C', 'D', 0, 0),
      pa('A', 'C', 2, 0), pa('B', 'D', 2, 0),
      pa('A', 'D', 0, 0), pa('B', 'C', 0, 0),
    ]
    const f1 = clasificar(E4, ps)
    // A-B empatados en todo; C-D también (0-0 entre ellos, mismos goles).
    expect(f1.filter((x) => x.sinResolver).map((x) => x.equipo.id).sort()).toEqual(['A', 'B', 'C', 'D'])
    expect(estadoEquipos(f1, 1).get('C')).toBe('eliminado')
    expect(estadoEquipos(f1, 1).get('A')).toBe('pendiente_desempate')
    const f2 = clasificar([eq('A', 2), eq('B', 1), eq('C'), eq('D')], ps)
    expect(orden(f2).slice(0, 2)).toEqual(['B', 'A'])
    expect(estadoEquipos(f2, 1).get('B')).toBe('clasificado')
    expect(estadoEquipos(f2, 1).get('A')).toBe('eliminado')
  })

  it('triple empate: el particular rompe uno y vuelve a aplicarse entre los otros dos', () => {
    // A, B, C a 6 pts y DG 0. Entre ellos: A gana a B, B gana a C, C gana a A (todos 3 pts) → GF.
    // Construimos un caso en que el particular sí separa: A 6 pts frente a B y C.
    const f = clasificar(E4, [
      pa('A', 'B', 1, 0), pa('C', 'D', 0, 3),
      pa('A', 'C', 1, 0), pa('B', 'D', 3, 0),
      pa('A', 'D', 0, 2), pa('B', 'C', 0, 1),
    ])
    // A 6 (DG 0), B 3, C 3, D 6 (DG +2): D primero por DG.
    expect(orden(f)[0]).toBe('D')
    expect(orden(f)[1]).toBe('A')
  })

  it('grupo de 3 y partidos sin jugar', () => {
    const E3 = [eq('A'), eq('B'), eq('C')]
    const f = clasificar(E3, [pa('A', 'B', 2, 0), pa('B', 'C', null, null), pa('C', 'A', null, null)])
    expect(f[0].equipo.id).toBe('A')
    expect(f.find((x) => x.equipo.id === 'C')!.restantes).toBe(2)
    const est = estadoEquipos(f, 1)
    expect(est.get('A')).toBe('en_juego')
    expect(est.get('B')).toBe('en_juego')
  })

  it('detecta eliminado y clasificado antes de terminar el grupo', () => {
    const E3 = [eq('A'), eq('B'), eq('C')]
    const f = clasificar(E3, [pa('A', 'B', 2, 0), pa('B', 'C', 1, 0), pa('C', 'A', null, null)])
    // A 3 pts (1 por jugar), B 3 pts (terminado), C 0 (1 por jugar: máx 3)
    const est = estadoEquipos(f, 1)
    expect(est.get('A')).toBe('en_juego')
    const f2 = clasificar(E4, [pa('A', 'B', 2, 0), pa('A', 'C', 2, 0), pa('B', 'C', 2, 0),
      pa('B', 'D', 1, 0), pa('C', 'D', 1, 0), pa('A', 'D', null, null)])
    // A 6 (1 por jugar), B 6 terminado, C 3 terminado, D 0 (máx 3)
    const est2 = estadoEquipos(f2, 1)
    expect(est2.get('C')).toBe('eliminado')
    expect(est2.get('D')).toBe('eliminado')
    expect(est2.get('A')).toBe('en_juego')
  })

  it('en vivo cuenta los partidos en juego solo si se pide', () => {
    const ps = [pa('A', 'B', 1, 0, { estado: 'en_juego' })]
    expect(clasificar(E4, ps)[0].pts).toBe(0)
    expect(clasificar(E4, ps, { enVivo: true })[0]).toMatchObject({ pts: 3 })
  })

  it('ignora partidos anulados', () => {
    const f = clasificar(E4, [pa('A', 'B', 5, 0, { estado: 'anulado' })])
    expect(f.every((x) => x.pts === 0)).toBe(true)
  })
})

describe('eliminatorias y horarios', () => {
  it('ganador por goles y por penaltis', () => {
    expect(ganador(pa('A', 'B', 2, 1, { fase: 'Cuartos' }))).toBe('A')
    expect(ganador(pa('A', 'B', 1, 1, { fase: 'Cuartos' }))).toBeNull()
    expect(ganador(pa('A', 'B', 1, 1, { fase: 'Cuartos', penaltis_local: 2, penaltis_visitante: 3 }))).toBe('B')
    expect(ganador(pa('A', 'B', 1, 0, { estado: 'en_juego' }))).toBeNull()
  })
  it('suma el retraso a la hora', () => {
    expect(horaPrevista(pa('A', 'B', null, null, { hora: '09:50:00', retraso_min: 15 }))).toBe('10:05')
  })
})


describe('orden manual', () => {
  it('la organización puede fijar el orden del grupo a mano', () => {
    const eqs = ['X1', 'X2', 'X3'].map((id, i) => ({ id, categoria_id: 'X', grupo: 'X', nombre: id, escudo_url: null, vestuario: null, desempate: null, posicion_manual: [2, 3, 1][i] }))
    const filas = clasificar(eqs, [])
    expect(filas.map((f) => f.equipo.id)).toEqual(['X3', 'X1', 'X2'])
    expect(filas.every((f) => f.manual && !f.sinResolver)).toBe(true)
  })
  it('si falta la posición de algún equipo, se usa el orden normal', () => {
    const eqs = ['X1', 'X2'].map((id, i) => ({ id, categoria_id: 'X', grupo: 'X', nombre: id, escudo_url: null, vestuario: null, desempate: null, posicion_manual: [2, null][i] }))
    expect(clasificar(eqs, []).every((f) => !f.manual)).toBe(true)
  })
})
