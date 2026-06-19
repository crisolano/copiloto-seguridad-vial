import { useState, useCallback, useRef, useEffect } from 'react'
import CabinaConductor from '../components/CabinaConductor'
import { procesarMensaje } from '../agente/agente'
import { LIMITE_VELOCIDAD } from '../datos/ruta'
import { obtenerUsuario } from '../sync/sesion'

// Vehículo del conductor para el demo (telemetría simulada en el cliente;
// en la Fase 3 se alimentará con GPS real y en la Fase 4 se enviará al centro).
const VEHICULO_INICIAL = {
  id: 'TRK-001',
  conductor: 'Carlos Mendoza',
  ruta: 'Bogotá → Medellín',
  velocidad: 75,
  km_recorridos: 142,
  km_totales: 412,
  estado: 'activo',
  esActivo: true
}

// Módulo del conductor (/conductor): copiloto de voz + agente.
export default function ConductorView() {
  const usuario = obtenerUsuario()
  const [vehiculo, setVehiculo] = useState(() => ({
    ...VEHICULO_INICIAL,
    conductor: usuario?.nombre || VEHICULO_INICIAL.conductor
  }))
  const [procesando, setProcesando] = useState(false)
  const [respuestaCentro, setRespuestaCentro] = useState(null)

  const hablarRef = useRef(null)
  const vehiculoRef = useRef(vehiculo)
  const procesandoRef = useRef(procesando)
  const enEmergenciaRef = useRef(false) // true tras escalar, para no pisar con alertas de velocidad
  const enExcesoRef = useRef(false)
  const ultimaAlertaRef = useRef(0)

  useEffect(() => { vehiculoRef.current = vehiculo }, [vehiculo])
  useEffect(() => { procesandoRef.current = procesando }, [procesando])

  // Reacción del agente al usar herramientas. La escalación dispara, para el
  // demo de un solo dispositivo, una respuesta simulada del centro por voz.
  // TODO Fase 4 (sync): enviar el evento real al centro de control vía Supabase.
  const onToolCall = useCallback(({ herramienta, params }) => {
    if (herramienta === 'escalar_centro_control') {
      enEmergenciaRef.current = true
      setTimeout(() => {
        const msg = `Centro de control recibido. Vehículo ${params.vehiculo_id}, estamos coordinando apoyo. Activa las luces de emergencia y permanece en el vehículo. El tiempo estimado de llegada de ayuda es 15 minutos.`
        setRespuestaCentro(msg)
        hablarRef.current?.(msg)
      }, 3000)
    }
  }, [])

  // Punto de entrada: el conductor habló (o escribió)
  const handleMensaje = useCallback(async ({ texto, apiKey }) => {
    if (procesando) return
    setProcesando(true)
    try {
      const { respuesta } = await procesarMensaje({
        texto,
        vehiculo: vehiculoRef.current,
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
  }, [procesando, onToolCall])

  // Simulación: avanza el vehículo, varía la velocidad y dispara la alerta
  // autónoma de exceso de velocidad por voz (comportamiento de agente).
  useEffect(() => {
    const id = setInterval(() => {
      const v = vehiculoRef.current
      let nuevaVel = v.velocidad + Math.round((Math.random() - 0.45) * 12)
      nuevaVel = Math.max(55, Math.min(98, nuevaVel))

      const ahora = Date.now()
      if (nuevaVel > LIMITE_VELOCIDAD) {
        if (!enExcesoRef.current &&
            ahora - ultimaAlertaRef.current > 15000 &&
            !enEmergenciaRef.current &&
            !procesandoRef.current) {
          ultimaAlertaRef.current = ahora
          hablarRef.current?.(`Atención: vas a ${nuevaVel} kilómetros por hora. El límite es ${LIMITE_VELOCIDAD}. Por favor reduce la velocidad.`)
        }
        enExcesoRef.current = true
      } else {
        enExcesoRef.current = false
      }

      setVehiculo(prev => ({
        ...prev,
        velocidad: nuevaVel,
        km_recorridos: Math.min(prev.km_totales, prev.km_recorridos + 1)
      }))
    }, 1500)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="app-layout">
      <CabinaConductor
        vehiculo={vehiculo}
        procesando={procesando}
        onMensaje={handleMensaje}
        hablarRef={hablarRef}
        respuestaCentro={respuestaCentro}
      />
    </div>
  )
}
