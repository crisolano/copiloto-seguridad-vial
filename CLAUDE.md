# COPILOTO - Seguridad Vial Colombia (Hackathon, agentes IA)

App web (navegador) para una hackathon de 5 horas, equipo mixto.
Copiloto de voz para conductores de transporte terrestre en Colombia.
Stack: Vite + React 18. Toda la lógica en el navegador, sin backend.

## Estrategia (NO desviarse de esto)
- UNA sola idea bien ejecutada: el copiloto de voz del conductor.
- NO construir un segundo agente autónomo para el centro de control.
- Lo que se ve funcionando vence a lo ambicioso que falla.
- El demo final se corre SIN API key (modo reglas), cero riesgo.

## Cómo correr
- `npm install` y luego `npm run dev` (Vite abre en http://localhost:5173).
- Funciona tal cual, sin configurar nada. La API key es opcional.
- Voz: usar Chrome (Web Speech API). Otros navegadores caen a modo texto.

## Cómo funciona
- Voz: Web Speech API en es-CO. Escucha (reconocimiento) y habla (síntesis).
  Si el navegador no soporta voz, hay input de texto y sugerencias rápidas.
- Agente con 4 herramientas: consultar_ruta, registrar_novedad,
  reportar_incidente (formato PESV), escalar_centro_control (autónomo).
- escalar_centro_control se dispara SOLO ante heridos o gravedad alta,
  sin que el conductor lo pida: eso es lo que lo hace "agente".
- Dos modos:
  - Sin API key → modo reglas (modoReglas.js): patrones de texto → acción.
    Es el modo del demo, no depende de la red.
  - Con API key (sk-ant-...) → modelo Anthropic real (claude-haiku-4-5),
    con agentic loop de tool use. Llamada directa al navegador.
- UI dos paneles (App.jsx → app-layout):
  - Izquierda = cabina del conductor (CabinaConductor): mic, chat, stats.
  - Derecha = centro de control (CentroControl): flota, log PESV, banner
    de emergencia que se enciende en rojo de forma autónoma.
- Flujo de vuelta: el centro le responde al conductor por voz. Hay una
  respuesta automática a los ~3 s tras la emergencia y el operador también
  puede escribir una respuesta manual (hablarRef expone `hablar` al padre).
- Flota simulada de 3 vehículos (TRK-001 activo, TRK-002, TRK-003).

## Estructura del código
- `src/App.jsx` — estado global, flota, log de eventos, orquesta los paneles.
- `src/components/CabinaConductor.jsx` — panel del conductor (voz + chat).
- `src/components/CentroControl.jsx` — panel centro de control (flota + PESV).
- `src/hooks/useVoz.js` — Web Speech API (escuchar/hablar) en es-CO.
- `src/agente/agente.js` — enrutador: modo reglas vs. modo Claude + loop.
- `src/agente/herramientas.js` — definición y ejecución de las 4 tools.
- `src/agente/modoReglas.js` — patrones es-CO → acciones (demo sin API).
- `src/App.css`, `src/index.css` — estilos.

## Estado actual (lo de la lista de pendientes original, ya hecho)
- [x] Flujo del conductor completo y sin fallos (voz + texto + sugerencias).
- [x] Flujo de vuelta: el centro responde al conductor por voz.
- [x] Flota de 3 vehículos simulados visible en el centro de control.

### Siguientes mejoras posibles (si sobra tiempo)
- Pulir el demo end-to-end y los textos de voz.
- Animar el movimiento/velocidad de la flota en vivo.
- Persistir el log PESV (exportable como "evidencia").

## Contexto colombiano (es el diferenciador y el modelo de negocio)
- 7.000 muertes viales al año en Colombia.
- Exceso de velocidad = causa #1. Motociclistas = víctimas #1.
- PESV (Resolución 40595/2022): obligatorio para empresas con +10
  vehículos. Todo lo que registra el copiloto es evidencia PESV.

## Reglas para editar
- No romper el modo por reglas: el demo debe funcionar sin API key.
- Comentarios en español. Componentes separados para trabajo en paralelo.
- La API key, si se usa, nunca se sube a git ni se hardcodea (.env está en
  .gitignore; en la app se ingresa en runtime, no en código).
- Si cambias las herramientas, mantén sincronizados herramientas.js
  (schema + ejecución) y modoReglas.js (patrones del demo).
