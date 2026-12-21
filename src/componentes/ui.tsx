import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTorneo } from '../lib/datos'
import type { Conexion } from '../lib/datos'
import { clasificar, estadoEquipos, ganador, horaPrevista } from '../lib/clasificacion'
import type { Categoria, Equipo, Partido } from '../lib/tipos'

const ESTADOS: Record<string, { txt: string; cls: string }> = {
  programado: { txt: 'Próximo', cls: 'chip-prox' },
  en_juego: { txt: 'En juego', cls: 'chip-vivo' },
  descanso: { txt: 'Descanso', cls: 'chip-desc' },
  finalizado: { txt: 'Final', cls: 'chip-fin' },
  aplazado: { txt: 'Aplazado', cls: 'chip-alerta' },
  anulado: { txt: 'Anulado', cls: 'chip-alerta' },
}

export function EstadoChip({ p }: { p: Partido }) {
  const e = ESTADOS[p.estado]
  return <span className={`chip ${e.cls}`}>{p.estado === 'en_juego' && <span className="punto" aria-hidden="true" />}{e.txt}</span>
}

export const enMarcha = (p: Partido) => p.estado === 'en_juego' || p.estado === 'descanso'

export function etiquetaFase(p: Partido) {
  if (p.fase === 'Grupos') return `Grupo ${p.grupo!.replace(p.categoria_id, '')}`
  if (p.fase === 'Cuartos') return 'Cuartos de final'
  return p.fase === 'Final' ? 'Final' : 'Semifinal'
}

export function TarjetaPartido({ p, titulo, destacar }: { p: Partido; titulo?: ReactNode; destacar?: string | null }) {
  const { nombre } = useTorneo()
  const jugado = p.estado !== 'programado' && p.estado !== 'aplazado'
  const g = ganador(p)
  const fila = (id: string | null, fuente: string | null, goles: number, pen: number | null) => (
    <div className={`fila-equipo${destacar && id === destacar ? ' mio' : ''}${g && g === id ? ' gana' : ''}`}>
      <span className="nombre-eq">{nombre(id, fuente)}</span>
      <span className="goles">{jugado ? goles : '–'}{pen != null && <small> ({pen})</small>}</span>
    </div>
  )
  return (
    <article className={`tarjeta partido${enMarcha(p) ? ' vivo' : ''}`}>
      <header className="tarjeta-cab">
        <strong>{titulo ?? `Campo ${p.campo_id}`}</strong>
        <EstadoChip p={p} />
      </header>
      <p className="meta">{p.categoria_id} · {etiquetaFase(p)}</p>
      {fila(p.local_id, p.local_fuente, p.goles_local, p.penaltis_local)}
      {fila(p.visitante_id, p.visitante_fuente, p.goles_visitante, p.penaltis_visitante)}
      <p className="pie">
        {p.estado === 'programado'
          ? <>Empieza a las <b>{horaPrevista(p)}</b>{p.retraso_min > 0 && <span className="retraso"> (+{p.retraso_min} min)</span>}</>
          : p.vestuario_local === p.vestuario_visitante ? `Vestuario ${p.vestuario_local}` : `Vestuarios ${p.vestuario_local} y ${p.vestuario_visitante}`}
        {p.incomparecencia && <span className="retraso"> · Incomparecencia</span>}
      </p>
    </article>
  )
}

export function TablaGrupo({ equipos, partidos, plazas, destacar, titulo }: {
  equipos: Equipo[]; partidos: Partido[]; plazas: number; destacar?: string | null; titulo: string
}) {
  const filas = clasificar(equipos, partidos, { enVivo: true })
  const est = estadoEquipos(clasificar(equipos, partidos), plazas)
  const hayVivo = partidos.some(enMarcha)
  // El empate total solo se señala cuando el grupo ha terminado.
  const terminado = filas.every((f) => f.restantes === 0) && !hayVivo
  return (
    <section className="tarjeta tabla-grupo">
      <header className="tarjeta-cab">
        <h3>{titulo}</h3>
        {hayVivo && <span className="chip chip-vivo"><span className="punto" aria-hidden="true" />En vivo</span>}
      </header>
      <table>
        <thead>
          <tr><th>#</th><th className="izq">Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const e = est.get(f.equipo.id)
            return (
              <tr key={f.equipo.id} className={`${f.equipo.id === destacar ? 'mio' : ''} ${f.pos <= plazas ? 'zona' : ''}`}>
                <td>{f.pos}</td>
                <td className="izq">
                  {f.equipo.nombre}
                  {e === 'clasificado' && <span className="senal ok" title="Clasificado"> ✓</span>}
                  {terminado && f.sinResolver && <span className="senal duda" title="Empate pendiente de penaltis o sorteo"> *</span>}
                </td>
                <td>{f.pj}</td><td>{f.dg > 0 ? `+${f.dg}` : f.dg}</td><td><b>{f.pts}</b></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {terminado && filas.some((f) => f.sinResolver) && <p className="nota">* Empate total: se decide con 3 penaltis o sorteo.</p>}
    </section>
  )
}

export function Cuadro({ cat }: { cat: Categoria }) {
  const { partidos } = useTorneo()
  const ko = partidos.filter((p) => p.categoria_id === cat.id && p.fase !== 'Grupos')
  const columnas: [string, Partido[]][] = [
    ['Cuartos', ko.filter((p) => p.fase === 'Cuartos')],
    ['Semifinales', ko.filter((p) => p.fase === 'Semifinal')],
    ['Final', ko.filter((p) => p.fase === 'Final')],
  ]
  return (
    <div className="cuadro">
      {columnas.filter(([, ps]) => ps.length).map(([t, ps]) => (
        <div key={t} className="cuadro-col">
          <h4>{t}</h4>
          {ps.map((p) => <TarjetaPartido key={p.id} p={p} titulo={`${horaPrevista(p)} · Campo ${p.campo_id}`} />)}
        </div>
      ))}
    </div>
  )
}

const TXT_CONEXION: Record<Conexion, string> = {
  cargando: 'Conectando…',
  directo: 'En directo',
  periodico: 'Actualizando cada 20 s',
  sin_conexion: 'Sin conexión',
}

export function BarraEstado() {
  const { conexion, actualizado, avisos } = useTorneo()
  const [, tic] = useState(0)
  useEffect(() => { const t = setInterval(() => tic((x) => x + 1), 5000); return () => clearInterval(t) }, [])
  const hace = actualizado ? Math.max(0, Math.round((Date.now() - actualizado.getTime()) / 1000)) : null
  return (
    <>
      {avisos.map((a) => <p key={a.id} className="aviso" role="status">{a.texto}</p>)}
      <p className={`conexion con-${conexion}`}>
        <span className="punto" aria-hidden="true" /> {TXT_CONEXION[conexion]}
        {hace != null && conexion !== 'directo' && ` · actualizado hace ${hace} s`}
      </p>
    </>
  )
}

export function Selector<T extends string>({ valor, opciones, onCambio, etiqueta }: {
  valor: T; opciones: { valor: T; texto: string }[]; onCambio: (v: T) => void; etiqueta: string
}) {
  return (
    <div className="pildoras" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o.valor} type="button" aria-pressed={valor === o.valor}
          className={`pildora${valor === o.valor ? ' activa' : ''}`} onClick={() => onCambio(o.valor)}>
          {o.texto}
        </button>
      ))}
    </div>
  )
}

export function Cargando() {
  return <p className="cargando">Cargando el torneo…</p>
}

/** Ventana sobre la página (se cierra con Cerrar, tocando fuera o con Escape). */
export function Ventana({ titulo, cerrar, children, ancha }: { titulo: string; cerrar: () => void; children: ReactNode; ancha?: boolean }) {
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    boton.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    window.addEventListener('keydown', tecla)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = prev }
  }, [cerrar])
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar() }}>
      <div className={`tarjeta ventana${ancha ? ' ancha' : ''}`}>
        <header className="tarjeta-cab">
          <h2>{titulo}</h2>
          <button ref={boton} type="button" className="boton secundario mini" onClick={cerrar}>Cerrar</button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  )
}
