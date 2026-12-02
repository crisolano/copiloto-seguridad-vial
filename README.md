# 🚦 COPILOTO — Seguridad Vial Colombia

Copiloto de voz con IA para conductores de transporte terrestre en Colombia.
El conductor habla; un **agente** consulta la ruta, registra novedades en formato
**PESV** y, ante heridos o gravedad alta, **escala solo al centro de control**.
Todo corre en el navegador (Vite + React), sin backend obligatorio.

**🔗 Demo en vivo:** https://copiloto-seguridad-vial.vercel.app

![Pantalla de entrada del Copiloto](docs/screenshot.png)

> Reto: *Transporte Inteligente y Seguridad Vial.* Diferenciador: contexto
> colombiano + cumplimiento del **PESV (Resolución 40595/2022)** — todo lo que
> registra el copiloto es evidencia legal de seguridad vial.

---

## ✨ Qué hace

- **Copiloto de voz** (Web Speech API, es-CO): escucha y responde por voz. Micrófono
  *toggle* continuo que se apaga solo tras 5 s de silencio.
- **Agente con 4 herramientas**: `consultar_ruta`, `registrar_novedad`,
  `reportar_incidente` (PESV) y `escalar_centro_control` (autónomo ante emergencias).
- **Inspección pre-viaje por voz** → dictamen de aptitud (*Apto / Apto con precaución / No apto*).
- **Telemetría**: GPS, tiempo de conducción (recordatorio de descanso) y **clima en vivo**
  (Open-Meteo, sin API key) con aviso de lluvia.
- **Mapa en vivo** (Leaflet + OpenStreetMap, sin API key): ruta, vehículos en movimiento
  y marcadores de evento por gravedad.
- **Centro de control en tiempo real**: ve a todos los conductores del grupo (estado,
  ubicación, fatiga), recibe emergencias (banner rojo) y responde por voz al conductor.
- **Cámara vial** en el navegador (dashcam / monitoreo) con captura de fotograma.
- **3 modos de IA** según la API key (ver abajo): reglas / Claude / Gemini.

---

## 🚀 Cómo correr

Requisitos: **Node 18+** y **Chrome** (para la voz).

```bash
npm install
npm run dev
```

Abre **http://localhost:5173**. Funciona tal cual, **sin configurar nada** (modo reglas).
En `/` eliges rol: **Conductor** (`/conductor`) o **Centro de control** (`/controlador`).

---

## 🤖 Modos de IA (botón de voz)

El copiloto enruta según el **prefijo de la API key** (se pega en la cabina, campo
"API Key IA", o en `.env`):

| Key | Modelo | Notas |
|-----|--------|-------|
| *(vacía)* | **Modo reglas** | Patrones es-CO → acción. Es el modo del demo, sin red. |
| `sk-ant-...` | **Claude** (Anthropic) | `claude-haiku-4-5`, function calling. |
| `AIza...` | **Gemini** (Google) | `gemini-2.0-flash`, function calling. |

En `.env` (opcional): `VITE_GEMINI_API_KEY=AIza...` **o** `VITE_ANTHROPIC_API_KEY=sk-ant-...`.

---

## 👥 Demo de 2 pantallas (sincronización)

1. Pestaña/equipo A → `/` → nombre → **Conductor** → **Crear grupo** → copia el **CÓDIGO**.
2. Pestaña/equipo B → `/` → nombre → **Centro de control** → **Unirse con código**.
3. El conductor escala una emergencia → el centro **se enciende en rojo** y ve su estado
   en vivo; el operador responde → el copiloto del conductor **lo lee por voz**.

- **Sin configurar:** funciona entre **pestañas del mismo equipo** (localStorage + BroadcastChannel).
- **Multidispositivo real (Supabase):**
  1. Crea un proyecto en [supabase.com](https://supabase.com) y copia *Project URL* + *anon key*.
  2. Crea `.env` (ver `.env.example`):
     ```
     VITE_SUPABASE_URL=https://xxxx.supabase.co
     VITE_SUPABASE_ANON_KEY=eyJ...
     ```
  3. En el **SQL Editor** de Supabase ejecuta [`supabase/schema.sql`](supabase/schema.sql).
  4. Reinicia `npm run dev`. El badge en `/` debe decir **"Supabase"**.

---

## 📱 Probarlo en el teléfono

La **voz, el GPS y la cámara** requieren contexto seguro (**HTTPS** o localhost). Por IP
`http://` el móvil los bloquea. Usa un túnel HTTPS con el dev server corriendo:

```bash
cloudflared tunnel --url http://localhost:5173
# o:  ngrok http 5173
```

Abre la URL `https://...` que imprime. **Android (Chrome):** voz completa.
**iPhone (Safari):** el copiloto habla pero no reconoce voz → usa el modo texto.

---

## ☁️ Deploy (Vercel)

En vivo: **https://copiloto-seguridad-vial.vercel.app** — HTTPS permanente, así que
voz, GPS y cámara funcionan. Cada `git push` a `master` redeploya automáticamente.
El SPA fallback (`/conductor`, `/controlador`) lo cubre `vercel.json` (y `public/_redirects`
para Netlify).

Para el demo **multidispositivo en producción**, define en *Project Settings →
Environment Variables*:
- `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` — **necesarias**: sin ellas, cada
  dispositivo queda aislado (el modo local solo conecta pestañas del mismo navegador).
- La key de Gemini **no** se recomienda en el sitio público (quedaría expuesta en el
  bundle); cada quien la pega en runtime.

## 📷 Cámara y Voxel51

El panel de cámara usa `getUserMedia` en el navegador. **Voxel51 / FiftyOne es Python
y no corre en el navegador**, así que no se incrusta aquí; las **capturas descargadas**
pueden analizarse en FiftyOne **offline** (p. ej. detección de fatiga/riesgos).

---

## 🗂️ Estructura

```
src/
  App.jsx                     Ruteo por rol (react-router) + guarda
  views/                      SeleccionRol, ConductorView, ControladorView
  components/                 CabinaConductor, CentroControl, MapaRuta,
                              ChecklistPreViaje, TelemetriaConductor, CamaraVial
  hooks/useVoz.js             Web Speech API (escuchar/hablar)
  agente/                     agente.js (reglas/Claude/Gemini), herramientas.js, modoReglas.js
  datos/                      ruta.js (Bogotá→Medellín), clima.js (Open-Meteo)
  sync/                       sesion.js, cliente.js, sync.js (local/Supabase)
supabase/schema.sql           Esquema de tablas + realtime + RLS (demo)
```

Detalle de arquitectura y decisiones: ver [`CLAUDE.md`](CLAUDE.md).

---

## 🇨🇴 Contexto

- ~7.000 muertes viales al año en Colombia; exceso de velocidad = causa #1.
- **PESV (Res. 40595/2022)**: obligatorio para empresas con +10 vehículos.
  El copiloto genera evidencia PESV de forma automática.

---

## ⚠️ Notas

- Hecho para una hackathon: el RLS de Supabase es permisivo (`// TODO: endurecer`).
- Las API keys nunca se suben a git (`.env` está en `.gitignore`). En `.env` quedan
  embebidas en el bundle del navegador; para uso público, pégalas en runtime.
