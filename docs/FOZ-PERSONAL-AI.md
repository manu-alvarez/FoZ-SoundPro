# FoZ SoundPro · IA personal opcional (1.8.1)

La IA estándar del sitio y el modo offline no cambian. DeepSeek 1214 Free es
una opción del propietario, con la sesión personal común de los proyectos.

1. Abre [Configuración de IA personal](https://manuelalvarez.dev/MSB/apps/personal-ai/)
   en el mismo navegador y activa tu sesión.
2. Vuelve a [FoZ SoundPro](https://manuelalvarez.dev/FoZ-SoundPro/), abre
   Crear patrones musicales y elige «DeepSeek 1214 · personal Free».
3. Pulsa Generar Patrón. Se verifica la sesión y la presencia del modelo en el
   catálogo; solo después se envía la descripción musical mediante el gateway.
   El resultado JSON se valida y normaliza al secuenciador existente.

El token de sesión, no la clave del proveedor de modelos, se recupera del
almacenamiento local del origen canónico, nunca se copia a los ajustes de
proveedores ni al repositorio. Los visitantes sin sesión no tienen llamadas al
gateway personal. La selección vuelve a estándar al recargar la página.
Si falla el gateway, la autorización, el catálogo, la cuota o el formato de
la respuesta, no se realiza sustitución automática por una IA pública o de
pago. Puedes volver a seleccionar explícitamente el motor estándar.

Pruebas sin inferencias reales: `node --test tests/test_personal_ai.cjs`.
