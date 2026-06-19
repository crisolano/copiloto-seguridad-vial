// Sesión local del usuario (Fase 1).
// Guarda en localStorage quién es y con qué rol entró, para reconectar la
// sesión al recargar. En la Fase 4, el módulo de sincronización remota
// (Supabase) se apoyará en esto: en modo local sin credenciales, esta misma
// info basta para el demo de un solo dispositivo.

const CLAVE = 'copiloto_usuario'

export function obtenerUsuario() {
  try {
    const raw = localStorage.getItem(CLAVE)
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
    grupo_id: null // se fija al unirse a un grupo (Fase 4)
  }
  localStorage.setItem(CLAVE, JSON.stringify(usuario))
  return usuario
}

export function limpiarUsuario() {
  localStorage.removeItem(CLAVE)
}
