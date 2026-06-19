// Módulo ÚNICO de sincronización. Encapsula Supabase detrás de una interfaz
// estable. Si NO hay credenciales (cliente null), entra en MODO LOCAL:
// localStorage (persistencia) + BroadcastChannel (realtime entre pestañas del
// mismo equipo). Así el demo de 2 pantallas funciona sin configurar nada.
import { supabase, HAY_SUPABASE } from './cliente'

export function modoSync() {
  return HAY_SUPABASE ? 'remoto' : 'local'
}

const uuid = () => (crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`)

// ──────────────────────────────────────────────
// MODO LOCAL: store en localStorage + BroadcastChannel
// ──────────────────────────────────────────────
const LS = 'copiloto_sync_'
const leer = (tabla) => { try { return JSON.parse(localStorage.getItem(LS + tabla) || '[]') } catch { return [] } }
const escribir = (tabla, filas) => localStorage.setItem(LS + tabla, JSON.stringify(filas))

const canal = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('copiloto-sync') : null
const suscriptores = [] // { tablas:Set, fn }

if (canal) {
  canal.onmessage = (e) => {
    const { tabla } = e.data || {}
    suscriptores.forEach(s => { if (s.tablas.has(tabla)) s.fn(e.data) })
  }
}

function emitirLocal(tabla, accion, registro) {
  canal?.postMessage({ tabla, accion, registro })
}

// Suscripción local: fn recibe { tabla, accion, registro } de OTRAS pestañas
function suscribirLocal(tablas, fn) {
  const s = { tablas: new Set(tablas), fn }
  suscriptores.push(s)
  return () => {
    const i = suscriptores.indexOf(s)
    if (i >= 0) suscriptores.splice(i, 1)
  }
}

// upsert local por clave
function upsertLocal(tabla, registro, clave = 'id') {
  const filas = leer(tabla)
  const i = filas.findIndex(f => f[clave] === registro[clave])
  if (i >= 0) filas[i] = { ...filas[i], ...registro }
  else filas.push(registro)
  escribir(tabla, filas)
  return registro
}

// ──────────────────────────────────────────────
// USUARIOS
// ──────────────────────────────────────────────
export async function registrarUsuario(usuario) {
  const fila = { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol, grupo_id: usuario.grupo_id || null }
  if (HAY_SUPABASE) {
    await supabase.from('usuarios').upsert(fila)
    return fila
  }
  return upsertLocal('usuarios', fila)
}

export async function fijarGrupoUsuario(usuario_id, grupo_id) {
  if (HAY_SUPABASE) {
    await supabase.from('usuarios').update({ grupo_id }).eq('id', usuario_id)
    return
  }
  upsertLocal('usuarios', { id: usuario_id, grupo_id })
}

export async function listarMiembros(grupo_id) {
  if (!grupo_id) return []
  if (HAY_SUPABASE) {
    const { data } = await supabase.from('usuarios').select('*').eq('grupo_id', grupo_id)
    return data || []
  }
  return leer('usuarios').filter(u => u.grupo_id === grupo_id)
}

// ──────────────────────────────────────────────
// GRUPOS
// ──────────────────────────────────────────────
function codigoCorto() {
  return Math.random().toString(36).slice(2, 7).toUpperCase()
}

export async function crearGrupo({ nombre, creador_id }) {
  const grupo = { id: uuid(), nombre, creador_id, codigo_union: codigoCorto() }
  if (HAY_SUPABASE) {
    const { data, error } = await supabase.from('grupos').insert(grupo).select().single()
    if (error) throw error
    if (creador_id) await fijarGrupoUsuario(creador_id, data.id)
    return data
  }
  upsertLocal('grupos', grupo)
  if (creador_id) await fijarGrupoUsuario(creador_id, grupo.id)
  return grupo
}

export async function buscarGrupoPorCodigo(codigo) {
  const cod = (codigo || '').trim().toUpperCase()
  if (!cod) return null
  if (HAY_SUPABASE) {
    const { data } = await supabase.from('grupos').select('*').eq('codigo_union', cod).maybeSingle()
    return data || null
  }
  return leer('grupos').find(g => g.codigo_union === cod) || null
}

// El usuario se une a un grupo por código (un usuario = un solo grupo)
export async function unirsePorCodigo(codigo, usuario_id) {
  const grupo = await buscarGrupoPorCodigo(codigo)
  if (!grupo) return { error: 'Código no encontrado' }
  await fijarGrupoUsuario(usuario_id, grupo.id)
  return { grupo }
}

// ──────────────────────────────────────────────
// MENSAJES (tiempo real)
// ──────────────────────────────────────────────
export async function enviarMensaje({ grupo_id, de_usuario, para_usuario = null, texto, tipo = 'normal' }) {
  const msg = { id: uuid(), grupo_id, de_usuario, para_usuario, texto, tipo, leido: false, created_at: new Date().toISOString() }
  if (HAY_SUPABASE) {
    const { data, error } = await supabase.from('mensajes').insert(msg).select().single()
    if (error) throw error
    return data
  }
  upsertLocal('mensajes', msg)
  emitirLocal('mensajes', 'insert', msg)
  return msg
}

// cb recibe cada mensaje nuevo dirigido al grupo y (broadcast o a para_usuario=yo)
export function suscribirseAMensajes({ grupo_id, usuario_id, cb }) {
  const relevante = (m) => m.grupo_id === grupo_id && (m.para_usuario == null || m.para_usuario === usuario_id)

  if (HAY_SUPABASE) {
    const ch = supabase
      .channel(`mensajes-${grupo_id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `grupo_id=eq.${grupo_id}` },
        (payload) => { if (relevante(payload.new)) cb(payload.new) })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }
  return suscribirLocal(['mensajes'], ({ accion, registro }) => {
    if (accion === 'insert' && relevante(registro)) cb(registro)
  })
}

// ──────────────────────────────────────────────
// ESTADOS DEL CONDUCTOR (tiempo real)
// ──────────────────────────────────────────────
export async function actualizarEstadoConductor(estado) {
  const fila = { ...estado, actualizado_en: new Date().toISOString() }
  if (HAY_SUPABASE) {
    await supabase.from('estados_conductor').upsert(fila, { onConflict: 'usuario_id' })
    return fila
  }
  upsertLocal('estados_conductor', fila, 'usuario_id')
  emitirLocal('estados_conductor', 'upsert', fila)
  return fila
}

export async function obtenerEstadosGrupo(grupo_id) {
  if (!grupo_id) return []
  if (HAY_SUPABASE) {
    const { data } = await supabase.from('estados_conductor').select('*').eq('grupo_id', grupo_id)
    return data || []
  }
  return leer('estados_conductor').filter(e => e.grupo_id === grupo_id)
}

// cb recibe la lista completa de estados del grupo en cada cambio
export function suscribirseAEstadosGrupo(grupo_id, cb) {
  const emitirLista = async () => cb(await obtenerEstadosGrupo(grupo_id))
  emitirLista()

  if (HAY_SUPABASE) {
    const ch = supabase
      .channel(`estados-${grupo_id}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'estados_conductor', filter: `grupo_id=eq.${grupo_id}` },
        () => emitirLista())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }
  return suscribirLocal(['estados_conductor'], () => emitirLista())
}
