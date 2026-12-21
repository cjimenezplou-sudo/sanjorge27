import { useEffect, useState } from 'react'
import { TorneoProvider, useTorneo } from './lib/datos'
import { BarraEstado, Cargando } from './componentes/ui'
import { Campos, Cuadros, Directo, Grupos, Horarios, MiEquipo } from './paginas/Publico'
import { Delegado } from './paginas/Delegado'
import { Admin } from './paginas/Admin'
import { Tv } from './paginas/Tv'
import { Info } from './paginas/Info'

const SECCIONES = [
  { ruta: '', texto: 'En directo', C: Directo },
  { ruta: 'mi-equipo', texto: 'Mi equipo', C: MiEquipo },
  { ruta: 'horarios', texto: 'Horarios', C: Horarios },
  { ruta: 'clasificaciones', texto: 'Clasificaciones', C: Grupos },
  { ruta: 'cuadros', texto: 'Cuadros', C: Cuadros },
  { ruta: 'campos', texto: 'Campos', C: Campos },
  { ruta: 'info', texto: 'Info', C: Info },
]

function useRuta() {
  const leer = () => window.location.hash.replace(/^#\/?/, '')
  const [ruta, setRuta] = useState(leer)
  useEffect(() => {
    const f = () => { setRuta(leer()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return ruta
}

function Contenido() {
  const ruta = useRuta()
  const { categorias, error } = useTorneo()
  const base = import.meta.env.BASE_URL

  const raiz = ruta.split('/')[0]
  if (raiz === 'tv') return categorias.length ? <Tv /> : <Cargando />
  const privada = raiz === 'delegado' || raiz === 'admin'
  const sec = SECCIONES.find((s) => s.ruta === ruta) ?? SECCIONES[0]

  return (
    <>
      <header className="cabecera">
        <div className="cabecera-in">
          <a className="marca" href={privada ? `#/${raiz}` : '#/'}>
            <img src={`${base}escudo-rz.png`} alt="Real Zaragoza" width={28} height={48} />
            <span><small>XVII Torneo</small>San Jorge</span>
          </a>
          {privada && (
            <a className="ver-web" href="#/" target="_blank" rel="noopener">Ver la web pública ↗</a>
          )}
          {!privada && (
            <nav aria-label="Secciones">
              {SECCIONES.map((s) => (
                <a key={s.ruta} href={`#/${s.ruta}`} aria-current={s === sec ? 'page' : undefined}>{s.texto}</a>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main className="principal">
        {!privada && <BarraEstado />}
        {error && <p className="error">{error}</p>}
        {!categorias.length ? <Cargando /> : raiz === 'delegado' ? <Delegado /> : raiz === 'admin' ? <Admin /> : (
<sec.C />
        )}
      </main>
      <footer className="pie-web">
        <span>XVII Torneo San Jorge · 23 de abril de 2027 · Ciudad Deportiva Real Zaragoza</span>
        <span>Desarrollado por Patito Feo Estudio</span>
      </footer>
    </>
  )
}

export default function App() {
  return (
    <TorneoProvider>
      <Contenido />
    </TorneoProvider>
  )
}
