import { useState, useCallback, useRef, useEffect } from 'react'
import CabinaConductor from '../components/CabinaConductor'
import ChecklistPreViaje from '../components/ChecklistPreViaje'
import TelemetriaConductor from '../components/TelemetriaConductor'
import CamaraVial from '../components/CamaraVial'
import { procesarMensaje } from '../agente/agente'
import { RUTA_BOGOTA_MEDELLIN, LIMITE_VELOCIDAD, posicionEnRuta } from '../datos/ruta'
import { obtenerClima } from '../datos/clima'
import { obtenerUsuario } from '../sync/sesion'
import { actualizarEstadoConductor, enviarMensaje, suscribirseAMensajes } from '../sync/sync'

// Vehículo del conductor para el demo (telemetría simulada en el cliente;
// usa GPS real si está disponible. En la Fase 4 se enviará al centro).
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

const MINUTOS_DESCANSO = 90        // umbral de conducción continua para recordar descanso
const INCREMENTO_MIN_POR_TICK = 2  // tiempo de conducción ACELERADO para el demo
const UMBRAL_VARADO_MS = 18000     // detenido más de ~18 s ⇒ posible varado (demo)
const INTERVALO_CLIMA_MS = 120000  // consulta de clima cada 2 min

// Módulo del conductor (/conductor): copiloto de voz + agente + telemetría.
export default function ConductorView() {
  const usuario = obtenerUsuario()
  const [vehiculo, setVehiculo] = useState(() => ({
    ...VEHICULO_INICIAL,
    conductor: usuario?.nombre || VEHICULO_INICIAL.conductor
  }))
  const [procesando, setProcesando] = useState(false)
  const [respuestaCentro, setRespuestaCentro] = useState(null)
  // Inspección pre-viaje: se muestra al iniciar la sesión del conductor
  const [mostrarChecklist, setMostrarChecklist] = useState(true)
  const [mostrarCamara, setMostrarCamara] = useState(false)
  const [dictamen, setDictamen] = useState(null)
  // Estado del conductor (escalas PESV); en Fase 4 se sincroniza al centro
  const [estadoConductor, setEstadoConductor] = useState({ gasolina: 'alto', aceite: 'bien', estadoFisico: 'bien' })
  // Telemetría (Fase 3)
  const [tiempoConduccionMin, setTiempoConduccionMin] = useState(0)
  const [detenido, setDetenido] = useState(false)
  const [varado, setVarado] = useState(false)
  const [clima, setClima] = useState(null)
  const [lluviaForzada, setLluviaForzada] = useState(false)

  const hablarRef = useRef(null)
  const vehiculoRef = useRef(vehiculo)
  const procesandoRef = useRef(procesando)
  const checklistRef = useRef(mostrarChecklist) // no hablar encima durante la inspección
  const enEmergenciaRef = useRef(false)
  const enExcesoRef = useRef(false)
  const ultimaAlertaRef = useRef(0)
  // Refs de telemetría
  const detenidoRef = useRef(false)
  const detenidoDesdeRef = useRef(0)
  const varadoRef = useRef(false)
  const tiempoRef = useRef(0)
  const ultimoDescansoRef = useRef(0)
  const posGpsRef = useRef(null)
  const lluviaRealRef = useRef(false)
  const lluviaForzadaRef = useRef(false)
  const usuarioRef = useRef(usuario)
  const estadoConductorRef = useRef(estadoConductor)

  useEffect(() => { vehiculoRef.current = vehiculo }, [vehiculo])
  useEffect(() => { procesandoRef.current = procesando }, [procesando])
  useEffect(() => { checklistRef.current = mostrarChecklist }, [mostrarChecklist])
  useEffect(() => { estadoConductorRef.current = estadoConductor }, [estadoConductor])

  // Publica el estado del conductor a sync (Supabase o local) para el centro
  const publicarEstado = useCallback(() => {
    const u = usuarioRef.current
    if (!u) return
    const v = vehiculoRef.current
    const pos = posGpsRef.current || posicionEnRuta(RUTA_BOGOTA_MEDELLIN, v.km_recorridos / v.km_totales)
    const est = estadoConductorRef.current
    actualizarEstadoConductor({
      usuario_id: u.id,
      grupo_id: u.grupo_id || null,
      nombre: u.nombre,
      gasolina: est.gasolina,
      aceite: est.aceite,
      estado_fisico: est.estadoFisico,
      velocidad: v.velocidad,
      lat: pos[0],
      lng: pos[1],
      tiempo_conduccion_min: tiempoRef.current,
      en_emergencia: enEmergenciaRef.current
    }).catch(() => {})
  }, [])

  // Reacción del agente al usar herramientas. La escalación notifica al centro:
  // si hay grupo, se envía por sync (el operador responde de verdad); si no,
  // se simula la respuesta del centro por voz (demo de un solo dispositivo).
  const onToolCall = useCallback(({ herramienta, params }) => {
    if (herramienta === 'escalar_centro_control') {
      enEmergenciaRef.current = true
      publicarEstado()
      const u = usuarioRef.current
      if (u?.grupo_id) {
        enviarMensaje({
          grupo_id: u.grupo_id,
          de_usuario: u.id,
          para_usuario: null,
          texto: `EMERGENCIA — ${u.nombre} (${params.vehiculo_id}): ${params.motivo}`,
          tipo: 'emergencia'
        }).catch(() => {})
      } else {
        setTimeout(() => {
          const msg = `Centro de control recibido. Vehículo ${params.vehiculo_id}, estamos coordinando apoyo. Activa las luces de emergencia y permanece en el vehículo. El tiempo estimado de llegada de ayuda es 15 minutos.`
          setRespuestaCentro(msg)
          hablarRef.current?.(msg)
        }, 3000)
      }
    }
  }, [publicarEstado])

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

  // GPS real (best-effort). Solo se usa para ubicar la consulta de clima;
  // si el navegador lo niega, se cae a la posición simulada sobre la ruta.
  useEffect(() => {
    if (!navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      (p) => { posGpsRef.current = [p.coords.latitude, p.coords.longitude] },
      (err) => console.warn('GPS no disponible:', err.message),
      { enableHighAccuracy: false, maximumAge: 10000, timeout: 10000 }
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  // Bucle de simulación/telemetría: velocidad, avance, alerta de exceso,
  // tiempo de conducción + recordatorio de descanso, y detección de varado.
  useEffect(() => {
    const id = setInterval(() => {
      const v = vehiculoRef.current
      const ahora = Date.now()

      // Vehículo detenido: velocidad 0, no avanza, reinicia conducción continua.
      if (detenidoRef.current) {
        if (!varadoRef.current && ahora - detenidoDesdeRef.current > UMBRAL_VARADO_MS) {
          varadoRef.current = true
          setVarado(true)
          if (!checklistRef.current) {
            hablarRef.current?.('Llevas un buen rato detenido. Si estás varado o necesitas ayuda, dime y aviso al centro de control.')
          }
        }
        tiempoRef.current = 0
        ultimoDescansoRef.current = 0
        setTiempoConduccionMin(0)
        if (v.velocidad !== 0) setVehiculo(prev => ({ ...prev, velocidad: 0 }))
        return
      }

      // En movimiento: variar velocidad
      let nuevaVel = v.velocidad + Math.round((Math.random() - 0.45) * 12)
      nuevaVel = Math.max(55, Math.min(98, nuevaVel))

      // Alerta autónoma de exceso de velocidad por voz
      if (nuevaVel > LIMITE_VELOCIDAD) {
        if (!enExcesoRef.current &&
            ahora - ultimaAlertaRef.current > 15000 &&
            !enEmergenciaRef.current &&
            !procesandoRef.current &&
            !checklistRef.current) {
          ultimaAlertaRef.current = ahora
          hablarRef.current?.(`Atención: vas a ${nuevaVel} kilómetros por hora. El límite es ${LIMITE_VELOCIDAD}. Por favor reduce la velocidad.`)
        }
        enExcesoRef.current = true
      } else {
        enExcesoRef.current = false
      }

      // Tiempo de conducción (no cuenta durante la inspección) + descanso
      if (!checklistRef.current) {
        tiempoRef.current += INCREMENTO_MIN_POR_TICK
        const min = tiempoRef.current
        setTiempoConduccionMin(min)
        if (min >= MINUTOS_DESCANSO && min - ultimoDescansoRef.current >= MINUTOS_DESCANSO) {
          ultimoDescansoRef.current = min
          if (!procesandoRef.current) {
            hablarRef.current?.(`Llevas cerca de ${min} minutos conduciendo. La norma PESV recomienda descansar: busca un lugar seguro para una pausa de 20 minutos.`)
          }
        }
      }

      setVehiculo(prev => ({
        ...prev,
        velocidad: nuevaVel,
        km_recorridos: Math.min(prev.km_totales, prev.km_recorridos + 1)
      }))
    }, 1500)
    return () => clearInterval(id)
  }, [])

  // Clima real (Open-Meteo, sin API key). Recordatorio por voz al detectar lluvia.
  useEffect(() => {
    let cancelado = false
    const consultar = async () => {
      try {
        const v = vehiculoRef.current
        const pos = posGpsRef.current ||
          posicionEnRuta(RUTA_BOGOTA_MEDELLIN, v.km_recorridos / v.km_totales)
        const c = await obtenerClima(pos[0], pos[1])
        if (cancelado) return
        setClima(c)
        // Recordatorio al pasar de seco a lluvia (sin pisar la inspección ni el modo forzado)
        if (c.lluvia && !lluviaRealRef.current && !checklistRef.current && !lluviaForzadaRef.current) {
          hablarRef.current?.('Atención: hay lluvia en tu zona. Reduce la velocidad y aumenta la distancia de frenado.')
        }
        lluviaRealRef.current = c.lluvia
      } catch {
        // Sin red / Open-Meteo no disponible: degradar con gracia (sin clima)
      }
    }
    consultar()
    const id = setInterval(consultar, INTERVALO_CLIMA_MS)
    return () => { cancelado = true; clearInterval(id) }
  }, [])

  // Publica el estado del conductor periódicamente para el centro de control
  useEffect(() => {
    publicarEstado()
    const id = setInterval(publicarEstado, 3000)
    return () => clearInterval(id)
  }, [publicarEstado])

  // Escucha mensajes del centro (o del grupo) y los LEE POR VOZ al conductor
  useEffect(() => {
    const u = usuarioRef.current
    if (!u?.grupo_id) return
    return suscribirseAMensajes({
      grupo_id: u.grupo_id,
      usuario_id: u.id,
      cb: (m) => {
        if (m.de_usuario === u.id) return // no leer mis propios mensajes
        setRespuestaCentro(m.texto)
        if (!checklistRef.current) hablarRef.current?.(m.texto)
      }
    })
  }, [])

  // Cierra el checklist guardando el dictamen y el estado del conductor
  const finalizarChecklist = useCallback(({ dictamen, estado }) => {
    if (dictamen) setDictamen(dictamen)
    if (estado) { setEstadoConductor(estado); estadoConductorRef.current = estado }
    setMostrarChecklist(false)
    publicarEstado()
  }, [publicarEstado])

  const toggleDetener = useCallback(() => {
    const nuevo = !detenidoRef.current
    detenidoRef.current = nuevo
    setDetenido(nuevo)
    if (nuevo) {
      detenidoDesdeRef.current = Date.now()
    } else {
      varadoRef.current = false
      setVarado(false)
    }
  }, [])

  const toggleLluvia = useCallback(() => {
    const nuevo = !lluviaForzadaRef.current
    lluviaForzadaRef.current = nuevo
    setLluviaForzada(nuevo)
    if (nuevo && !checklistRef.current) {
      hablarRef.current?.('Atención: lluvia en la vía. Reduce la velocidad y aumenta la distancia de frenado.')
    }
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

      {/* Telemetría en vivo (oculta mientras está la inspección) */}
      {!mostrarChecklist && (
        <TelemetriaConductor
          conduciendo={!detenido && !varado}
          detenido={detenido}
          varado={varado}
          tiempoConduccionMin={tiempoConduccionMin}
          clima={clima}
          lluviaForzada={lluviaForzada}
          onToggleDetener={toggleDetener}
          onToggleLluvia={toggleLluvia}
        />
      )}

      {/* Inspección pre-viaje (overlay al iniciar) */}
      {mostrarChecklist && (
        <ChecklistPreViaje
          hablar={(t) => hablarRef.current?.(t)}
          onFinalizar={finalizarChecklist}
          onSaltar={() => setMostrarChecklist(false)}
        />
      )}

      {/* Botón flotante para relanzar la inspección + dictamen vigente */}
      {!mostrarChecklist && (
        <button
          className="chip-inspeccion"
          onClick={() => setMostrarChecklist(true)}
          title="Repetir inspección pre-viaje"
        >
          🔎 Inspección{dictamen ? ` · ${dictamen.resultado}` : ''}
        </button>
      )}

      {/* Cámara vial (getUserMedia) */}
      {!mostrarChecklist && (
        <button
          className="chip-camara"
          onClick={() => setMostrarCamara(v => !v)}
          title="Cámara vial"
        >
          📷 Cámara
        </button>
      )}
      {mostrarCamara && !mostrarChecklist && <CamaraVial onCerrar={() => setMostrarCamara(false)} />}
    </div>
  )
}
