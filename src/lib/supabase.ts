import { createClient } from '@supabase/supabase-js'

// Clave publicable: está pensada para ir en el navegador.
// Quién puede leer o escribir lo deciden las políticas de la base de datos (RLS).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_KEY as string,
  { realtime: { params: { eventsPerSecond: 5 } } },
)
