import { Plano } from '../componentes/Plano'

const SERVICIOS = [
  ['Mesa de control', 'Junto a la pasarela. Entrega del listado de jugadores y licencias 30 minutos antes de cada bloque, y reclamaciones.'],
  ['Tablón de resultados', 'Junto al botiquín. Los resultados también se publican al momento en esta web.'],
  ['Vestuarios V1 a V6', 'Por el acceso a vestuarios, entre la restauración y la pasarela. Cámbiate y lleva la bolsa a tu campo.'],
  ['Vestuarios V7 y V8, duchas y árbitros', 'Junto a los campos 7 y 8.'],
  ['Botiquín', 'Entre la restauración y el tablón de resultados.'],
  ['Restauración y zona de juegos', 'Junto a la entrada principal.'],
  ['Foto', 'Junto al campo 3: el sitio para la foto de equipo.'],
]

const REGLAS: [string, string[]][] = [
  ['Juego', [
    'Fútbol 8 con las normas de la Real Federación Aragonesa de Fútbol. Balón del n.º 4.',
    'Máximo 14 jugadores en el acta de cada partido y dorsal fijo todo el torneo.',
    'Tres ventanas de cambio por equipo y partido (más un cambio extra por lesión).',
  ]],
  ['Clasificación de los grupos', [
    'Victoria 3 puntos, empate 1, derrota 0.',
    'Empate a puntos: 1.º diferencia general de goles, 2.º resultado entre los empatados, 3.º goles a favor, 4.º tanda de 3 penaltis (o sorteo).',
  ]],
  ['Eliminatorias', [
    'Cuartos y semifinales: si hay empate, directamente 3 penaltis.',
    'Finales: si hay empate, prórroga de 5 minutos y, si sigue, 3 penaltis.',
    'En los penaltis, si tras 3 lanzamientos sigue el empate, muerte súbita.',
  ]],
  ['Puntualidad y equipaciones', [
    'Preséntate en tu campo 5 minutos antes de la hora. Con 5 minutos de retraso se da el partido por perdido.',
    'Si las equipaciones se confunden, cambia el equipo visitante (el segundo nombrado); la organización facilita petos.',
    'Al terminar cada partido, deja el campo libre lo antes posible.',
  ]],
  ['Reclamaciones y trofeos', [
    'Reclamaciones por escrito en la mesa de control, como máximo 15 minutos después de publicarse el resultado. Las decide el Comité de Competición.',
    'La entrega de trofeos es en el Campo 1 al terminar las finales. Los finalistas deben quedarse hasta la clausura.',
  ]],
]

export function Info() {
  return (
    <>
      <div className="titular"><h1>Información</h1>
        <p>Plano del recinto, servicios y normas del torneo.</p></div>
      <section className="tarjeta">
        <h2>Plano del recinto</h2>
        <Plano />
      </section>
      <section className="tarjeta">
        <h2>Servicios</h2>
        <dl className="servicios">
          {SERVICIOS.map(([t, d]) => (<div key={t}><dt>{t}</dt><dd>{d}</dd></div>))}
        </dl>
      </section>
      <section className="tarjeta">
        <h2>Normas</h2>
        <p className="aviso-suave">Resumen del reglamento de la edición anterior. La organización confirmará los cambios para 2027.</p>
        {REGLAS.map(([t, ls]) => (
          <div key={t} className="bloque-norma">
            <h3>{t}</h3>
            <ul>{ls.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        ))}
      </section>
    </>
  )
}
