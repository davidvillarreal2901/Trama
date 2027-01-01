# Trama

[Crear mi video](https://davidvillarreal2901.github.io/Trama/)

Trama convierte el historial de Google Maps en un video vertical. La cámara acompaña las rutas y el contador acumula los kilómetros a medida que avanza el tiempo.

## Cómo usar Trama

1. Exporta tus rutas desde Google Maps y abre el archivo JSON en Trama.
2. Deja **Desde** y **Hasta** en blanco para usar todo el historial. Si completas una sola fecha, el otro extremo se toma del archivo. Las dos fechas son inclusivas. Pulsa **Usar todo el historial** para borrar el filtro.
3. Personaliza el título, la duración y la resolución. Usa la barra de reproducción para revisar los recorridos.
4. Activa **Calles de todo el mundo** si deseas ver la red vial durante los acercamientos urbanos.
5. Pulsa **Exportar video**, mantén la pestaña abierta y elige **Guardar** al terminar.

## Mapas y privacidad

El navegador procesa el archivo localmente. El sitio no guarda el historial en un servidor. Cierra o recarga la pestaña para finalizar la sesión.

El mapa de relieve mundial y las calles de Bogotá, Bucaramanga y Santa Marta se incluyen en la web. Al activar las calles mundiales, el navegador solicita a OpenFreeMap los sectores visibles en el mapa. El proveedor puede conocer tu IP y deducir zonas geográficas a partir de esas solicitudes. El JSON y las fechas permanecen en tu dispositivo. La cobertura depende de OpenStreetMap, de la escala y de la conexión. Si falla la descarga, Trama conserva el mapa base. El video muestra calles dibujadas sobre el mapa, sin fotografías panorámicas.

El filtro de privacidad recorta los extremos de rutas terrestres y omite del dibujo los trayectos demasiado cortos. Las distancias siguen incluyéndolos. Revisa el video antes de compartirlo, ya que los patrones de viaje pueden revelar lugares frecuentes.

## Formatos y precisión

Trama admite listas de actividades con coordenadas geo: y objetos semanticSegments con coordenadas latLng. Cada actividad válida se cuenta una vez según la fecha de inicio de su registro. Las visitas sin actividad y los formatos antiguos de Takeout no se incluyen. Se usan las distancias declaradas o, si faltan, una estimación según los puntos disponibles. Los vuelos se representan con arcos y puede haber líneas rectas donde faltan puntos GPS.

Para exportar se recomienda Chrome de escritorio. WebCodecs produce MP4 H.264 a 30 fps cuando está disponible. MediaRecorder permite MP4 o WebM según el navegador, con duración y fluidez variables. Los videos son silenciosos. Si el equipo tiene poca memoria, prueba 720p. Para historiales extensos conviene usar 60 segundos o filtrar por fechas para apreciar más detalle.

## Créditos

- Relieve y poblaciones de [Natural Earth](https://www.naturalearthdata.com/), dominio público.
- [OpenFreeMap](https://openfreemap.org/) · © [OpenMapTiles](https://openmaptiles.org/) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Calles locales del extracto de Colombia de [Geofabrik](https://download.geofabrik.de/south-america/colombia.html).
- Inter y Lora, SIL Open Font License.
- mp4-muxer, @mapbox/vector-tile, @mapbox/point-geometry y pbf. Licencias incluidas en assets.
