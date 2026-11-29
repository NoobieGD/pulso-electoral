# Datos en directo del 29 de noviembre

El Ministerio del Interior publica los avances de las 14.00 y las 18.00, hora peninsular, y el escrutinio provisional a partir de las 21.00. La página obtiene esos datos a través de las publicaciones de RTVE y Mapa Electoral. Cada visita consulta los servidores de datos desde el navegador. Ambos admiten solicitudes CORS desde GitHub Pages y ambos proporcionan datos sin claves. [Información del Ministerio del Interior](https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/interior/Paginas/guia-dudas-elecciones-generales-29n.aspx)

## Escrutinio

RTVE publica los escaños y resultados provisionales para las dos cámaras y las circunscripciones. Las peticiones utilizan los mismos JSON que aparecen en sus páginas de resultados, bajo la ruta pública `https://resultados-elecciones.rtve.es/datos/{congreso|senado}/2026/11/`. Se consultan el reparto, la participación y el mapa territorial. El navegador comparte las peticiones que están en curso y vuelve a consultar las fuentes según el intervalo elegido en Ajustes. [Congreso](https://resultados-elecciones.rtve.es/generales/2026/congreso/) · [Senado](https://resultados-elecciones.rtve.es/generales/2026/senado/)

Mapa Electoral distribuye las cifras de Interior, con el identificador de elección, la fecha del envío y el estado de publicación. Sus agregados completan los datos de votantes, votos nulos y en blanco, así como las cifras comunitarias y municipales. Se usan las cifras del envío válido más reciente disponible para cada territorio. Los porcentajes de voto se refieren a los votos válidos, incluidos los blancos. Durante el recuento, la participación corresponde al censo de las mesas escrutadas. [Metodología y fuentes](https://mapaelectoral.es/actualidad/participacion-elecciones-generales-2026/) · [Envío público](https://generales-directo.nachotronic.workers.dev/resultados.json)

Cada circunscripción del Senado vota a candidatos individuales. La composición nacional contiene únicamente los senadores elegidos directamente. El mapa de RTVE identifica a los candidatos electos con su número de votos. Sumar esas marcas como si fueran votantes duplicaría personas que eligieron varios nombres. El adaptador devuelve los votos por candidato en las circunscripciones y deja vacíos los totales de votos por partido de esta cámara. En las provincias insulares se suman los escaños de cada circunscripción.

## Participación durante la jornada

Los dos avances se conservan tras el cierre. Mapa Electoral aporta el dato nacional, provincial y municipal. En las comunidades con varias provincias se calcula la media de los porcentajes provinciales ponderada por el censo de estas. Es una aproximación con posibles diferencias de redondeo y cobertura. Las referencias de 2023 emplean el censo de la convocatoria correspondiente. Los avances recogen el voto presencial. El recuento al cierre incorpora el voto por correo. [Avances y comparativa con 2023](https://mapaelectoral.es/actualidad/participacion-elecciones-generales-2026/)

El censo de las mesas que figura en el envío se utiliza en los desgloses. El dato de 38.728.356 electores del INE incluye residentes en el exterior. Ambos totales tienen ámbitos distintos. [Censo publicado para la convocatoria](https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/interior/Paginas/guia-dudas-elecciones-generales-29n.aspx)

## Archivos y comprobaciones

- `data/live-snapshot.js` contiene la lectura distribuida con esta versión. `updatedAt` es la fecha de los datos y `checkedAt` la de la consulta. `sourceTimes` distingue el envío de los avances de la última publicación de resultados.
- `assets/live-adapter.js` vuelve a pedir los datos, valida la convocatoria, el horario de publicación, las fechas y los rangos numéricos. Un envío más antiguo, o con un retroceso del porcentaje escrutado, conserva el valor anterior para ese ámbito. Un error parcial se devuelve con `partial`. Una caída de todas las fuentes produce un error y permite al lector conservar la copia disponible.
- `data/live-municipal.js` contiene los nombres, censos y avances de los 8.132 municipios de la jornada. Se carga al abrir un desglose municipal. Los escaños del Congreso se asignan por provincia. En los resultados municipales se muestran los votos y su porcentaje.
- Para renovar la copia que se distribuye en GitHub, ejecutar `node scripts/live-snapshot.mjs` desde el proyecto con Node 20 o superior y conexión a Internet. La página actualiza los datos por sí misma mientras se consulta. El comando sirve para actualizar la copia de respaldo e impide sustituirla por una descarga incompleta.
