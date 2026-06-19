import { useEffect, useRef, useState } from 'react'

// Panel de cámara en el navegador (getUserMedia). Requiere contexto seguro
// (HTTPS o localhost). Sirve como dashcam / monitoreo del conductor y permite
// capturar fotogramas.
// NOTA sobre Voxel51: FiftyOne/Voxel51 es una plataforma de visión por
// computador en Python y NO corre en el navegador. Las capturas que se
// descargan aquí pueden analizarse luego en FiftyOne (offline), p. ej. para
// detección de fatiga o de riesgos en la vía.
export default function CamaraVial({ onCerrar }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [facing, setFacing] = useState('environment') // trasera (vía) por defecto
  const [error, setError] = useState('')
  const [capturas, setCapturas] = useState(0)

  useEffect(() => {
    let cancelado = false
    const iniciar = async () => {
      setError('')
      try {
        streamRef.current?.getTracks().forEach(t => t.stop())
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
        if (cancelado) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
      } catch (e) {
        setError(e.name === 'NotAllowedError'
          ? 'Permiso de cámara denegado.'
          : 'No se pudo abrir la cámara (requiere HTTPS o localhost).')
      }
    }
    iniciar()
    return () => { cancelado = true; streamRef.current?.getTracks().forEach(t => t.stop()) }
  }, [facing])

  const capturar = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d').drawImage(v, 0, 0)
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/jpeg', 0.9)
    a.download = `copiloto-captura-${Date.now()}.jpg`
    a.click()
    setCapturas(c => c + 1)
  }

  return (
    <div className="camara-panel">
      <div className="camara-header">
        <span className="camara-titulo">📷 Cámara vial</span>
        <button className="btn-link" onClick={onCerrar}>cerrar</button>
      </div>

      {error
        ? <div className="camara-error">{error}</div>
        : <video ref={videoRef} className="camara-video" playsInline muted />}

      <div className="camara-controles">
        <button className="tele-btn" onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}>
          🔄 Cambiar
        </button>
        <button className="tele-btn" onClick={capturar} disabled={!!error}>📸 Capturar</button>
      </div>

      <div className="camara-nota">
        {capturas > 0 ? `${capturas} captura(s) descargada(s). ` : ''}
        Las capturas pueden analizarse en Voxel51/FiftyOne (offline).
      </div>
    </div>
  )
}
