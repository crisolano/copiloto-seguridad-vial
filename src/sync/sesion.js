// Sesión del usuario (identidad de ESTA pestaña).
// Usa sessionStorage (no localStorage) a propósito: así, en el demo de un solo
// equipo, puedes abrir /conductor en una pestaña y /controlador en otra como
// usuarios distintos. Los datos compartidos (grupos, mensajes, estados) viven
// en localStorage/Supabase vía sync.js, y SÍ se comparten entre pestañas.

const CLAVE = 'copiloto_usuario'
const store = () => window.sessionStorage

export function obtenerUsuario() {
  try {
    const raw = store().getItem(CLAVE)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function guardarUsuario({ nombre, rol }) {
  const usuario = {
    id: crypto?.randomUUID?.() || `u-${Date.now()}`,
    nombre: (nombre || '').trim() || (rol === 'conductor' ? 'Conductor' : 'Controlador'),
    rol,
    grupo_id: null
  }
  store().setItem(CLAVE, JSON.stringify(usuario))
  return usuario
}

// Actualiza campos del usuario actual (p. ej. grupo_id al unirse a un grupo)
export function actualizarUsuario(parcial) {
  const u = obtenerUsuario()
  if (!u) return null
  const nuevo = { ...u, ...parcial }
  store().setItem(CLAVE, JSON.stringify(nuevo))
  return nuevo
}

export function limpiarUsuario() {
  store().removeItem(CLAVE)
}
