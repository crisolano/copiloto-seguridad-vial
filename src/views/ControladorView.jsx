import { useState, useCallback, useRef, useEffect } from 'react'
import CentroControl from '../components/CentroControl'
import { RUTA_BOGOTA_MEDELLIN, posicionEnRuta } from '../datos/ruta'
import { obtenerClima } from '../datos/clima'
import { obtenerUsuario } from '../sync/sesion'
import { suscribirseAEstadosGrupo, suscribirseAMensajes, enviarMensaje } from '../sync/sync'

// Flota simulada (solo se usa cuando NO hay grupo conectado)
const FLOTA_INICIAL = [
  { id: 'TRK-001', conductor: 'Carlos Mendoza', ruta: 'Bogotá → Medellín', velocidad: 75, km_recorridos: 142, km_totales: 412, estado: 'activo', esActivo: true },
  { id: 'TRK-002', conductor: 'Ana Ríos', ruta: 'Cali → Pasto', velocidad: 0, km_recorridos: 87, km_totales: 265, estado: 'descanso', esActivo: false },
  { id: 'TRK-003', conductor: 'Pedro Lara', ruta: 'Bogotá → Medellín', velocidad: 82, km_recorridos: 198, km_totales: 412, estado: 'activo', esActivo: false }
]

const UMBRAL_FATIGA_MIN = 90      // demasiado tiempo conduciendo ⇒ peligro
const INTERVALO_CLIMA_MS = 120000 // revisar clima del grupo cada 2 min

// Módulo del centro de control (/controlador): flota/grupo, mapa y log PESV.
// Con grupo conectado consume sync en vivo; sin grupo, corre la flota simulada.
export default function ControladorView() {
  const usuario = obtenerUsuario()
  const grupoId = usuario?.grupo_id || null
  const hayGrupo = !!grupoId

  const [flota, setFlota] = useState(FLOTA_INICIAL)
  const [estadosGrupo, setEstadosGrupo] = useState([])
  const [eventLog, setEventLog] = useState([])
  const [emergencia, setEmergencia] = useState(null)
  const [marcadores, setMarcadores] = useState([])
  const [simProgreso, setSimProgreso] = useState(() => {
    const v = FLOTA_INICIAL.find(x => x.esActivo)
    return v ? v.km_recorridos / v.km_totales : 0
  })

  const progresoRef = useRef(simProgreso)
  const estadosRef = useRef([])
  const notificadosRef = useRef(new Map())   // usuario_id → ¿ya avisado de peligro?
  const climaNotifRef = useRef(new Map())    // usuario_id → ¿ya avisado de clima?
  useEffect(() => { progresoRef.current = simProgreso }, [simProgreso])

  const registrarEvento = useCallback((evento) => {
    const ts = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setEventLog(prev => [{ ...evento, ts, id: Date.now() + Math.random() }, ...prev].slice(0, 50))
  }, [])

  const limpiarEmergencia = useCallback(() => setEmergencia(null), [])

  // El operador responde al conductor: se envía por sync y su copiloto lo lee por voz
  const responder = useCallback((texto) => {
    registrarEvento({ tipo: 'RESP_CENTRO', nivel: 'INFO', descripcion: texto })
    if (grupoId) {
      enviarMensaje({ grupo_id: grupoId, de_usuario: usuario.id, para_usuario: null, texto, tipo: 'normal' }).catch(() => {})
    }
  }, [grupoId, usuario, registrarEvento])

  // Suscripción a estados del grupo + detección de peligro (fatiga/emergencia)
  useEffect(() => {
    if (!hayGrupo) return
    return suscribirseAEstadosGrupo(grupoId, (lista) => {
      estadosRef.current = lista
      setEstadosGrupo(lista)
      lista.forEach(e => {
        const peligro = e.en_emergencia || (e.tiempo_conduccion_min >= UMBRAL_FATIGA_MIN)
        const yaAvisado = notificadosRef.current.get(e.usuario_id)
        if (peligro && !yaAvisado) {
          notificadosRef.current.set(e.usuario_id, true)
          registrarEvento({
            tipo: 'ALERTA', nivel: 'NARANJA',
            descripcion: `${e.nombre || 'Conductor'} en posible peligro: ${e.en_emergencia ? 'emergencia activa' : 'fatiga (' + e.tiempo_conduccion_min + ' min conduciendo)'}`
          })
        } else if (!peligro && yaAvisado) {
          notificadosRef.current.set(e.usuario_id, false)
        }
      })
    })
  }, [hayGrupo, grupoId, registrarEvento])

  // Suscripción a mensajes: emergencia enciende el banner rojo; normal va al log
  useEffect(() => {
    if (!hayGrupo) return
    return suscribirseAMensajes({
      grupo_id: grupoId,
      usuario_id: usuario.id,
      cb: (m) => {
        if (m.de_usuario === usuario.id) return
        const ts = new Date().toLocaleTimeString('es-CO')
        if (m.tipo === 'emergencia') {
          const e = estadosRef.current.find(x => x.usuario_id === m.de_usuario)
          setEmergencia({ vehiculo_id: e?.nombre || 'Conductor', motivo: m.texto, nivel_alerta: 'rojo', ts })
          registrarEvento({ tipo: 'EMERGENCIA', nivel: 'ROJO', vehiculo: e?.nombre, descripcion: m.texto })
          if (e?.lat != null) {
            setMarcadores(prev => [...prev, { id: `emg-${m.id}`, lat: e.lat, lng: e.lng, nivel: 'rojo', desc: m.texto, ts }])
          }
        } else {
          registrarEvento({ tipo: 'CONDUCTOR', nivel: 'INFO', descripcion: m.texto })
        }
      }
    })
  }, [hayGrupo, grupoId, usuario, registrarEvento])

  // Clima del grupo: avisa (en el log) si un conductor está bajo lluvia
  useEffect(() => {
    if (!hayGrupo) return
    let cancelado = false
    const revisar = async () => {
      for (const e of estadosRef.current) {
        if (e.lat == null) continue
        try {
          const c = await obtenerClima(e.lat, e.lng)
          if (cancelado) return
          const yaAvisado = climaNotifRef.current.get(e.usuario_id)
          if (c.lluvia && !yaAvisado) {
            climaNotifRef.current.set(e.usuario_id, true)
            registrarEvento({ tipo: 'ALERTA', nivel: 'NARANJA', descripcion: `${e.nombre || 'Conductor'}: clima de riesgo (${c.descripcion}) en su zona` })
          } else if (!c.lluvia) {
            climaNotifRef.current.set(e.usuario_id, false)
          }
        } catch { /* sin red: ignorar */ }
      }
    }
    const id = setInterval(revisar, INTERVALO_CLIMA_MS)
    revisar()
    return () => { cancelado = true; clearInterval(id) }
  }, [hayGrupo, registrarEvento])

  // Flota simulada SOLO cuando no hay grupo (demo de un dispositivo)
  useEffect(() => {
    if (hayGrupo) return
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
  }, [hayGrupo])

  // Posición para el mapa: conductor en emergencia/activo si hay grupo; si no, simulada
  const miembroActivo = estadosGrupo.find(e => e.en_emergencia) || estadosGrupo[0]
  const posicionActual = (hayGrupo && miembroActivo?.lat != null)
    ? [miembroActivo.lat, miembroActivo.lng]
    : posicionEnRuta(RUTA_BOGOTA_MEDELLIN, simProgreso)

  // Todos los conductores del grupo para el mapa (un marcador por cada uno)
  const vehiculosMapa = hayGrupo
    ? estadosGrupo.filter(e => e.lat != null).map(e => ({
        id: e.usuario_id, nombre: e.nombre, lat: e.lat, lng: e.lng, emergencia: !!e.en_emergencia
      }))
    : null

  return (
    <div className="app-layout">
      <CentroControl
        flota={flota}
        miembros={hayGrupo ? estadosGrupo : null}
        eventLog={eventLog}
        emergencia={emergencia}
        ruta={RUTA_BOGOTA_MEDELLIN}
        posicionVehiculo={posicionActual}
        marcadores={marcadores}
        vehiculosMapa={vehiculosMapa}
        onLimpiarEmergencia={limpiarEmergencia}
        onResponder={responder}
      />
    </div>
  )
}
