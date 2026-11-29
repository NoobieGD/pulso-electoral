// Regenera las copias que se sirven al abrir la página sin conexión.
// Requiere Node 20+ y acceso a los servicios públicos citados en FUENTE.md.
import {readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const source = 'https://resultados-elecciones.rtve.es/datos/';
const relayUrl = 'https://generales-directo.nachotronic.workers.dev/resultados.json';
const referenceUrl = 'https://mapaelectoral.es/actualidad/participacion-elecciones-generales-2026/';
const indexUrl = 'https://mapaelectoral.es/generales-2026/data/busca_participacion.json';
const pad = n => String(n).padStart(2,'0');
const round = n => Math.round(n * 100) / 100;
const validPercent = v => typeof v === 'number' && v >= 0 && v <= 100;
const roundPoints = a => [14,18].map((hour,i) => ({hour, pct:validPercent(a?.[i]) ? round(a[i]) : null})).filter(p=>p.pct !== null);
async function read(url, json=true) {
  const res = await fetch(url,{signal:AbortSignal.timeout(18000)});
  if (!res.ok) throw new Error('HTTP ' + res.status + ' en ' + url);
  return json ? res.json() : res.text();
}
async function stored(path, variable) {
  try {
    const raw = await readFile(new URL(path,root),'utf8');
    return JSON.parse(raw.trim().slice(('globalThis.' + variable + ' = ').length,-1));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return null;
  }
}
async function save(path,variable,value) {
  const dest = fileURLToPath(new URL(path,root));
  const temp = dest + '.' + process.pid + '.tmp';
  await writeFile(temp, 'globalThis.' + variable + ' = ' + JSON.stringify(value) + ';\n');
  await rename(temp,dest);
}
const regionMetadata = [
  [1,'Andalucía','andalucia'],[2,'Aragón','aragon'],[3,'Asturias','principado-de-asturias'],
  [4,'Illes Balears','illes-balears'],[5,'Canarias','canarias'],[6,'Cantabria','cantabria'],
  [8,'Castilla y León','castilla-y-leon'],[7,'Castilla-La Mancha','castilla-la-mancha'],
  [9,'Cataluña','catalunya'],[17,'Comunitat Valenciana','comunitat-valenciana'],
  [10,'Extremadura','extremadura'],[11,'Galicia','galicia'],[12,'Comunidad de Madrid','comunidad-de-madrid'],
  [15,'Región de Murcia','region-de-murcia'],[13,'Navarra','comunidad-foral-de-navarra'],
  [14,'País Vasco','pais-vasco'],[16,'La Rioja','la-rioja'],[18,'Ceuta','ciudad-de-ceuta'],[19,'Melilla','ciudad-de-melilla']
];
function scope(id,name,regionId,extra={}) {
  return {id,name,regionId,totalSeats:null,counted:null,turnout:null,census:null,voters:null,blankVotes:null,
    nullVotes:null,parties:[],advances:[],previousAdvances:[],status:'turnout',...extra};
}

const [rawMap, rawSenate, feed, comparison, html, old, oldMuni] = await Promise.all([
  read(source + 'congreso/2026/11/mapa/2026-mapa.json'),read(source+'senado/2026/11/mapa/2026-mapa.json'),
  read(relayUrl),read(indexUrl),read(referenceUrl,false),stored('data/live-snapshot.js','LIVE_SNAPSHOT'),
  stored('data/live-municipal.js','LIVE_MUNICIPAL')
]);
const parsedReference = html.match(/<script>const D=(.*?);\(\(\)=>/s);
if (feed.eleccion !== '2026_11' || Date.parse(feed.actualizado) < Date.parse('2026-11-29T09:00:00+01:00') ||
    !parsedReference || !Array.isArray(feed.avances?.es) || !(rawMap.mapa?.zonas?.length >= 52)) {
  throw new Error('Formato de la fuente desconocido');
}
const reference = JSON.parse(parsedReference[1]);
const munRef = new Map(comparison.map(row => [row[0],row]));
const muniRows = {};
const oldRows = new Map(Object.values(oldMuni?.rows || {}).flat().map(r=>[r[0],r]));
for (const [id,live] of Object.entries(feed.mun)) {
  const r = munRef.get(id), prior = oldRows.get(id);
  const advances = feed.avmun?.[id] || prior?.slice(3,5);
  const name = r?.[1] || prior?.[1] || (id === '48916' ? 'Usansolo' : id);
  (muniRows[id.slice(0,2)] ||= []).push([id,name,live[0],advances?.[0] ?? null,
    advances?.[1] ?? null,r?.[3] ?? null,r?.[4] ?? null]);
}
if (Object.keys(muniRows).length !== 52 || Object.keys(feed.mun).length < 8100) throw new Error('Envío territorial incompleto');
const regions = regionMetadata.map(([sourceId,name,slug],i) => scope(pad(i+1),name,pad(i+1),{sourceId:pad(sourceId),slug}));
const zoneMap = new Map(regions.map(r=>[r.sourceId,r]));
const aliases = {'01':'Araba','03':'Alicante','07':'Illes Balears','12':'Castellón'};
const provinces = rawMap.mapa.zonas.filter(z=>z.id_provincia !== 99).map(z=>{
  const id = pad(z.id_provincia), region = zoneMap.get(pad(z.id_autonomia));
  const name = aliases[id] || z.nombre;
  const a = reference.PROV[name], b = reference.PROV18[name];
  if (!a || !b) throw new Error('Referencia sin provincia: ' + name);
  return scope(id,z.nombre,region.id,{slugs:[region.slug,z.nNormalizado], totalSeats:z.escanos_total,
    census:muniRows[id].reduce((n,r)=>n+r[2],0), previousAdvances:roundPoints([a.p23,b.q23]),
    advances:roundPoints(feed.avances.pr[id])});
});
const priorCensus = {};
for (const r of comparison) priorCensus[r[0].slice(0,2)] = (priorCensus[r[0].slice(0,2)] || 0) + r[5];
for (const region of regions) {
  const members = provinces.filter(p=>p.regionId === region.id);
  region.census = members.reduce((n,p)=>n+p.census,0);
  region.totalSeats = members.reduce((n,p)=>n+p.totalSeats,0);
  region.advanceMethod = members.length > 1 ? 'weighted' : 'reported';
  region.advances = roundPoints([0,1].map(i=>members.every(p=>p.advances[i]) ?
    members.reduce((n,p)=>n+p.advances[i].pct*p.census,0)/region.census : null));
  const oldCensus = members.reduce((n,p)=>n+priorCensus[p.id],0);
  region.previousAdvances = roundPoints([0,1].map(i=>
    members.reduce((n,p)=>n+p.previousAdvances[i].pct*priorCensus[p.id],0)/oldCensus));
}
const national = scope('ES','España',null,{census:regions.reduce((n,r)=>n+r.census,0),totalSeats:350,
  advances:roundPoints(feed.avances.es),previousAdvances:roundPoints([40.48,53.13])});
const resultUrl = 'https://resultados-elecciones.rtve.es/generales/2026/';
const base = {chamber:'congreso',updatedAt:feed.actualizado,checkedAt:new Date().toISOString(),
  source:'Ministerio del Interior · RTVE y Mapa Electoral',sourceUrls:{results:resultUrl+'congreso/',advances:referenceUrl},
  sourceTimes:{advances:feed.actualizado,results:null},partial:false,registeredTotal:38728356,
  tables:feed.avances.mesas, national, provinces, regions};
const chambers = {congreso:base,senado:structuredClone(base)};
const senate = chambers.senado;
senate.chamber = 'senado';
senate.national.totalSeats = 209;
senate.sourceUrls.results = resultUrl+'senado/';
senate.constituencies = rawSenate.mapa.zonas.map(z=>{
  const rawId = String(z.id_provincia);
  const provinceId = pad(z.id_provincia >= 351 ? Math.floor(z.id_provincia / 10) :
    z.id_provincia >= 71 ? 7 : z.id_provincia);
  const province = provinces.find(p=>p.id === provinceId);
  return scope(rawId,z.nombre,province.regionId,{provinceId,totalSeats:z.escanos_total,
    census:rawId.length <= 2 && Number(rawId) <= 52 ? province.census : null});
});
for (const p of senate.provinces) p.totalSeats = senate.constituencies.filter(d=>d.provinceId===p.id).reduce((n,d)=>n+d.totalSeats,0);
for (const r of senate.regions) r.totalSeats = senate.provinces.filter(p=>p.regionId===r.id).reduce((n,p)=>n+p.totalSeats,0);
if (senate.constituencies.reduce((n,p)=>n+p.totalSeats,0) !== 209 ||
    provinces.reduce((n,p)=>n+p.totalSeats,0) !== 350) throw new Error('Distribución de escaños incoherente');
globalThis.LIVE_SNAPSHOT = old || chambers;
await import('../assets/live-adapter.js');
const [congreso,senado] = await Promise.all(['congreso','senado'].map(ch=>PulseLive.fetchSnapshot(ch,globalThis.LIVE_SNAPSHOT[ch])));
if (congreso.partial || senado.partial) throw new Error('Lectura parcial. Se conserva la copia anterior.');
if (!oldMuni || Date.parse(feed.actualizado) >= Date.parse(oldMuni.updatedAt)) {
  await save('data/live-municipal.js','LIVE_MUNICIPAL',{updatedAt:feed.actualizado,rows:muniRows});
}
await save('data/live-snapshot.js','LIVE_SNAPSHOT',{congreso,senado});
console.log('Copia actualizada. ' + Object.keys(feed.mun).length + ' municipios, ' + provinces.length + ' provincias, ' + regions.length + ' comunidades y ciudades autónomas.');
