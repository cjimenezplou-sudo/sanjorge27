import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
// Plano del recinto (Ciudad Deportiva RZ), redibujado a partir del plano de la organización.
// Esquema no a escala. Puede resaltar un campo y un vestuario.

interface Props {
  campo?: number | null
  vestuario?: number | null
  compacto?: boolean
  /** Encuadra la vista en el campo y el vestuario resaltados (para miniaturas). */
  recorte?: boolean
}

type Caja = [x: number, y: number, w: number, h: number]

const CAMPOS: { id: number; caja: Caja }[] = [
  { id: 6, caja: [777, 217, 204, 146] }, { id: 5, caja: [777, 363, 204, 144] },
  { id: 8, caja: [1018, 122, 192, 198] }, { id: 7, caja: [1018, 320, 192, 197] },
  { id: 3, caja: [290, 841, 218, 159] }, { id: 4, caja: [290, 1000, 218, 159] },
  { id: 1, caja: [558, 837, 287, 165] }, { id: 2, caja: [558, 1002, 287, 165] },
]

const VESTUARIOS: { etiqueta: string; id?: number; caja: Caja }[] = [
  { etiqueta: 'T', caja: [566, 718, 30, 77] }, { etiqueta: 'V6', id: 6, caja: [602, 718, 30, 77] },
  { etiqueta: 'V5', id: 5, caja: [637, 718, 30, 77] }, { etiqueta: 'V4', id: 4, caja: [673, 718, 30, 77] },
  { etiqueta: 'A', caja: [709, 718, 30, 77] }, { etiqueta: 'V3', id: 3, caja: [745, 718, 30, 77] },
  { etiqueta: 'V2', id: 2, caja: [780, 718, 30, 77] }, { etiqueta: 'V1', id: 1, caja: [816, 718, 30, 77] },
  { etiqueta: 'V8', id: 8, caja: [1264, 262, 128, 55] }, { etiqueta: 'V7', id: 7, caja: [1264, 317, 128, 73] },
]

const ZONAS: { texto: string; caja: Caja; fondo: string; borde: string; tam?: number }[] = [
  { texto: 'ZONA JUEGOS', caja: [298, 185, 365, 300], fondo: '#FAE3A8', borde: '#D4A63A', tam: 34 },
  { texto: 'RESTAURACIÓN', caja: [289, 527, 279, 68], fondo: '#F8D3C5', borde: '#D9775A', tam: 26 },
  { texto: 'TABLÓN', caja: [661, 541, 144, 63], fondo: '#FFF3B8', borde: '#D4B23A', tam: 19 },
  { texto: 'MESA CONTROL', caja: [909, 713, 100, 68], fondo: '#D6F0D6', borde: '#3E8E3A', tam: 14 },
  { texto: 'FOTO', caja: [399, 802, 77, 33], fondo: '#FBE0EC', borde: '#C2557F', tam: 16 },
  { texto: 'DUCHAS', caja: [1264, 139, 128, 72], fondo: '#D9ECF7', borde: '#556', tam: 19 },
  { texto: 'ÁRBITROS', caja: [1264, 211, 128, 51], fondo: '#E8D5F0', borde: '#556', tam: 18 },
]

const NARANJA = '#E86D45'

function encuadre(campo?: number | null, vestuario?: number | null) {
  const cajas: Caja[] = []
  const c = CAMPOS.find((x) => x.id === campo)
  const v = VESTUARIOS.find((x) => x.id != null && x.id === vestuario)
  if (c) cajas.push(c.caja)
  if (v) cajas.push(v.caja)
  if (!cajas.length) return '170 90 1262 1120'
  const x0 = Math.min(...cajas.map((b) => b[0])) - 40
  const y0 = Math.min(...cajas.map((b) => b[1])) - 40
  const x1 = Math.max(...cajas.map((b) => b[0] + b[2])) + 40
  const y1 = Math.max(...cajas.map((b) => b[1] + b[3])) + 40
  const lado = Math.max(x1 - x0, y1 - y0)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  return `${cx - lado / 2} ${cy - lado / 2} ${lado} ${lado}`
}

export function Plano({ campo, vestuario, compacto, recorte }: Props) {
  const txt = (x: number, y: number, t: string, tam: number, color = '#0B1F5C', peso = 800) => (
    <text x={x} y={y} fontSize={tam} fontWeight={peso} fill={color} textAnchor="middle" dominantBaseline="central" fontFamily="Archivo, sans-serif">{t}</text>
  )
  const etiqueta = campo || vestuario
    ? `Plano del recinto: ${campo ? `campo ${campo} resaltado` : ''}${campo && vestuario ? ' y ' : ''}${vestuario ? `vestuario ${vestuario} resaltado` : ''}`
    : 'Plano del recinto del Torneo San Jorge'
  return (
    <figure className={`plano${compacto ? ' compacto' : ''}${recorte ? ' recorte' : ''}`}>
      <svg viewBox={recorte ? encuadre(campo, vestuario) : '170 90 1262 1120'} role="img" aria-label={etiqueta}>
        <rect x="172" y="95" width="1256" height="1110" rx="6" fill="#EDF2EA" stroke="#C9D9C4" strokeWidth="3" />
        {/* Entradas */}
        <rect x="204" y="254" width="54" height="108" rx="6" fill="#E3EAF7" stroke="#3B5BA8" strokeWidth="3" />
        <text x="231" y="308" fontSize="17" fontWeight="800" fill="#1B3FB8" textAnchor="middle" dominantBaseline="central" transform="rotate(-90 231 308)" fontFamily="Archivo, sans-serif">ENTRADA</text>
        <rect x="221" y="700" width="87" height="50" rx="6" fill="#E3EAF7" stroke="#3B5BA8" strokeWidth="3" />
        {txt(264, 725, 'ENTRADA', 16, '#1B3FB8')}
        {/* Zonas */}
        {ZONAS.map((z) => (
          <g key={z.texto}>
            <rect x={z.caja[0]} y={z.caja[1]} width={z.caja[2]} height={z.caja[3]} rx="10" fill={z.fondo} stroke={z.borde} strokeWidth="3" />
            {txt(z.caja[0] + z.caja[2] / 2, z.caja[1] + z.caja[3] / 2, z.texto, z.tam ?? 18)}
          </g>
        ))}
        {/* Botiquín */}
        <rect x="585" y="556" width="52" height="57" rx="6" fill="#FFFFFF" stroke="#C62828" strokeWidth="3" />
        <path d="M611 568 V601 M594 584 H628" stroke="#D32F2F" strokeWidth="11" />
        {txt(611, 632, 'Botiquín', 15, '#C62828', 600)}
        {/* Pasarela y accesos */}
        <rect x="855" y="528" width="50" height="262" fill="#DCD3C8" stroke="#A99" strokeWidth="2" />
        <text x="880" y="659" fontSize="20" fontWeight="800" fill="#0B1F5C" textAnchor="middle" dominantBaseline="central" transform="rotate(-90 880 659)" fontFamily="Archivo, sans-serif">PASARELA</text>
        <rect x="905" y="540" width="205" height="16" fill="#DCD3C8" stroke="#A99" strokeWidth="2" />
        <path d="M905 787 H1074" stroke="#888" strokeWidth="3" />
        {txt(600, 666, 'ACCESO VESTUARIOS', 20)}
        <rect x="502" y="686" width="43" height="98" fill="#DCD3C8" stroke="#A99" strokeWidth="2" />
        <path d="M523 694 V772 M516 764 L523 774 L530 764" stroke="#555" strokeWidth="2.5" fill="none" />
        {/* Vestuarios */}
        <rect x="554" y="705" width="296" height="103" rx="10" fill="#F4F4F4" stroke="#444" strokeWidth="3" />
        <rect x="1264" y="139" width="128" height="251" fill="none" stroke="#556" strokeWidth="3" />
        {VESTUARIOS.map((v) => {
          const on = v.id != null && v.id === vestuario
          const neutro = v.etiqueta === 'T' || v.etiqueta === 'A'
          return (
            <g key={v.etiqueta}>
              <rect x={v.caja[0]} y={v.caja[1]} width={v.caja[2]} height={v.caja[3]} rx="3"
                fill={on ? NARANJA : neutro ? '#FFF3D6' : '#FFFFFF'} stroke={on ? '#9B2C0C' : '#444'} strokeWidth={on ? 4 : 2} />
              {txt(v.caja[0] + v.caja[2] / 2, v.caja[1] + v.caja[3] / 2, v.etiqueta, v.caja[2] > 60 ? 20 : 17, on ? '#FFFFFF' : '#0B1F5C')}
            </g>
          )
        })}
        {/* Campos */}
        {CAMPOS.map((c) => {
          const on = c.id === campo
          return (
            <g key={c.id}>
              <rect x={c.caja[0]} y={c.caja[1]} width={c.caja[2]} height={c.caja[3]}
                fill={on ? NARANJA : '#8DC97A'} stroke={on ? '#9B2C0C' : '#3E8E3A'} strokeWidth={on ? 6 : 4} />
              <rect x={c.caja[0] + 7} y={c.caja[1] + 7} width={c.caja[2] - 14} height={c.caja[3] - 14} fill="none" stroke="#FFFFFF" strokeWidth="2.5" opacity="0.9" />
              {txt(c.caja[0] + c.caja[2] / 2, c.caja[1] + c.caja[3] / 2, `C${c.id}`, 40, on ? '#FFFFFF' : '#1F4D1A')}
            </g>
          )
        })}
        <rect x="905" y="818" width="240" height="337" fill="#8DC97A" stroke="#3E8E3A" strokeWidth="4" opacity="0.6" />
        {txt(1025, 972, 'Campo', 22, '#2F5A28', 500)}
        {txt(1025, 1000, '(sin nombre)', 22, '#2F5A28', 500)}
      </svg>
      {!compacto && !recorte && (
        <figcaption className="nota">
          Esquema no a escala.{campo ? ` En naranja: campo ${campo}${vestuario ? ` y vestuario ${vestuario}` : ''}.` : ''}
        </figcaption>
      )}
    </figure>
  )
}

/** Casilla "Campo N" o "Vestuario N" con el plano entero en pequeño (lo suyo en naranja).
 *  Al tocarla, el plano se abre en grande con lo mismo resaltado. */
export function DatoPlano({ tipo, numero }: { tipo: 'campo' | 'vestuario'; numero?: number | null }) {
  const [abierto, setAbierto] = useState(false)
  const cerrar = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!abierto) return
    cerrar.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])
  const nombre = tipo === 'campo' ? 'Campo' : 'Vestuario'
  const props = tipo === 'campo' ? { campo: numero } : { vestuario: numero }
  if (numero == null) return <div className="dato-plano"><div className="dato-texto"><span>{nombre}</span><b>—</b></div></div>
  return (
    <>
      <button type="button" className="dato-plano" onClick={() => setAbierto(true)}
        aria-label={`${nombre} ${numero}. Ver en el plano`}>
        <div className="dato-texto"><span>{nombre}</span><b>{numero}</b></div>
        <div className="dato-mini">
          <Plano {...props} compacto />
          <small>Ver plano</small>
        </div>
      </button>
      {abierto && createPortal(
        <div className="modal plano-modal" role="dialog" aria-modal="true" aria-label="Plano del recinto" onClick={() => setAbierto(false)}>
          <div className="tarjeta" onClick={(e) => e.stopPropagation()}>
            <header className="tarjeta-cab">
              <h2>{nombre} {numero}</h2>
              <button ref={cerrar} type="button" className="boton secundario mini" onClick={() => setAbierto(false)}>Cerrar</button>
            </header>
            <Plano {...props} />
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
