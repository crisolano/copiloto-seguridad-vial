// Ruta real de Colombia para el mapa en vivo: Bogotá → Medellín.
// Corredor de la Autopista Medellín-Bogotá (pasa por Honda y Cocorná, que
// son los mismos puntos que menciona el modo reglas en sus respuestas).
// Coordenadas [lat, lng] de poblaciones sobre el corredor, en orden de viaje.

export const LIMITE_VELOCIDAD = 80 // km/h (límite que vigila el copiloto)

export const RUTA_BOGOTA_MEDELLIN = [
  [4.7110, -74.0721], // Bogotá
  [5.0114, -74.4736], // Villeta
  [5.0700, -74.5969], // Guaduas
  [5.2078, -74.7392], // Honda
  [5.4500, -74.6667], // La Dorada
  [5.8728, -74.6411], // Puerto Triunfo
  [5.9667, -74.7000], // Doradal
  [6.0431, -74.9939], // San Luis
  [6.0578, -75.1850], // Cocorná
  [6.1739, -75.3386], // Marinilla
  [6.1453, -75.3742], // Rionegro
  [6.2442, -75.5812]  // Medellín
]

// Estimación local de duración del viaje desde Bogotá (horas aprox. por
// carretera). Sin red: tabla de destinos comunes. Devuelve null si no se
// reconoce el destino (entonces se le pregunta al conductor). En la Fase 3
// se puede refinar con geocodificación/ruteo de Open-Meteo.
export const ORIGEN_VIAJE = 'Bogotá'

const HORAS_DESDE_BOGOTA = {
  medellin: 9, cali: 8, bucaramanga: 9, pereira: 7, manizales: 8,
  armenia: 7, ibague: 4, neiva: 5, villavicencio: 2.5, tunja: 3,
  girardot: 2, honda: 3.5, barranquilla: 18, cartagena: 18,
  'santa marta': 19, cucuta: 13, pasto: 18, popayan: 10, monteria: 14
}

export function estimarHorasDesdeBogota(destino) {
  if (!destino) return null
  const d = destino.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  for (const [ciudad, horas] of Object.entries(HORAS_DESDE_BOGOTA)) {
    if (d.includes(ciudad)) return horas
  }
  return null
}

// Distancia haversine en km entre dos puntos [lat, lng]
function distanciaKm([lat1, lon1], [lat2, lon2]) {
  const R = 6371
  const toRad = (x) => (x * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/**
 * Devuelve la posición [lat, lng] interpolada a lo largo de la ruta según el
 * progreso (0 = inicio, 1 = final). Interpola por distancia real, así el
 * vehículo "avanza" de forma proporcional a los kilómetros de cada tramo.
 * @param {Array<[number,number]>} ruta
 * @param {number} progreso 0..1
 * @returns {[number, number]}
 */
export function posicionEnRuta(ruta, progreso) {
  const p = Math.max(0, Math.min(1, progreso))
  if (p <= 0) return ruta[0]
  if (p >= 1) return ruta[ruta.length - 1]

  // Longitud de cada tramo y total
  const tramos = []
  let total = 0
  for (let i = 0; i < ruta.length - 1; i++) {
    const d = distanciaKm(ruta[i], ruta[i + 1])
    tramos.push(d)
    total += d
  }

  // Buscar en qué tramo cae el objetivo de distancia
  const objetivo = p * total
  let acum = 0
  for (let i = 0; i < tramos.length; i++) {
    if (acum + tramos[i] >= objetivo) {
      const t = tramos[i] === 0 ? 0 : (objetivo - acum) / tramos[i]
      const [la1, lo1] = ruta[i]
      const [la2, lo2] = ruta[i + 1]
      return [la1 + (la2 - la1) * t, lo1 + (lo2 - lo1) * t]
    }
    acum += tramos[i]
  }
  return ruta[ruta.length - 1]
}
