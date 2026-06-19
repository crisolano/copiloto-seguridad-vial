import { useState, useEffect } from 'react'
import MapaRuta from './MapaRuta'

const NIVEL_COLOR = {
  amarillo: '#FCD116',
  naranja: '#f97316',
  rojo: '#CE1126'
}

export default function CentroControl({ flota, eventLog, emergencia, ruta, posicionVehiculo, marcadores, miembros, vehiculosMapa, onLimpiarEmergencia, onResponder }) {
  const hayMiembros = miembros && miembros.length > 0
  const [hora, setHora] = useState(new Date().toLocaleTimeString('es-CO'))
  const [respuestaOp, setRespuestaOp] = useState('')

  // Reloj en tiempo real
  useEffect(() => {
    const id = setInterval(() => setHora(new Date().toLocaleTimeString('es-CO')), 1000)
    return () => clearInterval(id)
  }, [])

  const enviarRespuesta = () => {
    if (!respuestaOp.trim()) return
    onResponder(respuestaOp.trim())
    setRespuestaOp('')
  }

  const esEmergencia = !!emergencia

  return (
    <div className={`centro ${esEmergencia ? 'emergencia-activa' : ''}`}>
      {/* Header */}
      <div className="centro-header">
        <div>
          <div className="centro-logo">CENTRO DE CONTROL</div>
          <div style={{ fontSize: 10, color: '#444', marginTop: 2 }}>FlotaSeg · Resolución 40595/2022</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className={`indicador-dot ${esEmergencia ? 'rojo' : ''}`} />
          <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#555' }}>{hora}</span>
        </div>
      </div>

      {/* Banner de emergencia (se activa solo, autónomamente) */}
      {emergencia && (
        <div className="emergencia-banner">
          <div className="emergencia-titulo">
            🚨 ALERTA {emergencia.nivel_alerta?.toUpperCase()} — {emergencia.vehiculo_id}
          </div>
          <div className="emergencia-info">
            <strong>Motivo:</strong> {emergencia.motivo}<br />
            {emergencia.datos?.tipo && <><strong>Tipo:</strong> {emergencia.datos.tipo}<br /></>}
            {emergencia.datos?.heridos && <><strong>HERIDOS REPORTADOS</strong><br /></>}
          </div>
          <div className="emergencia-ts">Recibido a las {emergencia.ts}</div>

          {/* Input respuesta del operador al conductor */}
          <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
            <input
              type="text"
              placeholder="Responder al conductor..."
              value={respuestaOp}
              onChange={e => setRespuestaOp(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && enviarRespuesta()}
              style={{
                flex: 1,
                background: '#1a0505',
                border: '1px solid #660000',
                borderRadius: 5,
                padding: '6px 10px',
                fontSize: 12,
                color: '#ffaaaa',
                outline: 'none',
                fontFamily: 'inherit'
              }}
            />
            <button
              onClick={enviarRespuesta}
              disabled={!respuestaOp.trim()}
              style={{
                padding: '6px 12px',
                background: '#660000',
                color: '#ffaaaa',
                border: '1px solid var(--col-rojo)',
                borderRadius: 5,
                fontSize: 11,
                cursor: 'pointer'
              }}
            >
              Enviar
            </button>
          </div>
          <button className="btn-atender" onClick={onLimpiarEmergencia} style={{ marginTop: 6 }}>
            Marcar atendida
          </button>
        </div>
      )}

      {/* Conductores reales del grupo (sincronización en vivo) */}
      {hayMiembros && (
        <div className="flota-section">
          <div className="section-title">Conductores del grupo — {miembros.length} en línea</div>
          <div className="flota-lista">
            {miembros.map(m => (
              <div
                key={m.usuario_id}
                className={`flota-item ${m.en_emergencia ? 'emergencia-item' : 'activo-demo'}`}
              >
                <div className={`flota-dot ${m.en_emergencia ? 'emergencia' : (m.velocidad > 0 ? 'activo' : 'descanso')}`} />
                <div className="flota-id">{(m.nombre || 'COND').split(' ')[0]}</div>
                <div className="flota-datos">
                  <div className="flota-conductor">{m.nombre || 'Conductor'}</div>
                  <div className="flota-ruta">
                    ⛽ {m.gasolina || '—'} · 🛢 {m.aceite || '—'} · 😴 {m.estado_fisico || '—'} · ⏱ {m.tiempo_conduccion_min ?? 0} min
                  </div>
                </div>
                <div className={`flota-vel ${m.velocidad > 80 ? 'warn' : m.velocidad ? '' : 'detenido'}`}>
                  {m.velocidad ? `${m.velocidad} km/h` : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Flota simulada (cuando no hay grupo conectado) */}
      {!hayMiembros && (
      <div className="flota-section">
        <div className="section-title">Flota activa — {flota.length} vehículos</div>
        <div className="flota-lista">
          {flota.map(v => {
            const esEnEmergencia = emergencia && emergencia.vehiculo_id === v.id
            const pct = Math.round((v.km_recorridos / v.km_totales) * 100)
            const velClass = v.velocidad > 80 ? 'warn' : v.velocidad === 0 ? 'detenido' : ''

            return (
              <div
                key={v.id}
                className={`flota-item ${v.esActivo ? 'activo-demo' : ''} ${esEnEmergencia ? 'emergencia-item' : ''}`}
              >
                <div className={`flota-dot ${esEnEmergencia ? 'emergencia' : v.estado}`} />
                <div className="flota-id">{v.id}</div>
                <div className="flota-datos">
                  <div className="flota-conductor">{v.conductor}</div>
                  <div className="flota-ruta">{v.ruta}</div>
                  <div className="flota-progress">
                    <div className="flota-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div>
                  <div className={`flota-vel ${velClass}`}>
                    {v.velocidad > 0 ? `${v.velocidad} km/h` : 'Detenido'}
                  </div>
                  <div style={{ fontSize: 9, color: '#555', textAlign: 'right' }}>{pct}%</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      )}

      {/* Mapa en vivo — supervisión de posición y eventos */}
      <div className="mapa-section">
        <div className="section-title">Mapa en vivo — supervisión de ruta</div>
        <MapaRuta ruta={ruta} posicion={posicionVehiculo} marcadores={marcadores} vehiculos={vehiculosMapa} />
      </div>

      {/* Log PESV */}
      <div className="log-section">
        <div className="section-title" style={{ marginTop: 12 }}>
          Registro PESV — {eventLog.length} eventos
        </div>
        <div className="log-lista">
          {eventLog.length === 0 && (
            <div style={{ fontSize: 11, color: '#444', padding: '8px 0', textAlign: 'center' }}>
              Sin eventos. El copiloto registra aquí cada novedad.
            </div>
          )}
          {eventLog.map(ev => (
            <div key={ev.id} className={`log-item ${ev.tipo}`}>
              <span className="log-ts">{ev.ts}</span>
              <span className={`log-tipo ${ev.tipo}`}>{ev.tipo}</span>
              <span className="log-desc">
                {ev.vehiculo && <strong style={{ color: '#666' }}>{ev.vehiculo} </strong>}
                {ev.descripcion}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer PESV */}
      <div className="pesv-footer">
        PESV · Resolución 40595 de 2022 · Todos los registros tienen valor legal como evidencia de seguridad vial
      </div>
    </div>
  )
}
