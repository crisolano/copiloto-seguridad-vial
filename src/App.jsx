import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import SeleccionRol from './views/SeleccionRol'
import ConductorView from './views/ConductorView'
import ControladorView from './views/ControladorView'
import { obtenerUsuario } from './sync/sesion'
import './App.css'

// Solo deja entrar a la ruta si hay sesión con el rol correcto; si no, vuelve a "/".
function RutaProtegida({ rol, children }) {
  const usuario = obtenerUsuario()
  if (!usuario || usuario.rol !== rol) return <Navigate to="/" replace />
  return children
}

// App ahora solo orquesta el ruteo por rol. Cada módulo vive en su propia vista.
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SeleccionRol />} />
        <Route
          path="/conductor"
          element={<RutaProtegida rol="conductor"><ConductorView /></RutaProtegida>}
        />
        <Route
          path="/controlador"
          element={<RutaProtegida rol="controlador"><ControladorView /></RutaProtegida>}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
