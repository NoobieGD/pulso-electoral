# Archivo de elecciones generales españolas

Esta edición reúne las dieciséis convocatorias de 1977 a 2023. Cada cámara tiene una ficha por convocatoria con 72 ámbitos territoriales. Incluye España, las 17 comunidades autónomas, Ceuta, Melilla y las 52 provincias o ciudades con código provincial. En las islas, el Senado aparece agregado por provincia, aunque la elección se realiza por circunscripciones insulares.

## Procedencia y reutilización

El Ministerio del Interior publica los datos de censo, papeletas, votos a candidaturas y escaños por provincia. El catálogo indica la licencia Creative Commons Atribución 4.0. Pulso Electoral convierte las hojas a JSON y calcula sumas y porcentajes territoriales. Cada JSON conserva la URL de la hoja y su huella SHA-256. [Datos abiertos de Infoelectoral](https://infoelectoral.interior.gob.es/es/elecciones-celebradas/datos-abiertos/) · [Congreso](https://descargas.interior.gob.es/datasets/resultados_electorales/Elecciones-Congreso.xlsx) · [Senado](https://descargas.interior.gob.es/datasets/resultados_electorales/Elecciones-Senado.xlsx) · [Licencia](https://creativecommons.org/licenses/by/4.0/deed.es)

En 1977–2019, los ficheros oficiales DAT 03 identifican la cabecera nacional de las candidaturas territoriales. Los ficheros 02 y 07 contienen las horas y los votantes de los avances. El conversor consulta una revisión fija de la réplica pública de Jaime Gómez-Obregón. Para las listas históricas con siglas abreviadas, utiliza la correspondencia entre denominaciones y cabeceras. En Congreso de 1989 y 1993 la réplica carece de esas dos convocatorias y el conversor aplica las equivalencias de las listas territoriales en el propio script. En 2023 agrupa las candidaturas del PSOE, Sumar y las demás formaciones con sus denominaciones territoriales. [Área de descargas del Ministerio](https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/) · [Réplica documental utilizada](https://github.com/JaimeObregon/infoelectoral/tree/c5d565178574a6b6e5b7b509265a9c45d804751b/files)

Para el Senado de Teruel en 2023, la hoja de Interior recoge tres escaños y omite el del PP adjudicado a Carlos Boné Amela tras la renuncia de Manuel Blasco Marqués. La Junta Electoral Central proclamó cuatro senadores. El conversor incorpora ese escaño cuando la hoja aún contiene la omisión. Las marcas individuales ya están incluidas en los votos de la candidatura. [Acta publicada en el BOE](https://www.boe.es/datos/imagenes/disp/2023/209/18907_13558673_8.png)

## Interpretación de las cifras

- El porcentaje de participación definitivo divide todas las papeletas por el censo total, incluido el CERA cuando se publica. Los avances del Congreso dividen los votantes comunicados en el corte por el censo de residentes. La hora pertenece a cada elección. El primer corte de 1979 y 1982 fue a las 15 h.
- El porcentaje de una candidatura al Congreso usa el total de votos válidos, que incluye los blancos. Los votos nulos cuentan para la participación.
- En el Senado, los votos de un partido suman las marcas de todos sus candidatos. El porcentaje divide esas marcas por todas las marcas del ámbito. Un elector puede seleccionar varios nombres. El reparto muestra senadores elegidos en las urnas.
- Cuando en los primeros años el archivo del Senado registra votantes a cero o menos papeletas de las necesarias para las marcas emitidas, la participación, las papeletas y sus agregados se guardan como `null`. Las cifras de escaños y marcas se pueden consultar.
- En el Congreso, el desglose de candidaturas del libro presenta pequeñas diferencias con su fila de total de votos a candidaturas. En el total nacional son +1.059 en 1993, −16 en 2000 y +3 en 2008. Cada ámbito afectado conserva la diferencia en `reconciliationDifference`. Las cifras individuales y el total oficial se reproducen tal como figuran en la hoja.

## Reproducir

Desde la carpeta del proyecto se ejecuta `python scripts/archive.py` con Python 3.9 o posterior y acceso a Internet. El proceso usa la biblioteca estándar. `--cache` selecciona el directorio de descargas y `--output` selecciona la carpeta de JSON. Un directorio de caché nuevo fuerza la descarga de los originales.

`data/archive/index.json` enumera las convocatorias por fecha, de más reciente a más antigua. Cada pareja de fecha y cámara tiene un archivo propio. Los códigos territoriales tienen los prefijos `CA` y `PR` seguidos de dos dígitos INE. `ES` representa el total estatal. Cada fila de partido contiene siglas, nombre, votos o marcas, escaños y porcentaje. Los resultados de una circunscripción histórica se acumulan aunque su denominación o alianza cambie en la convocatoria siguiente.
