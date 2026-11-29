/* Datos públicos del 29N. Script clásico para admitir también la apertura desde el disco. */
(() => {
  'use strict';
  const rtve = 'https://resultados-elecciones.rtve.es/datos/';
  const relay = 'https://generales-directo.nachotronic.workers.dev/';
  const mirror = 'https://raw.githubusercontent.com/nachotronic/abstencio-catalunya/directo-espejo/resultados.json';
  const publication = Date.parse('2026-11-29T21:00:00+01:00');
  const memo = new Map();
  const localData = new URL('../data/', typeof document === 'undefined'
    ? 'file:///assets/live-adapter.js' : document.currentScript.src);
  const copy = value => JSON.parse(JSON.stringify(value));
  const pad = n => String(n).padStart(2, '0');
  const round = n => Math.round(n * 100) / 100;
  const numeric = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const percentage = n => numeric(n) && n <= 100;
  const stamp = x => Number.isFinite(Date.parse(x)) ? Date.parse(x) : 0;
  const byId = rows => new Map(rows.map(row => [row.id, row]));
  const sum = (rows, key) => rows.reduce((n, row) => n + (row[key] || 0), 0);
  const hours = [14, 18];

  async function request(url) {
    const cached = memo.get(url);
    if (cached && Date.now() - cached.at < 20000) return cached.promise;
    const task = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const response = await fetch(url, { signal: ctrl.signal, cache: 'no-cache', credentials: 'omit' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return { json: await response.json(), date: response.headers.get('last-modified') };
      } finally { clearTimeout(timer); }
    })();
    memo.set(url, { at: Date.now(), promise: task });
    task.catch(() => { if (memo.get(url)?.promise === task) memo.delete(url); });
    return task;
  }
  function rtveUrl(chamber, type, slugs = []) {
    const path = [...slugs, ['2026', type, ...slugs].join('-') + '.json'];
    return rtve + chamber + '/2026/11/' + type + '/' + path.join('/');
  }
  async function getAdvances() {
    for (const url of [relay + 'resultados.json', mirror]) {
      const record = await request(url).catch(() => null);
      const data = record?.json;
      const advances = data?.avances?.es;
      if (data?.eleccion === '2026_11' && stamp(data.actualizado) >= Date.parse('2026-11-29T00:00:00+01:00') &&
          ((Array.isArray(advances) && advances.some(percentage)) || data.ambitos?.TO || data.senado?.TO)) return data;
    }
    throw new Error('Ningún envío válido del 29N');
  }
  function setAdvances(scope, values) {
    if (!Array.isArray(values)) return;
    const points = new Map(scope.advances.map(a => [a.hour, a.pct]));
    values.forEach((n, i) => { if (i < hours.length && percentage(n)) points.set(hours[i], n); });
    scope.advances = hours.filter(hour => points.has(hour)).map(hour => ({ hour, pct: points.get(hour) }));
  }
  function aggregateAdvances(region, provinces) {
    const values = hours.map(hour => {
      const records = provinces.map(p => [p.census, p.advances.find(a => a.hour === hour)?.pct]);
      if (!records.length || records.some(([c, p]) => !c || !percentage(p))) return null;
      return round(records.reduce((s, [c, p]) => s + c * p, 0) / records.reduce((s, [c]) => s + c, 0));
    });
    setAdvances(region, values);
    region.advanceMethod = provinces.length > 1 ? 'weighted' : 'reported';
  }
  function canReplace(scope, counted, updatedAt) {
    const day = stamp(updatedAt);
    return Date.now() >= publication && day >= publication && day >= stamp(scope.resultUpdatedAt) &&
      percentage(counted) && counted > 0 && (scope.counted == null || counted >= scope.counted);
  }
  function setCount(scope, counted, updatedAt, source) {
    if (scope.counted !== counted) scope.countedCensus = null;
    scope.counted = counted;
    scope.status = counted === 100 ? 'provisional' : 'counting';
    scope.resultUpdatedAt = new Date(stamp(updatedAt)).toISOString();
    scope.resultSource = source;
  }
  function partyOf(raw, chamber) {
    return {
      id: String(raw.id_partido_n || raw.siglas), label: String(raw.siglas_n || raw.siglas),
      name: String(raw.nombre || raw.siglas), seats: numeric(raw.escanos) ? raw.escanos : null,
      votes: chamber === 'congreso' && numeric(raw.votos) ? raw.votos : null,
      pct: chamber === 'congreso' && percentage(raw.porcentaje) ? raw.porcentaje : null
    };
  }
  function fromRtve(scope, raw, updatedAt, chamber, candidates = false) {
    if (!raw || !canReplace(scope, raw.escrutado, updatedAt) || !Array.isArray(raw.partidos)) return;
    const requiresVotes = chamber === 'congreso' || candidates;
    if (raw.partidos.some(p => !p?.siglas || (requiresVotes && !numeric(p.votos)) ||
        (p.escanos != null && !numeric(p.escanos)))) return;
    if (raw.partidos.length === 0 && scope.parties.length) return;
    let parties;
    if (candidates) {
      const groups = new Map();
      scope.candidates = raw.partidos.map(p => ({name:p.nombre, label:p.siglas_n || p.siglas,
        votes:p.votos, pct:percentage(p.porcentaje) ? p.porcentaje : null, elected:p.escanos > 0}));
      for (const p of raw.partidos) {
        const row = partyOf(p, 'senado');
        if (!groups.has(row.id)) groups.set(row.id, { ...row, name:p.siglas, seats:0 });
        groups.get(row.id).seats += row.seats || 0;
      }
      parties = [...groups.values()];
    } else parties = raw.partidos.map(p => partyOf(p, chamber));
    if (scope.totalSeats && sum(parties, 'seats') > scope.totalSeats) return;
    setCount(scope, raw.escrutado, updatedAt, 'RTVE');
    if (percentage(raw.participacion) && raw.participacion > 0) scope.turnout = raw.participacion;
    scope.parties = parties;
  }
  function participation(scope, data, updatedAt) {
    if (!data || data.anyo !== 2026 || !canReplace(scope, data.escrutado_porcentaje, updatedAt) ||
        !percentage(data.participacion_porcentaje) || !numeric(data.participacion_absoluto)) return;
    scope.turnout = data.participacion_porcentaje;
    scope.voters = data.participacion_absoluto;
    scope.blankVotes = numeric(data.en_blanco_absoluto) ? data.en_blanco_absoluto : null;
    scope.nullVotes = numeric(data.nulos_absoluto) ? data.nulos_absoluto : null;
  }
  function summarize(scope, members, chamber) {
    const active = members.filter(s => s.status !== 'turnout');
    if (!active.length || !members.every(s => s.census > 0)) return;
    const counted = round(members.reduce((v, s) => v + (s.counted || 0) * s.census, 0) / sum(members, 'census'));
    const newest = Math.max(...active.map(s => stamp(s.resultUpdatedAt)));
    const time = new Date(newest).toISOString();
    if (!canReplace(scope, counted, time)) return;
    const groups = new Map();
    for (const member of active) for (const p of member.parties) {
      if (!groups.has(p.id)) groups.set(p.id, {...p, votes:chamber === 'congreso' ? 0 : null, seats:0, pct:null});
      const row = groups.get(p.id);
      if (chamber === 'congreso') row.votes += p.votes || 0;
      row.seats += p.seats || 0;
    }
    setCount(scope, counted, time, 'RTVE · agregado territorial');
    scope.countMethod = 'weighted';
    scope.parties = [...groups.values()];
    if (members.every(s => numeric(s.voters) && numeric(s.nullVotes))) {
      scope.voters = sum(members, 'voters');
      scope.nullVotes = sum(members, 'nullVotes');
      if (members.every(s => numeric(s.blankVotes))) scope.blankVotes = sum(members, 'blankVotes');
      const valid = scope.voters - scope.nullVotes;
      if (chamber === 'congreso' && valid) for (const row of scope.parties) row.pct = round(100 * row.votes / valid);
    }
  }
  function fromRelay(scope, raw, updatedAt, chamber) {
    if (!raw || !canReplace(scope, raw.esc, updatedAt) || !Array.isArray(raw.c) ||
        !raw.c.every(p => Array.isArray(p) && typeof p[0] === 'string' && numeric(p[1]) &&
          (chamber === 'senado' || numeric(p[2])))) return;
    const senate = chamber === 'senado';
    if (!senate && (!numeric(raw.vo) || !numeric(raw.nu) || !numeric(raw.bl))) return;
    const valid = senate ? null : raw.vo - raw.nu;
    if (!senate && raw.c.reduce((n,p) => n + p[1], raw.bl) !== valid) return;
    const parties = raw.c.map(p => {
      const prior = scope.parties.find(r => r.label.toLowerCase() === p[0].toLowerCase() ||
        r.name.toLowerCase() === p[0].toLowerCase());
      return {id:prior?.id || p[0], name:prior?.name || p[0], label:prior?.label || p[0],
        votes:senate ? null : p[1], seats:senate ? p[1] : p[2], pct:valid ? round(100 * p[1] / valid) : null};
    });
    if (sum(parties, 'seats') > scope.totalSeats) return;
    setCount(scope, raw.esc, updatedAt, 'Mapa Electoral');
    scope.parties = parties;
    scope.countMethod = 'reported';
    if (!senate) {
      scope.voters = raw.vo;
      scope.blankVotes = raw.bl;
      scope.nullVotes = raw.nu;
      if (raw.ct > 0) scope.census = raw.ct;
      scope.countedCensus = numeric(raw.ce) && raw.ce > 0 && raw.ce <= scope.census ? raw.ce : null;
      scope.turnout = raw.ce > 0 ? round(raw.vo / raw.ce * 100) : null;
    }
  }
  function maxTime(...values) {
    const timestamp = Math.max(0, ...values.map(stamp));
    return timestamp ? new Date(timestamp).toISOString() : null;
  }
  async function fetchSnapshot(chamber, prior) {
    if (!['congreso','senado'].includes(chamber)) throw new TypeError('Cámara desconocida');
    const snapshot = copy(prior || globalThis.LIVE_SNAPSHOT[chamber]);
    if (snapshot.chamber !== chamber) throw new TypeError('La copia pertenece a otra cámara');
    const [results, counts, territories, relayData] = await Promise.all([
      ...['resultados','participacion','mapa'].map(t => request(rtveUrl(chamber,t)).catch(() => null)),
      getAdvances().catch(() => null)
    ]);
    const raw = results?.json?.resultados;
    const validResults = raw?.anyo === 2026 && percentage(raw.escrutado) && Array.isArray(raw.partidos);
    const validParticipation = counts?.json?.anyo === 2026 && percentage(counts.json.escrutado_porcentaje);
    const zones = territories?.json?.mapa?.zonas;
    const validZones = Array.isArray(zones) && zones.length > 45;
    if (!validResults && !relayData && !validZones) throw new Error('Ninguna fuente ha entregado datos válidos');
    const provinces = byId(snapshot.provinces);
    const districts = byId(snapshot.constituencies || []);
    const mapTime = territories?.json?.mapa?.lastModifiedTime || territories?.json?.lastModifiedTime || territories?.date;
    if (validZones) for (const rawZone of zones) {
      const zone = chamber === 'senado' ? districts.get(String(rawZone.id_provincia)) : provinces.get(pad(rawZone.id_provincia));
      if (zone) fromRtve(zone, rawZone, mapTime, chamber, chamber === 'senado');
    }
    const currentRelay = relayData && stamp(relayData.actualizado) >= stamp(snapshot.sourceTimes.advances);
    if (currentRelay) {
      const before = JSON.stringify(snapshot.national.advances);
      setAdvances(snapshot.national, relayData.avances?.es);
      for (const p of snapshot.provinces) setAdvances(p, relayData.avances?.pr?.[p.id]);
      if (relayData.avances?.mesas) snapshot.tables = relayData.avances.mesas;
      if (relayData.avances?.es?.some(percentage) &&
          (relayData.retenido || !snapshot.sourceTimes.advances || before !== JSON.stringify(snapshot.national.advances))) {
        snapshot.sourceTimes.advances = relayData.actualizado;
      }
    }
    if (chamber === 'senado') for (const p of snapshot.provinces) {
      const parts = snapshot.constituencies.filter(d => d.provinceId === p.id);
      if (parts.length === 1 && parts[0].counted != null) {
        const { id, name, regionId, advances, previousAdvances, census } = p;
        Object.assign(p, parts[0], { id, name, regionId, advances, previousAdvances, census });
      } else if (parts.some(d => d.counted != null)) {
        // Para islas, la composición sí es aditiva. Sin censo por isla no se promedia el escrutinio.
        const parties = new Map();
        for (const d of parts) for (const party of d.parties) {
          if (!parties.has(party.id)) parties.set(party.id, { ...party, seats:0 });
          parties.get(party.id).seats += party.seats;
        }
        p.parties = [...parties.values()];
        p.counted = parts.every(d => d.counted === 100) ? 100 : null;
        p.status = p.counted === 100 ? 'provisional' : 'counting';
        p.resultUpdatedAt = maxTime(...parts.map(d => d.resultUpdatedAt));
        p.resultSource = 'RTVE';
      }
    }
    const relayResults = relayData && !relayData.retenido ? (chamber === 'congreso' ? relayData.ambitos : relayData.senado) : null;
    if (relayResults && chamber === 'congreso') {
      for (const p of snapshot.provinces) fromRelay(p, relayResults.PR?.[p.id], relayData.actualizado, chamber);
    }
    for (const region of snapshot.regions) {
      const members = snapshot.provinces.filter(p => p.regionId === region.id);
      aggregateAdvances(region, members);
      if (members.every(p => p.status === 'turnout' || p.counted != null)) summarize(region, members, chamber);
      if (relayResults) fromRelay(region, relayResults.CM?.[region.sourceId], relayData.actualizado, chamber);
    }
    if (validResults) fromRtve(snapshot.national, raw, raw.lastModifiedTime || results.date, chamber);
    if (validParticipation) participation(snapshot.national, counts.json, counts.json.lastModifiedTime || counts.date);
    if (relayResults) fromRelay(snapshot.national, relayResults.TO, relayData.actualizado, chamber);
    snapshot.sourceTimes.results = maxTime(snapshot.sourceTimes.results, snapshot.national.resultUpdatedAt,
      ...snapshot.provinces.map(p => p.resultUpdatedAt));
    snapshot.updatedAt = maxTime(snapshot.sourceTimes.advances, snapshot.sourceTimes.results);
    snapshot.checkedAt = new Date().toISOString();
    snapshot.partial = !(validResults && validZones && validParticipation && relayData);
    return snapshot;
  }
  let municipalitiesLoaded;
  const municipalCache = new Map();
  function loadLocalMunicipalities() {
    if (globalThis.LIVE_MUNICIPAL) return Promise.resolve(globalThis.LIVE_MUNICIPAL);
    if (!municipalitiesLoaded) municipalitiesLoaded = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = new URL('live-municipal.js',localData).href;
      tag.onload = () => resolve(globalThis.LIVE_MUNICIPAL);
      tag.onerror = () => { municipalitiesLoaded = null; reject(new Error('Copia municipal no disponible')); };
      document.head.append(tag);
    });
    return municipalitiesLoaded;
  }
  async function fetchMunicipalities(provinceId) {
    const id = pad(provinceId);
    const province = globalThis.LIVE_SNAPSHOT.congreso.provinces.find(p => p.id === id);
    if (!province) throw new RangeError('Provincia desconocida');
    const [base, map, advances] = await Promise.all([loadLocalMunicipalities(),
      request(rtveUrl('congreso','mapa', province.slugs)).catch(() => null), getAdvances().catch(() => null)]);
    const rows = new Map();
    const previous = municipalCache.get(id);
    for (const [code, name, census, a, b, a23, b23] of base.rows[id] || []) {
      const row = previous?.get(code) ? copy(previous.get(code)) : {id:code, name, regionId:province.regionId, provinceId:id, totalSeats:null, counted:null,
        turnout:null, census, voters:null, blankVotes:null, nullVotes:null, parties:[], advances:[], previousAdvances:[], status:'turnout'};
      if (!row.advances.length) setAdvances(row,[a,b]);
      row.previousAdvances = hours.map((hour,i) => ({hour,pct:[a23,b23][i]})).filter(x => percentage(x.pct));
      if (stamp(advances?.actualizado) >= stamp(base.updatedAt)) setAdvances(row, advances?.avmun?.[code]);
      rows.set(code,row);
    }
    const zones = map?.json?.mapa?.zonas;
    const time = map?.json?.lastModifiedTime || map?.date;
    if (Array.isArray(zones)) for (const z of zones) {
      const row = rows.get(id + String(z.id_municipio).padStart(3,'0'));
      if (row) fromRtve(row, z, time, 'congreso');
    }
    if (advances && !advances.retenido && Array.isArray(advances.siglas)) {
      // El agregado municipal de Interior trae censo total, censo de las mesas
      // escrutadas, votantes, blancos, nulos y votos por candidatura en ese orden.
      for (const row of rows.values()) {
        const data = advances.mun?.[row.id];
        if (!Array.isArray(data) || !data[0] || !data[1] || data[1] > data[0] || !data.slice(0,5).every(numeric)) continue;
        const counted = round(100 * data[1] / data[0]);
        const valid = data[2] - data[4];
        if (!canReplace(row,counted,advances.actualizado) || valid < 0) continue;
        const parties = advances.siglas.map((label,i) => {
          const votes = data[5+i] ?? 0;
          return {id:label,label,name:label,votes,seats:null,pct:valid ? round(100 * votes / valid) : null};
        }).filter(p => p.votes > 0);
        if (sum(parties,'votes') + data[3] !== valid) continue;
        setCount(row,counted,advances.actualizado,'Mapa Electoral');
        Object.assign(row,{census:data[0],voters:data[2],blankVotes:data[3],nullVotes:data[4],parties,
          turnout:round(100 * data[2] / data[1])});
      }
    }
    municipalCache.set(id,rows);
    return {updatedAt:maxTime(base.updatedAt, advances?.actualizado, ...[...rows.values()].map(m => m.resultUpdatedAt)),
      municipalities:[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name,'es')), partial:!map || !advances};
  }
  globalThis.PulseLive = {fetchSnapshot, fetchMunicipalities};
})();
