export type EstadoPartido =
  | 'programado'
  | 'en_juego'
  | 'descanso'
  | 'finalizado'
  | 'aplazado'
  | 'anulado'

export type Fase = 'Grupos' | 'Cuartos' | 'Semifinal' | 'Final'

export interface Categoria {
  id: string
  nombre: string
  orden: number
  plazas: number
}

export interface Campo {
  id: number
  nombre: string
  direccion: string | null
  lat: number | null
  lng: number | null
  notas: string | null
}

export interface Equipo {
  id: string
  categoria_id: string
  grupo: string
  nombre: string
  escudo_url: string | null
  vestuario: number | null
  desempate: number | null
  /** Posición fijada a mano por la organización (1 = primero). */
  posicion_manual?: number | null
}

export interface Partido {
  id: string
  hora: string
  duracion: number
  campo_id: number
  categoria_id: string
  fase: Fase
  grupo: string | null
  eliminatoria: string | null
  local_id: string | null
  visitante_id: string | null
  local_fuente: string | null
  visitante_fuente: string | null
  goles_local: number
  goles_visitante: number
  penaltis_local: number | null
  penaltis_visitante: number | null
  estado: EstadoPartido
  incomparecencia: 'local' | 'visitante' | null
  retraso_min: number
  vestuario_local: number | null
  vestuario_visitante: number | null
  iniciado_en: string | null
  finalizado_en: string | null
  actualizado_en: string
}

export interface Aviso {
  id: number
  texto: string
  activo: boolean
  creado_en: string
}

export interface Perfil {
  user_id: string
  nombre: string | null
  rol: 'superadmin' | 'delegado'
  campo_id: number | null
}
