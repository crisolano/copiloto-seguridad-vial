// Definición de herramientas para la API de Claude (formato Anthropic tool use)
export const HERRAMIENTAS_CLAUDE = [
  {
    name: 'consultar_ruta',
    description: 'Consulta información de la ruta actual del vehículo: tiempo estimado de llegada, kilómetros restantes, condiciones de la vía, o información de peajes.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: {
          type: 'string',
          enum: ['eta', 'distancia', 'condiciones', 'peajes'],
          description: 'Tipo de consulta: eta=tiempo llegada, distancia=km, condiciones=estado vía, peajes=costos'
        }
      },
      required: ['tipo']
    }
  },
  {
    name: 'registrar_novedad',
    description: 'Registra una novedad en el libro de ruta PESV (Resolución 40595/2022). Usar para eventos mecánicos, condición del conductor, o eventos viales menores.',
    input_schema: {
      type: 'object',
      properties: {
        categoria: {
          type: 'string',
          enum: ['mecanica', 'conductor', 'vial', 'carga'],
          description: 'Categoría de la novedad'
        },
        descripcion: { type: 'string', description: 'Descripción breve de la novedad' },
        gravedad: {
          type: 'string',
          enum: ['baja', 'media', 'alta'],
          description: 'Nivel de gravedad'
        }
      },
      required: ['categoria', 'descripcion', 'gravedad']
    }
  },
  {
    name: 'reportar_incidente',
    description: 'Reporta un incidente vial en formato PESV. Usar ante accidentes, colisiones o eventos de seguridad vial.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', description: 'Tipo de incidente (colisión, volcamiento, atropello, etc.)' },
        descripcion: { type: 'string', description: 'Descripción del incidente' },
        heridos: { type: 'boolean', description: 'Si hay personas heridas o no' },
        gravedad: {
          type: 'string',
          enum: ['baja', 'media', 'alta'],
          description: 'Gravedad del incidente'
        },
        ubicacion: { type: 'string', description: 'Descripción de la ubicación aproximada' }
      },
      required: ['tipo', 'descripcion', 'heridos', 'gravedad']
    }
  },
  {
    name: 'escalar_centro_control',
    description: 'ACCIÓN AUTÓNOMA DEL AGENTE: Notifica al centro de control una emergencia. El agente DEBE llamar esta herramienta por sí solo cuando hay heridos o gravedad alta, sin esperar que el conductor lo pida. Esto es lo que hace al sistema un AGENTE real.',
    input_schema: {
      type: 'object',
      properties: {
        vehiculo_id: { type: 'string', description: 'ID del vehículo involucrado' },
        motivo: { type: 'string', description: 'Motivo de la escalación al centro de control' },
        datos_incidente: {
          type: 'object',
          description: 'Datos del incidente o novedad que genera la escalación'
        },
        nivel_alerta: {
          type: 'string',
          enum: ['amarillo', 'naranja', 'rojo'],
          description: 'Nivel de alerta: amarillo=precaución, naranja=urgente, rojo=emergencia con heridos'
        }
      },
      required: ['vehiculo_id', 'motivo', 'datos_incidente', 'nivel_alerta']
    }
  }
]

// ──────────────────────────────────────────────
// Conversión de las herramientas al formato de Google Gemini (function calling).
// Se deriva de HERRAMIENTAS_CLAUDE para no duplicar esquemas.
// ──────────────────────────────────────────────
function tipoGemini(t) {
  return ({ object: 'OBJECT', string: 'STRING', boolean: 'BOOLEAN', number: 'NUMBER', integer: 'INTEGER', array: 'ARRAY' })[t] || 'STRING'
}

function esquemaGemini(schema) {
  if (schema.type === 'object') {
    const props = schema.properties || {}
    const claves = Object.keys(props)
    // Gemini exige properties no vacío en OBJECT; si está vacío, lo tratamos como texto
    if (claves.length === 0) return { type: 'STRING', description: schema.description || 'Datos en texto' }
    const out = { type: 'OBJECT', properties: {} }
    if (schema.description) out.description = schema.description
    for (const k of claves) out.properties[k] = esquemaGemini(props[k])
    if (schema.required) out.required = schema.required
    return out
  }
  const out = { type: tipoGemini(schema.type) }
  if (schema.description) out.description = schema.description
  if (schema.enum) out.enum = schema.enum
  if (schema.type === 'array' && schema.items) out.items = esquemaGemini(schema.items)
  return out
}

export const HERRAMIENTAS_GEMINI = [{
  functionDeclarations: HERRAMIENTAS_CLAUDE.map(t => ({
    name: t.name,
    description: t.description,
    parameters: esquemaGemini(t.input_schema)
  }))
}]

// Implementaciones simuladas pero realistas de las herramientas
export function ejecutarHerramienta(nombre, params, contexto = {}) {
  const { vehiculo } = contexto

  switch (nombre) {
    case 'consultar_ruta':
      return ejecutarConsultarRuta(params, vehiculo)
    case 'registrar_novedad':
      return ejecutarRegistrarNovedad(params, vehiculo)
    case 'reportar_incidente':
      return ejecutarReportarIncidente(params, vehiculo)
    case 'escalar_centro_control':
      return ejecutarEscalarCentro(params, vehiculo)
    default:
      return { error: `Herramienta desconocida: ${nombre}` }
  }
}

function ejecutarConsultarRuta({ tipo }, vehiculo) {
  const datos = {
    eta: {
      respuesta: 'Te faltan aproximadamente 2 horas y 40 minutos. Llegas a Medellín a las 6:20 PM.',
      eta_minutos: 160,
      km_restantes: 180
    },
    distancia: {
      respuesta: 'Llevas 142 kilómetros recorridos. Faltan 180 kilómetros para llegar a Medellín.',
      km_recorridos: 142,
      km_restantes: 180,
      porcentaje: 44
    },
    condiciones: {
      respuesta: 'Túnel de La Línea: tráfico moderado. Sector Calarcá: niebla, reduce a 60 km/h. No hay cierres activos.',
      alertas: ['niebla_linea', 'trafico_moderado'],
      tramos_afectados: ['Calarcá - Armenia']
    },
    peajes: {
      respuesta: 'Próximo peaje: Peaje Fresno en 12 kilómetros. Valor vehículo pesado: $15.200. Llevas Tag activo.',
      proximos: [
        { nombre: 'Fresno', km: 12, valor: 15200 },
        { nombre: 'Cocorná', km: 74, valor: 18700 }
      ]
    }
  }
  return datos[tipo] || { respuesta: 'Información no disponible para ese tipo de consulta.' }
}

function ejecutarRegistrarNovedad({ categoria, descripcion, gravedad }, vehiculo) {
  const id = `NOV-${Date.now().toString(36).toUpperCase()}`
  return {
    registrado: true,
    id,
    categoria,
    descripcion,
    gravedad,
    vehiculo_id: vehiculo?.id || 'TRK-001',
    timestamp: new Date().toISOString(),
    pesv_conforme: true,
    mensaje: `Novedad PESV registrada con código ${id}.`
  }
}

function ejecutarReportarIncidente({ tipo, descripcion, heridos, gravedad, ubicacion }, vehiculo) {
  const id = `INC-${Date.now().toString(36).toUpperCase()}`
  const requiereEscalamiento = heridos || gravedad === 'alta'
  return {
    reportado: true,
    id,
    tipo,
    descripcion,
    heridos,
    gravedad,
    ubicacion: ubicacion || 'GPS: 5°34\'12"N 74°29\'45"W (Autopista Medellín-Bogotá)',
    vehiculo_id: vehiculo?.id || 'TRK-001',
    timestamp: new Date().toISOString(),
    formato_pesv: true,
    requiere_escalamiento: requiereEscalamiento,
    mensaje: `Incidente PESV registrado: ${id}. ${requiereEscalamiento ? 'REQUIERE ESCALAMIENTO AL CENTRO DE CONTROL.' : ''}`
  }
}

function ejecutarEscalarCentro({ vehiculo_id, motivo, datos_incidente, nivel_alerta }, vehiculo) {
  return {
    escalado: true,
    nivel_alerta,
    vehiculo_id,
    motivo,
    mensaje_operador: `ALERTA ${nivel_alerta.toUpperCase()} — Vehículo ${vehiculo_id}: ${motivo}`,
    timestamp: new Date().toISOString(),
    protocolo_activado: nivel_alerta === 'rojo' ? 'PROTOCOLO_EMERGENCIA_PESV' : 'NOTIFICACION_CENTRO',
    confirmado: true
  }
}
