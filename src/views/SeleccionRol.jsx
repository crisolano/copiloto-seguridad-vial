import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { obtenerUsuario, guardarUsuario, limpiarUsuario } from '../sync/sesion'

// Pantalla inicial (/): elegir rol y crear/recuperar el usuario.
// El registro completo (grupos, sincronización) llega en la Fase 4.
export default function SeleccionRol() {
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState(() => obtenerUsuario())
  const [nombre, setNombre] = useState(usuario?.nombre || '')

  const rutaDeRol = (rol) => (rol === 'conductor' ? '/conductor' : '/controlador')

  const entrar = (rol) => {
    const u = guardarUsuario({ nombre, rol })
    navigate(rutaDeRol(u.rol))
  }

  const continuar = () => navigate(rutaDeRol(usuario.rol))

  const cambiar = () => {
    limpiarUsuario()
    setUsuario(null)
    setNombre('')
  }

  return (
    <div className="seleccion-rol">
      <div className="seleccion-card">
        <div className="seleccion-logo">COPILOTO</div>
        <div className="seleccion-sub">Seguridad Vial · Colombia · PESV</div>

        {usuario && (
          <div className="seleccion-continuar">
            <button className="btn-rol continuar" onClick={continuar}>
              Continuar como <strong>{usuario.nombre}</strong> ({usuario.rol})
            </button>
            <button className="btn-link" onClick={cambiar}>cambiar usuario</button>
          </div>
        )}

        <label className="seleccion-label">Tu nombre</label>
        <input
          className="seleccion-input"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej: Carlos Mendoza"
        />

        <div className="seleccion-label" style={{ marginTop: 14 }}>Entrar como</div>
        <div className="seleccion-roles">
          <button className="btn-rol conductor" onClick={() => entrar('conductor')}>
            <span className="btn-rol-icono">🚚</span>
            <span className="btn-rol-titulo">Conductor</span>
            <span className="btn-rol-desc">Copiloto de voz en cabina</span>
          </button>
          <button className="btn-rol controlador" onClick={() => entrar('controlador')}>
            <span className="btn-rol-icono">🖥️</span>
            <span className="btn-rol-titulo">Centro de control</span>
            <span className="btn-rol-desc">Supervisión de flota y PESV</span>
          </button>
        </div>

        <div className="seleccion-pie">
          Cada rol abre su propio módulo. Para el demo multidispositivo, abre
          <code> /conductor</code> y <code> /controlador</code> en equipos distintos.
        </div>
      </div>
    </div>
  )
}
