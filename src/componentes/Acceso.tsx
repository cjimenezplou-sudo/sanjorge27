import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Perfil } from '../lib/tipos'
import { DEMO } from '../lib/demo'

/** Pide usuario y contraseña y entrega el perfil (rol y campo) a la pantalla protegida. */
export function Acceso({ rol, children }: {
  rol: 'delegado' | 'superadmin'
  children: (perfil: Perfil, salir: () => void) => ReactNode
}) {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!sesion) { setPerfil(null); return }
    supabase.from('perfiles').select('*').eq('user_id', sesion.user.id).maybeSingle()
      .then(({ data }) => setPerfil((data as Perfil) ?? null))
  }, [sesion])

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true); setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password: clave })
    setEnviando(false)
    if (error) setError('Usuario o contraseña incorrectos.')
  }
  const salir = () => { void supabase.auth.signOut() }

  if (DEMO) {
    const demo: Perfil = { user_id: 'demo', nombre: 'Demo', rol, campo_id: rol === 'delegado' ? 3 : null }
    return <>{children(demo, () => { window.location.hash = '#/' })}</>
  }

  if (sesion === undefined) return <p className="cargando">Comprobando acceso…</p>
  if (!sesion) {
    return (
      <form className="tarjeta acceso" onSubmit={entrar}>
        <h1>{rol === 'delegado' ? 'Delegado de campo' : 'Organización'}</h1>
        <label>Correo<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    )
  }
  if (!perfil) return <p className="cargando">Cargando tu perfil…</p>
  if (rol === 'superadmin' && perfil.rol !== 'superadmin') {
    return <div className="tarjeta acceso"><p>Este usuario no es superadministrador.</p><button className="boton" onClick={salir}>Salir</button></div>
  }
  return <>{children(perfil, salir)}</>
}
