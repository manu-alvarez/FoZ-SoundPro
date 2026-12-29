# FoZ SoundPro — Beatmaker AI Studio

**Estación modular de producción musical digital asistida por IA para Rap, Hip Hop, Trap y música electrónica.**
Diseñada con coste 0 €, funciona en **Windows, macOS y Linux** (optimizada para hardware estándar: Intel Core i5, 8 GB de RAM, gráfica integrada), con **uso responsive en móvil y tablet** (Android e iPhone/iPad) desde el navegador.

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live%20Studio-00f2fe?logo=github)](https://manu-alvarez.github.io/FoZ-SoundPro/)
[![Repository](https://img.shields.io/badge/GitHub-manu--alvarez%2FFoZ--SoundPro-blue?logo=github)](https://github.com/manu-alvarez/FoZ-SoundPro)

🌐 **Acceso Web en Vivo (GitHub Pages):** [https://manu-alvarez.github.io/FoZ-SoundPro/](https://manu-alvarez.github.io/FoZ-SoundPro/)

---

## 1. Inicio Rápido (En 1 Clic y Sin Colisiones de Puerto)

El sistema incluye detección automática de puertos libres (a partir del 9200) para no interferir con ningún servicio existente:

### En la Web (Sin instalación):
Abre directamente [https://manu-alvarez.github.io/FoZ-SoundPro/](https://manu-alvarez.github.io/FoZ-SoundPro/) en cualquier navegador moderno (Chrome, Edge, Firefox, Safari).

### En macOS:
```bash
./start_mac.sh
```

### En Windows:
Haz doble clic sobre `start_windows.bat` (o ejecútalo desde cmd):
```cmd
start_windows.bat
```

### En Linux:
```bash
bash start_linux.sh
```

---

## Studio Session v1.10.0

- **Beats → Abrir demo editable** crea un proyecto separado con un patrón y un loop originales de fábrica, sin IA ni material externo. El proyecto anterior queda respaldado localmente y **Volver a mi proyecto** lo recupera. No incorpora bases personales al transporte o al WAV de la demostración. La copia de respaldo contiene los metadatos de proyecto; las muestras y clips mantienen su almacenamiento existente por ID.
- **Looper:** cada clip cargado muestra Play, Stop, Mute y su estado. Stop detiene solo esa pista y la excluye del WAV en la sesión; Play la vuelve a armar en el siguiente compás o inicia el transporte. Mute se conserva con el proyecto; la pausa individual no modifica el esquema de archivos. Importación, grabación, ajustes, FX y cortador continúan en el inspector.
- **Mezcla:** ocho canales ordenados en 8, 4 o 2 columnas según el espacio disponible, medidores en dBFS de −60 a 0 y faders táctiles; mute, solo, EQ y mastering existentes se conservan. La exportación WAV incluye los clips activos.
- Los proveedores de IA, archivos de audio, motor Web Audio y formatos `.foz`, WAV y MIDI no han cambiado; la demostración no consume cuotas de IA.

## Estudio compacto v1.9.0

- **Beats**, **Looper**, **Mezcla** e **IA** son los cuatro accesos principales en escritorio y móvil. Proyectos y las herramientas especializadas se encuentran en los menús Instrumentos, Audio y grabación, Configuración; en móvil, pulsa **Más**.
- En Beats, **Estilos y patrón**, **Sonidos y muestras** y **Editar pista** despliegan únicamente lo necesario. El botón ⋯ de cada fila abre su inspector: mute, solo, volumen y muestra. El nombre sigue permitiendo escuchar la pista. Los nombres quedan visibles al desplazar los pasos; flechas de cuatro pasos en móvil y patrones largos.
- Looper mantiene grabar/importar a mano y agrupa opciones de edición por pista. La mezcla muestra niveles y mute/solo primero; EQ, envíos, trim/pan y mastering siguen accesibles en desplegables. Los motores, formatos de proyectos y exportación no cambian.

## Biblioteca de grabaciones

El selector **Sonidos** del secuenciador ofrece **TR-808 · Analógico** (11 golpes grabados) y **Dusty · Percusión acústica** (10). Se carga solo el kit seleccionado al activar el audio. El navegador recuerda el kit seleccionado; las muestras personales importadas o asignadas desde la biblioteca se guardan por proyecto en IndexedDB y tienen prioridad sobre el kit. Las voces sin grabación mantienen la síntesis original. Selecciona **FoZ Classic · Síntesis** si quieres volver a las 16 voces originales.

Las grabaciones se sirven desde la propia app, sin API ni streaming externo. Una vez cargado un kit, el service worker puede conservarlo para uso offline mientras el navegador mantenga el almacenamiento local. Consulta [créditos, licencias y procedencia por archivo](web/sounds/CREDITS.md). El WAV respeta ahora la opción de repetir la base instrumental durante todo el patrón exportado.

## Breaks y Looper

Tres patrones originales editables de 32 pasos: **Breakbeat** (132 BPM), **Jungle** (168 BPM) y **Drum & Bass** (174 BPM). En **Looper**, las mismas secuencias se convierten en loops de percusión de dos compases con el kit acústico, sin usar fragmentos de canciones. Puedes mezclar clips de esa biblioteca, archivos importados y la última toma de Voz. Cada pista tiene longitud, volumen y mute; el transporte y el render WAV incluyen los clips. El ajuste a tempo cambia la afinación y no hace estirado independiente. Los clips se guardan por proyecto en IndexedDB, no dentro de los .foz.

## Estudio Pro v1.7.1

- **Mixer / EQ:** canales de fuentes, isolator, envíos, compresión multibanda, espectro y protección de pico. **PANIC** silencia la salida.
- **DJ Decks:** dos archivos locales, scratch hacia delante/atrás, cues, loops, sincronización estimada, Key Lock WSOLA, crossfader y salida dividida.
- **Synth Lab:** 16 patches, arpegiador, teclado táctil/MIDI y Piano Roll exportable.
- **Directo / MIDI:** grabación del master en WAV de 16/24 bits, reasignación MIDI y resampling. Los archivos grandes se quedan en IndexedDB.

Consulta la [guía del estudio Pro](docs/STUDIO_PRO.md) para el grafo, las limitaciones y la prueba en móvil.

## Kits y grabaciones v1.5

El selector **Sonidos** contiene **15 kits**, incluido el motor clásico sintetizado. La biblioteca suma **129 grabaciones distintas**: baterías acústicas y electrónicas, percusión, instrumentos tonales y efectos. Las grabaciones nuevas proceden de Versilian Community Sample Library (CC0) y se cargan cuando las necesitas. Los créditos están en [web/sounds/CREDITS.md](web/sounds/CREDITS.md).

## Looper en vivo v1.5

En **Looper**, elige una de las **12 pistas**. Pulsa **Grabar** y vuelve a pulsar para cerrar y reproducir el loop, o mantén pulsado y suelta. Autoriza el micrófono la primera vez. Si el transporte ya está en marcha, la toma entra al siguiente compás; si está parado, arranca al cerrar la toma. El micrófono no se monitoriza y las tomas quedan en el navegador. Puedes regrabar sobre una pista (la toma anterior no se reemplaza si la grabación falla), silenciarla o quitar el clip. También puedes importar audio o cargar un loop de fábrica. El WAV incluye las pistas activas; `.foz` no transporta los audios.

## Biblioteca y Looper v1.4

Busca por instrumento o colección, **Escuchar** no cambia el beat y **Asignar** coloca la muestra en un pad. **Añadir mis sonidos** admite selección múltiple y conserva un banco local reutilizable. En el Looper puedes preescuchar 12 loops, cargar en la primera pista libre sin sobrescribir, ajustar color por pista y **Cortar en 8** para tocar un fragmento o asignarlo a un pad. Los efectos de pista se incluyen en el WAV. Consulta el [roadmap de audio](docs/FOZ-STUDIO-ROADMAP.md).

## 2. Módulos y Capacidades Implementadas (v1.2 Pads)

- **🥁 Secuenciador por Pasos (16 voces · 16/32/64 pasos):**
  - Síntesis Web Audio API nativa para **16 voces** (sin licencias ni assets externos): Bombo (Kick 808), Caja (Snare), Palmas (Clap), Hi-Hat Cerrado, Hi-Hat Abierto, Sub-Bajo 808, Aro (Rimshot), **Crash, Ride, Tom Grave, Tom Medio, Cowbell, Snap Trap, Shaker, Stab Dark y Horn Slap**.
  - Velocity por paso (Shift+Clic cicla suave/medio/forte), color por instrumento en pantalla, Mute/Solo y volumen por pista.
  - **Sample Studio:** carga una muestra local (WAV/MP3/M4A/OGG/FLAC) en cualquier pista y dispara la voz personalizada como el resto (se guarda por proyecto en IndexedDB).
  - Longitud de patrón 16/32/64 pasos, BPM 30–300 y Swing 0–75 % con lookahead scheduling (sin drift).
  - Presets listos para usar: *Boom Bap 90*, *Trap Banger 140*, *Drill 142*, *Lo-Fi 85* + 4 kits nuevos v1.1: *Trap Dark Snap 140*, *Drill Kheap Dark 142*, *Lo-Fi Dusty Stabs 78* y *Cowbell Bounce 96*.
- **🕹️ Trackpad FX (pad XY en tiempo real):**
  - Eje X = filtro Lowpass/Highpass (120 Hz → 18 kHz) y Eje Y = saturación *Tape Drive* o *Eco de corchea* sincronizado al BPM.
  - Multitáctil (Pointer Events), modo momentáneo estilo pedal CC, doble toque en el centro para reset y presets por estilo (Clean / Trap Lush / Boom Bap Dusty / Drill Dark).
  - El estado del pad se guarda en el proyecto y puede hornearse en el export WAV.
- **🎛️ Pads — Caja de Ritmos 4×4 (jugable en vivo, *nueva en v1.2*):**
  - Grid 4×4 de pads con las 16 voces de la sesión (mismos colores que el secuenciador; dispara tus muestras locales vía Sample Studio).
  - **Multitáctil** (Pointer Events) y teclado **QWERTY** (1234 · QWER · ASDF · ZXCV) con slider de velocity global.
  - **Grabación en vivo cuantizada:** con PLAY en marcha y REC armado, cada golpe escribe su paso + velocity en el secuenciador (repetir sobre un paso encendido no lo borra) y persiste con el proyecto.
  - Los golpes pasan por el bus del Trackpad FX (filtro/Tape/Eco en vivo; queda aplicado al soltar salvo modo MOMENTÁNEO).
- **💾 Exportación de Audio WAV Real:**
  - Renderizado directo en navegador mediante `OfflineAudioContext`.
  - Generación de archivos PCM estéreo de 16 bits a 44.1 kHz conforme al estándar RIFF/WAVE (con base importada y FX del trackpad horneados).
- **🎵 Generación y Exportación MIDI Real:**
  - Codificador binario puro de Standard MIDI File (SMF Formato 1) para las 16 voces.
  - Eventos de nota asignados al canal 10 de General MIDI (Percusión) con división de 480 PPQ.
- **🎙️ Record Studio (grabación vocal con beat y cadena pro):**
  - Cadena de voz profesional: filtro pasa-altos, EQ de 3 bandas, compresor (presets *Rap/Suave/Agresivo*), reverb sintética y eco por sends, monitor con anti-acople y VU + osciloscopio.
  - Captura PCM determinista → **WAV 16-bit idéntico en macOS y Windows** (MediaRecorder queda como respaldo del sistema).
  - Pre-roll metronómico de 0/1/2 compases sincronizado por reloj de audio, ajuste fino voz/beat (±150 ms) y noise gate offline.
  - Tomas persistentes en IndexedDB con reproductor, descarga y borrado integrado.
- **💿 Base Library (bases / instrumentales importadas):**
  - Importa MP3/M4A/WAV/Ogg/FLAC **locales** como instrumental sobre el beat: bucle, ganancia y fades configurables.
  - Arranque sincronizado con el transporte del secuenciador y horneado determinista en el export WAV.
  - Manifiestos `.m3u/.m3u8` como catálogo local (empareja por nombre de archivo; sin streaming remoto, modo offline).
- **🤖 Asistente Musical con IA (Multi-Proveedor):**
  - *FoZ Local Bridge:* conexión segura con Ollama local mediante `scripts/automation/local_bridge.py` (ruta recomendada desde HTTPS).
  - *Ollama directo:* endpoints propios o en red Tailscale (p. ej. `http://100.100.2.10:11434`) con diagnóstico honesto por sondeo: online / alcanzable sin CORS / no accesible.
  - *API propia del usuario:* cualquier endpoint compatible con OpenAI (baseUrl + clave; la clave se guarda SOLO en el navegador).
  - *Descarga de modelos (pull):* si falta un modelo, se descarga en Ollama desde la propia interfaz (puente u Ollama directo).
  - *Modo Heurístico Autónomo:* generador rítmico por teoría musical que funciona al 100% sin conexión si ningún proveedor responde.
  - Diagnóstico y gestión de proveedores en la pestaña **Diagnóstico**; esquema JSON de 16 voces con normalización compartida.
  - Previsualización gráfica en mini-grid y botón para aplicar directamente al secuenciador.
- **📁 Gestión de Proyectos (.foz esquema 1.1):**
  - Persistencia automática en `LocalStorage`.
  - Exportación e importación de proyectos JSON versionados (`.foz`) con **migrador automático v1.0 → 1.1** (los archivos antiguos cargan sin perder pasos; las voces nuevas aparecen vacías).
  - Estado del Trackpad FX persistido por proyecto; los buffers de muestras nunca se serializan.
  - Proyecto de demostración incluido (`workspace/projects/demo_trap_beat.foz`).
- **📱 Uso responsive en móvil/tablet y PWA:**
  - Diseño adaptado a pantallas táctiles: seguridad lateral en fila, secuenciador con scroll horizontal, barra de transporte deslizable y targets táctiles amplios (funciona en Android, iPhone y iPad).
  - Logo premium con iconos SVG/PNG (192·512·apple-touch 180), manifest PWA y metadatos Open Graph/Twitter para que al compartir el enlace aparezca la imagen del estudio.

---

## 3. Paquete Portátil para Windows

Para trasladar la estación a otro equipo Windows sin instalar herramientas de compilación ni entornos pesados:

Desde la raíz del repositorio, ejecuta `python3 scripts/automation/build_portable_zip.py`. El script genera el ZIP v1.7.1 y su suma SHA-256 en `dist/`. Consulta la [guía de Windows](docs/PAQUETE_WINDOWS.md) para trasladarlo al equipo de destino.

---

## 4. Despliegue en GitHub Pages

La carpeta [`web/`](web/) es completamente autónoma (HTML, CSS, JS, manifest y service worker PWA):
- El [workflow de Pages](.github/workflows/deploy.yml) publica el contenido de `web/` al recibir cambios en `main`.
- Guía detallada de publicación y consideraciones de seguridad: ver [docs/DESPLIEGUE_GITHUB_PAGES.md](docs/DESPLIEGUE_GITHUB_PAGES.md).

---

## 5. Ejecución de la Suite Completa de Pruebas

Para ejecutar las 6 fases de validación técnica automatizada:

```bash
./scripts/diagnostics/run-checks.sh
```

**Comprobaciones incluidas:**
1. Auditoría del entorno y dependencias (`scripts/diagnostics/doctor.sh`).
2. Generación y comprobación binaria de audio WAV PCM (`scripts/audio/generate_test_wav.py`).
3. Generación y parsing binario de MIDI SMF1 en canal GM 10 (`scripts/midi/generate_demo_midi.py`).
4. Validación de esquemas de proyecto .foz (`tests/test_project_schema.py`).
5. Integridad de la distribución web estática y PWA (`tests/test_web_integrity.py`).
6. Empaquetado y verificación estructural de ZIP portátil (`scripts/automation/build_portable_zip.py`).

---

## 6. Documentación del Proyecto

- [Manual de Usuario](docs/MANUAL_USUARIO.md) — Guía completa de uso de la estación musical.
- [Guía para PC Windows de Destino](docs/PAQUETE_WINDOWS.md) — Configuración para Intel i5 / 8GB RAM.
- [Despliegue en GitHub Pages](docs/DESPLIEGUE_GITHUB_PAGES.md) — Alojamiento estático a coste 0 €.
- [Soporte CLI de LMMS](docs/LMMS_CLI.md) — Capacidades headless y renderizado del DAW.
- [Arquitectura del Sistema](docs/ARCHITECTURE.md) — Capas, flujo de datos y modelo de seguridad.
- [Hoja de Ruta](docs/ROADMAP.md) — Fases completadas.


### Revisión de privacidad del frontend (24/12/2026)

- En este candidato, la interfaz comienza en modo sin conexión a proveedores: ningún servidor privado se precarga ni se sondea automáticamente. El usuario configura y activa los proveedores por sesión desde Diagnóstico; al recargar, las conexiones vuelven a estar desactivadas.
- Se han mantenido los módulos y el motor de audio existentes. No se han alterado bancos ni patrones ni se han reproducido/generado audios durante la auditoría.
- Validación del candidato: arranque y recarga sin solicitudes de proveedor; activación/revocación con proveedor simulado y bloqueo de descarga sin consentimiento. La página cargó las 261 muestras de sus manifiestos públicos en navegador aislado, sin reproducción. El workflow de aceptación reconstruye el ZIP y el SHA-256 desde el árbol de código; no hay ZIP versionado en Git.
- Publicación del commit `6bd2221f012293756803d3bfab21b1f042cb4efd`: [Pages #24](https://github.com/manu-alvarez/FoZ-SoundPro/actions/runs/51590862484) y [aceptación #20](https://github.com/manu-alvarez/FoZ-SoundPro/actions/runs/51590862401), ambas correctas. La prueba física de audio y MIDI sigue pendiente.

### Control MIDI Learn

- Los botones asignados a un CC MIDI se disparan una vez al cruzar el umbral 64 de abajo hacia arriba, no cada vez que el controlador repite valores altos. Los faders conservan su movimiento continuo y las asignaciones no se borran.
- El menú Directo / MIDI permite desconectar las entradas de la sesión, retirar sus manejadores y soltar las notas; conserva las asignaciones. Los dispositivos físicamente desconectados no se registran.
- La prueba `node tests/test_midi_controls.cjs` verifica el manejo de eventos y el estado de conexión, sin reproducir audio, formar música ni acceder a hardware. La verificación en el controlador físico/iPhone sigue pendiente.
