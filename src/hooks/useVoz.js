import { useState, useEffect, useRef, useCallback } from 'react'

// Verifica soporte de Web Speech API
const SR = window.SpeechRecognition || window.webkitSpeechRecognition

// Tiempo de inactividad tras el cual el micrófono se apaga solo
const TIMEOUT_INACTIVIDAD_MS = 5000

export function useVoz({ onTranscript, lang = 'es-CO' }) {
  const [escuchando, setEscuchando] = useState(false)
  const [hablando, setHablando] = useState(false)
  const [soportado] = useState(() => !!SR)

  const reconRef = useRef(null)
  const timerRef = useRef(null)
  // true = el micro NO debe estar escuchando (parada manual o por timeout).
  // Sirve para que onend NO vuelva a arrancar el reconocimiento solo.
  const detenidoManualRef = useRef(true)
  // true = pausa temporal porque el copiloto está hablando (para no oírse a sí mismo)
  const pausaVozRef = useRef(false)

  const limpiarTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  // (Re)arma el temporizador de inactividad: si no llega nada en 5 s, apaga el micro
  const armarTimeout = useCallback(() => {
    limpiarTimer()
    timerRef.current = setTimeout(() => {
      detenidoManualRef.current = true // apagado por inactividad: que onend no reinicie
      try { reconRef.current?.stop() } catch { /* noop */ }
    }, TIMEOUT_INACTIVIDAD_MS)
  }, [limpiarTimer])

  // Crear y configurar el reconocedor de voz (continuo)
  const crearReconocedor = useCallback(() => {
    if (!SR) return null
    const r = new SR()
    r.lang = lang
    r.continuous = true
    r.interimResults = true // permite reiniciar el contador de inactividad mientras se habla
    r.maxAlternatives = 1

    r.onresult = (e) => {
      armarTimeout() // cualquier actividad (parcial o final) reinicia los 5 s
      const ultimo = e.results[e.results.length - 1]
      if (ultimo.isFinal) {
        const texto = ultimo[0].transcript
        if (texto && texto.trim()) onTranscript(texto.trim())
      }
    }

    r.onend = () => {
      // Reiniciar SOLO si seguimos en modo escucha y no es pausa por voz
      if (!detenidoManualRef.current && !pausaVozRef.current) {
        try { r.start(); return } catch { /* cae a apagar */ }
      }
      limpiarTimer()
      setEscuchando(false)
    }

    r.onerror = (e) => {
      // Permiso denegado: apagar de forma definitiva
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        detenidoManualRef.current = true
        limpiarTimer()
        setEscuchando(false)
      }
      // Otros errores (no-speech, network): dejar que onend decida si reinicia
    }

    return r
  }, [lang, onTranscript, armarTimeout, limpiarTimer])

  // Toggle ON: activa el reconocimiento continuo
  const iniciarEscucha = useCallback(() => {
    if (!soportado || escuchando) return
    detenidoManualRef.current = false
    pausaVozRef.current = false
    reconRef.current = crearReconocedor()
    if (!reconRef.current) return
    try {
      reconRef.current.start()
      setEscuchando(true)
      armarTimeout()
    } catch (e) {
      console.warn('No se pudo iniciar escucha:', e)
    }
  }, [soportado, escuchando, crearReconocedor, armarTimeout])

  // Toggle OFF: parada manual
  const detenerEscucha = useCallback(() => {
    detenidoManualRef.current = true
    limpiarTimer()
    try { reconRef.current?.stop() } catch { /* noop */ }
    setEscuchando(false)
  }, [limpiarTimer])

  // Síntesis de voz en español colombiano.
  // Mientras habla, pausa el reconocimiento para que el copiloto no se oiga a sí mismo,
  // y lo reanuda al terminar si el micro seguía activado.
  const hablar = useCallback((texto) => {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()

    const estabaEscuchando = !detenidoManualRef.current
    if (estabaEscuchando) {
      pausaVozRef.current = true
      limpiarTimer()
      try { reconRef.current?.stop() } catch { /* noop */ }
    }

    const utt = new SpeechSynthesisUtterance(texto)
    utt.lang = lang
    utt.rate = 1.05
    utt.pitch = 0.95
    utt.volume = 1
    utt.onstart = () => setHablando(true)

    const finalizar = () => {
      setHablando(false)
      pausaVozRef.current = false
      // Reanudar la escucha solo si el micro seguía activado (no fue parada manual)
      if (estabaEscuchando && !detenidoManualRef.current) {
        try {
          reconRef.current = crearReconocedor()
          reconRef.current.start()
          setEscuchando(true)
          armarTimeout()
        } catch { /* noop */ }
      }
    }
    utt.onend = finalizar
    utt.onerror = finalizar

    // Pausa breve para que el navegador esté listo
    setTimeout(() => window.speechSynthesis.speak(utt), 100)
  }, [lang, crearReconocedor, armarTimeout, limpiarTimer])

  const cancelarVoz = useCallback(() => {
    window.speechSynthesis?.cancel()
    setHablando(false)
  }, [])

  // Limpiar al desmontar
  useEffect(() => {
    return () => {
      limpiarTimer()
      detenidoManualRef.current = true
      try { reconRef.current?.abort() } catch { /* noop */ }
      window.speechSynthesis?.cancel()
    }
  }, [limpiarTimer])

  return { escuchando, hablando, soportado, iniciarEscucha, detenerEscucha, hablar, cancelarVoz }
}
