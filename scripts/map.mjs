// Generates a self-contained browser asset from a pinned, public TopoJSON.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const url = 'https://cdn.jsdelivr.net/npm/es-atlas@0.6.0/es/provinces.json';
const expectedHash = '46006b08bc75c8c07caeadbd27cf2c7a526f77ec62966dca515498925db26e47';
const response = await fetch(url);
assert(response.ok, `No se ha podido descargar la cartografía (HTTP ${response.status})`);
const bytes = Buffer.from(await response.arrayBuffer());
assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedHash);
const topo = JSON.parse(bytes);

// INE codes for autonomous communities and the provinces they contain.
const provinceGroups = {
  '01': '04 11 14 18 21 23 29 41', '02': '22 44 50', '03': '33',
  '04': '07', '05': '35 38', '06': '39', '07': '05 09 24 34 37 40 42 47 49',
  '08': '02 13 16 19 45', '09': '08 17 25 43', '10': '03 12 46',
  '11': '06 10', '12': '15 27 32 36', '13': '28', '14': '30', '15': '31',
  '16': '01 20 48', '17': '26', '18': '51', '19': '52'
};
const regionOf = new Map(Object.entries(provinceGroups).flatMap(
  ([region, ids]) => ids.split(' ').map(id => [id, region])
));

const { scale, translate } = topo.transform;
const arcs = topo.arcs.map(arc => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
});

function ringPoints(ring) {
  return ring.flatMap((index, i) => {
    const arc = index < 0 ? [...arcs[~index]].reverse() : arcs[index];
    return i ? arc.slice(1) : arc;
  });
}

const provinces = topo.objects.provinces.geometries
  .filter(geometry => regionOf.has(geometry.id))
  .map(geometry => {
    const polygons = geometry.type === 'Polygon' ? [geometry.arcs] : geometry.arcs;
    return {
      id: geometry.id,
      ccaa: regionOf.get(geometry.id),
      name: geometry.properties.name,
      rings: polygons.flatMap(polygon => polygon.map(ringPoints))
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
assert.equal(provinces.length, 52);
assert.equal(new Set(provinces.map(p => p.id)).size, 52);

// Lambert conformal conic, with a separate, labelled extent for each inset.
const rad = Math.PI / 180;
const t = lat => Math.tan(Math.PI / 4 + lat * rad / 2);
const n = Math.log(Math.cos(37 * rad) / Math.cos(43 * rad)) / Math.log(t(43) / t(37));
const f = Math.cos(37 * rad) * t(37) ** n / n;
function project([lon, lat]) {
  const rho = f / t(lat) ** n;
  const theta = n * (lon + 3) * rad;
  return [rho * Math.sin(theta), rho * Math.cos(theta)];
}
function projectionFor(items, x, y, width, height) {
  const points = items.flatMap(p => p.rings.flat().map(project));
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const zoom = Math.min(width / (maxX - minX), height / (maxY - minY));
  const offsetX = x + (width - zoom * (maxX - minX)) / 2;
  const offsetY = y + (height - zoom * (maxY - minY)) / 2;
  return point => {
    const [px, py] = project(point);
    return [offsetX + (px - minX) * zoom, offsetY + (py - minY) * zoom];
  };
}

const insets = [
  { ids: ['35', '38'], x: 9, y: 404, width: 147, height: 63, label: 'Canarias' },
  { ids: ['51'], x: 557, y: 403, width: 64, height: 59, label: 'Ceuta' },
  { ids: ['52'], x: 633, y: 403, width: 64, height: 59, label: 'Melilla' }
];
const insetIds = new Set(insets.flatMap(box => box.ids));
const transforms = new Map();
const main = projectionFor(provinces.filter(p => !insetIds.has(p.id)), 12, 9, 696, 455);
for (const box of insets) {
  const inset = projectionFor(provinces.filter(p => box.ids.includes(p.id)),
    box.x + 7, box.y + 7, box.width - 14, box.height - 28);
  for (const id of box.ids) transforms.set(id, inset);
}

function areaAndCentroid(ring) {
  let area = 0, cx = 0, cy = 0;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1], [xx, yy] = ring[i];
    const cross = x * yy - xx * y;
    area += cross;
    cx += (x + xx) * cross;
    cy += (y + yy) * cross;
  }
  return { area: Math.abs(area), center: area ? [cx / (3 * area), cy / (3 * area)] : ring[0] };
}
const round = value => Math.round(value * 10) / 10;
const shapes = provinces.map(({ id, name, ccaa, rings }) => {
  const transform = transforms.get(id) ?? main;
  const projected = rings.map(ring => ring.map(transform));
  const center = projected.map(areaAndCentroid).sort((a, b) => b.area - a.area)[0].center.map(round);
  const d = projected.map(ring => {
    const points = ring.slice(0, -1).map(point => point.map(round).join(','));
    return 'M' + points.join('L') + 'Z';
  }).join('');
  assert(!d.includes('NaN'));
  return { id, ccaa, name, d, center };
});
const result = {
  viewBox: '0 0 720 480',
  provinces: shapes,
  insets: insets.map(({ ids, ...box }) => box),
  attribution: 'Obra derivada de los límites provinciales del IGN · es-atlas 2024 · CC BY 4.0',
  attributionUrl: 'https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf'
};
await writeFile(new URL('../assets/spain-map.js', import.meta.url),
  '// Cartografía derivada del IGN, CC BY 4.0. Procedencia y transformaciones en MAPA.md.\n' +
  'window.ELECTION_MAP = ' + JSON.stringify(result) + ';\n');
