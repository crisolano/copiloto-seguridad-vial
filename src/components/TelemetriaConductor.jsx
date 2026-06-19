// Franja de telemetría del conductor (Fase 3): estado de conducción, tiempo
// al volante y clima. Incluye controles de demo (detener, simular lluvia).
export default function TelemetriaConductor({
  conduciendo, detenido, varado, tiempoConduccionMin, clima,
  lluviaForzada, onToggleDetener, onToggleLluvia
}) {
  const estadoTexto = varado ? 'Posible varado' : detenido ? 'Detenido' : conduciendo ? 'En movimiento' : 'Inactivo'
  const estadoClase = varado ? 'varado' : detenido ? 'detenido' : 'movimiento'
  const lluvia = lluviaForzada || clima?.lluvia

  return (
    <div className="telemetria">
      <div className={`tele-item estado ${estadoClase}`}>
        <span className="tele-label">Estado</span>
        <span className="tele-val">{estadoTexto}</span>
      </div>

      <div className="tele-item">
        <span className="tele-label">Conduciendo</span>
        <span className="tele-val">{tiempoConduccionMin} min</span>
      </div>

      <div className="tele-item">
        <span className="tele-label">Clima</span>
        <span className="tele-val">
          {lluviaForzada
            ? '🌧️ lluvia (demo)'
            : clima
              ? `${clima.tempC != null ? Math.round(clima.tempC) + '°C ' : ''}${lluvia ? '🌧️' : '☀️'} ${clima.descripcion}`
              : '—'}
        </span>
      </div>

      <div className="tele-controles">
        <button className="tele-btn" onClick={onToggleDetener}>
          {detenido ? '▶ Reanudar' : '⏸ Detener'}
        </button>
        <button className={`tele-btn ${lluviaForzada ? 'activo' : ''}`} onClick={onToggleLluvia}>
          🌧️ Lluvia
        </button>
      </div>
    </div>
  )
}
