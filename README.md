# Pulso Electoral

Panel de elecciones generales españolas. Abre **index.html** en un navegador actualizado para ver el 29N de 2026. La carpeta incluye los datos de las 16 elecciones entre 1977 y 2023 para consultarlos sin conexión.

## GitHub Pages

Sube **el contenido de esta carpeta** a la raíz de tu repositorio. En **Settings → Pages**, elige **Deploy from a branch**, selecciona tu rama y la carpeta **/ (root)**. El sitio es estático y utiliza rutas relativas. Se puede servir desde un dominio o desde la subruta de un repositorio.

## Uso

- Cambia entre Congreso y Senado, selecciona una convocatoria y abre las pestañas de resultados, territorio, participación o pactos.
- El mapa permite abrir fichas provinciales. En las provincias del Congreso de 2026 puedes consultar los municipios. La pestaña de resultados incluye búsqueda, ordenación y descarga CSV.
- **Escrutinio** reúne las papeletas contabilizadas, el porcentaje de recuento, los escaños publicados y el voto de cada candidatura. La tabla territorial abre las fichas nacionales, autonómicas y provinciales. Los resultados de 2026 aparecen en cuanto la fuente los publica. [Créditos de los logotipos](assets/logos/README.md)
- En **Ajustes** puedes elegir el tema claro u oscuro y fijar entre 5 y 180 segundos el intervalo de Datos publicados. El intervalo inicial es de tres minutos.
- **Estimación** consulta cada 10 segundos y recalcula cada segundo. Proyecta hasta tres minutos a partir de al menos dos envíos comparables. El símbolo ≈ identifica las cifras estimadas. En el Congreso, el reparto se calcula por circunscripción con D’Hondt cuando hay datos suficientes. La cobertura se indica junto al reparto estimado. Los márgenes se calculan con los votos publicados.
- **Historia** recorre en pasos de cinco minutos los cortes nacionales de 2026, julio de 2023 y ambas generales de 2019. La opción **Estimar entre cortes publicados** permite interpolar cuando la misma cifra existe a ambos lados de la hora elegida. El resto del archivo incluye los resultados definitivos.
- La estimación de participación extrapola el ritmo entre los últimos cortes hasta la hora de consulta. Es una aproximación al voto presencial. La pestaña de participación y el apartado de metodología explican los límites y denominadores.

## Datos y mantenimiento

- [Fuentes del directo y respaldo local](scripts/FUENTE.md)
- [Procedencia y comprobaciones del archivo histórico](scripts/ARCHIVO.md)
- [Cartografía y atribución](assets/MAPA.md)
- [Licencia de DM Sans](assets/fonts/DM-Sans-OFL.txt) y [licencia de Instrument Serif](assets/fonts/Instrument-Serif-OFL.txt)

Después de regenerar los JSON históricos, ejecuta `node scripts/pack-offline.mjs` para renovar las gráficas históricas y la copia comprimida que utiliza la apertura por doble clic. Para actualizar el respaldo de 2026, ejecuta `node scripts/live-snapshot.mjs`. El refresco en el navegador funciona independientemente de estos comandos.

