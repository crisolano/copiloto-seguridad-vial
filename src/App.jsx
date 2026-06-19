import { useState, useCallback, useRef, useEffect } from 'react'
import CabinaConductor from './components/CabinaConductor'
import CentroControl from './components/CentroControl'
import { procesarMensaje } from './agente/agente'
import { RUTA_BOGOTA_MEDELLIN, LIMITE_VELOCIDAD, posicionEnRuta } from './datos/ruta'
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
  // Progreso del vehículo activo sobre la ruta (0..1). Arranca según km ya recorridos.
  const [simProgreso, setSimProgreso] = useState(() => {
    const v = FLOTA_INICIAL.find(x => x.esActivo)
    return v ? v.km_recorridos / v.km_totales : 0
  })
  // Marcadores de evento en el mapa (incidentes / emergencias)
  const [marcadores, setMarcadores] = useState([])

  // Referencia al hablar del copiloto (para que CentroControl pueda hablarle al conductor)
  const hablarRef = useRef(null)

  // Refs para leer el estado actual dentro del intervalo de simulación sin cierres obsoletos
  const progresoRef = useRef(simProgreso)
  const flotaRef = useRef(flota)
  const emergenciaRef = useRef(emergencia)
  const procesandoRef = useRef(procesando)
  const enExcesoRef = useRef(false)      // ¿ya estaba por encima del límite?
  const ultimaAlertaRef = useRef(0)      // timestamp de la última alerta de velocidad
  const incidenteMapeadoRef = useRef(0)  // timestamp del último marcador de incidente

  useEffect(() => { progresoRef.current = simProgreso }, [simProgreso])
  useEffect(() => { flotaRef.current = flota }, [flota])
  useEffect(() => { emergenciaRef.current = emergencia }, [emergencia])
  useEffect(() => { procesandoRef.current = procesando }, [procesando])

  const vehiculoActivo = flota.find(v => v.esActivo)

  // Posición del vehículo activo sobre la ruta, para el mapa
  const posicionActual = posicionEnRuta(RUTA_BOGOTA_MEDELLIN, simProgreso)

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
      // Marcador de emergencia en el mapa, salvo que un incidente ya lo haya puesto
      // (en el flujo "accidente con heridos" se llama reportar_incidente y luego escalar)
      if (Date.now() - incidenteMapeadoRef.current > 1500) {
        const [lat, lng] = posicionEnRuta(RUTA_BOGOTA_MEDELLIN, progresoRef.current)
        setMarcadores(prev => [...prev, {
          id: `esc-${Date.now()}`,
          lat, lng,
          nivel: params.nivel_alerta === 'rojo' ? 'rojo' : 'ambar',
          desc: params.motivo,
          ts: new Date().toLocaleTimeString('es-CO')
        }])
      }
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
      // Marcador del incidente: rojo si hay heridos o gravedad alta, ámbar si no
      const [lat, lng] = posicionEnRuta(RUTA_BOGOTA_MEDELLIN, progresoRef.current)
      const esEmergencia = params.heridos || params.gravedad === 'alta'
      setMarcadores(prev => [...prev, {
        id: `inc-${Date.now()}`,
        lat, lng,
        nivel: esEmergencia ? 'rojo' : 'ambar',
        desc: params.descripcion,
        ts: new Date().toLocaleTimeString('es-CO')
      }])
      incidenteMapeadoRef.current = Date.now()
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

  // Simulación en vivo: el vehículo avanza por la ruta y su velocidad varía.
  // Corre una sola vez (intervalo). Lee el estado por refs para no quedar obsoleto.
  useEffect(() => {
    const id = setInterval(() => {
      const activo = flotaRef.current.find(v => v.esActivo)
      if (!activo) return

      // Velocidad con variación realista (a veces roza o supera el límite)
      let nuevaVel = activo.velocidad + Math.round((Math.random() - 0.45) * 12)
      nuevaVel = Math.max(55, Math.min(98, nuevaVel))

      // Alerta autónoma de exceso de velocidad: el copiloto avisa SOLO, sin que
      // el conductor lo pida (comportamiento de agente). Solo al cruzar el límite,
      // con tope de una alerta cada 15 s, y sin pisar emergencias ni otra respuesta.
      const ahora = Date.now()
      if (nuevaVel > LIMITE_VELOCIDAD) {
        if (!enExcesoRef.current &&
            ahora - ultimaAlertaRef.current > 15000 &&
            !emergenciaRef.current &&
            !procesandoRef.current) {
          ultimaAlertaRef.current = ahora
          registrarEvento({
            tipo: 'ALERTA',
            nivel: 'NARANJA',
            vehiculo: activo.id,
            descripcion: `Exceso de velocidad: ${nuevaVel} km/h (límite ${LIMITE_VELOCIDAD})`
          })
          hablarRef.current?.(`Atención: vas a ${nuevaVel} kilómetros por hora. El límite es ${LIMITE_VELOCIDAD}. Por favor reduce la velocidad.`)
        }
        enExcesoRef.current = true
      } else {
        enExcesoRef.current = false
      }

      // Avance sobre la ruta (se detiene al llegar al final)
      const nuevoProg = Math.min(1, progresoRef.current + 0.004)

      setFlota(prev => prev.map(v =>
        v.esActivo
          ? { ...v, velocidad: nuevaVel, km_recorridos: Math.round(nuevoProg * v.km_totales) }
          : v
      ))
      setSimProgreso(nuevoProg)
    }, 1500)
    return () => clearInterval(id)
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
        ruta={RUTA_BOGOTA_MEDELLIN}
        posicionVehiculo={posicionActual}
        marcadores={marcadores}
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
