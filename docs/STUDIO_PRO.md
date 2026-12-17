# FoZ SoundPro — estudio Pro v1.7

[Abre el estudio](https://manuelalvarez.dev/FoZ-SoundPro/). La URL de GitHub Pages redirige aquí. Usa HTTPS o el servidor de los lanzadores; abrir el archivo HTML suelto no equivale a instalar la PWA.

## Flujo rápido

1. **Mixer / EQ:** pon un beat o golpea pads, baja el canal que sobresalga y ajusta el espectro y la curva. Los controles de salida y el WAV incluyen protección de pico; **PANIC** silencia todo hasta rearmar.
2. **DJ Decks:** carga dos pistas, reutiliza la base activa o renderiza un beat al plato. Corrige el tempo detectado antes de sincronizar. Arrastra el vinilo para scratch y usa Hot Cues o Auto Loop. **Salida dividida** separa master (L) y PFL (R) en el mismo dispositivo.
3. **Synth Lab:** elige un patch, toca el teclado o dibuja en Piano Roll. Usa las páginas de 16 casillas cuando el transporte tenga 32 o 64 pasos. Shift + clic permite editar duración y velocidad.
4. **Directo / MIDI:** graba el master tal como se oye y descarga la toma; no incluye PFL. Para MIDI Learn activa el modo, toca un control compatible y mueve el controlador. Usa **Enviar muestra** para reutilizar un clip o frase.
5. **Secuenciador → Capas y efectos del WAV:** elige beat, Looper, Base, Synth, Trackpad y Mixer. El MIDI añade pistas melódicas y de bajo si existen. Para grabar el scratching o las notas que aún no estén secuenciadas, usa Mixtape.

## Grafo y responsabilidades

```
Secuenciador / Pads / Looper / Bases / Deck A+B / Synth
  → trim · EQ/kill · fader/solo · pan · duck · envíos
  → compresor y ganancia existentes → Trackpad FX + eco
Voz monitorizada → su canal → entrada del master (fuera de la toma del beat)
  → EQ maestro → compresor multibanda opcional → tape opcional
  → M/S width + corte de graves del lado (opcional)
  → compresor de seguridad + techo −0,3 dBFS (muestra) → PANIC
  → trayecto de salida estéreo o L master/R PFL + captura PCM del master
```

- `web/js/studio-mix.js` y `studio-mix-ui.js`: DSP común online/offline, controles, medidores. Peak/RMS medidos; LUFS aproximados con filtro K y ventanas móviles, no certificación BS.1770 ni medición true-peak.
- `studio-dj.js` + `web/workers/{track-analysis,deck-stretch}.js`: platos, doble buffer para scratch, análisis y WSOLA locales. El modo M/S es procesamiento estéreo; no separa stems.
- `studio-synth.js`: voces ADSR, unison, filtro y LFOs, piano/arp y el mismo motor en WAV. La pauta MIDI se genera en `midi-engine.js`.
- `studio-live.js`, `studio-store.js`, `web/workers/mixtape-capture.js`: captura PCM, IndexedDB y MIDI Learn. Por toma: 10 minutos; hasta 15 por proyecto, con borrado manual. Los audios no se incluyen en el JSON `.foz`.
- `app.js`, `audio-engine.js`, `sequencer.js`: reloj compartido, exportaciones, integración y repintado. `sw.js`: caché local de app y sonido de fábrica.

## Compatibilidad y alcance real

| Función | Comportamiento |
|---|---|
| Grabación de master | AudioWorklet si está disponible; alternativa PCM con ScriptProcessor. |
| Scratch | Doble buffer con crossfade en ambos sentidos; el audio se decodifica de forma local. El reverso ocupa memoria adicional, por eso no se admiten pistas decodificadas mayores de 175 MB por deck. |
| Key Lock | WSOLA calculado en Worker para mono/estéreo de hasta 200 s; pitch normal durante el cálculo o si no se admite. Scratch usa el audio original. |
| PFL y salida | Split L/R sin dispositivo adicional. El selector solo aparece si existe `setSinkId`, y lista salidas que el navegador permite. No hay salida PFL en un segundo dispositivo independiente. |
| MIDI | Requiere Web MIDI y permiso de entrada; Safari/iPhone pueden usar controles táctiles aunque no expongan MIDI. Aprende CC de sliders y parte de los botones/pads; no cubre todos los gestos ni controladores propietarios/HID. |
| Proyectos | La versión histórica `version: 1.1.0` conserva la compatibilidad; `schemaVersion: 1.2.0` añade los bloques opcionales. Se conservan pistas y velocidades. Audio grande en IndexedDB, ligado al navegador, perfil y origen. |
| Sin conexión | Caché tras una primera visita completa por HTTPS/localhost; también se ejecuta desde un servidor local con los archivos del ZIP. `file://` puede impedir carga de scripts auxiliares, almacenamiento y permisos; no es la instalación soportada. |
| API/IA | Las reglas de composición, Camelot y presets funcionan sin red. Ollama/APIs permanecen opcionales. |

### Teclas

| Vista | Teclas |
|---|---|
| Pads y vistas clásicas | `QWER / ASDF / ZXCV / 1234` conservan la asignación existente. |
| Synth Lab | `A W S E D F T G Y H U J K O L P`; al soltar se libera la voz. |
| DJ Decks | Controles de pantalla y MIDI Learn; sin atajos DJ nuevos. |
| Transporte | Espacio fuera de campos/controles de edición. |

## Validación de oído pendiente en dispositivos

- Escritorio y móvil: toca las 16 voces, intercambia módulo y ajusta Mixer sin saltos.
- DJ: arrastra hacia ambos lados, vuelve a reproducción normal, compara el tempo/cue contra una pista conocida y prueba split con divisor.
- Synth: toca acordes y activa arp con PLAY; exporta WAV y abre MIDI en la DAW. Comprueba polifonía y release con tu controlador.
- Pulsa PANIC con eco, loop y notas activos; comprueba que tras rearmar no reaparecen bucles.
- Abre un `.foz` previo, cambia ajustes, vuelve a abrir la exportación y confirma que se conservan.
- Captura una toma desde el iPhone y revisa inicio, final, clipping y latencia con auriculares.

## Fuera de esta versión

Scratch con ring-buffer Worklet, captura continua del bus en un plato (hoy: render/clip), alineación avanzada de fase, aislamiento total de bandas DJ mediante crossover dedicado, FX DJ de nivel DVS, mono legato completo, oscilador pink noise, FM/ring mod, matriz de modulación libre, edición de notas por arrastre, separación neuronal de stems y paquete de sesión que incluya todos los binarios. Los módulos anteriores y su biblioteca permanecen.
