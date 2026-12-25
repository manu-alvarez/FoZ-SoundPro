> Investigación archivada. El propietario eligió IA local ligera; ninguna de estas rutas externas está integrada. Ver FOZ-PRIVATE-STUDIO.md.

# FoZ SoundPro — opciones de generación musical (25/12/2026)

No se ha instalado ningún modelo ni generado audio. Se consultaron únicamente metadatos de API públicos.

## Vía cloud gratuita: Hugging Face ZeroGPU
La [documentación](https://huggingface.co/docs/hub/spaces-api-endpoints#zerogpu-spaces) declara una cuota de 5 minutos GPU/día por cuenta Free autenticada, 2 minutos sin autenticar, compartidos y dependientes de cola. Son minutos de cálculo, no de audio. No usar cuenta compartida, no enmascarar identidad, no rotar para superar la cuota, no habilitar créditos ni pagos. La disponibilidad de las demos no es SLA.

| Space oficial (GET /gradio_api/info HTTP 200) | Endpoint | Enfoque |
|---|---|---|
| https://huggingface.co/spaces/ACE-Music/Ace-Step-v1.5 | /generation_wrapper | XL turbo por defecto, texto/letra, duración, BPM, tonalidad, audio |
| https://huggingface.co/spaces/MiniMaxAI/MiniMax-Music3 | /studio_generate y /simple_generate | Texto/letras estructuradas, audio y archivo WAV |
| https://huggingface.co/spaces/stabilityai/stable-audio-3 | /infer y /infer_advanced | Música instrumental, bases, sonidos, edición |

Comprobar el acceso y cuota del usuario, términos de uso, capacidades reales y latencia antes del despliegue. No asumir que una respuesta de esquema implica inferencia operativa. 

## Vía local
- [ACE-Step 1.5 Turbo](https://github.com/ACE-Music/ACE-Step-1.5), viable como candidato CPU mediante [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) y GGUF MIT; no se ha medido rendimiento en VPS. Seleccionar LM 0.6B/1.7B, turbo 2B, text encoder y VAE; no XL por defecto. Un trabajo simultáneo y límites de memoria. 
- [Stable Audio 3 Small-Music](https://github.com/Stability-AI/stable-audio-3) mediante runtime LiteRT/TFLite CPU; útil para instrumental y samples, no prometer control vocal tipo Suno. Los [pesos](https://huggingface.co/stabilityai/stable-audio-3-small-music) requieren aceptar licencia y compartir datos de HF. No se realizará sin autorización.
- [ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) produce canciones completas, CPU/Metal/Vulkan, pero requiere comprobar rendimiento y licencia especial, que restringe ofrecer servicios cuyo fin principal es generar música. No integrarlo en producción pública sin aclaración.
- [MiniMax Music 3](https://github.com/MiniMax-AI/MiniMax-Music3) requiere CUDA y memoria superior a los recursos actuales, no instalar en VPS.
- [YuE2](https://github.com/multimodal-art-projection/YuE) 24 GB VRAM en configuración recomendada, pesos CC BY-NC con permiso adicional individual; no adecuado para VPS.
- [HeartMuLa](https://github.com/HeartMuLa/heartlib) genera canciones con voces, demo oficial ZeroGPU pausada en el listado consultado; no prometer API red gratuita.

## APIs comerciales
- Suno: créditos web diarios, uso personal, no API gratuita oficial verificada. [Bark](https://github.com/suno-ai/bark) es voz/audio breve, no Suno v6. 
- [Lyria 4](https://aistudio.google.com/docs/music-generation) $0,10 por solicitud y solo plan de pago.
- [Eleven Music](https://elevenlabs.io/docs/eleven-api/guides/cookbooks/music): API en planes de pago.
- [MiniMax API](https://platform.minimax.io/docs/api-reference/api-overview): APIs gratuitas de música retiradas 20/08/2026.
- [Mureka](https://platform.mureka.ai/docs/en/faq.html): saldo API independiente de suscripción web; no cuota renovable gratuita verificada.

## Propuesta
Híbrida: ZeroGPU por usuario para canciones, Stable Audio para bases/samples, ACE-Step Turbo local de respaldo después de un ensayo. UI desacoplada de proveedores, control explícito de costes, trazabilidad de cada creación, reproducción/exportación/importación al estudio. No falsificar estado, coste, audio ni resultados. No descargar ni instalar sin selección expresa de Manu.
