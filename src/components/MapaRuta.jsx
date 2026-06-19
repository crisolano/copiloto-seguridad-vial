import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Mapa en vivo (Leaflet + OpenStreetMap, sin API key).
// Muestra: la línea de la ruta planeada, el vehículo moviéndose y los
// marcadores de evento (ámbar = riesgo, rojo = emergencia).
// Usamos Leaflet "a mano" (no react-leaflet) porque las actualizaciones son
// imperativas: mover un marcador y soltar pines nuevos sin re-renderizar todo.

const COLOR_NIVEL = {
  rojo: '#CE1126',  // emergencia
  ambar: '#f59e0b'  // riesgo
}

export default function MapaRuta({ ruta, posicion, marcadores = [], vehiculos = null }) {
  const contenedorRef = useRef(null)
  const mapaRef = useRef(null)
  const vehiculoRef = useRef(null)
  const marcadoresRef = useRef(new Map())   // id del marcador de evento -> capa
  const conductoresRef = useRef(new Map())  // id de conductor -> marcador (multi-vehículo)

  // Inicializar el mapa una sola vez
  useEffect(() => {
    if (mapaRef.current || !contenedorRef.current) return

    const mapa = L.map(contenedorRef.current, {
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false // evita zoom accidental al hacer scroll del panel
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap'
    }).addTo(mapa)

    // Línea de la ruta planeada
    const linea = L.polyline(ruta, { color: '#3b82f6', weight: 4, opacity: 0.85 }).addTo(mapa)
    mapa.fitBounds(linea.getBounds(), { padding: [25, 25] })

    // Marcador del vehículo (divIcon = sin assets de imagen, robusto en Vite)
    const iconoVehiculo = L.divIcon({
      className: 'veh-marker',
      html: '🚚',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    })
    vehiculoRef.current = L.marker(posicion || ruta[0], { icon: iconoVehiculo, zIndexOffset: 1000 }).addTo(mapa)
    vehiculoRef.current.bindTooltip('Vehículo activo', { direction: 'top', offset: [0, -12] })

    mapaRef.current = mapa
    // Leaflet a veces calcula mal el tamaño si el panel aún se está montando
    setTimeout(() => mapa.invalidateSize(), 250)

    return () => {
      mapa.remove()
      mapaRef.current = null
      vehiculoRef.current = null
      marcadoresRef.current.clear()
      conductoresRef.current.clear()
    }
  }, [])

  // Marcador único (posición simple). Se oculta si hay varios vehículos.
  useEffect(() => {
    if (!vehiculoRef.current) return
    if (vehiculos && vehiculos.length) {
      vehiculoRef.current.setOpacity(0)
      return
    }
    vehiculoRef.current.setOpacity(1)
    if (posicion) vehiculoRef.current.setLatLng(posicion)
  }, [posicion, vehiculos])

  // Varios conductores en vivo: un marcador por conductor del grupo
  useEffect(() => {
    if (!mapaRef.current || !vehiculos) return
    const vivos = new Set()
    for (const v of vehiculos) {
      if (v.lat == null) continue
      vivos.add(v.id)
      const icono = L.divIcon({
        className: `veh-marker ${v.emergencia ? 'emg' : ''}`,
        html: v.emergencia ? '🚨' : '🚚',
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      })
      const existente = conductoresRef.current.get(v.id)
      if (existente) {
        existente.setLatLng([v.lat, v.lng])
        existente.setIcon(icono)
        existente.setTooltipContent(v.nombre || 'Conductor')
      } else {
        const m = L.marker([v.lat, v.lng], { icon: icono, zIndexOffset: 900 }).addTo(mapaRef.current)
        m.bindTooltip(v.nombre || 'Conductor', { direction: 'top', offset: [0, -12] })
        conductoresRef.current.set(v.id, m)
      }
    }
    // Quitar marcadores de conductores que ya no reportan
    for (const [id, m] of conductoresRef.current) {
      if (!vivos.has(id)) { m.remove(); conductoresRef.current.delete(id) }
    }
  }, [vehiculos])

  // Añadir marcadores de evento nuevos (sin recrear los existentes)
  useEffect(() => {
    if (!mapaRef.current) return
    for (const m of marcadores) {
      if (marcadoresRef.current.has(m.id)) continue
      const color = COLOR_NIVEL[m.nivel] || COLOR_NIVEL.ambar
      const capa = L.circleMarker([m.lat, m.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95
      }).addTo(mapaRef.current)
      const titulo = m.nivel === 'rojo' ? '🚨 Emergencia' : '⚠️ Riesgo'
      capa.bindPopup(
        `<b>${titulo}</b><br>${m.desc || ''}${m.ts ? `<br><small>${m.ts}</small>` : ''}`
      )
      marcadoresRef.current.set(m.id, capa)
    }
  }, [marcadores])

  return <div ref={contenedorRef} className="mapa-ruta" />
}
