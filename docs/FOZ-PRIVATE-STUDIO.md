> Propuesta histórica sustituida por el servicio público, según decisión del propietario. Véase FOZ-PUBLIC-STUDIO.md.

# FoZ SoundPro 1.8 — estudio privado

El modelo interpreta tempo, swing, densidad y síncopa; el secuenciador construye el ritmo. El asistente de FoZ diseña **patrones rítmicos editables**, no canciones cantadas ni un generador de audio tipo Suno. Utiliza los modelos locales ya instalados, sin nuevas dependencias, descargas o cuotas de IA externas. La publicación estática sigue siendo utilizable offline. La edición privada permite generar con IA local desde la misma página HTTPS, a través de Tailscale Serve (no Funnel), con una sola solicitud simultánea. El modelo principal y el respaldo se configuran al arrancar mediante dos parámetros `--provider LABEL BASE_URL MODEL`; solo se autorizan esos modelos y destinos, sin descargas o ejecución de comandos. Se devuelve el proveedor realmente utilizado o, ante un fallo, se activa el motor offline de la web. El navegador no guarda claves compartidas ni recibe direcciones de modelos.

Ejemplo genérico de inicio en un servidor privado (sustituir origen y modelos por los de la instalación):

```sh
python3 scripts/automation/private_studio.py --port 8766 --origin https://hostname.tailnet.ts.net:8445 \
  --provider Servidor http://127.0.0.1:11434 modelo-local \
  --provider Mac http://direccion-privada:11434 modelo-respaldo
```

El servidor escucha exclusivamente en loopback. La publicación de la ruta debe hacerse exclusivamente a los dispositivos autorizados por la red privada. Los proyectos almacenados en el navegador tienen almacenamiento separado por origen: exportar `.foz` desde la edición anterior e importarlo en la privada si se desea migrar. La instalación no necesita paquetes de Python adicionales.

Se descartó la propuesta de motores musicales externos a petición del propietario: no se integran ZeroGPU, Suno, ACE-Step ni otros proveedores de canciones.
