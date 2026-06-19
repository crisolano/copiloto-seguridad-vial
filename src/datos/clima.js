// Clima en tiempo real con Open-Meteo (https://open-meteo.com), SIN API key.
// Si falla la red, se degrada con gracia (lanza error y el llamador lo ignora).

// Interpretación de weather_code (WMO) → texto en español
const DESCRIPCIONES = {
  0: 'despejado', 1: 'mayormente despejado', 2: 'parcialmente nublado', 3: 'nublado',
  45: 'niebla', 48: 'niebla con escarcha',
  51: 'llovizna ligera', 53: 'llovizna', 55: 'llovizna intensa',
  56: 'llovizna helada', 57: 'llovizna helada intensa',
  61: 'lluvia ligera', 63: 'lluvia', 65: 'lluvia fuerte',
  66: 'lluvia helada', 67: 'lluvia helada fuerte',
  71: 'nieve ligera', 73: 'nieve', 75: 'nieve fuerte', 77: 'granizo fino',
  80: 'chubascos ligeros', 81: 'chubascos', 82: 'chubascos violentos',
  85: 'chubascos de nieve', 86: 'chubascos de nieve fuertes',
  95: 'tormenta eléctrica', 96: 'tormenta con granizo', 99: 'tormenta fuerte con granizo'
}

export function descripcionClima(codigo) {
  return DESCRIPCIONES[codigo] || 'condiciones desconocidas'
}

// ¿El código/precipitación implica lluvia o tormenta (conducción de riesgo)?
function esLluvia(codigo, precipitacion) {
  if (precipitacion > 0) return true
  return (codigo >= 51 && codigo <= 67) || (codigo >= 80 && codigo <= 99)
}

/**
 * Consulta el clima actual en una posición.
 * @returns {{ tempC, precipitacion, codigo, lluvia, descripcion }}
 */
export async function obtenerClima(lat, lng) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,weather_code`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`)
  const data = await res.json()
  const c = data.current || {}
  const codigo = c.weather_code
  const precipitacion = c.precipitation ?? 0
  return {
    tempC: c.temperature_2m,
    precipitacion,
    codigo,
    lluvia: esLluvia(codigo, precipitacion),
    descripcion: descripcionClima(codigo)
  }
}
