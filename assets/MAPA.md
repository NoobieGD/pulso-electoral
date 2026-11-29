# Cartografía de las circunscripciones

Obra derivada de los recintos provinciales del Instituto Geográfico Nacional de España. La versión de los contornos que se distribuye aquí procede de **es-atlas 0.6.0**, publicado el 10 de febrero de 2024. Representa 50 provincias y las dos ciudades autónomas. Los resultados históricos se visualizan sobre esta misma base geográfica.

Los recintos se distribuyen bajo **Creative Commons Reconocimiento 4.0 Internacional**. Al reutilizar la cartografía, conserva la atribución que figura al pie del mapa. [Condiciones del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) · [Licencia CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es)

El proyecto *es-atlas* simplifica y cuantifica los recintos oficiales y conserva los arcos compartidos. El generador de este sitio proyecta las coordenadas, redondea los puntos y coloca Canarias, Ceuta y Melilla en recuadros de escala propia. Los colores los asigna el panel a partir de la elección y la medida seleccionadas. [Proyecto es-atlas](https://github.com/martgnz/es-atlas) · [Topología de entrada](https://cdn.jsdelivr.net/npm/es-atlas@0.6.0/es/provinces.json)

Para regenerar el fichero desde la carpeta del proyecto con Node.js 18 o posterior, ejecuta `node scripts/map.mjs`. El generador comprueba la huella SHA-256 de la entrada y verifica que estén presentes las 52 circunscripciones.
