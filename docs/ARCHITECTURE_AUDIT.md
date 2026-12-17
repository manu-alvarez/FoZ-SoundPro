# FoZ SoundPro: grafo y plan de integración

Base auditada: `2c70d63`. Sitio estático sin bundler; `web/index.html` carga scripts clásicos, `sw.js` precarga sus URLs exactas, y Pages publica `web/`. Los tres lanzadores arrancan el puente/servidor local. No requiere CDN. HTTPS y servidor local son los destinos soportados; el navegador puede bloquear fetch, Workers y permisos con file://.

* `audio-engine.js`: un AudioContext perezoso. Antes: instrumentos mezclados en compresor → master → Trackpad → altavoces; la monitorización vocal iba directa a destino. Las tomas siguen capturándose desde su bus específico.
* `sequencer.js`: lookahead sobre currentTime; temporizadores despiertan el programador, no disparan el audio. El Looper programa compases en ese mismo reloj.
* `audio-engine.js` exporta WAV PCM estéreo vía OfflineAudioContext; `midi-engine.js` genera SMF1. El eco post-render anterior intentaba crear el buffer con AudioBuffer.context (no existe).
* `project-manager.js`: JSON .foz con version 1.1.0, identificador, transporte, pistas/velocity y padFx. Las muestras propias, clips y tomas residen en IndexedDB separadas. Un bloque opcional autocontenido `studio` conserva la lectura retrocompatible; no incrusta binarios. La versión de la web y la del archivador portable no son el esquema de datos.

## Contrato de integración

1. Mixer y master: cada fuente declara su canal; trim → tres bandas → fader → paneo → medidor → mezcla + envíos. EQ y protección final reutilizables online/offline. PANIC actúa tras la mezcla, y detiene transporte y feedback; se rearma explícitamente. Se preserva el tap del Record Studio. Cierre: regresión, medidores con señal y WAV bajo el techo.
2. DJ: dos productores de audio independientes conectados a canales A/B; posiciones gobernadas por reloj de audio; análisis PCM fuera del UI. Cierre: carga local, cue, loop y scratch audible, sin tirar el transporte.
3. Synth: voz conectada a Synth, Piano Roll desde el scheduler; mismo render offline; presets/mapping en bloques versionados. Cierre: notas vivas/programadas y exportaciones consistentes.
4. Captura y MIDI: capture post-master con almacenamiento por sesión; archivo WAV descargable; MIDI Learn acotado y capacidades en Diagnóstico. Cierre: sesiones recuperables, sin pérdida del proyecto anterior.
