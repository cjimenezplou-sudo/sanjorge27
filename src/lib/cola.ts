// Cola de cambios del delegado para trabajar sin cobertura.
// Cada cambio guarda valores absolutos (no "+1"), así que reenviarlo es seguro.
// Se guarda en el móvil y se envía en orden en cuanto hay conexión.
import { supabase } from './supabase'
import type { Partido } from './tipos'
import { DEMO } from './demo'

export interface Cambio {
  id: string
  partido: string
  cambios: Partial<Partido>
  en: number
}

const CLAVE = 'sj27-cola'
type Oyente = (pendientes: number, error: string | null) => void
const oyentes = new Set<Oyente>()
let enviando = false
let ultimoError: string | null = null

function leer(): Cambio[] {
  try { return JSON.parse(localStorage.getItem(CLAVE) || '[]') } catch { return [] }
}
function guardar(c: Cambio[]) {
  try { localStorage.setItem(CLAVE, JSON.stringify(c)) } catch { /* sin almacenamiento */ }
  oyentes.forEach((o) => o(c.length, ultimoError))
}

export function pendientes() { return leer().length }

export function escuchar(o: Oyente) {
  oyentes.add(o)
  o(leer().length, ultimoError)
  return () => { oyentes.delete(o) }
}

export function encolar(partido: string, cambios: Partial<Partido>) {
  if (DEMO) return // en la demostración los cambios solo viven en pantalla
  const c = leer()
  c.push({ id: crypto.randomUUID(), partido, cambios, en: Date.now() })
  guardar(c)
  void enviar()
}

export async function enviar() {
  if (enviando) return
  enviando = true
  try {
    let c = leer()
    while (c.length) {
      const [primero] = c
      const { error } = await supabase.from('partidos').update(primero.cambios).eq('id', primero.partido)
      if (error) {
        const red = !error.code || /fetch|network|Failed/i.test(error.message)
        if (red) { ultimoError = null; break } // sin conexión: se reintenta luego
        ultimoError = error.message // rechazado por la base de datos: se descarta y se avisa
      } else ultimoError = null
      c = leer().filter((x) => x.id !== primero.id)
      guardar(c)
    }
  } catch {
    // red caída: se reintenta más tarde
  } finally {
    enviando = false
    oyentes.forEach((o) => o(leer().length, ultimoError))
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void enviar())
  setInterval(() => { if (leer().length) void enviar() }, 5000)
}
