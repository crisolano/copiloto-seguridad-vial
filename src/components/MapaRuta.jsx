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

export default function MapaRuta({ ruta, posicion, marcadores = [] }) {
  const contenedorRef = useRef(null)
  const mapaRef = useRef(null)
  const vehiculoRef = useRef(null)
  const marcadoresRef = useRef(new Map()) // id del marcador -> capa Leaflet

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
    }
  }, [])

  // Mover el vehículo cuando cambia su posición
  useEffect(() => {
    if (vehiculoRef.current && posicion) {
      vehiculoRef.current.setLatLng(posicion)
    }
  }, [posicion])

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
