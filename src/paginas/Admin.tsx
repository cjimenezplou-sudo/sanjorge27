import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTorneo } from '../lib/datos'
import { supabase } from '../lib/supabase'
import { clasificar, horaPrevista } from '../lib/clasificacion'
import type { EstadoPartido, Partido, Perfil } from '../lib/tipos'
import { Acceso } from '../componentes/Acceso'
import { EstadoChip, etiquetaFase, Selector, TarjetaPartido } from '../componentes/ui'
import { partidoActual } from './Publico'
import { PanelCampo } from './Delegado'

type Vista = 'campos' | 'grupos' | 'partidos' | 'avisos' | 'cambios' | 'pruebas'

export function Admin() {
  return <Acceso rol="superadmin">{(perfil, salir) => <PanelAdmin perfil={perfil} salir={salir} />}</Acceso>
}

function PanelAdmin({ perfil, salir }: { perfil: Perfil; salir: () => void }) {
  const [vista, setVista] = useState<Vista>('campos')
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
  const c = categorias.find((x) => x.id === cat)
  if (!c) return null
  const grupos = [...new Set(equipos.filter((e) => e.categoria_id === c.id).map((e) => e.grupo))].sort()

  const confirmar = async (g: string, orden: string[]) => {
    const { error } = await supabase.rpc('confirmar_grupo', { p_grupo: g, p_orden: orden })
    if (error) avisar(`Error: ${error.message}`); else { avisar(`Grupo ${g} confirmado en el cuadro.`); void recargar() }
  }
  const desempate = async (id: string, v: number | null) => {
    const { error } = await supabase.from('equipos').update({ desempate: v }).eq('id', id)
    if (error) avisar(`Error: ${error.message}`); else void recargar()
  }

  return (
    <>
      <Selector etiqueta="Categoría" valor={cat} onCambio={setCat} opciones={categorias.map((x) => ({ valor: x.id, texto: x.id }))} />
      <p className="nota">Cuando un grupo termina, revisa la clasificación y pulsa «Confirmar» para colocar a los clasificados en el cuadro.</p>
      <div className="rejilla">
        {grupos.map((g) => {
          const eqs = equipos.filter((e) => e.grupo === g)
          const ps = partidos.filter((p) => p.grupo === g)
          const filas = clasificar(eqs, ps)
          const terminado = ps.every((p) => p.estado === 'finalizado' || p.estado === 'anulado')
          const colocados = partidos.filter((p) => (p.local_fuente?.startsWith(`G:${g}:`) && p.local_id) || (p.visitante_fuente?.startsWith(`G:${g}:`) && p.visitante_id)).length
          const dudas = filas.some((f) => f.sinResolver && f.pos <= c.plazas + 1)
          return (
            <section key={g} className="tarjeta">
              <header className="tarjeta-cab"><h3>Grupo {g.replace(c.id, '')}</h3>
                <span className={`chip ${colocados ? 'chip-ok' : terminado ? 'chip-vivo' : 'chip-prox'}`}>{colocados ? 'Confirmado' : terminado ? 'Listo para confirmar' : 'En juego'}</span></header>
              <ol className="orden">
                {filas.map((f) => (
                  <li key={f.equipo.id} className={f.pos <= c.plazas ? 'zona' : ''}>
                    {f.equipo.nombre} <small>{f.pts} pts · DG {f.dg} · GF {f.gf}</small>
                    {f.sinResolver && (
                      <label className="desempate">Desempate
                        <input type="number" min={1} max={4} value={f.equipo.desempate ?? ''}
                          onChange={(e) => desempate(f.equipo.id, e.target.value ? Number(e.target.value) : null)} />
                      </label>
                    )}
                  </li>
                ))}
              </ol>
              {dudas && <p className="error">Hay un empate total: anota el orden tras los penaltis o el sorteo (1 = primero).</p>}
              <button type="button" className="boton" disabled={!terminado || dudas}
                onClick={() => confirmar(g, filas.map((f) => f.equipo.id))}>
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
  const { partidos, nombre, aplicarLocal } = useTorneo()
  const [q, setQ] = useState('')
  const [editando, setEditando] = useState<Partido | null>(null)
  const lista = partidos.filter((p) => {
    const t = `${p.id} ${p.categoria_id} ${p.grupo ?? p.eliminatoria} ${nombre(p.local_id)} ${nombre(p.visitante_id)} campo ${p.campo_id}`.toLowerCase()
    return t.includes(q.toLowerCase())
  })
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    const { id, goles_local, goles_visitante, penaltis_local, penaltis_visitante, estado, incomparecencia, retraso_min } = editando
    const cambios = { goles_local, goles_visitante, penaltis_local, penaltis_visitante, estado, incomparecencia, retraso_min }
    const { error } = await supabase.from('partidos').update(cambios).eq('id', id)
    if (error) avisar(`Error: ${error.message}`)
    else { aplicarLocal(id, cambios); avisar(`Partido ${id} guardado.`); setEditando(null) }
  }
  const num = (v: string) => (v === '' ? null : Math.max(0, Number(v)))
  return (
    <>
      <label className="buscar">Buscar partido<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Equipo, grupo, campo…" /></label>
      {editando && (
        <form className="tarjeta editor" onSubmit={guardar}>
          <h3>{editando.id} · {editando.categoria_id} · {etiquetaFase(editando)} · Campo {editando.campo_id} · {horaPrevista(editando)}</h3>
          <p>{nombre(editando.local_id, editando.local_fuente)} vs {nombre(editando.visitante_id, editando.visitante_fuente)}</p>
          <div className="campos-form">
            <label>Goles local<input type="number" min={0} value={editando.goles_local} onChange={(e) => setEditando({ ...editando, goles_local: num(e.target.value) ?? 0 })} /></label>
            <label>Goles visitante<input type="number" min={0} value={editando.goles_visitante} onChange={(e) => setEditando({ ...editando, goles_visitante: num(e.target.value) ?? 0 })} /></label>
            <label>Penaltis local<input type="number" min={0} value={editando.penaltis_local ?? ''} onChange={(e) => setEditando({ ...editando, penaltis_local: num(e.target.value) })} /></label>
            <label>Penaltis visitante<input type="number" min={0} value={editando.penaltis_visitante ?? ''} onChange={(e) => setEditando({ ...editando, penaltis_visitante: num(e.target.value) })} /></label>
            <label>Estado
              <select value={editando.estado} onChange={(e) => setEditando({ ...editando, estado: e.target.value as EstadoPartido })}>
                {['programado', 'en_juego', 'descanso', 'finalizado', 'aplazado', 'anulado'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
              </select>
            </label>
            <label>Incomparecencia
              <select value={editando.incomparecencia ?? ''} onChange={(e) => setEditando({ ...editando, incomparecencia: (e.target.value || null) as Partido['incomparecencia'] })}>
                <option value="">No</option><option value="local">No se presentó el local</option><option value="visitante">No se presentó el visitante</option>
              </select>
            </label>
            <label>Retraso (min)<input type="number" value={editando.retraso_min} onChange={(e) => setEditando({ ...editando, retraso_min: Number(e.target.value) || 0 })} /></label>
          </div>
          <p className="nota">La incomparecencia solo marca el partido: el resultado lo pones tú.</p>
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={() => setEditando(null)}>Cancelar</button>
            <button className="boton">Guardar</button>
          </div>
        </form>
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
