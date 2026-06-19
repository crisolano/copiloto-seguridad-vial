import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { obtenerUsuario, guardarUsuario, actualizarUsuario, limpiarUsuario } from '../sync/sesion'
import { registrarUsuario, crearGrupo, unirsePorCodigo, modoSync } from '../sync/sync'

// Pantalla inicial (/): elegir rol, crear/recuperar usuario y entrar a un grupo.
export default function SeleccionRol() {
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState(() => obtenerUsuario())
  const [nombre, setNombre] = useState(usuario?.nombre || '')
  const [paso, setPaso] = useState(usuario ? 'grupo' : 'rol') // rol | grupo
  const [nombreGrupo, setNombreGrupo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [grupoCreado, setGrupoCreado] = useState(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const rutaDeRol = (rol) => (rol === 'conductor' ? '/conductor' : '/controlador')

  const elegirRol = async (rol) => {
    const u = guardarUsuario({ nombre, rol })
    setUsuario(u)
    await registrarUsuario(u)
    setPaso('grupo')
  }

  const irAlModulo = () => navigate(rutaDeRol(usuario.rol))

  const crear = async () => {
    setCargando(true); setError('')
    try {
      const grupo = await crearGrupo({ nombre: nombreGrupo.trim() || 'Mi flota', creador_id: usuario.id })
      const u = actualizarUsuario({ grupo_id: grupo.id })
      setUsuario(u)
      setGrupoCreado(grupo)
    } catch (e) {
      setError('No se pudo crear el grupo.')
    } finally { setCargando(false) }
  }

  const unirse = async () => {
    setCargando(true); setError('')
    try {
      const res = await unirsePorCodigo(codigo, usuario.id)
      if (res.error) { setError(res.error); return }
      setUsuario(actualizarUsuario({ grupo_id: res.grupo.id }))
      navigate(rutaDeRol(usuario.rol))
    } catch (e) {
      setError('No se pudo unir al grupo.')
    } finally { setCargando(false) }
  }

  const cambiar = () => {
    limpiarUsuario(); setUsuario(null); setNombre(''); setPaso('rol')
    setGrupoCreado(null); setNombreGrupo(''); setCodigo(''); setError('')
  }

  return (
    <div className="seleccion-rol">
      <div className="seleccion-card">
        <div className="seleccion-logo">COPILOTO</div>
        <div className="seleccion-sub">
          Seguridad Vial · Colombia · PESV
          <span className={`modo-sync ${modoSync()}`}>{modoSync() === 'remoto' ? 'Supabase' : 'modo local'}</span>
        </div>

        {/* Paso 1: nombre + rol */}
        {paso === 'rol' && (
          <>
            <label className="seleccion-label">Tu nombre</label>
            <input
              className="seleccion-input"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Carlos Mendoza"
            />
            <div className="seleccion-label" style={{ marginTop: 14 }}>Entrar como</div>
            <div className="seleccion-roles">
              <button className="btn-rol conductor" onClick={() => elegirRol('conductor')}>
                <span className="btn-rol-icono">🚚</span>
                <span className="btn-rol-titulo">Conductor</span>
                <span className="btn-rol-desc">Copiloto de voz en cabina</span>
              </button>
              <button className="btn-rol controlador" onClick={() => elegirRol('controlador')}>
                <span className="btn-rol-icono">🖥️</span>
                <span className="btn-rol-titulo">Centro de control</span>
                <span className="btn-rol-desc">Supervisión de flota y PESV</span>
              </button>
            </div>
          </>
        )}

        {/* Paso 2: grupo */}
        {paso === 'grupo' && usuario && (
          <>
            <div className="seleccion-saludo">
              <strong>{usuario.nombre}</strong> · {usuario.rol}
              <button className="btn-link" onClick={cambiar}>cambiar</button>
            </div>

            {usuario.grupo_id && grupoCreado && (
              <div className="grupo-creado">
                <div className="seleccion-label">Grupo creado · comparte este código</div>
                <div className="grupo-codigo">{grupoCreado.codigo_union}</div>
                <button className="btn-check-principal" onClick={irAlModulo}>Entrar al módulo</button>
              </div>
            )}

            {usuario.grupo_id && !grupoCreado && (
              <button className="btn-check-principal" onClick={irAlModulo}>
                Continuar a {usuario.rol === 'conductor' ? 'la cabina' : 'el centro de control'}
              </button>
            )}

            {!usuario.grupo_id && (
              <div className="grupo-opciones">
                <div className="grupo-bloque">
                  <div className="seleccion-label">Crear un grupo</div>
                  <div className="grupo-fila">
                    <input className="seleccion-input" value={nombreGrupo}
                      onChange={(e) => setNombreGrupo(e.target.value)} placeholder="Nombre del grupo" />
                    <button className="btn-check" disabled={cargando} onClick={crear}>Crear</button>
                  </div>
                </div>

                <div className="grupo-bloque">
                  <div className="seleccion-label">Unirse con código</div>
                  <div className="grupo-fila">
                    <input className="seleccion-input" value={codigo}
                      onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ej: 4K2PA" />
                    <button className="btn-check" disabled={cargando || !codigo.trim()} onClick={unirse}>Unirse</button>
                  </div>
                </div>

                {error && <div className="grupo-error">{error}</div>}

                <button className="btn-link" onClick={irAlModulo}>
                  Omitir (demo en un solo dispositivo)
                </button>
              </div>
            )}
          </>
        )}

        <div className="seleccion-pie">
          Para el demo de 2 pantallas: crea un grupo en una pestaña y únete con el
          código desde otra. Sin Supabase funciona local entre pestañas del mismo equipo.
        </div>
      </div>
    </div>
  )
}
