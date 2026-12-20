import { useEffect, useState } from 'react'
import { useTorneo } from '../lib/datos'
import { encolar, escuchar } from '../lib/cola'
import { horaPrevista } from '../lib/clasificacion'
import type { Partido, Perfil } from '../lib/tipos'
import { Acceso } from '../componentes/Acceso'
import { EstadoChip, etiquetaFase } from '../componentes/ui'

export function Delegado() {
  return (
    <Acceso rol="delegado">
      {(perfil, salir) => <PanelCampo perfil={perfil} salir={salir} />}
    </Acceso>
  )
}

function useCola() {
  const [estado, setEstado] = useState<{ n: number; error: string | null }>({ n: 0, error: null })
  useEffect(() => escuchar((n, error) => setEstado({ n, error })), [])
  return estado
}

export function PanelCampo({ perfil, salir, campoForzado }: { perfil: Perfil; salir?: () => void; campoForzado?: number }) {
  const { partidos, aplicarLocal } = useTorneo()
  const campo = campoForzado ?? perfil.campo_id!
  const cola = useCola()
  const [elegido, setElegido] = useState<string | null>(null)
  const [deshacer, setDeshacer] = useState<{ id: string; antes: Partial<Partido> } | null>(null)
  const [confirmar, setConfirmar] = useState(false)

  const delCampo = partidos.filter((p) => p.campo_id === campo && p.estado !== 'anulado')
  const auto = delCampo.find((p) => p.estado === 'en_juego' || p.estado === 'descanso') ?? delCampo.find((p) => p.estado === 'programado')
  const p = delCampo.find((x) => x.id === elegido) ?? auto
  const siguientes = delCampo.filter((x) => x.estado === 'programado' && x.id !== p?.id).slice(0, 3)

  useEffect(() => {
    if (!deshacer) return
    const t = setTimeout(() => setDeshacer(null), 10000)
    return () => clearTimeout(t)
  }, [deshacer])

  const cambiar = (cambios: Partial<Partido>) => {
    if (!p) return
    aplicarLocal(p.id, cambios)
    encolar(p.id, cambios)
  }

  const esKo = p?.fase !== 'Grupos'
  const empate = p && p.goles_local === p.goles_visitante
  const faltanPenaltis = !!(p && esKo && empate &&
    (p.penaltis_local == null || p.penaltis_visitante == null || p.penaltis_local === p.penaltis_visitante))

  const finalizar = () => {
    if (!p) return
    setDeshacer({ id: p.id, antes: { estado: p.estado } })
    cambiar({ estado: 'finalizado' })
    setConfirmar(false)
    setElegido(null)
  }

  return (
    <div className="delegado">
      <header className="cab-delegado">
        <div>
          <p className="antetitulo">Delegado</p>
          <h1>Campo {campo}</h1>
        </div>
        <div className="cab-derecha">
          <span className={`chip ${cola.n ? 'chip-alerta' : 'chip-ok'}`}>
            {cola.n ? `${cola.n} cambio${cola.n > 1 ? 's' : ''} sin enviar` : 'Sincronizado'}
          </span>
          {salir && <button type="button" className="boton secundario mini" onClick={salir}>Salir</button>}
        </div>
      </header>
      {cola.error && <p className="error" role="alert">La base de datos rechazó un cambio: {cola.error}</p>}

      {deshacer && (
        <div className="deshacer" role="status">
          Partido finalizado.
          <button type="button" onClick={() => {
            aplicarLocal(deshacer.id, deshacer.antes); encolar(deshacer.id, deshacer.antes)
            setElegido(deshacer.id); setDeshacer(null)
          }}>Deshacer</button>
        </div>
      )}

      {!p ? (
        <section className="tarjeta"><p>No quedan partidos en este campo. ¡Buen trabajo!</p></section>
      ) : (
        <section className="tarjeta marcador-delegado">
          <header className="tarjeta-cab">
            <span className="meta">{p.categoria_id} · {etiquetaFase(p)} · {horaPrevista(p)}</span>
            <EstadoChip p={p} />
          </header>
          {!p.local_id || !p.visitante_id ? (
            <p className="nota">Este cruce aún no tiene equipos: se rellenan solos cuando terminan los partidos anteriores.</p>
          ) : (
            <>
              <div className="dos-equipos">
                <Equipo nombre={p.local_id} goles={p.goles_local} activo={p.estado !== 'programado' && p.estado !== 'finalizado'}
                  mas={() => cambiar({ goles_local: p.goles_local + 1 })}
                  menos={() => cambiar({ goles_local: Math.max(0, p.goles_local - 1) })} />
                <Equipo nombre={p.visitante_id} goles={p.goles_visitante} activo={p.estado !== 'programado' && p.estado !== 'finalizado'}
                  mas={() => cambiar({ goles_visitante: p.goles_visitante + 1 })}
                  menos={() => cambiar({ goles_visitante: Math.max(0, p.goles_visitante - 1) })} />
              </div>

              {esKo && empate && p.estado !== 'programado' && (
                <div className="penaltis">
                  <p className="antetitulo">Penaltis</p>
                  <div className="dos-equipos">
                    <Contador valor={p.penaltis_local ?? 0} cambiar={(v) => cambiar({ penaltis_local: v, penaltis_visitante: p.penaltis_visitante ?? 0 })} />
                    <Contador valor={p.penaltis_visitante ?? 0} cambiar={(v) => cambiar({ penaltis_visitante: v, penaltis_local: p.penaltis_local ?? 0 })} />
                  </div>
                </div>
              )}

              <div className="acciones">
                {p.estado === 'programado' && <button type="button" className="boton grande" onClick={() => cambiar({ estado: 'en_juego' })}>Empezar partido</button>}
                {p.estado === 'en_juego' && <button type="button" className="boton secundario grande" onClick={() => cambiar({ estado: 'descanso' })}>Descanso</button>}
                {p.estado === 'descanso' && <button type="button" className="boton grande" onClick={() => cambiar({ estado: 'en_juego' })}>Reanudar</button>}
                {(p.estado === 'en_juego' || p.estado === 'descanso') && (
                  <button type="button" className="boton naranja grande" onClick={() => setConfirmar(true)}>Finalizar partido</button>
                )}
                {p.estado === 'finalizado' && <p className="nota">Partido finalizado {p.goles_local}–{p.goles_visitante}.</p>}
              </div>
            </>
          )}
        </section>
      )}

      {confirmar && p && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="conf-tit">
          <div className="tarjeta">
            <h2 id="conf-tit">¿Finalizar el partido?</h2>
            <p className="resultado-conf"><Nombre id={p.local_id} /> <b>{p.goles_local} – {p.goles_visitante}</b> <Nombre id={p.visitante_id} /></p>
            {faltanPenaltis && <p className="error">Es una eliminatoria empatada: apunta antes el resultado de los penaltis.</p>}
            <div className="acciones">
              <button type="button" className="boton secundario grande" onClick={() => setConfirmar(false)}>Volver</button>
              <button type="button" className="boton naranja grande" disabled={faltanPenaltis} onClick={finalizar}>Sí, finalizar</button>
            </div>
          </div>
        </div>
      )}

      {siguientes.length > 0 && (
        <section className="tarjeta">
          <h3>Siguientes en este campo</h3>
          <ul className="lista-partidos">
            {siguientes.map((s) => (
              <li key={s.id}>
                <span className="campo-num">{horaPrevista(s)}</span>
                <span className="vs"><Nombre id={s.local_id} fuente={s.local_fuente} /> vs <Nombre id={s.visitante_id} fuente={s.visitante_fuente} /></span>
                <button type="button" className="boton secundario mini" onClick={() => setElegido(s.id)}>Abrir</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="nota centro">Sin cobertura, los cambios se guardan en el móvil y se envían solos al volver la conexión.</p>
    </div>
  )
}

function Nombre({ id, fuente }: { id: string | null; fuente?: string | null }) {
  const { nombre } = useTorneo()
  return <>{nombre(id, fuente)}</>
}

function Equipo({ nombre, goles, activo, mas, menos }: { nombre: string; goles: number; activo: boolean; mas: () => void; menos: () => void }) {
  return (
    <div className="equipo-delegado">
      <p className="nombre-eq"><Nombre id={nombre} /></p>
      <p className="goles-grande" aria-live="polite">{goles}</p>
      <button type="button" className="boton grande" disabled={!activo} onClick={mas} aria-label="Sumar gol">+1 gol</button>
      <button type="button" className="boton secundario" disabled={!activo || goles === 0} onClick={menos} aria-label="Quitar gol">−1</button>
    </div>
  )
}

function Contador({ valor, cambiar }: { valor: number; cambiar: (v: number) => void }) {
  return (
    <div className="contador">
      <button type="button" className="boton secundario" onClick={() => cambiar(Math.max(0, valor - 1))} aria-label="Quitar penalti">−</button>
      <b>{valor}</b>
      <button type="button" className="boton secundario" onClick={() => cambiar(valor + 1)} aria-label="Sumar penalti">+</button>
    </div>
  )
}
