// Modo sin API key: patrones de lenguaje natural → acciones del agente
// Normaliza texto quitando tildes para matching robusto

function norm(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
}

function coincide(texto, keywords) {
  const t = norm(texto)
  return keywords.some(k => t.includes(norm(k)))
}

// Patrones en orden de precedencia (primero el más específico)
const PATRONES = [
  // ── EMERGENCIAS CON HERIDOS (escala automáticamente) ──
  {
    keywords: ['herido', 'heridos', 'lesionado', 'lesionada', 'muerto', 'inconsciente', 'no respira', 'sangre mucho'],
    accion: 'reportar_incidente',
    params: { tipo: 'accidente_con_heridos', descripcion: 'Conductor reporta heridos en el lugar del accidente', heridos: true, gravedad: 'alta' },
    escalar: true,
    nivel_alerta: 'rojo',
    respuesta: () => 'EMERGENCIA activada. Centro de control notificado. Por favor llama al 1-2-3 ahora mismo. No muevas a los heridos. El centro de control está coordinando los servicios de emergencia.'
  },

  // ── ACCIDENTES SIN ESPECIFICAR HERIDOS ──
  {
    keywords: ['accidente', 'choque', 'choqué', 'me chocaron', 'colisión', 'volcó', 'volcamiento', 'me volqué'],
    accion: 'reportar_incidente',
    params: { tipo: 'colisión', descripcion: 'Accidente vial reportado por el conductor', heridos: false, gravedad: 'media' },
    escalar: false,
    respuesta: () => '¿Hay personas heridas? He reportado el accidente al sistema PESV. Activa las luces de emergencia, coloca los triángulos de seguridad y permanece en el lugar si es seguro hacerlo.'
  },

  // ── SOMNOLENCIA (alta gravedad, escala) ──
  {
    keywords: ['cansado', 'muy cansado', 'me quedo dormido', 'sueño', 'somnolencia', 'me estoy durmiendo', 'no aguanto'],
    accion: 'registrar_novedad',
    params: { categoria: 'conductor', descripcion: 'Conductor reporta somnolencia al volante', gravedad: 'alta' },
    escalar: true,
    nivel_alerta: 'naranja',
    respuesta: () => 'Registré somnolencia como NOVEDAD URGENTE en el libro PESV. Esto es serio. Busca el próximo paradero seguro y detente. Un descanso de 20 minutos puede salvarte la vida. El centro de control ha sido notificado.'
  },

  // ── FALLA DE FRENOS ──
  {
    keywords: ['freno', 'frenos', 'no frena', 'falla de frenos', 'se me fueron los frenos'],
    accion: 'registrar_novedad',
    params: { categoria: 'mecanica', descripcion: 'Falla en sistema de frenos reportada por conductor', gravedad: 'alta' },
    escalar: true,
    nivel_alerta: 'rojo',
    respuesta: () => 'ALERTA MECÁNICA CRÍTICA. Centro notificado. Usa el freno de motor reduciendo marchas. Busca una salida de emergencia o una pendiente ascendente. No uses el freno de parqueo a alta velocidad. Mantén la calma.'
  },

  // ── PROBLEMAS DE LLANTA ──
  {
    keywords: ['llanta', 'pincho', 'llanta baja', 'rueda', 'se pinchó'],
    accion: 'registrar_novedad',
    params: { categoria: 'mecanica', descripcion: 'Problema con llanta reportado por conductor', gravedad: 'media' },
    escalar: false,
    respuesta: () => 'Novedad de llanta registrada en el libro PESV. Reduce la velocidad gradualmente, sin frenar bruscamente. Mantén el volante firme y busca un lugar seguro para detenerte. ¿Tienes llanta de repuesto?'
  },

  // ── DERRUMBE / VÍA CERRADA ──
  {
    keywords: ['derrumbe', 'deslizamiento', 'vía cerrada', 'bloqueo', 'hay un derrumbe', 'palos en la vía', 'piedras'],
    accion: 'registrar_novedad',
    params: { categoria: 'vial', descripcion: 'Obstáculo o cierre vial reportado por conductor', gravedad: 'media' },
    escalar: false,
    respuesta: () => 'Novedad vial registrada y enviada al centro de control. Información compartida con otros vehículos de la flota. Mantén distancia de seguridad y activa las luces de emergencia.'
  },

  // ── CONSULTA DE ETA ──
  {
    keywords: ['cuánto falta', 'cuánto me falta', 'cuándo llego', 'a qué hora llego', 'hora de llegada', 'tiempo restante'],
    accion: 'consultar_ruta',
    params: { tipo: 'eta' },
    respuesta: (r) => r?.respuesta || 'Calculando tiempo de llegada...'
  },

  // ── CONSULTA DE DISTANCIA ──
  {
    keywords: ['cuántos kilómetros', 'cuántos km', 'qué distancia', 'cuánto he recorrido'],
    accion: 'consultar_ruta',
    params: { tipo: 'distancia' },
    respuesta: (r) => r?.respuesta || 'Consultando distancia...'
  },

  // ── CONDICIONES DE VÍA ──
  {
    keywords: ['condiciones', 'cómo está la vía', 'hay niebla', 'llueve', 'estado de la vía', 'hay tráfico'],
    accion: 'consultar_ruta',
    params: { tipo: 'condiciones' },
    respuesta: (r) => r?.respuesta || 'Consultando condiciones viales...'
  },

  // ── PEAJES ──
  {
    keywords: ['peaje', 'peajes', 'cuánto cuesta el peaje', 'próximo peaje'],
    accion: 'consultar_ruta',
    params: { tipo: 'peajes' },
    respuesta: (r) => r?.respuesta || 'Consultando información de peajes...'
  },

  // ── VELOCIDAD ACTUAL ──
  {
    keywords: ['a cuánto voy', 'cuánto voy', 'velocidad', 'cuánta velocidad'],
    accion: null,
    respuesta: () => 'Según el GPS del vehículo vas a 75 kilómetros por hora. El límite en esta vía es 80. Vas dentro del límite.'
  },

  // ── COMBUSTIBLE ──
  {
    keywords: ['combustible', 'gasolina', 'gasoil', 'acpm', 'tanque', 'cuánto combustible'],
    accion: 'registrar_novedad',
    params: { categoria: 'mecanica', descripcion: 'Consulta de nivel de combustible', gravedad: 'baja' },
    respuesta: () => 'El nivel de combustible es aproximadamente el 60 por ciento. La próxima estación de servicio está en 28 kilómetros, en el municipio de Honda.'
  },

  // ── PARADA / DESCANSO ──
  {
    keywords: ['voy a parar', 'voy a descansar', 'me voy a detener', 'descanso', 'pausa'],
    accion: 'registrar_novedad',
    params: { categoria: 'conductor', descripcion: 'Conductor informa parada para descanso', gravedad: 'baja' },
    respuesta: () => 'Parada registrada en el libro PESV. La normativa PESV recomienda un descanso mínimo de 20 minutos cada 4 horas. Que descanses bien.'
  },

  // ── SALUDO / INICIO ──
  {
    keywords: ['hola', 'buenos días', 'buenas tardes', 'buenas noches', 'copiloto', 'estás ahí'],
    accion: null,
    respuesta: () => 'Hola. Copiloto activo. Estoy monitoreando tu ruta Bogotá - Medellín. Puedo ayudarte con información de ruta, registrar novedades en el libro PESV, o activar emergencias. ¿En qué te ayudo?'
  },

  // ── AYUDA ──
  {
    keywords: ['qué puedes hacer', 'qué haces', 'ayuda', 'comandos', 'para qué sirves'],
    accion: null,
    respuesta: () => 'Soy tu copiloto de seguridad vial. Puedes decirme: cuánto falta para llegar, cómo está la vía, tengo somnolencia, se pinchó una llanta, tuve un accidente, o hay heridos. También registro todo en el libro PESV automáticamente.'
  }
]

// Respuesta por defecto cuando ningún patrón coincide
const PATRON_DEFAULT = {
  accion: null,
  params: null,
  respuesta: () => 'Entendido. Si necesitas algo, puedes preguntarme cuánto falta para llegar, cómo está la vía, o reportar cualquier novedad o emergencia.'
}

/**
 * Procesa el texto del conductor con reglas y retorna la acción a ejecutar.
 * @param {string} texto - Lo que dijo el conductor
 * @param {object} contexto - { vehiculo }
 * @returns {{ patron, accion, params, requiereEscalar, nivel_alerta }}
 */
export function procesarConReglas(texto, contexto = {}) {
  for (const patron of PATRONES) {
    if (coincide(texto, patron.keywords)) {
      return {
        patron,
        accion: patron.accion,
        params: patron.params,
        requiereEscalar: patron.escalar || false,
        nivel_alerta: patron.nivel_alerta || 'amarillo'
      }
    }
  }
  return {
    patron: PATRON_DEFAULT,
    accion: PATRON_DEFAULT.accion,
    params: PATRON_DEFAULT.params,
    requiereEscalar: false,
    nivel_alerta: 'amarillo'
  }
}

// ──────────────────────────────────────────────
// CHECKLIST PRE-VIAJE — escalas del estado del conductor
// (úsalas en la UI y en la sincronización de la Fase 4)
// ──────────────────────────────────────────────
export const ESCALAS = {
  gasolina: ['alto', 'medio', 'bajo'],
  aceite: ['bien', 'revisar', 'alerta'],
  estadoFisico: ['bien', 'cansado', 'sueno'],
  emergencia: ['accidente', 'varado', 'me_perdi', 'necesito_ayuda']
}

function capitalizar(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

/**
 * Dictamen de aptitud para el viaje a partir de las respuestas del checklist.
 * Reglas (reutilizables por el modo reglas y por el modo Claude):
 *  - No apto: aceite='alerta', estadoFisico='sueno', sin documentos, o sin luces.
 *  - Apto con precaución: combustible medio/bajo, aceite='revisar', o cansado.
 *  - Apto: todo en orden.
 * @param {object} r - { combustible, aceite, estadoFisico, documentos(bool),
 *                        luces(bool), equipo(bool), celular(bool), clima? }
 * @returns {{ resultado, motivo, recomendacion, recomendaciones }}
 */
export function dictamenAptitud(r = {}) {
  const recomendaciones = []

  // Factores que impiden salir (No apto)
  const bloqueos = []
  if (r.aceite === 'alerta') { bloqueos.push('nivel de aceite en alerta'); recomendaciones.push('revisar el aceite antes de salir') }
  if (r.estadoFisico === 'sueno') { bloqueos.push('sueño al volante'); recomendaciones.push('no conducir hasta descansar bien') }
  if (r.documentos === false) { bloqueos.push('documentos incompletos'); recomendaciones.push('completar los documentos antes de salir') }
  if (r.luces === false) { bloqueos.push('luces con falla'); recomendaciones.push('reparar las luces antes de salir') }

  // Factores de precaución
  const precauciones = []
  if (r.combustible === 'medio' || r.combustible === 'bajo') {
    precauciones.push(`combustible ${r.combustible}`)
    if (r.combustible === 'bajo') recomendaciones.push('tanquear antes de salir')
  }
  if (r.aceite === 'revisar') { precauciones.push('aceite por revisar'); recomendaciones.push('revisar el aceite en la próxima parada') }
  if (r.estadoFisico === 'cansado') { precauciones.push('cansancio'); recomendaciones.push('hacer pausa cada 45 minutos') }
  if (r.equipo === false) { precauciones.push('equipo de seguridad incompleto'); recomendaciones.push('usar casco/cinturón y llevar el equipo') }
  if (r.celular === false) { precauciones.push('celular con poca batería'); recomendaciones.push('cargar el celular antes de salir') }
  if (r.clima === 'malo') { precauciones.push('clima adverso'); recomendaciones.push('reducir velocidad y aumentar la distancia de frenado') }

  let resultado, motivo
  if (bloqueos.length) {
    resultado = 'No apto'
    motivo = bloqueos.join(', ') + '.'
  } else if (precauciones.length) {
    resultado = 'Apto con precaución'
    motivo = precauciones.join(', ') + '.'
  } else {
    resultado = 'Apto'
    motivo = 'todos los puntos del checklist están en orden.'
    recomendaciones.push('mantener pausas regulares y conducción defensiva')
  }

  return {
    resultado,
    motivo: capitalizar(motivo),
    recomendacion: capitalizar(recomendaciones.join('; ')) + '.',
    recomendaciones
  }
}
