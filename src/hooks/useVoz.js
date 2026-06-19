import { useState, useEffect, useRef, useCallback } from 'react'

// Verifica soporte de Web Speech API
const SR = window.SpeechRecognition || window.webkitSpeechRecognition

export function useVoz({ onTranscript, lang = 'es-CO' }) {
  const [escuchando, setEscuchando] = useState(false)
  const [hablando, setHablando] = useState(false)
  const [soportado] = useState(() => !!SR)
  const reconRef = useRef(null)

  // Crear y configurar el reconocedor de voz
  const crearReconocedor = useCallback(() => {
    if (!SR) return null
    const r = new SR()
    r.lang = lang
    r.continuous = false
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const texto = e.results[0][0].transcript
      onTranscript(texto)
      setEscuchando(false)
    }
    r.onend = () => setEscuchando(false)
    r.onerror = (e) => {
      console.warn('Speech error:', e.error)
      setEscuchando(false)
    }
    return r
  }, [lang, onTranscript])

  const iniciarEscucha = useCallback(() => {
    if (!soportado || escuchando) return
    // Re-crear el reconocedor cada vez (más confiable en Chrome)
    reconRef.current = crearReconocedor()
    if (!reconRef.current) return
    try {
      reconRef.current.start()
      setEscuchando(true)
    } catch (e) {
      console.warn('No se pudo iniciar escucha:', e)
    }
  }, [soportado, escuchando, crearReconocedor])

  const detenerEscucha = useCallback(() => {
    reconRef.current?.stop()
    setEscuchando(false)
  }, [])

  // Síntesis de voz en español colombiano
  const hablar = useCallback((texto) => {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(texto)
    utt.lang = lang
    utt.rate = 1.05
    utt.pitch = 0.95
    utt.volume = 1
    utt.onstart = () => setHablando(true)
    utt.onend = () => setHablando(false)
    utt.onerror = () => setHablando(false)
    // Pausa breve para que el browser esté listo
    setTimeout(() => window.speechSynthesis.speak(utt), 100)
  }, [lang])

  const cancelarVoz = useCallback(() => {
    window.speechSynthesis?.cancel()
    setHablando(false)
  }, [])

  // Limpiar al desmontar
  useEffect(() => {
    return () => {
      reconRef.current?.abort()
      window.speechSynthesis?.cancel()
    }
  }, [])

  return { escuchando, hablando, soportado, iniciarEscucha, detenerEscucha, hablar, cancelarVoz }
}
