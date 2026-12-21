// Datos del torneo compartidos por toda la app, con actualización en directo.
// Si el canal en directo no está disponible (p. ej. se llena el cupo de conexiones
// del plan gratuito), se pasa solo a consultar cada 15 segundos.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from './supabase'
import type { Aviso, Campo, Categoria, Equipo, Partido } from './tipos'
import { DEMO, datosDemo } from './demo'

export type Conexion = 'cargando' | 'directo' | 'periodico' | 'sin_conexion'

interface Torneo {
  categorias: Categoria[]
  campos: Campo[]
  equipos: Equipo[]
  partidos: Partido[]
  avisos: Aviso[]
  conexion: Conexion
  actualizado: Date | null
  error: string | null
  equipo: (id: string | null) => Equipo | undefined
  nombre: (id: string | null, fuente?: string | null) => string
  recargar: () => Promise<void>
  aplicarLocal: (id: string, cambios: Partial<Partido>) => void
}

const Ctx = createContext<Torneo | null>(null)

const POLL_MS = 20000

function etiquetaFuente(f: string | null | undefined): string {
  if (!f) return 'Por decidir'
  const [tipo, a, b] = f.split(':')
  if (tipo === 'G') return `${b}.º grupo ${a.replace(/^(AF14|A14|A15|B16|B17)/, '')}`
  if (tipo === 'W') {
    const cruce = a.split('-')[1]
    if (cruce.length === 2) return `Ganador cuartos ${cruce[0]}-${cruce[1]}`
    if (cruce === 'ABCD' || cruce === 'S1') return 'Ganador semifinal 1'
    if (cruce === 'EFGH' || cruce === 'S2') return 'Ganador semifinal 2'
  }
  return f
}

export function TorneoProvider({ children }: { children: ReactNode }) {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [campos, setCampos] = useState<Campo[]>([])
  const [equipos, setEquipos] = useState<Equipo[]>([])
  const [partidos, setPartidos] = useState<Partido[]>([])
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [conexion, setConexion] = useState<Conexion>('cargando')
  const [actualizado, setActualizado] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const enDirecto = useRef(false)

  // Marca de tiempo del último cambio recibido: las consultas periódicas piden solo lo nuevo.
  const ultimo = useRef<string | null>(null)
  const marcar = (ps: Partido[]) => {
    for (const p of ps) if (!ultimo.current || p.actualizado_en > ultimo.current) ultimo.current = p.actualizado_en
  }

  const cargarAvisos = useCallback(async () => {
    const a = await supabase.from('avisos').select('*').eq('activo', true).order('creado_en', { ascending: false })
    if (a.error) throw a.error
    setAvisos(a.data as Aviso[])
  }, [])

  /** completo = todos los partidos; si no, solo los cambiados desde el último recibido. */
  const cargarVariables = useCallback(async (completo = false) => {
    if (completo || !ultimo.current) {
      const p = await supabase.from('partidos').select('*').order('hora').order('campo_id')
      if (p.error) throw p.error
      const ps = p.data as Partido[]
      ultimo.current = null
      marcar(ps)
      setPartidos(ps)
    } else {
      // 2 s de solape por si dos cambios llegan casi a la vez.
      const desde = new Date(new Date(ultimo.current).getTime() - 2000).toISOString()
      const p = await supabase.from('partidos').select('*').gt('actualizado_en', desde)
      if (p.error) throw p.error
      const nuevos = p.data as Partido[]
      if (nuevos.length) {
        marcar(nuevos)
        const porId = new Map(nuevos.map((x) => [x.id, x]))
        setPartidos((ps) => ps.map((x) => porId.get(x.id) ?? x))
      }
    }
    setActualizado(new Date())
    setError(null)
  }, [])

  const recargar = useCallback(async () => {
    try {
      const [c, cp, e] = await Promise.all([
        supabase.from('categorias').select('*').order('orden'),
        supabase.from('campos').select('*').order('id'),
        supabase.from('equipos').select('*').order('id'),
      ])
      if (c.error || cp.error || e.error) throw c.error ?? cp.error ?? e.error
      setCategorias(c.data as Categoria[])
      setCampos(cp.data as Campo[])
      setEquipos(e.data as Equipo[])
      await Promise.all([cargarVariables(true), cargarAvisos()])
    } catch (err) {
      setError('No se pudieron cargar los datos. Reintentando…')
      setConexion('sin_conexion')
      console.error(err)
    }
  }, [cargarVariables, cargarAvisos])

  useEffect(() => {
    if (DEMO) {
      const d = datosDemo()
      setCategorias(d.categorias); setCampos(d.campos); setEquipos(d.equipos)
      setPartidos(d.partidos); setAvisos(d.avisos); setConexion('directo'); setActualizado(new Date())
      return
    }
    recargar()
    const canal = supabase
      .channel('torneo')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partidos' }, (msg) => {
        const nuevo = msg.new as Partido
        if (!nuevo?.id) return
        marcar([nuevo])
        setPartidos((ps) => ps.map((p) => (p.id === nuevo.id ? nuevo : p)))
        setActualizado(new Date())
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'equipos' }, (msg) => {
        const nuevo = msg.new as Equipo
        if (!nuevo?.id) return
        setEquipos((es) => es.map((e) => (e.id === nuevo.id ? nuevo : e)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'avisos' }, () => {
        cargarAvisos().catch(() => {})
      })
      .subscribe((estado) => {
        enDirecto.current = estado === 'SUBSCRIBED'
        if (estado === 'SUBSCRIBED') {
          setConexion('directo')
          cargarVariables().catch(() => {}) // lo que cambió mientras conectaba
        } else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT' || estado === 'CLOSED') {
          setConexion('periodico')
        }
      })

    // Respaldo: consulta periódica (solo cambios) si no hay directo; revisión suave cada 2 min si lo hay.
    let n = 0
    const t = setInterval(() => {
      n++
      if (!enDirecto.current || n % 6 === 0) {
        Promise.all([cargarVariables(), n % 3 === 0 ? cargarAvisos() : null])
          .then(() => { if (!enDirecto.current) setConexion('periodico') })
          .catch(() => setConexion('sin_conexion'))
      }
    }, POLL_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') cargarVariables().catch(() => {}) }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      supabase.removeChannel(canal)
    }
  }, [recargar, cargarVariables, cargarAvisos])

  const porId = useMemo(() => new Map(equipos.map((e) => [e.id, e])), [equipos])
  const equipo = useCallback((id: string | null) => (id ? porId.get(id) : undefined), [porId])
  const nombre = useCallback(
    (id: string | null, fuente?: string | null) => (id ? porId.get(id)?.nombre ?? id : etiquetaFuente(fuente)),
    [porId],
  )
  const aplicarLocal = useCallback((id: string, cambios: Partial<Partido>) => {
    setPartidos((ps) => ps.map((p) => (p.id === id ? { ...p, ...cambios } : p)))
  }, [])

  const valor: Torneo = {
    categorias, campos, equipos, partidos, avisos, conexion, actualizado, error,
    equipo, nombre, recargar, aplicarLocal,
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useTorneo() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useTorneo fuera de TorneoProvider')
  return v
}
