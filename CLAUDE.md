# COPILOTO - Seguridad Vial Colombia (Hackathon, agentes IA)

App web (navegador) para una hackathon de 5 horas, equipo mixto.
Copiloto de voz para conductores de transporte terrestre en Colombia.
Stack: Vite + React 18 + React Router + Leaflet. Lógica en el navegador.
(Sincronización remota con Supabase es opcional y degrada a modo local.)

## Estrategia (NO desviarse de esto)
- El corazón es el copiloto de voz del conductor; todo lo demás lo refuerza.
- NO construir un segundo agente autónomo para el centro de control: el
  controlador es gestión/supervisión, no un agente.
- Lo que se ve funcionando vence a lo ambicioso que falla.
- El demo se corre SIN API key (modo reglas) y SIN Supabase (modo local):
  toda función que dependa de red debe degradar con gracia, cero riesgo.

## Cómo correr
- `npm install` y luego `npm run dev` (Vite abre en http://localhost:5173).
- Funciona tal cual, sin configurar nada. La API key es opcional.
- Voz: usar Chrome (Web Speech API). Otros navegadores caen a modo texto.

## Cómo funciona
- Ruteo por rol (react-router): `/` elige rol y crea/recupera usuario;
  `/conductor` = cabina de voz; `/controlador` = centro de control. Cada rol
  abre solo su módulo (pensado para multidispositivo). App.jsx es el shell.
- Voz: Web Speech API en es-CO. El micrófono es TOGGLE continuo (un toque
  activa, otro desactiva) y se apaga solo tras 5 s de silencio; se pausa
  mientras el copiloto habla para no oírse a sí mismo. Sin soporte de voz,
  hay input de texto y sugerencias rápidas.
- Agente con 4 herramientas: consultar_ruta, registrar_novedad,
  reportar_incidente (formato PESV), escalar_centro_control (autónomo).
- escalar_centro_control se dispara SOLO ante heridos o gravedad alta,
  sin que el conductor lo pida: eso es lo que lo hace "agente".
- Modos (enrutado por prefijo de la API key en agente.js):
  - Sin key → modo reglas (modoReglas.js): patrones de texto → acción.
    Es el modo del demo, no depende de la red.
  - Key `sk-ant-...` → Claude (Anthropic, claude-haiku-4-5).
  - Key `AIza...` → Gemini (Google, gemini-2.0-flash).
  - Ambos con agentic loop de tool use / function calling, llamada directa al
    navegador. La key se pega en runtime o en `.env` (VITE_GEMINI_API_KEY /
    VITE_ANTHROPIC_API_KEY). HERRAMIENTAS_GEMINI se deriva de las tools de Claude.
- Centro de control (CentroControl): flota simulada de 3 vehículos, mapa en
  vivo (Leaflet/OSM, sin API key) con la ruta Bogotá→Medellín, el vehículo
  moviéndose y marcadores de evento (ámbar=riesgo, rojo=emergencia), log PESV
  y banner de emergencia que se enciende en rojo de forma autónoma.
- Flujo de vuelta: en modo local (un dispositivo) la respuesta del centro al
  conductor es simulada (~3 s, por voz). La conexión real conductor↔centro
  llega con la sincronización remota (ver roadmap, Fase 4 / sync).

## Estructura del código
- `src/App.jsx` — shell de ruteo por rol (react-router) + guarda RutaProtegida.
- `src/views/SeleccionRol.jsx` — pantalla inicial `/`: elegir rol / usuario.
- `src/views/ConductorView.jsx` — módulo `/conductor`: estado + agente + voz
  + alerta de velocidad + respuesta simulada del centro.
- `src/views/ControladorView.jsx` — módulo `/controlador`: flota + mapa + log.
- `src/components/CabinaConductor.jsx` — UI del conductor (voz + chat).
- `src/components/CentroControl.jsx` — UI centro de control (flota + PESV + mapa).
- `src/components/MapaRuta.jsx` — mapa Leaflet/OSM (ruta, vehículo, marcadores).
- `src/components/ChecklistPreViaje.jsx` — inspección pre-viaje por voz + dictamen.
- `src/hooks/useVoz.js` — Web Speech API (toggle continuo, 5 s, pausa al hablar).
- `src/datos/ruta.js` — ruta Bogotá→Medellín + posicionEnRuta + estimarHoras.
- `src/datos/clima.js` — clima Open-Meteo (sin API key) + interpretación lluvia.
- `src/components/TelemetriaConductor.jsx` — franja GPS/tiempo/clima del conductor.
- `src/components/CamaraVial.jsx` — cámara del navegador (getUserMedia) + captura.
- `src/sync/sesion.js` — usuario de la pestaña (nombre+rol+id+grupo) en sessionStorage.
- `src/sync/cliente.js` — cliente Supabase (null si no hay credenciales).
- `src/sync/sync.js` — interfaz única de sync: remoto (Supabase) o local
  (localStorage + BroadcastChannel entre pestañas).
- `supabase/schema.sql` — esquema de tablas + realtime + RLS (demo).
- `src/agente/agente.js` — enrutador: modo reglas vs. modo Claude + loop.
- `src/agente/herramientas.js` — definición y ejecución de las 4 tools.
- `src/agente/modoReglas.js` — patrones es-CO → acciones (demo sin API).
- `src/App.css`, `src/index.css` — estilos.

## Roadmap por fases (mantener el demo vivo en CADA fase)
- [x] Fase 0 — micrófono toggle continuo + apagado a 5 s, sin bucle.
- [x] Fase 1 — separar módulos por rol con react-router (`/`, /conductor, /controlador).
- [x] Fase 2 — cuestionario pre-viaje por voz + dictamen de aptitud (dictamenAptitud en modoReglas.js).
- [x] Fase 3 — telemetría GPS + clima Open-Meteo (sin key) + recordatorios por voz.
- [x] Fase 4 — usuarios/grupos + sincronización remota Supabase (con fallback local).
  Conecta conductor↔centro: estados en vivo, mensajes leídos por voz, emergencia
  que enciende el banner rojo, peligro por fatiga/clima. Credenciales en `.env`;
  sin ellas, modo local (localStorage + BroadcastChannel entre pestañas).

## Demo de 2 pantallas (Fase 4)
- Pestaña A → `/` → nombre + Conductor → "Crear grupo" → anota el CÓDIGO.
- Pestaña B → `/` → nombre + Centro de control → "Unirse con código" (el código).
- El conductor escala una emergencia → el centro enciende el banner rojo y ve el
  estado en vivo; el operador responde → el copiloto del conductor lo lee por voz.
- Sin Supabase funciona entre pestañas del mismo equipo. Para multidispositivo
  real: copia `.env.example` a `.env`, pon credenciales y corre `supabase/schema.sql`.

## Contexto colombiano (es el diferenciador y el modelo de negocio)
- 7.000 muertes viales al año en Colombia.
- Exceso de velocidad = causa #1. Motociclistas = víctimas #1.
- PESV (Resolución 40595/2022): obligatorio para empresas con +10
  vehículos. Todo lo que registra el copiloto es evidencia PESV.

## Reglas para editar
- No romper el demo: debe arrancar sin API key Y sin Supabase (modo local).
- Comentarios en español. Componentes/vistas separados para trabajo en paralelo.
- La API key y las credenciales de Supabase nunca se suben a git ni se
  hardcodean: van en `.env` (en .gitignore) o se ingresan en runtime.
- Toda la sincronización remota se encapsula detrás de `src/sync/` (un módulo
  único); si faltan credenciales, ese módulo entra en modo local (memoria +
  localStorage) para no romper el demo de un solo dispositivo.
- Si cambias las herramientas, mantén sincronizados herramientas.js
  (schema + ejecución) y modoReglas.js (patrones del demo).
