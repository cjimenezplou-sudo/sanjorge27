import { useMemo, useState } from 'react'
import { useTorneo } from '../lib/datos'
import { clasificar, estadoEquipos, horaPrevista } from '../lib/clasificacion'
import type { Partido } from '../lib/tipos'
import { Dragon } from '../componentes/Dragon'
import { Plano } from '../componentes/Plano'
import { Cuadro, enMarcha, etiquetaFase, Selector, TablaGrupo, TarjetaPartido } from '../componentes/ui'

const guardado = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* nada */ } }

function useCategoria() {
  const { categorias } = useTorneo()
  const [cat, setCat] = useState<string>(() => guardado('sj27-cat') ?? '')
  const actual = categorias.find((c) => c.id === cat) ?? categorias[0]
  return [actual, (v: string) => { setCat(v); guardar('sj27-cat', v) }] as const
}

/** Partido que toca mostrar en un campo: el que está en juego o el siguiente. */
export function partidoActual(ps: Partido[]) {
  return ps.find(enMarcha)
    ?? ps.find((p) => p.estado === 'programado')
    ?? [...ps].reverse().find((p) => p.estado === 'finalizado')
}

export function Directo() {
  const { partidos, categorias } = useTorneo()
  const [filtro, setFiltro] = useState('todas')
  const campos = [1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
    const ps = partidos.filter((p) => p.campo_id === c && (filtro === 'todas' || p.categoria_id === filtro))
    return { c, p: partidoActual(ps) }
  })
  return (
    <>
      <div className="titular con-dragon">
        <Dragon className="hero-dragon" />
        <div>
          <h1>En directo</h1>
          <p>Los 8 campos de la Ciudad Deportiva RZ, actualizados al momento.</p>
        </div>
      </div>
      <Selector etiqueta="Categoría" valor={filtro} onCambio={setFiltro}
        opciones={[{ valor: 'todas', texto: 'Todas' }, ...categorias.map((c) => ({ valor: c.id, texto: c.id }))]} />
      <div className="rejilla">
        {campos.map(({ c, p }) => p
          ? <TarjetaPartido key={c} p={p} />
          : <article key={c} className="tarjeta partido vacio"><header className="tarjeta-cab"><strong>Campo {c}</strong></header><p className="meta">Sin partidos {filtro !== 'todas' ? `de ${filtro}` : 'pendientes'}</p></article>)}
      </div>
    </>
  )
}

export function Horarios() {
  const { partidos, categorias, equipos, nombre } = useTorneo()
  const [cat, setCat] = useState('todas')
  const [campo, setCampo] = useState('todos')
  const [eq, setEq] = useState('')
  const lista = partidos.filter((p) =>
    (cat === 'todas' || p.categoria_id === cat) &&
    (campo === 'todos' || String(p.campo_id) === campo) &&
    (!eq || p.local_id === eq || p.visitante_id === eq))
  const horas = [...new Set(lista.map((p) => horaPrevista(p)))].sort()
  const eqsCat = equipos.filter((e) => cat === 'todas' || e.categoria_id === cat)
  const hayFiltros = cat !== 'todas' || campo !== 'todos' || eq !== ''
  const mio = equipos.find((e) => e.id === guardado('sj27-equipo'))
  const borrar = () => { setCat('todas'); setCampo('todos'); setEq('') }
  const soloMio = () => { if (mio) { setCat(mio.categoria_id); setCampo('todos'); setEq(mio.id) } }
  return (
    <>
      <div className="titular"><h1>Horarios</h1></div>
      <div className="filtros">
        <label>Categoría
          <select value={cat} onChange={(e) => { setCat(e.target.value); setEq('') }}>
            <option value="todas">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.nombre}</option>)}
          </select>
        </label>
        <label>Campo
          <select value={campo} onChange={(e) => setCampo(e.target.value)}>
            <option value="todos">Todos</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => <option key={c} value={c}>Campo {c}</option>)}
          </select>
        </label>
        <label>Equipo
          <select value={eq} onChange={(e) => setEq(e.target.value)}>
            <option value="">Todos</option>
            {eqsCat.map((e) => <option key={e.id} value={e.id}>{e.nombre} ({e.grupo})</option>)}
          </select>
        </label>
      </div>
      <div className="barra-filtros">
        <span className="contador-res">{lista.length} {lista.length === 1 ? 'partido' : 'partidos'}</span>
        {mio && eq !== mio.id && (
          <button type="button" className="boton secundario mini" onClick={soloMio}>Solo {mio.nombre}</button>
        )}
        {hayFiltros && (
          <button type="button" className="boton secundario mini" onClick={borrar}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            &nbsp;Borrar filtros
          </button>
        )}
      </div>
      {horas.map((h) => (
        <section key={h} className="bloque-hora">
          <h2>{h}</h2>
          <ul className="lista-partidos">
            {lista.filter((p) => horaPrevista(p) === h).map((p) => (
              <li key={p.id} className={enMarcha(p) ? 'vivo' : ''}>
                <span className="campo-num">C{p.campo_id}</span>
                <span className="cat">{p.categoria_id} · {etiquetaFase(p)}</span>
                <span className="vs">
                  {nombre(p.local_id, p.local_fuente)}
                  <b> {p.estado === 'programado' ? 'vs' : `${p.goles_local} – ${p.goles_visitante}`} </b>
                  {nombre(p.visitante_id, p.visitante_fuente)}
                </span>
                <span className="vest">Vest. {p.vestuario_local}{p.vestuario_visitante !== p.vestuario_local ? ` / ${p.vestuario_visitante}` : ''}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!horas.length && <p className="vacio">No hay partidos con estos filtros.</p>}
    </>
  )
}

export function Grupos() {
  const { categorias, equipos, partidos } = useTorneo()
  const [cat, setCat] = useCategoria()
  if (!cat) return null
  const grupos = [...new Set(equipos.filter((e) => e.categoria_id === cat.id).map((e) => e.grupo))].sort()
  return (
    <>
      <div className="titular"><h1>Clasificaciones</h1>
        <p>{cat.plazas === 1 ? 'Pasa a cuartos el 1.º de cada grupo.' : `Pasan a semifinales los ${cat.plazas} primeros de cada grupo.`}</p></div>
      <Selector etiqueta="Categoría" valor={cat.id} onCambio={setCat} opciones={categorias.map((c) => ({ valor: c.id, texto: c.id }))} />
      <div className="rejilla">
        {grupos.map((g) => (
          <TablaGrupo key={g} titulo={`Grupo ${g.replace(cat.id, '')}`}
            equipos={equipos.filter((e) => e.grupo === g)}
            partidos={partidos.filter((p) => p.grupo === g)} plazas={cat.plazas} />
        ))}
      </div>
    </>
  )
}

export function Cuadros() {
  const { categorias } = useTorneo()
  const [cat, setCat] = useCategoria()
  if (!cat) return null
  return (
    <>
      <div className="titular"><h1>Cuadros finales</h1><p>{cat.nombre}</p></div>
      <Selector etiqueta="Categoría" valor={cat.id} onCambio={setCat} opciones={categorias.map((c) => ({ valor: c.id, texto: c.id }))} />
      <Cuadro cat={cat} />
    </>
  )
}

export const mapa = (lat: number | null, lng: number | null) =>
  lat != null && lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : null

export function Campos() {
  const { campos, partidos } = useTorneo()
  const [sel, setSel] = useState<number | null>(null)
  return (
    <>
      <div className="titular"><h1>Campos y vestuarios</h1>
        <p>Ciudad Deportiva del Real Zaragoza. Cada campo tiene su vestuario con el mismo número: C1 → V1, C2 → V2…</p></div>
      <section className="tarjeta"><Plano campo={sel} vestuario={sel} /></section>
      <div className="rejilla">
        {campos.map((c) => {
          const p = partidoActual(partidos.filter((x) => x.campo_id === c.id))
          const url = mapa(c.lat, c.lng)
          return (
            <article key={c.id} className={`tarjeta${sel === c.id ? ' sel' : ''}`}>
              <header className="tarjeta-cab"><strong>{c.nombre}</strong><span className="chip chip-prox">Vestuario {c.id}</span></header>
              {c.notas && <p className="meta">{c.notas}</p>}
              {p && <p className="meta">Ahora: {p.categoria_id} · {etiquetaFase(p)} ({horaPrevista(p)})</p>}
              <div className="acciones">
                <button type="button" className="boton secundario mini" aria-pressed={sel === c.id} onClick={() => setSel(sel === c.id ? null : c.id)}>
                  {sel === c.id ? 'Quitar del plano' : 'Ver en el plano'}
                </button>
                {url && <a className="boton mini" href={url} target="_blank" rel="noreferrer">Cómo llegar</a>}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

export function MiEquipo() {
  const { categorias, equipos, partidos, campos, equipo, nombre } = useTorneo()
  const [id, setId] = useState<string | null>(() => guardado('sj27-equipo'))
  const [catSel, setCatSel] = useState<string>('')
  const mio = equipo(id)
  const elegir = (v: string) => { setId(v); guardar('sj27-equipo', v) }

  const datos = useMemo(() => {
    if (!mio) return null
    const suyos = partidos.filter((p) => p.local_id === mio.id || p.visitante_id === mio.id)
    const proximo = suyos.find((p) => p.estado === 'programado' || enMarcha(p))
    const cat = categorias.find((c) => c.id === mio.categoria_id)!
    const delGrupo = equipos.filter((e) => e.grupo === mio.grupo)
    const filas = clasificar(delGrupo, partidos.filter((p) => p.grupo === mio.grupo))
    const est = estadoEquipos(filas, cat.plazas).get(mio.id)
    // Clasificado pero aún sin colocar en el cuadro: su cruce según la posición actual.
    const pos = filas.find((f) => f.equipo.id === mio.id)?.pos
    const cruce = !proximo && est === 'clasificado'
      ? partidos.find((p) => p.local_fuente === `G:${mio.grupo}:${pos}` || p.visitante_fuente === `G:${mio.grupo}:${pos}`)
      : undefined
    return { proximo, suyos, cat, delGrupo, est, cruce }
  }, [mio, partidos, categorias, equipos])

  if (!mio || !datos) {
    const cat = categorias.find((c) => c.id === catSel)
    return (
      <>
        <div className="titular"><h1>Mi equipo</h1><p>Elige tu categoría y tu equipo. Lo recordaremos en este móvil.</p></div>
        <Selector etiqueta="Categoría" valor={catSel} onCambio={setCatSel} opciones={categorias.map((c) => ({ valor: c.id, texto: c.nombre }))} />
        {cat && (
          <div className="lista-equipos">
            {equipos.filter((e) => e.categoria_id === cat.id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((e) => (
              <button key={e.id} type="button" className="boton-equipo" onClick={() => elegir(e.id)}>
                {e.nombre} <small>Grupo {e.grupo.replace(cat.id, '')}</small>
              </button>
            ))}
          </div>
        )}
      </>
    )
  }

  const { proximo, suyos, cat, delGrupo, est, cruce } = datos
  const campo = proximo && campos.find((c) => c.id === proximo.campo_id)
  const url = campo && mapa(campo.lat, campo.lng)
  const vest = proximo && (proximo.local_id === mio.id ? proximo.vestuario_local : proximo.vestuario_visitante)
  const rival = proximo && (proximo.local_id === mio.id ? nombre(proximo.visitante_id, proximo.visitante_fuente) : nombre(proximo.local_id, proximo.local_fuente))
  const TXT = { clasificado: 'Clasificado', eliminado: 'Eliminado', en_juego: 'Todo por decidir', pendiente_desempate: 'Pendiente de desempate' } as const
  return (
    <>
      <div className="cabecera-equipo">
        <div>
          <p className="antetitulo">Mi equipo · {cat.nombre} · Grupo {mio.grupo.replace(cat.id, '')}</p>
          <h1>{mio.nombre}</h1>
        </div>
        <button type="button" className="boton secundario" onClick={() => { setId(null); setCatSel(mio.categoria_id) }}>Cambiar</button>
      </div>
      {est && <p className={`estado-equipo est-${est}`}>{TXT[est]}</p>}
      {proximo ? (
        <section className="tarjeta proximo">
          <header className="tarjeta-cab"><span className="antetitulo">{enMarcha(proximo) ? 'Jugando ahora' : 'Próximo partido'}</span><span className="hora-grande">{horaPrevista(proximo)}</span></header>
          <p className="rival">vs {rival}</p>
          <p className="meta">{etiquetaFase(proximo)}{proximo.retraso_min > 0 && <span className="retraso"> · {proximo.retraso_min} min de retraso</span>}</p>
          <div className="dato-doble">
            <div><span>Campo</span><b>{proximo.campo_id}</b></div>
            <div><span>Vestuario</span><b>{vest}</b></div>
          </div>
          {enMarcha(proximo) && <TarjetaPartido p={proximo} destacar={mio.id} />}
          <Plano campo={proximo.campo_id} vestuario={vest} compacto />
          <p className="nota">En naranja, tu campo (C{proximo.campo_id}) y tu vestuario (V{vest}).</p>
          {url ? <a className="boton" href={url} target="_blank" rel="noreferrer">Cómo llegar al campo</a> : !enMarcha(proximo) && <p className="nota">Preséntate en el campo 5 minutos antes de la hora.</p>}
        </section>
      ) : cruce ? (
        <section className="tarjeta proximo">
          <header className="tarjeta-cab"><span className="antetitulo">{etiquetaFase(cruce)}</span><span className="hora-grande">{horaPrevista(cruce)}</span></header>
          <p className="rival">¡Enhorabuena! Juegas la siguiente fase.</p>
          <div className="dato-doble">
            <div><span>Campo</span><b>{cruce.campo_id}</b></div>
            <div><span>Vestuario</span><b>{cruce.vestuario_local}</b></div>
          </div>
          <p className="nota">El rival aparecerá en cuanto la organización confirme los grupos.</p>
        </section>
      ) : <section className="tarjeta"><p>No tienes más partidos programados. ¡Gracias por participar!</p></section>}
      <section className="tarjeta">
        <h3>Tus partidos</h3>
        <ul className="lista-partidos mis-partidos">
          {suyos.map((p) => {
            const local = p.local_id === mio.id
            const rivalP = local ? nombre(p.visitante_id, p.visitante_fuente) : nombre(p.local_id, p.local_fuente)
            const jugado = p.estado === 'finalizado' || enMarcha(p)
            const gf = local ? p.goles_local : p.goles_visitante
            const gc = local ? p.goles_visitante : p.goles_local
            return (
              <li key={p.id} className={enMarcha(p) ? 'vivo' : ''}>
                <span className="campo-num">{horaPrevista(p)}</span>
                <span className="vs">vs {rivalP}{p.fase !== 'Grupos' && <small className="cat"> · {etiquetaFase(p)}</small>}</span>
                {jugado
                  ? <b className={`marcador-mio ${p.estado === 'finalizado' ? (gf > gc ? 'gana' : gf < gc ? 'pierde' : '') : ''}`}>{gf} – {gc}</b>
                  : <span className="vest">Campo {p.campo_id} · Vest. {local ? p.vestuario_local : p.vestuario_visitante}</span>}
                {enMarcha(p) && <span className="chip chip-vivo"><span className="punto" aria-hidden="true" />{p.estado === 'descanso' ? 'Descanso' : 'En juego'}</span>}
              </li>
            )
          })}
        </ul>
      </section>
      <TablaGrupo titulo={`Grupo ${mio.grupo.replace(cat.id, '')}`} equipos={delGrupo}
        partidos={partidos.filter((p) => p.grupo === mio.grupo)} plazas={cat.plazas} destacar={mio.id} />
      <Cuadro cat={cat} />
    </>
  )
}
