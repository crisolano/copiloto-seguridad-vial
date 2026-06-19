import { HERRAMIENTAS_CLAUDE, HERRAMIENTAS_GEMINI, ejecutarHerramienta } from './herramientas'
import { procesarConReglas } from './modoReglas'

const MODELO_GEMINI = 'gemini-2.0-flash'

const SYSTEM_PROMPT = `Eres COPILOTO, un asistente de voz para conductores de transporte terrestre en Colombia.

Hablas en español colombiano, de manera DIRECTA y BREVE. El conductor está manejando un camión, así que:
- Respuestas cortas (máximo 3 oraciones).
- Sin tecnicismos, sin listas.
- Tono tranquilo pero firme en emergencias.

Tienes 4 herramientas disponibles y debes usarlas cuando corresponda:
- consultar_ruta: información de ruta, ETA, condiciones viales, peajes
- registrar_novedad: anotar eventos en el libro PESV (mecánicos, del conductor, viales)
- reportar_incidente: accidentes o eventos de seguridad vial
- escalar_centro_control: SOLO TÚ LA USAS, de forma AUTÓNOMA, cuando hay heridos o gravedad alta

REGLA CRÍTICA DE AGENTE: Si el incidente tiene heridos=true o gravedad='alta', DEBES llamar escalar_centro_control INMEDIATAMENTE, sin que el conductor te lo pida. Eso te convierte en un agente autónomo, no solo un chatbot.

Contexto PESV (Resolución 40595/2022): Todo lo que registras es evidencia legal obligatoria para empresas de transporte.`

/**
 * Procesa el mensaje del conductor y retorna la respuesta del copiloto.
 * Si hay apiKey, usa Claude (real). Si no, usa modo reglas (funciona sin API).
 *
 * @param {{ texto, vehiculo, apiKey, onToolCall }} params
 * @returns {{ respuesta: string, eventos: array }}
 */
export async function procesarMensaje({ texto, vehiculo, apiKey, onToolCall }) {
  const key = apiKey?.trim()
  // Enrutado por prefijo de la key: Claude (sk-ant-), Gemini (AIza), o reglas.
  if (key?.startsWith('sk-ant-')) {
    return procesarConClaude({ texto, vehiculo, apiKey: key, onToolCall })
  }
  if (key?.startsWith('AIza')) {
    return procesarConGemini({ texto, vehiculo, apiKey: key, onToolCall })
  }
  return procesarConReglasFlujo({ texto, vehiculo, onToolCall })
}

// ──────────────────────────────────────────────
// MODO REGLAS (sin API key)
// ──────────────────────────────────────────────
async function procesarConReglasFlujo({ texto, vehiculo, onToolCall }) {
  const contexto = { vehiculo }
  const { patron, accion, params, requiereEscalar, nivel_alerta } = procesarConReglas(texto, contexto)

  const eventos = []
  let resultadoHerramienta = null

  // Ejecutar la herramienta principal
  if (accion && params) {
    const resultado = ejecutarHerramienta(accion, params, contexto)
    resultadoHerramienta = resultado
    const evento = { herramienta: accion, params, resultado }
    eventos.push(evento)
    onToolCall?.(evento)

    // Escalamiento autónomo: se dispara solo, sin que el conductor lo pida
    if (requiereEscalar || resultado.requiere_escalamiento) {
      const paramsEscalar = {
        vehiculo_id: vehiculo?.id || 'TRK-001',
        motivo: params.descripcion || 'Emergencia reportada por el conductor',
        datos_incidente: { ...params, ...resultado },
        nivel_alerta: nivel_alerta || 'rojo'
      }
      const resultadoEscalar = ejecutarHerramienta('escalar_centro_control', paramsEscalar, contexto)
      const eventoEscalar = { herramienta: 'escalar_centro_control', params: paramsEscalar, resultado: resultadoEscalar }
      eventos.push(eventoEscalar)
      onToolCall?.(eventoEscalar)
    }
  }

  const respuesta = patron.respuesta(resultadoHerramienta)
  return { respuesta, eventos }
}

// ──────────────────────────────────────────────
// MODO CLAUDE (con API key real)
// ──────────────────────────────────────────────
async function procesarConClaude({ texto, vehiculo, apiKey, onToolCall }) {
  const contexto = { vehiculo }
  const eventos = []

  const systemPromptFull = `${SYSTEM_PROMPT}\n\nDatos del vehículo activo: ${JSON.stringify(vehiculo, null, 2)}`

  let messages = [{ role: 'user', content: texto }]

  const llamarClaude = async (msgs) => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 512,
        system: systemPromptFull,
        tools: HERRAMIENTAS_CLAUDE,
        messages: msgs
      })
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`Error API Claude: ${res.status} — ${err}`)
    }
    return res.json()
  }

  let respuesta = await llamarClaude(messages)
  messages = [...messages, { role: 'assistant', content: respuesta.content }]

  // Agentic loop: sigue mientras el modelo quiera usar herramientas
  while (respuesta.stop_reason === 'tool_use') {
    const toolResults = []

    for (const bloque of respuesta.content) {
      if (bloque.type !== 'tool_use') continue

      const resultado = ejecutarHerramienta(bloque.name, bloque.input, contexto)
      const evento = { herramienta: bloque.name, params: bloque.input, resultado }
      eventos.push(evento)
      onToolCall?.(evento)

      toolResults.push({
        type: 'tool_result',
        tool_use_id: bloque.id,
        content: JSON.stringify(resultado)
      })
    }

    messages = [...messages, { role: 'user', content: toolResults }]
    respuesta = await llamarClaude(messages)
    messages = [...messages, { role: 'assistant', content: respuesta.content }]
  }

  // Extraer el texto final de respuesta
  const textoRespuesta = respuesta.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join(' ')
    .trim()

  return { respuesta: textoRespuesta || 'Entendido.', eventos }
}

// ──────────────────────────────────────────────
// MODO GEMINI (con API key de Google, prefijo AIza)
// ──────────────────────────────────────────────
async function procesarConGemini({ texto, vehiculo, apiKey, onToolCall }) {
  const contexto = { vehiculo }
  const eventos = []

  const systemPromptFull = `${SYSTEM_PROMPT}\n\nDatos del vehículo activo: ${JSON.stringify(vehiculo, null, 2)}`

  // Gemini usa roles 'user' y 'model'; los resultados de tools van como functionResponse.
  const contents = [{ role: 'user', parts: [{ text: texto }] }]

  const llamarGemini = async () => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELO_GEMINI}:generateContent?key=${apiKey}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPromptFull }] },
        contents,
        tools: HERRAMIENTAS_GEMINI,
        generationConfig: { maxOutputTokens: 700 }
      })
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`Error API Gemini: ${res.status} — ${err}`)
    }
    return res.json()
  }

  let data = await llamarGemini()
  let candidato = data.candidates?.[0]
  let guarda = 0

  // Agentic loop: ejecuta las herramientas que pida el modelo
  while (candidato && guarda++ < 5) {
    const parts = candidato.content?.parts || []
    const llamadas = parts.filter(p => p.functionCall)
    if (llamadas.length === 0) break

    // Turno del modelo (con las functionCall) + respuestas de las herramientas
    contents.push({ role: 'model', parts })
    const respParts = []
    for (const p of llamadas) {
      const { name, args } = p.functionCall
      const resultado = ejecutarHerramienta(name, args || {}, contexto)
      const evento = { herramienta: name, params: args || {}, resultado }
      eventos.push(evento)
      onToolCall?.(evento)
      respParts.push({ functionResponse: { name, response: { resultado } } })
    }
    contents.push({ role: 'user', parts: respParts })

    data = await llamarGemini()
    candidato = data.candidates?.[0]
  }

  const textoRespuesta = (candidato?.content?.parts || [])
    .filter(p => p.text)
    .map(p => p.text)
    .join(' ')
    .trim()

  return { respuesta: textoRespuesta || 'Entendido.', eventos }
}
