'use strict';

const scrutinyState={party:'',territory:'',group:'PR',order:'votes'};
const logoFiles={
  PP:'pp.svg',PSOE:'psoe.svg',VOX:'vox.svg',SUMAR:'sumar.svg',
  FRENTEAMPLIO:'frente.svg',FA:'frente.svg',PODEMOS:'podemos.svg',
  ERC:'erc.svg',JUNTS:'junts.svg',JXCAT:'junts.svg',EHBILDU:'bildu.svg',
  EAJPNV:'pnv.svg',PNV:'pnv.svg',BNG:'bng.svg',CCA:'cc.svg',CC:'cc.svg',
  COALICIONCANARIA:'cc.svg',UPN:'upn.png',COMPROMIS:'compromis.svg',SALF:'salf.png',
  PACMA:'pacma.png',ADELANTEANDALUCIA:'adelante.svg',IU:'iu.svg',IZQUIERDAUNIDA:'iu.svg'
};

function searchKey(value){
  return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
}
function scrutinyLogo(party){
  const label=String(partyLabel(party));
  const name=searchKey(party.name).replace(/[^a-z0-9]/g,'').toUpperCase();
  const file=logoFiles[nameKey(party)]||logoFiles[name];
  const fallback='<span>'+E(label.replace(/[.\s-]/g,'').slice(0,4).toUpperCase())+'</span>';
  return '<span class="scrutiny-logo" aria-hidden="true" style="--color:'+party.color+'">'+fallback+
    (file?'<img src="assets/logos/'+file+'" alt="" width="31" height="29" loading="lazy">':'')+'</span>';
}
function countPercent(a){
  return current()?a?.counted:Number.isFinite(a?.voters)?100:null;
}
function publishedSeats(a){
  if(!a||(!hasResults(a)&&current()))return null;
  return a.parties.reduce((total,p)=>total+(p.seats||0),0);
}
function scrutinyNumber(key,value,percentage=false,field=null,id=S.area,party=null){
  if(!Number.isFinite(value))return '—';
  return '<span data-animated-value="'+value+'" data-num-key="'+E('scrutiny:'+S.date+':'+S.chamber+':'+key)+'" data-percent="'+Number(percentage)+'"'+trackValue(field,id,party)+'>'+
    (percentage?pfmt:nfmt).format(value)+'</span>'+(percentage?' %':'');
}
function scrutinyMetric(title,value,detail,ico){
  return '<section class="count-metric"><span class="count-metric-icon">'+icon(ico)+'</span><div><h3>'+title+'</h3><strong>'+value+'</strong><p>'+detail+'</p></div></section>';
}
function scrutinySummary(a){
  const count=countPercent(a),seatCount=publishedSeats(a),finished=count===100;
  const votes=scrutinyNumber(S.area+':ballots',a.voters,false,'voters');
  const announced=current()?a.resultUpdatedAt:null;
  const bar='<div class="count-progress" aria-hidden="true"><i data-live-bar="1"'+trackValue('counted')+' style="width:'+Math.min(100,Math.max(0,count??0))+'%"></i></div>';
  const source=announced?'Último envío · '+fullStamp(announced):current()?'Esperando publicación de este ámbito':'Archivo de Infoelectoral';
  const ballotsBase=finished&&Number.isFinite(a.voters)?'Total de papeletas de la convocatoria':current()?'Papeletas registradas hasta este corte':'Papeletas de la convocatoria';
  const countedCensus=Number.isFinite(a.countedCensus)&&a.census>=a.countedCensus?
    '<p class="count-census">'+trackedText(a.countedCensus,'countedCensus')+' de '+number(a.census)+' electores censados en las mesas escrutadas</p>':'';
  return '<div class="count-overview"><section class="count-hero"><div class="count-hero-top"><span>'+icon('ballot')+' Avance del recuento</span><span class="count-chip">'+(current()?(count==null?'Pendiente':liveValueMode==='estimated'&&projectionPair(S.area)?'Estimación':'Provisional'):'Archivo')+'</span></div><div class="count-main">'+scrutinyNumber(S.area+':counted',count,true,'counted')+'</div>'+bar+countedCensus+'<p>'+E(source)+'</p></section>'+
    '<div class="count-metrics">'+scrutinyMetric('Papeletas escrutadas',votes,ballotsBase,'ballot')+
    scrutinyMetric('Escaños publicados',scrutinyNumber(S.area+':seats',seatCount)+' <small>/ '+number(a.seats)+'</small>',S.chamber==='senado'?'Senadores de elección directa':'Diputados del Congreso','building')+
    scrutinyMetric('Votos válidos',scrutinyNumber(S.area+':valid',a.valid,false,'valid'),'Incluye los votos en blanco','check')+
    scrutinyMetric('Votos en blanco y nulos',scrutinyNumber(S.area+':blank',a.blank,false,'blank')+' <small>/</small> '+scrutinyNumber(S.area+':invalid',a.invalid,false,'invalid'),'Blancos / nulos','pie')+'</div></div>';
}
function scrutinyTable(a){
  const all=paintParties(a.parties),term=searchKey(scrutinyState.party);
  const filtered=all.filter(p=>[partyLabel(p),p.name].some(value=>searchKey(value).includes(term)));
  const senate=S.chamber==='senado';
  const votesAvailable=all.some(p=>Number.isFinite(p.votes));
  const order=scrutinyState.order==='votes'&&!votesAvailable?'seats':scrutinyState.order;
  filtered.sort((x,y)=>order==='name'?String(partyLabel(x)).localeCompare(partyLabel(y),'es'):
    order==='seats'?((y.seats??-1)-(x.seats??-1)||(y.votes??-1)-(x.votes??-1)):
      ((y.votes??-1)-(x.votes??-1)||(y.seats??-1)-(x.seats??-1)));
  if(!all.length){
    const historic=S.ref?.areas[S.area];
    return '<div class="empty"><b>'+ (current()?'Escrutinio pendiente en este ámbito.':'No hay candidaturas publicadas para este ámbito.')+'</b>'+ 
      (current()&&hasResults(historic)?'<p>El último resultado disponible se puede consultar en el archivo.</p><button class="tiny-link" data-action="count-reference">'+icon('archive')+' Consultar '+yearPic(S.refDate)+'</button>':'')+'</div>';
  }
  if(!filtered.length)return '<div class="empty">Ninguna candidatura coincide con la búsqueda.</div>';
  const rows=filtered.map(p=>{
    const prefix=S.area+':'+p.id, label=String(partyLabel(p));
    const full=searchKey(label)!==searchKey(p.name)?'<small>'+E(p.name)+'</small>':'';
    const share=Number.isFinite(p.pct)?'<div class="count-party-bar" aria-hidden="true"><i data-live-bar="1"'+trackValue('pct',S.area,p.id)+' style="width:'+Math.min(100,Math.max(0,p.pct))+'%;background:'+p.color+'"></i></div>':'';
    return '<tr><td><div class="count-party">'+scrutinyLogo(p)+'<div><b>'+E(label)+'</b>'+full+'</div></div></td><td>'+scrutinyNumber(prefix+':votes',p.votes,false,'votes',S.area,p.id)+'</td><td>'+scrutinyNumber(prefix+':share',p.pct,true,'pct',S.area,p.id)+share+'</td><td><strong>'+scrutinyNumber(prefix+':seats',p.seats,false,'seats',S.area,p.id)+'</strong></td></tr>';
  }).join('');
  return '<div class="table-scroll"><table class="result-table count-table"><thead><tr><th scope="col">Candidatura</th><th scope="col">'+(senate?'Marcas':'Votos')+'</th><th scope="col">'+(senate?'% de marcas':'% de voto')+'</th><th scope="col">Escaños</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (senate&&!votesAvailable?'<p class="microcopy">Este envío publica los escaños de las candidaturas. Los votos nominales se pueden consultar en las fichas provinciales cuando se publiquen.</p>':'');
}
function scrutinyTerritories(){
  const term=searchKey(scrutinyState.territory),isProvince=scrutinyState.group==='PR';
  const entries=Object.entries(S.doc?.areas||{}).filter(([id,a])=>id.startsWith(scrutinyState.group)&&searchKey(a.name).includes(term));
  entries.sort(([,a],[,b])=>a.name.localeCompare(b.name,'es'));
  if(!entries.length)return '<div class="empty">Ningún territorio coincide con la búsqueda.</div>';
  const rows=entries.map(([id,a])=>{
    const count=countPercent(a),p=publishedSeats(a),active=id===S.area;
    return '<tr'+(active?' class="count-active"':'')+'><td><button data-area="'+E(id)+'" data-action="count-scope" class="count-area"'+(active?' aria-current="true"':'')+'>'+icon(isProvince?'pin':'map')+E(a.name)+'</button></td>'+
      '<td>'+scrutinyNumber(id+':row-counted',count,true,'counted',id)+'</td><td>'+scrutinyNumber(id+':row-ballots',a.voters,false,'voters',id)+'</td>'+
      '<td>'+scrutinyNumber(id+':row-seats',p)+' <span class="secondary">/ '+number(a.seats)+'</span></td></tr>';
  }).join('');
  return '<div class="table-scroll"><table class="result-table count-table territory-count"><thead><tr><th scope="col">'+(isProvince?'Provincia':'Comunidad o ciudad')+'</th><th scope="col">Escrutinio</th><th scope="col">Papeletas</th><th scope="col">Escaños</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function scrutinySearch(id,placeholder,value){
  return '<label class="input-wrap">'+icon('search')+'<input id="'+id+'" type="search" placeholder="'+placeholder+'" aria-label="'+placeholder+'" value="'+E(value)+'"></label>';
}
function scrutinyPanel(){
  const a=area();
  const orderOptions=[['votes',S.chamber==='senado'?'Por marcas':'Por votos'],['seats','Por escaños'],['name','Por nombre']].map(([v,l])=>option(v,l,scrutinyState.order)).join('');
  const groups=[['PR','Provincias'],['CA','Comunidades']].map(([v,l])=>option(v,l,scrutinyState.group)).join('');
  const place=field('scope','Seleccionar territorio',territoryOptions(),'globe');
  return '<section id="count-top" aria-label="Escrutinio detallado"><div class="toolrow count-toolbar"><div class="field-group"><label for="scope">Territorio</label>'+place+'</div><div class="field-group">'+
    (S.area!=='ES'?'<button class="soft-btn" data-area="ES">'+icon('globe')+' Total nacional</button>':'')+
    '<button class="soft-btn" data-action="csv" '+(!hasResults(a)?'disabled':'')+'>'+icon('download')+' Descargar CSV</button></div></div>'+
    scrutinySummary(a)+'<div class="count-grid count-results">'+chamberCard()+'<section class="card card-pad"><div class="card-top"><div><h2>Recuento por candidatura</h2><p class="card-sub">'+E(scopeName())+' · '+E(chamberName())+'</p></div></div>'+
    '<div class="table-tools">'+scrutinySearch('count-party-search','Buscar candidatura',scrutinyState.party)+field('count-order','Orden del recuento',orderOptions,'bars')+'</div>'+
    '<div id="count-party-table">'+scrutinyTable(a)+'</div>'+
    (current()&&liveValueMode==='estimated'?'<p class="microcopy" id="seat-forecast-coverage"></p>':'')+'</section></div>'+
    '<div class="seat-insights">'+seatMarginPanel()+blocSummary(a)+'</div>'+
    '<section class="card card-pad count-territories sect-gap"><div class="card-top"><div><h2>Desglose territorial</h2><p class="card-sub">Selecciona un territorio para abrir su recuento.</p></div></div>'+
    '<div class="table-tools">'+scrutinySearch('count-territory-search','Buscar territorio',scrutinyState.territory)+field('count-group','Nivel territorial',groups)+'</div>'+
    '<div id="count-territory-table">'+scrutinyTerritories()+'</div></section>'+senateDistricts()+'</section>';
}

document.addEventListener('input',event=>{
  const {id,value}=event.target;
  if(id==='count-party-search'){
    scrutinyState.party=value;
    $('#count-party-table').innerHTML=scrutinyTable(area());
  }
  if(id==='count-territory-search'){
    scrutinyState.territory=value;
    $('#count-territory-table').innerHTML=scrutinyTerritories();
  }
});
document.addEventListener('change',event=>{
  if(event.target.id==='count-order'){
    scrutinyState.order=event.target.value;
    renderContent();
  }
  if(event.target.id==='count-group'){
    scrutinyState.group=event.target.value;
    renderContent();
  }
});
document.addEventListener('error',event=>{
  if(event.target.matches?.('.scrutiny-logo img'))event.target.hidden=true;
},true);
document.addEventListener('click',event=>{
  const action=event.target.closest('[data-action]')?.dataset.action;
  if(action==='count-scope'){
    const id=event.target.closest('[data-area]').dataset.area;
    setArea(id);
    $('#scope')?.focus({preventScroll:true});
    $('#count-top')?.scrollIntoView({block:'start'});
  }
  if(action==='count-reference'&&S.refDate)changeDate(S.refDate);
});

