// Prepara la lectura directa de index.html mediante el protocolo file:.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const data = new URL('../data/', import.meta.url);
const archive = new URL('archive/', data);
const offline = {};
const history = { congreso: [], senado: [] };
for (const file of (await readdir(archive)).filter(f => f.endsWith('.json')).sort()) {
  const buffer = await readFile(new URL(file, archive));
  offline[file.slice(0, -5)] = gzipSync(buffer, { level: 9 }).toString('base64');
  if (file === 'index.json') continue;
  const { date, chamber, areas } = JSON.parse(buffer);
  history[chamber].push({date, areas: Object.fromEntries(Object.entries(areas).map(([id, area]) => [id, area.turnout]))});
}
await writeFile(new URL('offline.js', data), 'window.OfflineArchive='+JSON.stringify(offline)+';\n');
await writeFile(new URL('history-series.js', data), 'window.HISTORY_SERIES='+JSON.stringify(history)+';\n');

