// Modo demostración (VITE_DEMO=1): usa el cuadrante real con resultados INVENTADOS,
// sin conectarse a la base de datos. Solo sirve para enseñar la app.
import torneo from '../data-torneo.json'
import type { Campo, Categoria, Equipo, Partido } from './tipos'

export const DEMO = import.meta.env.VITE_DEMO === '1'

function fuente(txt: string) {
  const g = txt.match(/^(\d)\.º (\w+)$/)
  if (g) return `G:${g[2]}:${g[1]}`
  return 'W:' + txt.replace(/^Ganador /, '')
}

export function datosDemo() {
  const categorias: Categoria[] = torneo.categorias.map((c, i) => ({ ...c, orden: i + 1, plazas: c.id === 'AF14' ? 2 : 1 }))
  const campos: Campo[] = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, nombre: `Campo ${id}`, direccion: null, lat: null, lng: null, notas: null }))
  const equipos: Equipo[] = torneo.equipos.map((e) => ({
    id: e.id, categoria_id: e.categoria, grupo: e.grupo, nombre: e.nombre, escudo_url: null, vestuario: e.vestuario, desempate: null,
  }))
  let semilla = 7
  const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280 }
  const gol = () => Math.floor(azar() * azar() * 5)
  const partidos: Partido[] = torneo.partidos.map((p, i) => {
    const g = p.fase === 'Grupos'
    const estado = i < 96 ? 'finalizado' : i < 104 ? (i % 3 === 0 ? 'descanso' : 'en_juego') : 'programado'
    const jugado = estado !== 'programado' && g
    return {
      id: p.id, hora: p.hora, duracion: p.duracion, campo_id: p.campo, categoria_id: p.categoria,
      fase: p.fase as Partido['fase'], grupo: (p as { grupo?: string }).grupo ?? null,
      eliminatoria: (p as { eliminatoria?: string }).eliminatoria ?? null,
      local_id: g ? p.local : null, visitante_id: g ? p.visitante : null,
      local_fuente: g ? null : fuente(p.local), visitante_fuente: g ? null : fuente(p.visitante),
      goles_local: jugado ? gol() : 0, goles_visitante: jugado ? gol() : 0,
      penaltis_local: null, penaltis_visitante: null,
      estado: (g ? estado : 'programado') as Partido['estado'], incomparecencia: null,
      retraso_min: p.campo === 3 && estado === 'programado' ? 10 : 0,
      vestuario_local: p.vestuario_local, vestuario_visitante: p.vestuario_visitante,
      iniciado_en: null, finalizado_en: null, actualizado_en: new Date().toISOString(),
    }
  })
  const avisos = [{ id: 1, texto: 'DEMOSTRACIÓN · Los resultados son inventados. Campo 3 con 10 min de retraso.', activo: true, creado_en: '' }]
  return { categorias, campos, equipos, partidos, avisos }
}
