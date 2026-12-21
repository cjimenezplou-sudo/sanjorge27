import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTorneo } from '../lib/datos'
import { supabase } from '../lib/supabase'
import { clasificar, horaPrevista } from '../lib/clasificacion'
import type { EstadoPartido, Partido, Perfil } from '../lib/tipos'
import { Acceso } from '../componentes/Acceso'
import { EstadoChip, etiquetaFase, Selector, TarjetaPartido, Ventana } from '../componentes/ui'
import { partidoActual } from './Publico'
import { PanelCampo } from './Delegado'

type Vista = 'campos' | 'grupos' | 'partidos' | 'avisos' | 'cambios' | 'pruebas'
const VISTAS: Vista[] = ['campos', 'grupos', 'partidos', 'avisos', 'cambios', 'pruebas']

export function Admin() {
  return <Acceso rol="superadmin">{(perfil, salir) => <PanelAdmin perfil={perfil} salir={salir} />}</Acceso>
}

function PanelAdmin({ perfil, salir }: { perfil: Perfil; salir: () => void }) {
  // La sección va en la dirección (#/admin/partidos): al recargar o volver atrás sigues en el mismo sitio.
  const leer = (): Vista => {
    const v = window.location.hash.replace(/^#\/?admin\/?/, '') as Vista
    return VISTAS.includes(v) ? v : 'campos'
  }
  const [vista, setVistaEstado] = useState<Vista>(leer)
  useEffect(() => {
    const f = () => setVistaEstado(leer())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const setVista = (v: Vista) => { window.location.hash = `#/admin/${v}` }
  const [msg, setMsg] = useState<string | null>(null)
  const avisar = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000) }
  return (
    <div className="admin">
      <header className="cab-delegado">
        <div><p className="antetitulo">Organización</p><h1>Panel del torneo</h1></div>
        <button type="button" className="boton secundario mini" onClick={salir}>Salir</button>
      </header>
      <Selector etiqueta="Sección" valor={vista} onCambio={setVista} opciones={[
        { valor: 'campos', texto: 'Campos' }, { valor: 'grupos', texto: 'Clasificados' },
        { valor: 'partidos', texto: 'Partidos' }, { valor: 'avisos', texto: 'Avisos' }, { valor: 'cambios', texto: 'Registro' }, { valor: 'pruebas', texto: 'Pruebas' },
      ]} />
      {msg && <p className="aviso" role="status">{msg}</p>}
      {vista === 'campos' && <VistaCampos avisar={avisar} perfil={perfil} />}
      {vista === 'grupos' && <VistaGrupos avisar={avisar} />}
      {vista === 'partidos' && <VistaPartidos avisar={avisar} />}
      {vista === 'avisos' && <VistaAvisos avisar={avisar} />}
      {vista === 'cambios' && <VistaCambios />}
      {vista === 'pruebas' && <VistaPruebas avisar={avisar} />}
    </div>
  )
}

function retrasoDe(p: Partido | undefined) {
  if (!p) return 0
  const [h, m] = p.hora.split(':').map(Number)
  const ahora = new Date()
  const prevista = h * 60 + m + p.retraso_min
  const actual = ahora.getHours() * 60 + ahora.getMinutes()
  return p.estado === 'programado' ? Math.max(0, actual - prevista) : 0
}

function VistaCampos({ avisar, perfil }: { avisar: (m: string) => void; perfil: Perfil }) {
  const { partidos, recargar } = useTorneo()
  const [abierto, setAbierto] = useState<number | null>(null)
  const retrasar = async (campo: number, min: number) => {
    const { data, error } = await supabase.rpc('retrasar_campo', { p_campo: campo, p_minutos: min })
    if (error) avisar(`Error: ${error.message}`)
    else { avisar(`Campo ${campo}: ${min > 0 ? '+' : ''}${min} min en ${data} partidos pendientes.`); void recargar() }
  }
  if (abierto) {
    return (
      <>
        <button type="button" className="boton secundario mini" onClick={() => setAbierto(null)}>← Volver a los 8 campos</button>
        <PanelCampo perfil={perfil} campoForzado={abierto} />
      </>
    )
  }
  return (
    <div className="rejilla">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
        const ps = partidos.filter((p) => p.campo_id === c)
        const p = partidoActual(ps)
        const tarde = retrasoDe(p)
        const pendientes = ps.filter((x) => x.estado === 'programado').length
        return (
          <div key={c} className="admin-campo">
            {p ? <TarjetaPartido p={p} /> : <article className="tarjeta"><strong>Campo {c}</strong><p>Sin partidos</p></article>}
            <p className={`meta ${tarde > 5 ? 'retraso' : ''}`}>{tarde > 0 ? `Va ${tarde} min tarde · ` : ''}{pendientes} pendientes</p>
            <div className="acciones">
              <button type="button" className="boton secundario mini" onClick={() => retrasar(c, 5)}>+5 min</button>
              <button type="button" className="boton secundario mini" onClick={() => retrasar(c, -5)}>−5 min</button>
              <button type="button" className="boton mini" onClick={() => setAbierto(c)}>Llevar marcador</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function VistaGrupos({ avisar }: { avisar: (m: string) => void }) {
  const { categorias, equipos, partidos, recargar } = useTorneo()
  const [cat, setCat] = useState(categorias[0]?.id ?? '')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const c = categorias.find((x) => x.id === cat)
  if (!c) return null
  const grupos = [...new Set(equipos.filter((e) => e.categoria_id === c.id).map((e) => e.grupo))].sort()

  const confirmar = async (g: string, orden: string[]) => {
    const { error } = await supabase.rpc('confirmar_grupo', { p_grupo: g, p_orden: orden })
    if (error) avisar(`Error: ${error.message}`); else { avisar(`Grupo ${g} confirmado en el cuadro.`); void recargar() }
  }
  // Guarda el orden de todo el grupo (1, 2, 3…) o lo quita (null) para volver al automático.
  const fijarOrden = async (g: string, ids: string[] | null, todos: string[]) => {
    setOcupado(g)
    const res = await Promise.all((ids ?? todos).map((id, i) =>
      supabase.from('equipos').update({ posicion_manual: ids ? i + 1 : null }).eq('id', id)))
    setOcupado(null)
    const err = res.find((r) => r.error)?.error
    if (err) avisar(`Error: ${err.message}`)
    else { avisar(ids ? `Orden del grupo ${g} cambiado. Pulsa «Confirmar» para llevarlo al cuadro.` : `Grupo ${g}: vuelve el orden automático.`); void recargar() }
  }

  return (
    <>
      <Selector etiqueta="Categoría" valor={cat} onCambio={setCat} opciones={categorias.map((x) => ({ valor: x.id, texto: x.id }))} />
      <p className="nota">Puedes mover equipos con las flechas (por ejemplo, tras un sorteo o una sanción): el cambio se ve al momento en la web. Cuando el grupo termina, pulsa «Confirmar» para colocar a los clasificados en el cuadro.</p>
      <div className="rejilla">
        {grupos.map((g) => {
          const eqs = equipos.filter((e) => e.grupo === g)
          const ps = partidos.filter((p) => p.grupo === g)
          const filas = clasificar(eqs, ps)
          const ids = filas.map((f) => f.equipo.id)
          const manual = filas[0]?.manual
          const terminado = ps.every((p) => p.estado === 'finalizado' || p.estado === 'anulado')
          const colocados = partidos.filter((p) => (p.local_fuente?.startsWith(`G:${g}:`) && p.local_id) || (p.visitante_fuente?.startsWith(`G:${g}:`) && p.visitante_id)).length
          const dudas = filas.some((f) => f.sinResolver && f.pos <= c.plazas + 1)
          const mover = (i: number, d: -1 | 1) => {
            const n = [...ids]; [n[i], n[i + d]] = [n[i + d], n[i]]
            void fijarOrden(g, n, ids)
          }
          return (
            <section key={g} className="tarjeta">
              <header className="tarjeta-cab"><h3>Grupo {g.replace(c.id, '')}</h3>
                <span className={`chip ${colocados ? 'chip-ok' : terminado ? 'chip-vivo' : 'chip-prox'}`}>{colocados ? 'Confirmado' : terminado ? 'Listo para confirmar' : 'En juego'}</span></header>
              <ol className="orden">
                {filas.map((f, i) => (
                  <li key={f.equipo.id} className={`fila-orden${f.pos <= c.plazas ? ' zona' : ''}${f.sinResolver ? ' empate' : ''}`}>
                    <span className="orden-txt"><b>{f.pos}. {f.equipo.nombre}</b> <small>{f.pts} pts · DG {f.dg} · GF {f.gf}</small></span>
                    <span className="flechas">
                      <button type="button" disabled={i === 0 || ocupado === g} onClick={() => mover(i, -1)} aria-label={`Subir ${f.equipo.nombre}`}>▲</button>
                      <button type="button" disabled={i === filas.length - 1 || ocupado === g} onClick={() => mover(i, 1)} aria-label={`Bajar ${f.equipo.nombre}`}>▼</button>
                    </span>
                  </li>
                ))}
              </ol>
              {manual && <p className="nota manual">Orden fijado a mano. <button type="button" className="enlace" disabled={ocupado === g} onClick={() => fijarOrden(g, null, ids)}>Volver al automático</button></p>}
              {dudas && <p className="error">Empate total: ordénalos con las flechas según los penaltis o el sorteo.</p>}
              <button type="button" className="boton" disabled={!terminado || dudas}
                onClick={() => confirmar(g, ids)}>
                {colocados ? 'Volver a confirmar' : 'Confirmar clasificados'}
              </button>
            </section>
          )
        })}
      </div>
    </>
  )
}

function VistaPartidos({ avisar }: { avisar: (m: string) => void }) {
  const { partidos, equipos, campos, nombre, aplicarLocal } = useTorneo()
  const [q, setQ] = useState('')
  const [editando, setEditando] = useState<Partido | null>(null)
  const [guardando, setGuardando] = useState(false)
  const cerrar = useCallback(() => setEditando(null), [])
  const lista = partidos.filter((p) => {
    const t = `${p.id} ${p.categoria_id} ${p.grupo ?? p.eliminatoria} ${nombre(p.local_id)} ${nombre(p.visitante_id)} campo ${p.campo_id} c${p.campo_id} ${p.hora.slice(0, 5)}`.toLowerCase()
    return t.includes(q.toLowerCase())
  })
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    const { id, hora, campo_id, local_id, visitante_id, vestuario_local, vestuario_visitante, goles_local, goles_visitante, penaltis_local, penaltis_visitante, estado, incomparecencia, retraso_min } = editando
    if (local_id && local_id === visitante_id) { avisar('El local y el visitante no pueden ser el mismo equipo.'); return }
    const cambios = { hora, campo_id, local_id, visitante_id, vestuario_local, vestuario_visitante, goles_local, goles_visitante, penaltis_local, penaltis_visitante, estado, incomparecencia, retraso_min }
    setGuardando(true)
    const { error } = await supabase.from('partidos').update(cambios).eq('id', id)
    setGuardando(false)
    if (error) avisar(`Error: ${error.message}`)
    else { aplicarLocal(id, cambios); avisar(`Partido ${id} guardado.`); setEditando(null) }
  }
  const num = (v: string) => (v === '' ? null : Math.max(0, Number(v)))
  const ed = editando
  const set = (c: Partial<Partido>) => setEditando((x) => (x ? { ...x, ...c } : x))
  const delaCat = ed ? equipos.filter((x) => x.categoria_id === ed.categoria_id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) : []
  return (
    <>
      <label className="buscar">Buscar partido<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Equipo, grupo, campo (c3), hora (09:20)…" /></label>
      {ed && (
        <Ventana titulo={`Editar partido ${ed.id}`} cerrar={cerrar} ancha>
          <form className="editor" onSubmit={guardar}>
            <p className="nota">{ed.categoria_id} · {etiquetaFase(ed)}</p>
            <fieldset><legend>Equipos</legend>
              <div className="campos-form">
                <label className="doble">Local
                  <select value={ed.local_id ?? ''} onChange={(e) => set({ local_id: e.target.value || null })}>
                    <option value="">{ed.local_fuente ? `Por decidir (${nombre(null, ed.local_fuente)})` : 'Por decidir'}</option>
                    {delaCat.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {x.grupo.replace(ed.categoria_id, 'Grupo ')}</option>)}
                  </select>
                </label>
                <label className="doble">Visitante
                  <select value={ed.visitante_id ?? ''} onChange={(e) => set({ visitante_id: e.target.value || null })}>
                    <option value="">{ed.visitante_fuente ? `Por decidir (${nombre(null, ed.visitante_fuente)})` : 'Por decidir'}</option>
                    {delaCat.map((x) => <option key={x.id} value={x.id}>{x.nombre} · {x.grupo.replace(ed.categoria_id, 'Grupo ')}</option>)}
                  </select>
                </label>
              </div>
            </fieldset>
            <fieldset><legend>Resultado</legend>
              <div className="campos-form">
                <label>Goles local<input type="number" min={0} value={ed.goles_local} onChange={(e) => set({ goles_local: num(e.target.value) ?? 0 })} /></label>
                <label>Goles visitante<input type="number" min={0} value={ed.goles_visitante} onChange={(e) => set({ goles_visitante: num(e.target.value) ?? 0 })} /></label>
                <label>Penaltis local<input type="number" min={0} value={ed.penaltis_local ?? ''} onChange={(e) => set({ penaltis_local: num(e.target.value) })} /></label>
                <label>Penaltis visitante<input type="number" min={0} value={ed.penaltis_visitante ?? ''} onChange={(e) => set({ penaltis_visitante: num(e.target.value) })} /></label>
                <label>Estado
                  <select value={ed.estado} onChange={(e) => set({ estado: e.target.value as EstadoPartido })}>
                    {[['programado', 'Próximo'], ['en_juego', 'En juego'], ['descanso', 'Descanso'], ['finalizado', 'Final'], ['aplazado', 'Aplazado'], ['anulado', 'Anulado']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                </label>
                <label>Incomparecencia
                  <select value={ed.incomparecencia ?? ''} onChange={(e) => set({ incomparecencia: (e.target.value || null) as Partido['incomparecencia'] })}>
                    <option value="">No</option><option value="local">No se presentó el local</option><option value="visitante">No se presentó el visitante</option>
                  </select>
                </label>
              </div>
              <p className="nota">La incomparecencia solo marca el partido: el resultado lo pones tú.</p>
            </fieldset>
            <fieldset><legend>Hora, campo y vestuarios</legend>
              <div className="campos-form">
                <label>Hora<input type="time" step={300} value={ed.hora.slice(0, 5)} onChange={(e) => e.target.value && set({ hora: e.target.value })} /></label>
                <label>Retraso (min)<input type="number" value={ed.retraso_min} onChange={(e) => set({ retraso_min: Number(e.target.value) || 0 })} /></label>
                <label>Campo
                  <select value={ed.campo_id} onChange={(e) => set({ campo_id: Number(e.target.value) })}>
                    {campos.map((x) => <option key={x.id} value={x.id}>Campo {x.id}</option>)}
                  </select>
                </label>
                <label>Vestuario local<input type="number" min={1} value={ed.vestuario_local ?? ''} onChange={(e) => set({ vestuario_local: num(e.target.value) })} /></label>
                <label>Vestuario visitante<input type="number" min={1} value={ed.vestuario_visitante ?? ''} onChange={(e) => set({ vestuario_visitante: num(e.target.value) })} /></label>
              </div>
            </fieldset>
            <div className="acciones">
              <button type="button" className="boton secundario" onClick={cerrar}>Cancelar</button>
              <button className="boton" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </form>
        </Ventana>
      )}
      <ul className="lista-partidos">
        {lista.slice(0, 80).map((p) => (
          <li key={p.id}>
            <span className="campo-num">{horaPrevista(p)} · C{p.campo_id}</span>
            <span className="cat">{p.categoria_id} · {p.grupo ?? p.eliminatoria}</span>
            <span className="vs">{nombre(p.local_id, p.local_fuente)} <b>{p.goles_local}–{p.goles_visitante}</b> {nombre(p.visitante_id, p.visitante_fuente)}</span>
            <EstadoChip p={p} />
            <button type="button" className="boton secundario mini" onClick={() => setEditando(p)}>Editar</button>
          </li>
        ))}
      </ul>
      {lista.length > 80 && <p className="nota">Mostrando 80 de {lista.length}. Afina la búsqueda.</p>}
    </>
  )
}

function VistaAvisos({ avisar }: { avisar: (m: string) => void }) {
  const [texto, setTexto] = useState('')
  const [todos, setTodos] = useState<{ id: number; texto: string; activo: boolean }[]>([])
  const cargar = () => supabase.from('avisos').select('*').order('creado_en', { ascending: false }).then(({ data }) => setTodos(data ?? []))
  useEffect(() => { void cargar() }, [])
  const crear = async (e: FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('avisos').insert({ texto })
    if (error) avisar(`Error: ${error.message}`); else { setTexto(''); void cargar(); avisar('Aviso publicado en la web y la app.') }
  }
  const alternar = async (id: number, activo: boolean) => {
    await supabase.from('avisos').update({ activo }).eq('id', id); void cargar()
  }
  return (
    <>
      <form className="tarjeta" onSubmit={crear}>
        <label>Nuevo aviso para todos<input required maxLength={160} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="El Campo 3 va con 10 minutos de retraso" /></label>
        <button className="boton">Publicar aviso</button>
      </form>
      <ul className="lista-partidos">
        {todos.map((a) => (
          <li key={a.id}><span className="vs">{a.texto}</span>
            <button type="button" className="boton secundario mini" onClick={() => alternar(a.id, !a.activo)}>{a.activo ? 'Quitar' : 'Volver a mostrar'}</button></li>
        ))}
      </ul>
    </>
  )
}

function VistaCambios() {
  const [filas, setFilas] = useState<{ id: number; partido_id: string; en: string; antes: Partido; despues: Partido }[]>([])
  useEffect(() => {
    supabase.from('auditoria').select('*').order('en', { ascending: false }).limit(60).then(({ data }) => setFilas(data ?? []))
  }, [])
  const resumen = (p: Partido) => `${p.goles_local}–${p.goles_visitante}${p.penaltis_local != null ? ` (${p.penaltis_local}-${p.penaltis_visitante})` : ''} · ${p.estado}`
  return (
    <ul className="lista-partidos">
      {filas.map((f) => (
        <li key={f.id}>
          <span className="campo-num">{new Date(f.en).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
          <span className="cat">{f.partido_id}</span>
          <span className="vs">{resumen(f.antes)} → <b>{resumen(f.despues)}</b></span>
        </li>
      ))}
      {!filas.length && <li>Aún no hay cambios.</li>}
    </ul>
  )
}

function VistaPruebas({ avisar }: { avisar: (m: string) => void }) {
  const { recargar } = useTorneo()
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const reiniciar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    const { data, error } = await supabase.rpc('reiniciar_torneo')
    setEnviando(false)
    if (error) avisar(`Error: ${error.message}`)
    else { setTexto(''); await recargar(); avisar(`Torneo reiniciado: ${data} partidos a cero.`) }
  }
  return (
    <form className="tarjeta" onSubmit={reiniciar}>
      <h3>Reiniciar el torneo</h3>
      <p>Para usar después de cada prueba. Pone todos los marcadores a 0 y los partidos en «Próximo», vacía los cruces de cuartos, semis y finales, quita retrasos, desempates y avisos, y borra el registro de cambios.</p>
      <p className="error">No se puede deshacer. No lo uses el día del torneo.</p>
      <label>Escribe REINICIAR para confirmar<input value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" /></label>
      <button className="boton naranja" disabled={texto !== 'REINICIAR' || enviando}>{enviando ? 'Reiniciando…' : 'Reiniciar torneo'}</button>
    </form>
  )
}
