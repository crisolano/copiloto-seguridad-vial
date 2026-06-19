import { useState, useCallback, useRef } from 'react'
import CabinaConductor from './components/CabinaConductor'
import CentroControl from './components/CentroControl'
import { procesarMensaje } from './agente/agente'
import './App.css'

// Flota simulada para el demo
const FLOTA_INICIAL = [
  {
    id: 'TRK-001',
    conductor: 'Carlos Mendoza',
    ruta: 'Bogotá → Medellín',
    velocidad: 75,
    km_recorridos: 142,
    km_totales: 412,
    estado: 'activo',
    esActivo: true
  },
  {
    id: 'TRK-002',
    conductor: 'Ana Ríos',
    ruta: 'Cali → Pasto',
    velocidad: 0,
    km_recorridos: 87,
    km_totales: 265,
    estado: 'descanso',
    esActivo: false
  },
  {
    id: 'TRK-003',
    conductor: 'Pedro Lara',
    ruta: 'Bogotá → Medellín',
    velocidad: 82,
    km_recorridos: 198,
    km_totales: 412,
    estado: 'activo',
    esActivo: false
  }
]

export default function App() {
  const [flota, setFlota] = useState(FLOTA_INICIAL)
  const [eventLog, setEventLog] = useState([])
  const [emergencia, setEmergencia] = useState(null)
  const [procesando, setProcesando] = useState(false)
  const [respuestaCentro, setRespuestaCentro] = useState(null)

  // Referencia al hablar del copiloto (para que CentroControl pueda hablarle al conductor)
  const hablarRef = useRef(null)

  const vehiculoActivo = flota.find(v => v.esActivo)

  const registrarEvento = useCallback((evento) => {
    const ts = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setEventLog(prev => [{ ...evento, ts, id: Date.now() }, ...prev].slice(0, 50))
  }, [])

  // Callback cuando el agente llama una herramienta
  const onToolCall = useCallback(({ herramienta, params, resultado }) => {
    if (herramienta === 'escalar_centro_control') {
      setEmergencia({
        vehiculo_id: params.vehiculo_id,
        motivo: params.motivo,
        nivel_alerta: params.nivel_alerta,
        datos: params.datos_incidente,
        ts: new Date().toLocaleTimeString('es-CO')
      })
      registrarEvento({
        tipo: 'EMERGENCIA',
        nivel: params.nivel_alerta?.toUpperCase(),
        vehiculo: params.vehiculo_id,
        descripcion: params.motivo
      })
      // Simular respuesta del centro al conductor después de 3 segundos
      setTimeout(() => {
        const msg = `Centro de control recibido. Vehículo ${params.vehiculo_id}, estamos coordinando apoyo. Activa las luces de emergencia y permanece en el vehículo. El tiempo estimado de llegada de ayuda es 15 minutos.`
        setRespuestaCentro(msg)
        hablarRef.current?.(msg)
      }, 3000)
    } else if (herramienta === 'registrar_novedad') {
      registrarEvento({
        tipo: 'NOVEDAD',
        nivel: params.gravedad?.toUpperCase(),
        vehiculo: vehiculoActivo?.id,
        descripcion: params.descripcion,
        categoria: params.categoria
      })
    } else if (herramienta === 'reportar_incidente') {
      registrarEvento({
        tipo: 'INCIDENTE',
        nivel: params.heridos ? 'CRÍTICO' : params.gravedad?.toUpperCase(),
        vehiculo: vehiculoActivo?.id,
        descripcion: params.descripcion
      })
    } else if (herramienta === 'consultar_ruta') {
      registrarEvento({
        tipo: 'CONSULTA',
        nivel: 'INFO',
        vehiculo: vehiculoActivo?.id,
        descripcion: `Consulta de ruta: ${params.tipo}`
      })
    }
  }, [registrarEvento, vehiculoActivo])

  // Punto de entrada principal: el conductor habló
  const handleMensajeConductor = useCallback(async ({ texto, apiKey }) => {
    if (procesando) return
    setProcesando(true)

    registrarEvento({
      tipo: 'CONDUCTOR',
      nivel: 'INFO',
      vehiculo: vehiculoActivo?.id,
      descripcion: `"${texto}"`
    })

    try {
      const { respuesta, eventos } = await procesarMensaje({
        texto,
        vehiculo: vehiculoActivo,
        apiKey: apiKey || null,
        onToolCall
      })
      setProcesando(false)
      return respuesta
    } catch (err) {
      console.error('Error en agente:', err)
      setProcesando(false)
      return 'Hubo un error procesando tu mensaje. Intenta de nuevo.'
    }
  }, [procesando, vehiculoActivo, onToolCall, registrarEvento])

  const limpiarEmergencia = useCallback(() => {
    setEmergencia(null)
    setRespuestaCentro(null)
  }, [])

  return (
    <div className="app-layout">
      <CabinaConductor
        vehiculo={vehiculoActivo}
        procesando={procesando}
        onMensaje={handleMensajeConductor}
        hablarRef={hablarRef}
        respuestaCentro={respuestaCentro}
      />
      <CentroControl
        flota={flota}
        eventLog={eventLog}
        emergencia={emergencia}
        onLimpiarEmergencia={limpiarEmergencia}
        onResponder={(texto) => {
          registrarEvento({ tipo: 'RESP_CENTRO', nivel: 'INFO', vehiculo: vehiculoActivo?.id, descripcion: texto })
          setRespuestaCentro(texto)
          hablarRef.current?.(texto)
        }}
      />
    </div>
  )
}
