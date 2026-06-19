import { useState, useEffect, useRef } from 'react'
import { dictamenAptitud } from '../agente/modoReglas'
import { estimarHorasDesdeBogota, ORIGEN_VIAJE } from '../datos/ruta'

// Preguntas del checklist (en orden). Cada opción es [valor, etiqueta].
const PREGUNTAS = [
  { clave: 'combustible', texto: '¿Cómo está el combustible?', opciones: [['alto', 'Alto'], ['medio', 'Medio'], ['bajo', 'Bajo']] },
  { clave: 'aceite', texto: '¿Cómo está el aceite?', opciones: [['bien', 'Bien'], ['revisar', 'Por revisar'], ['alerta', 'En alerta']] },
  { clave: 'estadoFisico', texto: '¿Cómo te sientes? ¿Dormiste bien?', opciones: [['bien', 'Descansado'], ['cansado', 'Cansado'], ['sueno', 'Con sueño']] },
  { clave: 'documentos', texto: '¿Tienes los documentos listos?', opciones: [[true, 'Sí, listos'], [false, 'Faltan']] },
  { clave: 'luces', texto: '¿Las luces funcionan?', opciones: [[true, 'Funcionan'], [false, 'Fallan']] },
  { clave: 'equipo', texto: '¿Tienes casco, cinturón y equipo de seguridad?', opciones: [[true, 'Sí'], [false, 'No']] },
  { clave: 'celular', texto: '¿El celular tiene buena batería?', opciones: [[true, 'Sí'], [false, 'Poca/no']] }
]

const COLOR_RESULTADO = {
  'Apto': '#22c55e',
  'Apto con precaución': '#f59e0b',
  'No apto': '#CE1126'
}

// Inspección pre-viaje guiada por voz (Fase 2). Autocontenida, sin red.
export default function ChecklistPreViaje({ hablar, onFinalizar, onSaltar }) {
  const [fase, setFase] = useState('destino') // destino | duracion | checklist | dictamen
  const [destino, setDestino] = useState('')
  const [horas, setHoras] = useState(null)
  const [paso, setPaso] = useState(0)
  const [respuestas, setRespuestas] = useState({})
  const [dictamen, setDictamen] = useState(null)
  const ultimoDichoRef = useRef('')

  const decir = (t) => {
    if (!t || ultimoDichoRef.current === t) return
    ultimoDichoRef.current = t
    hablar?.(t)
  }

  // El copiloto dice por voz la pregunta/estado actual al cambiar de paso
  useEffect(() => {
    if (fase === 'destino') decir('¿A dónde vas hoy? Dime el destino del viaje.')
    else if (fase === 'duracion') decir('No pude estimar la duración. ¿El viaje supera una hora?')
    else if (fase === 'checklist') decir(PREGUNTAS[paso].texto)
    else if (fase === 'dictamen' && dictamen) {
      decir(`Resultado: ${dictamen.resultado}. ${dictamen.motivo} Recomendación: ${dictamen.recomendacion}`)
    }
  }, [fase, paso, dictamen])

  const irAChecklist = () => { setPaso(0); setRespuestas({}); setFase('checklist') }

  const finalizarCorto = () => {
    const d = {
      resultado: 'Apto',
      motivo: 'Viaje corto (menos de 1 hora); no requiere inspección completa.',
      recomendacion: 'Conducción defensiva y cinturón puesto.',
      recomendaciones: ['conducción defensiva y cinturón puesto']
    }
    setDictamen(d)
    setFase('dictamen')
  }

  const enviarDestino = () => {
    if (!destino.trim()) return
    const h = estimarHorasDesdeBogota(destino)
    setHoras(h)
    if (h == null) { setFase('duracion'); return }
    if (h > 1) irAChecklist()
    else finalizarCorto()
  }

  const responderDuracion = (superaUnaHora) => {
    if (superaUnaHora) irAChecklist()
    else finalizarCorto()
  }

  const responder = (clave, valor) => {
    const nuevas = { ...respuestas, [clave]: valor }
    setRespuestas(nuevas)
    if (paso < PREGUNTAS.length - 1) {
      setPaso(paso + 1)
    } else {
      setDictamen(dictamenAptitud(nuevas))
      setFase('dictamen')
    }
  }

  const comenzarViaje = () => {
    onFinalizar?.({
      dictamen,
      estado: {
        gasolina: respuestas.combustible || 'alto',
        aceite: respuestas.aceite || 'bien',
        estadoFisico: respuestas.estadoFisico || 'bien'
      }
    })
  }

  const pregunta = PREGUNTAS[paso]

  return (
    <div className="checklist-overlay">
      <div className="checklist-card">
        <div className="checklist-header">
          <span className="checklist-titulo">🔎 Inspección pre-viaje</span>
          <button className="btn-link" onClick={onSaltar}>saltar</button>
        </div>

        {/* Paso 1: destino */}
        {fase === 'destino' && (
          <div className="checklist-paso">
            <div className="check-pregunta">¿A dónde vas hoy?</div>
            <div className="check-sub">Salida: {ORIGEN_VIAJE}</div>
            <input
              className="seleccion-input"
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && enviarDestino()}
              placeholder="Ej: Medellín"
              autoFocus
            />
            <button className="btn-check-principal" onClick={enviarDestino} disabled={!destino.trim()}>
              Continuar
            </button>
          </div>
        )}

        {/* Paso 2: confirmar duración (si no se pudo estimar) */}
        {fase === 'duracion' && (
          <div className="checklist-paso">
            <div className="check-pregunta">¿El viaje supera 1 hora?</div>
            <div className="check-opciones">
              <button className="btn-check" onClick={() => responderDuracion(true)}>Sí, es largo</button>
              <button className="btn-check" onClick={() => responderDuracion(false)}>No, es corto</button>
            </div>
          </div>
        )}

        {/* Paso 3: checklist */}
        {fase === 'checklist' && (
          <div className="checklist-paso">
            <div className="check-progreso">Pregunta {paso + 1} de {PREGUNTAS.length}
              {horas ? ` · viaje ~${horas} h a ${destino}` : ''}</div>
            <div className="check-pregunta">{pregunta.texto}</div>
            <div className="check-opciones">
              {pregunta.opciones.map(([valor, etiqueta]) => (
                <button key={String(valor)} className="btn-check" onClick={() => responder(pregunta.clave, valor)}>
                  {etiqueta}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Paso 4: dictamen */}
        {fase === 'dictamen' && dictamen && (
          <div className="checklist-paso">
            <div className="dictamen-resultado" style={{ color: COLOR_RESULTADO[dictamen.resultado] || '#fff' }}>
              {dictamen.resultado}
            </div>
            <div className="dictamen-linea"><strong>Motivo:</strong> {dictamen.motivo}</div>
            <div className="dictamen-linea"><strong>Recomendación:</strong> {dictamen.recomendacion}</div>

            {Object.keys(respuestas).length > 0 && (
              <div className="dictamen-chips">
                <span className="dictamen-chip">Gasolina: {respuestas.combustible}</span>
                <span className="dictamen-chip">Aceite: {respuestas.aceite}</span>
                <span className="dictamen-chip">Estado: {respuestas.estadoFisico}</span>
              </div>
            )}

            <button className="btn-check-principal" onClick={comenzarViaje}>
              {dictamen.resultado === 'No apto' ? 'Entendido, no salir' : 'Comenzar viaje'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
