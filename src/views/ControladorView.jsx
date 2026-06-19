import { useState, useCallback, useRef, useEffect } from 'react'
import CentroControl from '../components/CentroControl'
import { RUTA_BOGOTA_MEDELLIN, posicionEnRuta } from '../datos/ruta'

// Flota simulada para el centro de control
const FLOTA_INICIAL = [
  { id: 'TRK-001', conductor: 'Carlos Mendoza', ruta: 'Bogotá → Medellín', velocidad: 75, km_recorridos: 142, km_totales: 412, estado: 'activo', esActivo: true },
  { id: 'TRK-002', conductor: 'Ana Ríos', ruta: 'Cali → Pasto', velocidad: 0, km_recorridos: 87, km_totales: 265, estado: 'descanso', esActivo: false },
  { id: 'TRK-003', conductor: 'Pedro Lara', ruta: 'Bogotá → Medellín', velocidad: 82, km_recorridos: 198, km_totales: 412, estado: 'activo', esActivo: false }
]

// Módulo del centro de control (/controlador): flota, mapa en vivo y log PESV.
// En la Fase 1 corre en modo local: la flota se mueve sola en el mapa. Los
// eventos del conductor (incidentes, emergencias) llegarán en la Fase 4 (sync).
export default function ControladorView() {
  const [flota, setFlota] = useState(FLOTA_INICIAL)
  const [eventLog, setEventLog] = useState([])
  const [emergencia, setEmergencia] = useState(null)
  const [simProgreso, setSimProgreso] = useState(() => {
    const v = FLOTA_INICIAL.find(x => x.esActivo)
    return v ? v.km_recorridos / v.km_totales : 0
  })
  const [marcadores] = useState([])

  const progresoRef = useRef(simProgreso)
  useEffect(() => { progresoRef.current = simProgreso }, [simProgreso])

  const vehiculoActivo = flota.find(v => v.esActivo)
  const posicionActual = posicionEnRuta(RUTA_BOGOTA_MEDELLIN, simProgreso)

  const registrarEvento = useCallback((evento) => {
    const ts = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setEventLog(prev => [{ ...evento, ts, id: Date.now() }, ...prev].slice(0, 50))
  }, [])

  const limpiarEmergencia = useCallback(() => setEmergencia(null), [])

  // El operador responde al conductor. Por ahora queda registrado localmente.
  // TODO Fase 4 (sync): enviar el mensaje al conductor por Supabase para que su copiloto lo lea por voz.
  const responder = useCallback((texto) => {
    registrarEvento({ tipo: 'RESP_CENTRO', nivel: 'INFO', vehiculo: vehiculoActivo?.id, descripcion: texto })
  }, [registrarEvento, vehiculoActivo])

  // Simulación: la flota activa avanza por la ruta y su velocidad varía
  useEffect(() => {
    const id = setInterval(() => {
      const nuevoProg = Math.min(1, progresoRef.current + 0.004)
      setFlota(prev => prev.map(v => {
        if (!v.esActivo) return v
        let nuevaVel = v.velocidad + Math.round((Math.random() - 0.45) * 12)
        nuevaVel = Math.max(55, Math.min(98, nuevaVel))
        return { ...v, velocidad: nuevaVel, km_recorridos: Math.round(nuevoProg * v.km_totales) }
      }))
      setSimProgreso(nuevoProg)
    }, 1500)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="app-layout">
      <CentroControl
        flota={flota}
        eventLog={eventLog}
        emergencia={emergencia}
        ruta={RUTA_BOGOTA_MEDELLIN}
        posicionVehiculo={posicionActual}
        marcadores={marcadores}
        onLimpiarEmergencia={limpiarEmergencia}
        onResponder={responder}
      />
    </div>
  )
}
