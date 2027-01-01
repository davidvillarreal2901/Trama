# Trama

Editor de viajes estático en español. Procesa la cronología de Google Maps en el navegador. No requiere claves, cuenta, compilación ni servidor de procesamiento.

## Publicar en GitHub Pages

1. Descomprime el ZIP en tu computador. Crea un repositorio y sube el contenido de la carpeta que contiene este README. En la raíz deben quedar index.html, style.css, engine.js, app.js y la carpeta assets completa.
2. En GitHub abre Settings → Pages → Build and deployment. Elige Deploy from a branch, main, /(root) y Save.
3. Espera que finalice el despliegue y abre la dirección que muestra Pages. Las rutas de recursos son relativas. Si utilizas otra rama, elige esa rama.
4. Nunca subas tu historial al repositorio. Elige el archivo dentro de la web publicada.

Para probar localmente, ejecuta `python3 -m http.server 8000 --bind 127.0.0.1` en esta carpeta y abre http://127.0.0.1:8000 en Chrome de escritorio.

## Uso

Selecciona la exportación de Rutas en formato JSON. Se aceptan listas de actividades con coordenadas geo: y objetos semanticSegments con coordenadas latLng. La app toma la fecha inicial que aparece en cada actividad. Los dos extremos del intervalo son inclusivos. Si hay datos del año anterior, se elige ese año inicialmente. Cada registro de actividad se cuenta como un trayecto. El kilometraje suma las distancias declaradas. Si faltan, se calcula una aproximación a partir de los puntos disponibles. Los vuelos son esquemáticos. Los huecos de GPS dentro de una actividad pueden producir rectas. Las visitas sin actividad y los formatos antiguos de Takeout no se incluyen.

La animación utiliza una cámara automática y tiempo comprimido. La vista previa y la exportación usan el mismo motor de dibujo. Elige duración y resolución, exporta y pulsa Guardar. Mantén la pestaña abierta hasta finalizar. WebCodecs produce MP4 H.264 a 30 fps cuando está disponible. Como alternativa, MediaRecorder graba en tiempo real en MP4 o WebM según el navegador, con duración y fluidez variables. El video no incluye sonido. Para dispositivos con poca memoria prueba 720p y periodos cortos.

## Privacidad y mapas

La página carga siempre los mismos recursos del propio sitio. El archivo se lee en memoria sin enviarlo ni guardarlo en el servidor. El alojamiento recibe las solicitudes normales de la página. No hay analítica. Cierra o recarga la pestaña para descartar la sesión. El filtro de privacidad reduce el detalle de los extremos terrestres, pero no garantiza anonimato. Comprueba el resultado antes de compartirlo.

El mapa mundial es relieve sombreado, con textura y color estilizados. Incluye más detalle regional en Colombia y Río de Janeiro, y calles en Bogotá, Bucaramanga y Santa Marta. Fuera de esas zonas el zoom puede verse borroso. Para añadir áreas locales, crea imágenes georreferenciadas equirectangulares y registra sus límites en areas de engine.js. Las rutas de demostración son ficticias.

## Atribuciones

- Relieve y poblaciones de [Natural Earth](https://www.naturalearthdata.com/), dominio público.
- Calles de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), extracto de Colombia de [Geofabrik](https://download.geofabrik.de/south-america/colombia.html). Mantén los créditos en los videos.
- Inter y Lora, SIL Open Font License. Licencias incluidas en assets.
- mp4-muxer 5.2.2, MIT, distribuido sin modificar. [Código fuente](https://github.com/Vanilagy/mp4-muxer). Licencia en assets/mp4-LICENSE.txt.
