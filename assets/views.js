'use strict';
function chamberCard(){
  const {a,date,fallback}=displayedArea(),ps=paintParties(a.parties),seats=a.seats??ps.reduce((s,p)=>s+(p.seats||0),0);
  const winners=ps.filter(p=>p.seats>0),shown=winners.slice(0,4),others=winners.slice(4).reduce((s,p)=>s+p.seats,0);
  if(others)shown.push({id:'Otros',seats:others,color:'#a4b2b8'});
  const legend=shown.map(p=>'<span class="legend-item"><i style="--color:'+p.color+'"></i>'+E(partyLabel(p))+' <b>'+number(p.seats)+'</b></span>').join('');
  const note=S.chamber==='congreso'&&S.area==='ES'?'Mayoría absoluta · '+number(Math.floor(seats/2)+1)+' escaños':S.chamber==='senado'?'Senadores de elección directa':E(a.name)+' · Escaños de la circunscripción o agregado';
  return '<section class="card hemicard"><div class="card-pad card-top"><div><h2>Distribución de escaños</h2><p class="card-sub">'+E(chamberName())+' · '+E(scopeName())+'</p></div><span class="chip">'+icon(fallback?'archive':'building')+(fallback?'Referencia '+yearPic(date):current()?'Publicado · provisional':yearPic(date))+'</span></div><div class="chart-body">'+hemicycle(ps,seats)+'</div><div class="hemi-floor"><div class="legend">'+legend+'</div><p class="hemi-detail">'+(fallback?'A la espera del reparto de 2026. ':'')+note+'</p></div></section>'
}
function historicPoints(a,date){
  if(date===LAST&&S.area==='ES'&&S.chamber==='congreso')return window.REFERENCE_2023?.points||[];
  return (a?.advances||[]).map(p=>({hour:p.hour??parseInt(p.time,10),pct:p.pct})).filter(p=>Number.isFinite(p.pct)&&Number.isFinite(p.hour))
}
function turnoutSeries(){
  const a=area();if(!current())return {points:historicPoints(a,S.date),prev:historicPoints(refArea(),S.refDate),projection:null};
  const points=orderedAdv(a.advances);
  if(a.counted>=99.99&&Number.isFinite(a.turnout))points.push({hour:20,pct:a.turnout});
  const prev=S.area==='ES'?[...(window.REFERENCE_2023?.points||[])]:orderedAdv(a.previousAdvances);
  return {points,prev,projection:estimate(a)}
}
function historicChart(){
  const list=(window.HISTORY_SERIES?.[S.chamber]||[]).filter(e=>Number.isFinite(e.areas[S.area]));
  if(!list.length)return '<div class="empty">Serie histórica no disponible en este ámbito.</div>';
  const x=i=>32+i*(440/(Math.max(1,list.length-1))),y=v=>148-1.35*(v-10);
  let svg='';for(const n of [40,60,80,100])svg+='<path d="M28 '+y(n)+'h448" stroke="#dce5e4" stroke-dasharray="3 4"/><text class="axis-label" x="24" y="'+(y(n)+3)+'" text-anchor="end">'+n+'</text>';
  svg+='<polyline points="'+list.map((e,i)=>x(i)+','+y(e.areas[S.area])).join(' ')+'" fill="none" stroke="#078667" stroke-width="2.5"/>';
  for(const [i,e] of list.entries()){const chosen=e.date===S.date;svg+='<circle cx="'+x(i)+'" cy="'+y(e.areas[S.area])+'" r="'+(chosen?5:3)+'" fill="'+(chosen?'#0a725a':'white')+'" stroke="#088769" stroke-width="2"><title>'+shortDate(e.date)+' · '+pct(e.areas[S.area])+'</title></circle>';if(i===0||i===list.length-1||i%4===0)svg+='<text class="axis-label" x="'+x(i)+'" y="166" text-anchor="middle">'+yearPic(e.date)+'</text>'}
  return '<svg class="line-chart" viewBox="0 0 500 177" role="img" aria-label="Participación final por convocatoria entre 1977 y 2023">'+svg+'</svg>'
}
function turnoverCard(){
  const {points,prev,projection}=turnoutSeries(),hist=!current()&&!points.length;
  const adv=lastOf(points);
  const legend=hist?'<span class="legend-item"><i class="line-key" style="--color:#0b8b6b"></i>Participación final</span>':'<span class="legend-item"><i class="line-key" style="--color:#078667"></i>'+yearPic(S.date)+'</span>'+(prev.length?'<span class="legend-item"><i class="line-key dashed" style="--color:#9ca9b7"></i>'+yearPic(current()?LAST:S.refDate)+'</span>':'')+(projection?'<span class="legend-item"><i class="line-key dashed" style="--color:#078667"></i>Estimación</span>':'');
  return '<section class="card turncard"><div class="card-pad card-top"><div><h2>'+(hist?'Participación histórica':'Evolución de la participación')+'</h2><p class="card-sub">'+(hist?'Porcentaje de votantes sobre el censo':'Porcentaje de votantes durante la jornada')+'</p></div><span class="chip neutral">'+(hist?'1977–2023':'Por horas')+'</span></div><div class="legend">'+legend+'</div><div class="plot-wrap">'+(hist?historicChart():lineChart(points,prev,projection,yearPic(S.date),yearPic(current()?LAST:S.refDate)))+'</div><div class="chart-foot"><span>'+(hist?'Fuente · Infoelectoral':adv?'Último corte · '+(adv.hour===20?'cierre':adv.hour+':00'):'A la espera de avances')+'</span><button class="tiny-link" data-action="turn-details">'+icon('activity')+' '+(S.tab==='participacion'?'Ver metodología':'Ver detalle')+'</button></div></section>'
}
function summaryPanel(){
  return '<div class="panel-grid">'+chamberCard()+turnoverCard()+'</div><div class="panel-grid equal">'+resultPreview()+mapCard(true)+'</div>'
}
function referenceBadge(fallback,date){return '<span class="chip '+(fallback?'neutral':'outline')+'">'+(fallback?icon('archive')+'Referencia ':'')+E(shortDate(date))+'</span>'}
function nameKey(p){return String(partyLabel(p)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
function delta(n){return !Number.isFinite(n)?'—':n>0?'+'+number(n):n<0?'−'+number(-n):'0'}
function tableMarkup(ps,{compact=false,comparison=null,tracking=false}={}){
  const senate=S.chamber==='senado',limit=compact?5:Infinity;
  const previous=new Map((comparison?.parties||[]).map(p=>[nameKey(p),p]));
  const filtered=ps.filter(p=>compact||!S.search||[p.name,partyLabel(p)].some(x=>String(x).toLocaleLowerCase('es').includes(S.search.toLocaleLowerCase('es'))));
  const sorted=filtered.sort((a,b)=>compact||S.sort==='seats'?(b.seats||0)-(a.seats||0)||(b.votes||0)-(a.votes||0):S.sort==='alpha'?String(partyLabel(a)).localeCompare(String(partyLabel(b)),'es'):(b.votes||0)-(a.votes||0));
  const rows=sorted.slice(0,limit).map(p=>{
    const prev=previous.get(nameKey(p)),d=prev&&Number.isFinite(p.seats)&&Number.isFinite(prev.seats)?p.seats-prev.seats:null;
    const attr=field=>tracking?trackValue(field,S.area,p.id):'';
    const label=partyLabel(p); const cell=(field,val,percent=false)=>Number.isFinite(val)?'<span data-animated-value="'+val+'" data-num-key="'+E(S.chamber+S.area+p.id+field)+'" data-percent="'+Number(percent)+'"'+attr(field)+'>'+(percent?pfmt:nfmt).format(val)+'</span>'+(percent?' %':''):'—';
    return '<tr><td><span class="party-label" title="'+E(p.name)+'"><i class="party-dot" style="--color:'+p.color+'"></i>'+E(label)+'</span></td><td>'+cell('votes',p.votes)+'</td><td>'+cell('pct',p.pct,true)+'</td>'+(compact?'':'<td><div class="bar-track" aria-hidden="true"><span data-live-bar="1"'+attr('pct')+' style="--color:'+p.color+';width:'+Math.max(0,Math.min(100,p.pct||0))+'%"></span></div></td>')+'<td><strong>'+cell('seats',p.seats)+'</strong></td>'+(comparison?'<td class="'+(d>0?'positive':d<0?'negative':'')+'">'+delta(d)+'</td>':'')+'</tr>'
  }).join('');
  return '<div class="table-scroll"><table class="result-table"><thead><tr><th scope="col">Candidatura</th><th scope="col">'+(senate?'Marcas':'Votos')+'</th><th scope="col">%</th>'+(compact?'':'<th scope="col"><span class="sr">Peso del voto</span></th>')+'<th scope="col">Escaños</th>'+(comparison?'<th scope="col">Δ escaños</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+(!filtered.length?'<p class="empty">No hay candidaturas para esta búsqueda.</p>':'')
}
function resultPreview(){
  const {a,date,fallback}=displayedArea();
  return '<section class="card card-pad"><div class="card-top"><div><h2>Voto por candidatura</h2><p class="card-sub">'+(fallback?'Último resultado disponible · '+yearPic(date):E(a.name)+' · '+E(chamberName()))+'</p></div><button class="tiny-link" data-goto="resultados">'+icon('bars')+' Ver todas</button></div>'+tableMarkup(paintParties(a.parties),{compact:true,tracking:!fallback})+'</section>'
}
function statItem(label,value,field=null){return '<div class="mini-stat"><small>'+E(label)+'</small><b data-live-pct="1"'+trackValue(field)+'>'+E(value)+'</b></div>'}
function detailList(rows){return '<ul class="summary-list">'+rows.map(([l,v,field,percent])=>'<li><span>'+E(l)+'</span><strong data-live-pct="'+Number(!!percent)+'"'+trackValue(field)+'>'+E(v)+'</strong></li>').join('')+'</ul>'}
function territoryOptions(){
  const areas={...S.ref?.areas,...S.doc?.areas},byName=(a,b)=>String(a[1].name).localeCompare(String(b[1].name),'es');
  const group=(prefix,title)=>'<optgroup label="'+title+'">'+Object.entries(areas).filter(([k])=>k.startsWith(prefix)).sort(byName).map(([k,a])=>option(k,a.name,S.area)).join('')+'</optgroup>';
  return option('ES','Total nacional',S.area)+group('CA','Comunidades y ciudades autónomas')+group('PR','Provincias y ciudades autónomas')
}
function scopeField(){return field('scope','Seleccionar territorio',territoryOptions(),'globe')}
function resultScopeBar(){return '<div class="toolrow"><div class="field-group"><label for="scope">Territorio</label>'+scopeField()+'</div><button class="soft-btn" data-action="csv">'+icon('download')+' Descargar CSV</button></div>'}
function resultsPanel(){
  const {a,date,fallback}=displayedArea();
  const compare=!fallback?refArea():null;
  const refSelect=(!current()&&S.index.some(e=>e.date<S.date))?'<div class="field-group"><label for="compare-date">Comparar con</label>'+field('compare-date','Elección de comparación',S.index.filter(e=>e.date<S.date).map(e=>option(e.date,shortDate(e.date),S.refDate)).join(''),'archive')+'</div>':'';
  const controls='<div class="table-tools"><label class="input-wrap">'+icon('search')+'<input id="party-search" type="search" placeholder="Buscar candidatura" aria-label="Buscar candidatura" value="'+E(S.search)+'"></label><div class="field-group">'+refSelect+field('order','Orden de candidaturas',[['seats','Por escaños'],['votes',S.chamber==='congreso'?'Por votos':'Por marcas'],['alpha','Alfabético']].map(([v,l])=>option(v,l,S.sort)).join(''),'bars')+'</div></div>';
  return resultScopeBar()+'<section class="card card-pad sect-gap"><div class="card-top"><div><h2>Resultados por candidatura</h2><p class="card-sub">'+(fallback?'El escrutinio de 2026 está pendiente. Se muestran los resultados del '+shortDate(date)+'.':E(scopeName())+' · '+E(chamberName())+(compare?' · Variación frente al '+shortDate(S.refDate):''))+'</p></div>'+referenceBadge(fallback,date)+'</div>'+controls+'<div id="result-table">'+tableMarkup(paintParties(a.parties),{comparison:compare,tracking:!fallback})+'</div></section><div class="panel-grid equal">'+chamberCard()+ballotCard()+'</div>'
}
function ballotCard(){
  const a=area();
  const ratio=(x,base)=>Number.isFinite(x)&&base>0?pct(x/base*100):'—';
  return '<section class="card card-pad"><div class="card-top"><div><h2>Detalle del recuento</h2><p class="card-sub">'+E(scopeName())+' · '+shortDate(S.date)+'</p></div><span class="chip outline">'+E(chamberName())+'</span></div>'+detailList([[current()&&a.counted==null?'Censo residente de las mesas':'Censo del recuento',number(a.census)],...(current()&&S.area==='ES'&&S.snapshot?.tables?[['Mesas constituidas',number(S.snapshot.tables.constituidas)+' / '+number(S.snapshot.tables.total)],['Censo convocado con voto exterior',number(S.snapshot.registeredTotal)]]:[]),['Votantes',number(a.voters),'voters'],['Votos válidos',number(a.valid),'valid'],['Votos en blanco',number(a.blank),'blank'],['Votos nulos',number(a.invalid),'invalid'],['Votos nulos sobre votantes',ratio(a.invalid,a.voters),'nullShare',true],['Abstención',Number.isFinite(a.turnout)?pct(100-a.turnout):'—','abstention',true]])+(a.note?'<p class="microcopy">'+E(a.note)+'</p>':'')+'</section>'
}
function mapStat(a){
  if(!a)return {v:null,label:'Sin dato',fill:'#cbd6db'};
  if(S.mapMode==='ganador'){
    const sorted=paintParties(a.parties).filter(p=>(S.chamber==='senado'?(p.seats||p.votes):p.votes)>0).sort((a,b)=>(S.chamber==='senado'?b.seats-a.seats:0)||(b.votes??0)-(a.votes??0));
    if(!sorted.length)return {v:null,label:'Recuento pendiente',fill:'#cbd6db'};
    const p=sorted[0];const tied=sorted.filter(t=>S.chamber==='senado'?t.seats===p.seats:t.votes===p.votes);
    return tied.length>1?{v:0,label:'Empate · '+tied.map(partyLabel).join(', '),fill:'#939aaa'}:{v:1,label:partyLabel(p),fill:p.color}
  }
  const v=latestTurn(a);
  if(!Number.isFinite(v))return {v:null,label:'Sin dato',fill:'#cbd6db'};
  const t=Math.max(0,Math.min(1,(v-30)/55));const color=[213,240,231].map((n,i)=>Math.round(n+([0,109,86][i]-n)*t));
  return {v,label:pct(v),fill:'rgb('+color.join(',')+')'}
}
function mapCard(compact=false){
  const map=window.ELECTION_MAP;if(!map)return '<section class="card card-pad"><h2>Mapa territorial</h2><p class="empty">Cartografía no disponible.</p></section>';
  const svg=map.insets.map(r=>'<rect x="'+r.x+'" y="'+r.y+'" width="'+r.width+'" height="'+r.height+'" rx="6" fill="#f8fbf8" stroke="#c6d6d0" stroke-dasharray="4 3"/><text class="inset-text" x="'+(r.x+6)+'" y="'+(r.y+r.height-4)+'">'+E(r.label)+'</text>').join('')+
  map.provinces.map(p=>{const k='PR'+p.id,a=S.doc.areas[k],v=mapStat(a);
    const track=S.mapMode==='participacion'&&a?.counted>0?trackValue('turnout',k)+' data-map-estimate="'+E(p.name)+'"':'';
    return '<path class="map-shape '+(S.area===k?'active':'')+'" fill-rule="evenodd" data-province="'+k+'" data-map-tip="'+E(p.name+' · '+v.label)+'"'+track+' tabindex="0" role="button" aria-label="'+E(p.name+' · '+v.label)+'" d="'+p.d+'" fill="'+v.fill+'"><title>'+E(p.name+' · '+v.label)+'</title></path>'}).join('');
  const modeName=S.mapMode==='ganador'?(S.chamber==='senado'?'Primera fuerza por escaños':'Candidatura más votada'):'Participación por provincia';
  return '<section class="card card-pad"><div class="card-top"><div><h2>Mapa electoral</h2><p class="card-sub">'+modeName+' · '+yearPic(S.date)+'</p></div>'+(compact?'<button class="tiny-link" data-goto="territorio">'+icon('map')+' Explorar</button>':field('map-mode','Indicador del mapa',option('participacion','Participación',S.mapMode)+option('ganador','Primera fuerza',S.mapMode),'layers'))+'</div><div class="map-wrap"><svg class="map-svg" viewBox="'+map.viewBox+'" role="group" aria-label="Mapa interactivo de España por provincias">'+svg+'</svg></div><div class="map-key">'+(S.mapMode==='participacion'?'<span>≤30 %</span><i class="scale"></i><span>≥85 %</span>':'<span>Color de la primera fuerza · Gris para empate o pendiente</span>')+'</div><div class="map-info" id="map-tip">'+icon('pin')+' Selecciona una provincia para consultar su ficha.</div><div class="map-credit"><a href="'+safeUrl(map.attributionUrl)+'" target="_blank" rel="noopener">'+E(map.attribution)+'</a></div></section>'
}
function senateDistricts(){
  if(!current()||S.chamber!=='senado'||!S.area.startsWith('PR'))return '';
  const districts=(S.snapshot?.constituencies||[]).filter(d=>'PR'+d.provinceId===S.area);
  return districts.map(d=>'<section class="card card-pad sect-gap"><h3>'+E(d.name)+' · '+number(d.totalSeats)+' senadores</h3><p class="card-sub">Circunscripción del Senado</p>'+(d.candidates?.length?'<div class="table-scroll"><table class="result-table"><thead><tr><th>Candidato</th><th>Lista</th><th>Marcas</th><th>Elegido</th></tr></thead><tbody>'+d.candidates.map(c=>'<tr><td>'+E(c.name)+'</td><td>'+E(c.label)+'</td><td>'+number(c.votes)+'</td><td>'+(c.elected?'Sí':'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="microcopy">A la espera de la publicación de resultados nominales.</p>')+'</section>').join('')
}
function territoryPanel(){
  const a=area(),adv=lastOf(orderedAdv(a.advances));
  const prov=S.area.startsWith('PR'),cs=S.area.startsWith('CA');
  const items=Object.entries(S.doc.areas).filter(([key])=>cs?key.startsWith('PR')&&window.ELECTION_MAP?.provinces.some(p=>'PR'+p.id===key&&'CA'+p.ccaa===S.area):key.startsWith('CA')).sort((u,v)=>u[1].name.localeCompare(v[1].name,'es'));
  const sublist=items.map(([id,x])=>'<tr><td><button data-area="'+E(id)+'" class="tiny-link">'+E(x.name)+'</button></td><td>'+trackedText(latestTurn(x),x.counted>0?'turnout':null,{id,percent:true})+'</td><td>'+number(x.seats)+'</td></tr>').join('');
  let muni='';
  if(current()&&prov&&S.chamber==='congreso'){
    if(!S.municipal)muni='<button class="soft-btn" data-action="municipal">'+icon('pin')+' Consultar municipios</button>';
    else if(S.municipal.loading)muni='<p class="microcopy">Leyendo municipios…</p>';
    else if(S.municipal.error)muni='<button class="soft-btn" data-action="municipal">Reintentar consulta municipal</button>';
    else {const towns=S.municipal.municipalities||[],t=towns.find(x=>x.id===S.municipalId);muni=field('town','Seleccionar municipio',option('','Elegir municipio',S.municipalId)+towns.map(x=>option(String(x.id),x.name,S.municipalId)).join(''),'pin')+(t?'<div class="mini-stats">'+statItem('Último avance',pct(lastOf(orderedAdv(t.advances))?.pct))+statItem('Censo',number(t.census))+statItem('Escrutado',pct(t.counted))+'</div>'+(hasResults(t)?tableMarkup(paintParties(t.parties),{compact:true}):''):'')}
  }
  const detail='<section class="card card-pad"><div class="card-top"><div><h2>'+E(a.name)+'</h2><p class="card-sub">'+(prov?'Ficha provincial':cs?'Ficha autonómica':'Total nacional')+' · '+E(chamberName())+'</p></div><span class="chip outline">'+yearPic(S.date)+'</span></div><div class="mini-stats">'+statItem('Participación',pct(latestTurn(a)),a.counted>0?'turnout':null)+statItem('Escaños',number(a.seats))+'</div>'+detailList([['Censo',number(a.census)],['Papeletas escrutadas',number(a.voters),'voters'],['Escrutinio',current()?pct(a.counted):'100 %','counted',true],['Última referencia',current()&&adv?adv.hour+':00':shortDate(S.date)]])+'<div class="toolrow" style="margin:14px 0">'+(S.area!=='ES'?'<button class="soft-btn" data-area="ES">'+icon('globe')+' Total nacional</button>':'')+'<button class="soft-btn" data-goto="resultados">'+icon('bars')+' Ver candidaturas</button></div>'+muni+'</section>';
  return '<div class="toolrow"><div class="field-group"><label for="scope">Territorio</label>'+scopeField()+'</div></div><div class="panel-grid">'+mapCard()+detail+'</div>'+senateDistricts()+(!prov?'<section class="card card-pad"><h2>'+(cs?'Provincias':'Comunidades y ciudades autónomas')+'</h2><div class="table-scroll"><table class="result-table"><thead><tr><th>Territorio</th><th>Participación</th><th>Escaños</th></tr></thead><tbody>'+sublist+'</tbody></table></div></section>':'')
}
function participationPanel(){
  const a=area(),{points,prev,projection}=turnoutSeries();
  const rows=points.map(p=>{const r=prev.find(q=>q.hour===p.hour),d=r?p.pct-r.pct:null;return '<tr><td>'+(p.hour===20?'Cierre':p.hour+':00')+'</td><td>'+pct(p.pct)+'</td><td>'+pct(r?.pct)+'</td><td class="'+(d>=0?'positive':'negative')+'">'+(d==null?'—':(d>0?'+':'')+pfmt.format(d)+' pp')+'</td></tr>'}).join('');
  const entries=current()&&S.snapshot?.tables?S.snapshot.tables:null;
  return '<div class="toolrow"><div class="field-group"><label for="scope">Territorio</label>'+scopeField()+'</div></div><div class="panel-grid">'+turnoverCard()+'<section class="card card-pad"><h2>'+(current()?'Estimación de participación':'Balance de participación')+'</h2><p class="card-sub">'+E(scopeName())+' · '+shortDate(S.date)+'</p><div class="mini-stats">'+statItem(current()?'Participación estimada':'Participación definitiva',pct(current()?(a.counted>0&&liveValueMode==='estimated'?a.turnout:projection?.pct):a.turnout),a.counted>0&&liveValueMode==='estimated'?'turnout':null)+statItem(current()?'Último dato publicado':'Abstención',pct(current()?latestTurn(a):Number.isFinite(a.turnout)?100-a.turnout:null))+'</div><p class="secondary">'+(current()?(projection?'El ritmo entre los últimos cortes se prolonga desde las '+projection.cut+':00 hasta la hora de consulta, con un límite a las 20:00. El voto por correo se incorpora al cierre.':a.counted>0?'El escrutinio ya ofrece datos de participación.':'El modelo necesita al menos un avance y una hora de consulta dentro de la jornada del 29N.'):'El censo y las papeletas corresponden a la cámara seleccionada. El archivo incorpora los resultados del escrutinio general.')+'</p><button class="tiny-link" data-action="sources" style="margin-top:12px">'+icon('book')+' Consultar metodología</button></section></div><div class="panel-grid equal"><section class="card card-pad"><h2>Avances de la jornada</h2><p class="card-sub">Comparación en puntos porcentuales a la misma hora</p>'+(rows?'<div class="table-scroll"><table class="result-table"><thead><tr><th>Corte</th><th>'+yearPic(S.date)+'</th><th>'+yearPic(current()?LAST:S.refDate)+'</th><th>Diferencia</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty">El archivo consultado no contiene cortes horarios para este ámbito.</div>')+(a.advanceMethod==='weighted'?'<p class="microcopy">Avance autonómico ponderado por el censo de sus provincias.</p>':'')+'</section>'+ballotCard()+'</div>'
}
function pactPanel(){
  const {a,date,fallback}=displayedArea();
  const estimated=current()&&!fallback&&liveValueMode==='estimated';
  const ps=paintParties(a.parties).filter(p=>p.seats>0||(estimated&&S.chamber==='congreso'&&p.votes>0));
  const sel=ps.filter(p=>S.pacts.has(String(p.id))),num=sel.reduce((s,p)=>s+(p.seats||0),0),total=a.seats||0,majority=Math.floor(total/2)+1;
  const controls=ps.map(p=>'<label class="check-label"><input type="checkbox" data-pact="'+E(p.id)+'"'+(S.pacts.has(String(p.id))?' checked':'')+'><i class="party-dot" style="--color:'+p.color+'"></i>'+E(partyLabel(p))+'<strong'+(estimated?trackValue('seats',S.area,p.id):'')+'>'+number(p.seats)+'</strong></label>').join('');
  const forecast=estimated?'<div class="pact-estimate"><h3>Suma estimada</h3><strong id="pact-forecast">—</strong><p id="pact-forecast-gap" class="secondary"></p><p id="seat-forecast-coverage" class="microcopy"></p></div>':'';
  const national=S.area==='ES'&&S.chamber==='congreso',caption=national?'Mayoría absoluta':'Más de la mitad de los escaños elegidos';
  return '<div class="toolrow"><div class="field-group"><label for="scope">Territorio</label>'+scopeField()+'</div></div><div class="panel-grid"><section class="card card-pad"><div class="card-top"><div><h2>Simulador de pactos</h2><p class="card-sub">Elige candidaturas para sumar sus escaños.</p></div>'+referenceBadge(fallback,date)+'</div>'+(fallback?'<p class="microcopy" style="margin-top:12px">Simulación con el reparto de '+yearPic(date)+' hasta que se publique el de 2026.</p>':'')+'<div class="pact-list">'+controls+'</div><button class="soft-btn" data-action="reset-pact" '+(!sel.length?'disabled':'')+'>Limpiar selección</button></section><section class="card card-pad"><div class="card-top"><div><h2>Suma de escaños publicados</h2><p class="card-sub">'+E(scopeName())+' · '+E(chamberName())+'</p></div><span class="chip neutral">Simulación</span></div><div style="margin-top:25px"><span class="pact-total" id="pact-number">'+num+'</span><span class="secondary"> / '+number(total)+' escaños</span></div><div class="pact-meter"><div class="segments">'+sel.map(p=>'<i style="width:'+p.seats/total*100+'%;background:'+p.color+'"></i>').join('')+'</div><span class="threshold" style="left:'+(total?majority/total*100:0)+'%"></span></div><p><strong>'+caption+' · '+number(majority)+'</strong></p><p class="secondary">'+(num>=majority?'La selección supera la mitad de los escaños.':'Faltan '+number(majority-num)+' escaños para alcanzar el umbral.')+'</p><p class="microcopy" style="margin-top:16px">'+(sel.length?sel.map(p=>E(partyLabel(p))).join(' + '):'Ninguna candidatura seleccionada.')+'</p>'+forecast+'</section></div>'
}

