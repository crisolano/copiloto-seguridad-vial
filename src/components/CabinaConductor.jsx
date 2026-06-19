import { useState, useRef, useEffect, useCallback } from 'react'
import { useVoz } from '../hooks/useVoz'

const SUGERENCIAS = [
  '¿Cuánto me falta para llegar?',
  'Estoy muy cansado, tengo sueño',
  'Tuve un accidente, hay heridos',
  '¿Cómo está la vía?',
  'Se pinchó una llanta'
]

export default function CabinaConductor({ vehiculo, procesando, onMensaje, hablarRef, respuestaCentro }) {
  const [mensajes, setMensajes] = useState([
    { rol: 'copiloto', texto: 'Copiloto activo. Ruta Bogotá–Medellín bajo monitoreo. ¿En qué te ayudo?' }
  ])
  const [textoManual, setTextoManual] = useState('')
  // La API key de Claude se recuerda en la pestaña; también puede venir de
  // VITE_ANTHROPIC_API_KEY (.env). Con key, el botón de voz lo responde el modelo.
  const [apiKey, setApiKey] = useState(
    () => sessionStorage.getItem('copiloto_api_key')
      || import.meta.env.VITE_GEMINI_API_KEY
      || import.meta.env.VITE_ANTHROPIC_API_KEY
      || ''
  )
  const [mostrarApiKey, setMostrarApiKey] = useState(false)

  const cambiarApiKey = (valor) => {
    setApiKey(valor)
    try { sessionStorage.setItem('copiloto_api_key', valor) } catch { /* noop */ }
  }
  const chatEndRef = useRef(null)

  const agregarMensaje = useCallback((rol, texto) => {
    setMensajes(prev => [...prev, { rol, texto, ts: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) }])
  }, [])

  const manejarTranscript = useCallback(async (texto) => {
    if (!texto.trim()) return
    agregarMensaje('conductor', texto)
    const respuesta = await onMensaje({ texto, apiKey })
    if (respuesta) {
      agregarMensaje('copiloto', respuesta)
      hablar(respuesta)
    }
  }, [agregarMensaje, onMensaje, apiKey])

  const { escuchando, hablando, soportado, iniciarEscucha, detenerEscucha, hablar } = useVoz({
    onTranscript: manejarTranscript,
    lang: 'es-CO'
  })

  // Exponer la función hablar al App padre para que el centro pueda hablarle al conductor
  useEffect(() => {
    if (hablarRef) hablarRef.current = hablar
  }, [hablar, hablarRef])

  // Scroll al último mensaje
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensajes])

  // Mostrar respuesta del centro como mensaje entrante
  useEffect(() => {
    if (respuestaCentro) {
      agregarMensaje('centro', respuestaCentro)
    }
  }, [respuestaCentro])

  const enviarTexto = async () => {
    if (!textoManual.trim() || procesando) return
    const texto = textoManual.trim()
    setTextoManual('')
    await manejarTranscript(texto)
  }

  const manejarKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviarTexto() }
  }

  const estadoMic = escuchando ? 'escuchando' : hablando ? 'hablando' : procesando ? 'pensando' : ''
  const textoEstado = escuchando ? 'Escuchando...' : hablando ? 'Respondiendo...' : procesando ? 'Procesando...' : soportado ? 'Pulsa para hablar' : 'Modo texto activo'
  const pct = vehiculo ? Math.round((vehiculo.km_recorridos / vehiculo.km_totales) * 100) : 0
  // Proveedor de IA según el prefijo de la key (sk-ant- = Claude, AIza = Gemini)
  const proveedorIA = apiKey.startsWith('sk-ant-') ? 'CLAUDE AI' : apiKey.startsWith('AIza') ? 'GEMINI' : null

  return (
    <div className="cabina">
      {/* Header */}
      <div className="cabina-header">
        <div>
          <div className="cabina-logo">COPILOTO</div>
          <div className="cabina-veh-id">{vehiculo?.id} · {vehiculo?.conductor}</div>
        </div>
        <div className="cabina-ruta-badge">{vehiculo?.ruta || '—'}</div>
        <span className={`modo-badge ${proveedorIA ? 'claude' : 'reglas'}`}>
          {proveedorIA || 'MODO DEMO'}
        </span>
      </div>

      {/* Stats del vehículo */}
      <div className="veh-info-bar">
        <div className="veh-stat">
          <span className="veh-stat-label">Velocidad</span>
          <span className={`veh-stat-val ${vehiculo?.velocidad > 80 ? 'warn' : ''}`}>
            {vehiculo?.velocidad || 0} km/h
          </span>
        </div>
        <div className="veh-stat">
          <span className="veh-stat-label">Recorrido</span>
          <span className="veh-stat-val">{vehiculo?.km_recorridos || 0} km</span>
        </div>
        <div className="veh-stat">
          <span className="veh-stat-label">Restante</span>
          <span className="veh-stat-val">{vehiculo ? vehiculo.km_totales - vehiculo.km_recorridos : 0} km</span>
        </div>
        <div className="veh-stat" style={{ flex: 1 }}>
          <span className="veh-stat-label">Progreso {pct}%</span>
          <div className="flota-progress" style={{ marginTop: 6 }}>
            <div className="flota-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Área del micrófono */}
      <div className="mic-area">
        <button
          className={`mic-btn ${estadoMic}`}
          onClick={escuchando ? detenerEscucha : iniciarEscucha}
          disabled={!soportado || procesando || hablando}
          title={textoEstado}
        >
          {escuchando ? '🔴' : hablando ? '🔊' : procesando ? '⏳' : '🎙️'}
        </button>

        {/* Ondas de voz */}
        <div className={`onda-container ${escuchando ? 'activo' : ''}`}>
          {[...Array(7)].map((_, i) => <div key={i} className="onda-bar" />)}
        </div>

        <div className="mic-status">{textoEstado}</div>

        {/* Sugerencias rápidas */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', maxWidth: 340 }}>
          {SUGERENCIAS.map((s, i) => (
            <button
              key={i}
              onClick={() => manejarTranscript(s)}
              disabled={procesando || escuchando || hablando}
              style={{
                padding: '4px 10px',
                fontSize: 10,
                borderRadius: 12,
                border: '1px solid #333',
                background: '#1a1a1a',
                color: '#888',
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
              onMouseEnter={e => { e.target.style.borderColor = '#555'; e.target.style.color = '#ccc' }}
              onMouseLeave={e => { e.target.style.borderColor = '#333'; e.target.style.color = '#888' }}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="mic-hint">
          {soportado
            ? 'Toca el micrófono para activarlo; se apaga solo tras 5 segundos en silencio. También puedes usar las sugerencias o escribir abajo.'
            : 'Tu navegador no soporta voz. Usa el campo de texto.'}
        </div>
      </div>

      {/* Chat */}
      <div className="chat-area">
        {mensajes.map((m, i) => (
          <div key={i} className={`chat-msg ${m.rol}`}>
            <span className="chat-label">
              {m.rol === 'conductor' ? vehiculo?.conductor || 'Conductor' : m.rol === 'centro' ? 'Centro de Control' : 'Copiloto'}
              {m.ts ? ` · ${m.ts}` : ''}
            </span>
            <div className="chat-bubble" style={m.rol === 'centro' ? { background: 'rgba(0,56,147,0.3)', borderColor: 'rgba(0,56,147,0.6)', color: '#a0c0ff' } : {}}>
              {m.texto}
            </div>
          </div>
        ))}
        {procesando && (
          <div className="chat-msg copiloto">
            <span className="chat-label">Copiloto</span>
            <div className="chat-bubble" style={{ color: '#555' }}>Procesando...</div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input de texto (fallback) */}
      <div className="btn-texto-fallback">
        <input
          className="texto-input"
          type="text"
          placeholder="Escribe tu mensaje..."
          value={textoManual}
          onChange={e => setTextoManual(e.target.value)}
          onKeyDown={manejarKeyDown}
          disabled={procesando}
        />
        <button className="btn-enviar" onClick={enviarTexto} disabled={!textoManual.trim() || procesando}>
          Enviar
        </button>
      </div>

      {/* API Key (opcional) */}
      <div className="api-key-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span className="api-key-label">API Key IA · Claude o Gemini (opcional)</span>
          <button
            onClick={() => setMostrarApiKey(!mostrarApiKey)}
            style={{ fontSize: 10, color: '#555', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            {mostrarApiKey ? 'ocultar' : 'configurar'}
          </button>
        </div>
        {mostrarApiKey && (
          <div className="api-key-row">
            <input
              className="api-key-input"
              type="password"
              placeholder="sk-ant-... (Claude) o AIza... (Gemini)"
              value={apiKey}
              onChange={e => cambiarApiKey(e.target.value)}
            />
          </div>
        )}
        {!mostrarApiKey && (
          <div style={{ fontSize: 10, color: '#444' }}>
            {proveedorIA
              ? `✓ Usando ${proveedorIA}`
              : apiKey
                ? '⚠ Key no reconocida (usa sk-ant-... o AIza...)'
                : 'Sin API Key — modo demo (reglas)'}
          </div>
        )}
      </div>
    </div>
  )
}
