# FoZ SoundPro — estudio musical, siguiente nivel

## Entregado en la revisión 1.4
- Biblioteca con preescucha, filtros y carga de bancos de usuario independiente del proyecto.
- Doce grooves de dos compases editables y doce loops montados con grabaciones.
- Looper con acceso rápido a pista libre, cuatro colores de mezcla y corte táctil en ocho partes; reasignación de cortes a pads y reversa. Se mantiene la exportación local.

## Orden de las siguientes mejoras
1. **Warp sin cambiar tono.** Primero un render offline con muestras reales de voz y percusión; comparar transientes, artefactos y latencia antes de decidir motor. [Rubber Band](https://breakfastquay.com/rubberband/) es una referencia de calidad; su [licencia GPL/comercial](https://breakfastquay.com/rubberband/license.html) se debe resolver antes de distribuirlo. Mantener el modo de velocidad actual como efecto creativo además de warp.
2. **Sampler por transientes.** El divisor actual usa ocho partes iguales. Añadir detección de ataque, sensibilidad, puntos manuales, modo choke de batería, envolvente y afinación por pad. La separación entre cortes por pulso y transientes sigue el precedente de [Ableton Simpler](https://www.ableton.com/en/manual/live-instrument-reference/). No sustituir los cortes manuales por detección automática.
3. **Grabación y overdub.** Captura PCM en [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet), compensación de latencia, cuantización de inicio y final, cancelar o deshacer toma, y escucha en iPhone con auriculares y otro dispositivo de escritorio. No enviar el micrófono a servicios externos.
4. **Sesión transportable para Manu y FoZ.** ZIP del proyecto con sus clips, muestras, versiones y atribución, más stems WAV por pista. La biblioteca personal es local; no prometer sincronización ni una jam sin latencia. Priorizar compartir sesiones antes de streaming entre casas.
5. **Más paletas y mezcla.** Muestras melódicas afinadas y bancos con audición; EQ por pista, mezclador con sends, sidechain, medidores de pico y preajustes. [WAM 2](https://www.webaudiomodules.com/docs/intro/) como futura opción de plugins, no dependencia del núcleo. [Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API) como extra para navegadores compatibles, no requisito para tocar en iPhone.
