import { useEffect, useState } from 'react'
import { useTorneo } from '../lib/datos'
import { Dragon } from '../componentes/Dragon'
import { BarraEstado, TablaGrupo, TarjetaPartido } from '../componentes/ui'
import { partidoActual } from './Publico'

/** Pantalla grande para proyectar: alterna el directo de los 8 campos y las clasificaciones. */
export function Tv() {
  const { partidos, categorias, equipos } = useTorneo()
  const [paso, setPaso] = useState(0)
  const [hora, setHora] = useState(new Date())
  useEffect(() => {
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setInterval(() => { setHora(new Date()); if (!quieto) setPaso((x) => x + 1) }, 20000)
    return () => clearInterval(t)
  }, [])
  const vistas = ['directo', ...categorias.map((c) => c.id)]
  const vista = vistas[paso % vistas.length]
  const cat = categorias.find((c) => c.id === vista)
  return (
    <div className="tv">
      <header className="tv-cab">
        <Dragon className="tv-dragon" />
        <div><p className="antetitulo">XVII Torneo</p><h1>San Jorge</h1></div>
        <p className="tv-hora">{hora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</p>
      </header>
      <BarraEstado />
      {!cat ? (
        <div className="rejilla tv-rejilla">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
            const p = partidoActual(partidos.filter((x) => x.campo_id === c))
            return p ? <TarjetaPartido key={c} p={p} /> : <div key={c} />
          })}
        </div>
      ) : (
        <>
          <h2 className="tv-titulo">Clasificaciones · {cat.nombre}</h2>
          <div className="rejilla tv-rejilla">
            {[...new Set(equipos.filter((e) => e.categoria_id === cat.id).map((e) => e.grupo))].sort().map((g) => (
              <TablaGrupo key={g} titulo={`Grupo ${g.replace(cat.id, '')}`} equipos={equipos.filter((e) => e.grupo === g)}
                partidos={partidos.filter((p) => p.grupo === g)} plazas={cat.plazas} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
