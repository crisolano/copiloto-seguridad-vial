import { createClient } from '@supabase/supabase-js'

// Cliente Supabase SOLO si hay credenciales en .env (VITE_SUPABASE_URL y
// VITE_SUPABASE_ANON_KEY). Si faltan, queda null y sync.js usa el modo local.
// Las credenciales nunca se hardcodean: van en .env (que está en .gitignore).
const URL = import.meta.env.VITE_SUPABASE_URL
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY

// Solo activa Supabase con credenciales que parecen REALES (no los placeholders
// del .env.example). La anon key es un JWT (eyJ...) o una key publishable (sb_...).
const credencialesValidas =
  typeof URL === 'string' && URL.startsWith('https://') && URL.includes('supabase') &&
  typeof ANON === 'string' && (ANON.startsWith('eyJ') || ANON.startsWith('sb_'))

export const supabase = credencialesValidas
  ? createClient(URL, ANON, { realtime: { params: { eventsPerSecond: 5 } } })
  : null

export const HAY_SUPABASE = !!supabase
