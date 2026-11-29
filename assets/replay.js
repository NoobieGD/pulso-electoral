'use strict';

const replayStorage='pulso.replay.29N.v1';
const replayState={date:'2023-07-23',chamber:'congreso',frame:0,timer:null};
const replayStep=5*60*1000;
let localReplay={congreso:[],senado:[]};
try{
  const saved=JSON.parse(localStorage.getItem(replayStorage));
  for(const chamber of Object.keys(localReplay)){
    if(Array.isArray(saved?.[chamber]))localReplay[chamber]=saved[chamber];
  }
}catch{}

function previousReplayCapture(chamber,at,source) {
  const rows=[...(window.PULSO_REPLAY_CAPTURES?.[chamber]||[]),...localReplay[chamber]];
  const ordered=rows.filter(p=>p.source===source&&Date.parse(p.at)<at)
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  return ordered.length?{at:Date.parse(ordered[0].at),scope:cleanReplayPoint(ordered[0],chamber)}:null;
}

function recordLiveHistory(doc) {
  const scope=doc.areas.ES;
  if(!(scope?.counted>0)||!Number.isFinite(Date.parse(scope.resultUpdatedAt)))return;
  const entries=localReplay[doc.chamber];
  if(entries.some(entry=>entry.at===scope.resultUpdatedAt))return;
  entries.push({at:scope.resultUpdatedAt,counted:scope.counted,voters:scope.voters,turnout:scope.turnout,
    blank:scope.blank,invalid:scope.invalid,valid:scope.valid,
    source:scope.resultSource||'Resultados de Interior',url:scope.resultSource==='Mapa Electoral'?
      'https://mapaelectoral.es/elecciones/resultados-elecciones-generales-2026/':
      'https://resultados-elecciones.rtve.es/generales/2026/'+doc.chamber+'/',
    parties:scope.parties.map(({id,label,votes,pct,seats})=>({id,label,votes,pct,seats}))});
  entries.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  if(entries.length>160)entries.splice(0,entries.length-160);
  try{localStorage.setItem(replayStorage,JSON.stringify(localReplay))}catch{}
}
function cleanReplayPoint(point,chamber){
  const electorate=40000000;
  const multiplier=chamber==='senado'?3:1;
  const known=Number.isSafeInteger(point.voters)&&point.voters>0&&point.voters<=electorate;
  const cap=(known?point.voters:electorate)*multiplier;
  const parties=(point.parties||[]).map(p=>({...p,
    votes:Number.isSafeInteger(p.votes)&&p.votes>=0&&p.votes<=cap?p.votes:null}));
  if(parties.reduce((n,p)=>n+(p.votes||0),0)>cap)for(const p of parties)p.votes=null;
  return {...point,parties};
}
function replayData() {
  const definition=window.ELECTION_REPLAYS?.[replayState.date];
  if(!definition)return null;
  const chamber=replayState.chamber;
  const captures=replayState.date===LIVE?[
    ...(window.PULSO_REPLAY_CAPTURES?.[chamber]||[]),...localReplay[chamber]
  ]:[];
  const entries=[...(chamber==='congreso'?definition.points:[]),...captures];
  const unique=new Map(entries.map(p=>[Date.parse(p.at),cleanReplayPoint(p,chamber)]));
  const points=[...unique.entries()].filter(([time])=>Number.isFinite(time)).sort((a,b)=>a[0]-b[0]);
  return {...definition,points,startMs:Date.parse(definition.start)};
}
function interpolateReplayValue(entries,cutoff){
  const previous=entries.findLast(([at])=>at<=cutoff);
  if(!previous)return {};
  const next=entries.find(([at])=>at>cutoff);
  if(!next||previous[0]===cutoff||previous[1]===next[1])return {value:previous[1],estimated:false};
  const fraction=(cutoff-previous[0])/(next[0]-previous[0]);
  return {value:previous[1]+(next[1]-previous[1])*fraction,estimated:true};
}
function frameOf(series,frame,includeParties=true) {
  const cutoff=series.startMs+frame*replayStep;
  const known=series.points.findLast(([at])=>at<=cutoff);
  const point=known?.[1];
  if(!point||!preferences.replayEstimates||known[0]===cutoff||!series.points.some(([at])=>at>cutoff))return {cutoff,point};
  const percentage=interpolateReplayValue(series.points.filter(([,p])=>Number.isFinite(p.counted)).map(([at,p])=>[at,p.counted]),cutoff);
  if(!includeParties)return {cutoff,point:{...point,counted:percentage.value,countedEstimated:percentage.estimated}};
  const candidates=new Map();
  for(const [at,p] of series.points)for(const party of p.parties||[]){
    const key=String(party.id);
    if(!candidates.has(key))candidates.set(key,{party,measurements:[]});
    candidates.get(key).measurements.push([at,party]);
  }
  const parties=[];
  for(const {party,measurements} of candidates.values()){
    if(!measurements.some(([at])=>at<=cutoff))continue;
    const row={...party,estimated:{}};
    for(const field of ['votes','pct','seats']){
      const value=interpolateReplayValue(measurements.filter(([,p])=>Number.isFinite(p[field])).map(([at,p])=>[at,p[field]]),cutoff);
      row[field]=value.value??null;
      row.estimated[field]=!!value.estimated;
    }
    parties.push(row);
  }
  const modeledSeats=parties.filter(p=>p.estimated.seats);
  const fixedSeats=parties.reduce((n,p)=>n+(p.estimated.seats?0:p.seats||0),0);
  const limit=Math.max(0,(replayState.chamber==='congreso'?350:209)-fixedSeats);
  const modeledTotal=modeledSeats.reduce((n,p)=>n+p.seats,0);
  const factor=modeledTotal>limit?limit/modeledTotal:1;
  const exactTotal=Math.round(modeledTotal*factor);
  const shares=modeledSeats.map(p=>[p,p.seats*factor]).sort((a,b)=>(b[1]%1)-(a[1]%1));
  let remaining=exactTotal-shares.reduce((n,[,value])=>n+Math.floor(value),0);
  for(const [p,value] of shares){p.seats=Math.floor(value)+(remaining>0?1:0);remaining--}
  return {cutoff,point:{...point,counted:percentage.value,lower:point.lower&&!percentage.estimated,
    countedEstimated:percentage.estimated,parties}};
}
function maxReplayFrame(series) {
  return Math.max(0,Math.ceil(((series.points.at(-1)?.[0]||series.startMs)-series.startMs)/replayStep));
}
function replayChart(series,max,frame) {
  const W=530,H=152,L=42,T=10,R=10,B=24;
  const x=i=>L+i*(W-L-R)/Math.max(1,max),y=p=>H-B-p*(H-B-T)/100;
  let svg='';
  for(const n of [0,25,50,75,100])svg+='<path d="M'+L+' '+y(n)+'H'+(W-R)+'" stroke="#dce5e4" stroke-dasharray="3 4"/><text x="'+(L-6)+'" y="'+(y(n)+4)+'" class="axis-label" text-anchor="end">'+n+' %</text>';
  const frames=[];
  for(let i=0;i<=max;i++){
    const {point}=frameOf(series,i,false);
    if(Number.isFinite(point?.counted))frames.push([x(i),y(point.counted),point.countedEstimated]);
  }
  for(let i=1;i<frames.length;i++){
    const [prevX,prevY,prevEstimated]=frames[i-1],[px,py,estimated]=frames[i];
    const dash=prevEstimated||estimated;
    svg+='<path d="M'+prevX+' '+prevY+(dash?'L'+px+' '+py:'H'+px+'V'+py)+'" fill="none" '+(dash?'stroke="#9b72d0" stroke-dasharray="4 3"':'stroke="#078667"')+' stroke-width="2.5"/>';
  }
  const current=frameOf(series,frame,false).point;
  svg+='<path d="M'+x(frame)+' '+T+'V'+(H-B)+'" stroke="#8b9ca7" stroke-dasharray="4 3"/>';
  if(Number.isFinite(current?.counted))svg+='<circle cx="'+x(frame)+'" cy="'+y(current.counted)+'" r="4" fill="'+(current.countedEstimated?'#b48be4':'#77dcbc')+'" stroke="#087d65"/>';
  for(const i of new Set([0,Math.floor(max/2),max]))svg+='<text x="'+x(i)+'" y="'+(H-5)+'" text-anchor="'+(i===0?'start':i===max?'end':'middle')+'" class="axis-label">'+timeLabel(new Date(series.startMs+i*replayStep).toISOString())+'</text>';
  return '<svg class="line-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Porcentaje escrutado según los cortes documentados">'+svg+'</svg>';
}
function replayFrameContent(series) {
  const max=maxReplayFrame(series);
  const active=Math.min(max,replayState.frame);
  const {point,cutoff}=frameOf(series,active);
  const label=timeLabel(new Date(cutoff).toISOString());
  const src=point?.source||series.source, url=point?.url||series.url;
  const ps=paintParties(point?.parties||[]);
  const display=(p,field)=>{
    if(!Number.isFinite(p[field]))return '—';
    const label=field==='pct'?pct(p[field]):number(Math.round(p[field]));
    return p.estimated?.[field]?'<span data-replay-number="'+E(String(p.id)+':'+field)+'" data-value="'+p[field]+'" data-percent="'+Number(field==='pct')+'">≈ '+label+'</span>':label;
  };
  const hasVotes=ps.some(p=>Number.isFinite(p.votes)),hasShares=ps.some(p=>Number.isFinite(p.pct));
  const rows=ps.map(p=>'<tr><td><div class="count-party">'+scrutinyLogo(p)+'<b>'+E(partyLabel(p))+'</b></div></td>'+
    (hasVotes?'<td>'+display(p,'votes')+'</td>':'')+(hasShares?'<td>'+display(p,'pct')+'</td>':'')+'<td>'+display(p,'seats')+'</td></tr>').join('');
  const table=rows?'<div class="table-scroll" tabindex="0" aria-label="Candidaturas en el corte"><table class="result-table"><thead><tr><th>Candidatura</th>'+
    (hasVotes?'<th>Votos</th>':'')+(hasShares?'<th>%</th>':'')+'<th>Escaños</th></tr></thead><tbody>'+rows+'</tbody></table></div>':
    '<div class="empty">'+(point?'Este corte recoge el porcentaje escrutado.':'Aún no hay un corte publicado a esta hora.')+'</div>';
  return '<div class="panel-grid equal replay-cards"><section class="card card-pad"><h3>Evolución del recuento</h3>'+
    '<div class="mini-stats">'+statItem('Hora de reproducción',label)+(point?.countedEstimated?
      '<div class="mini-stat"><small>Escrutado estimado</small><b data-replay-number="counted" data-value="'+point.counted+'" data-percent="1">≈ '+pct(point.counted)+'</b></div>':
      statItem('Escrutado publicado',point?(point.lower?'≥ ':'')+pct(point.counted):'—'))+'</div>'+
    replayChart(series,max,active)+'<p class="microcopy">'+(point?'Último corte disponible a esta hora · '+timeLabel(point.at):'Esperando el primer corte documentado')+'</p></section>'+
    '<section class="card card-pad"><h3>Resultados en este corte</h3><p class="card-sub">'+(point?(preferences.replayEstimates?'≈ estimación · Sin símbolo: último dato publicado':'Cifras difundidas hasta las '+timeLabel(point.at)):'Total nacional')+'</p>'+table+
    '<p class="microcopy">'+(point?'<a href="'+safeUrl(url)+'" target="_blank" rel="noopener">'+E(src)+'</a>':'')+'</p></section></div>';
}
function historyPanel() {
  const dates=[LIVE,...S.index.map(e=>e.date)];
  const options=dates.map(d=>option(d,shortDate(d),replayState.date)).join('');
  const cameras=option('congreso','Congreso',replayState.chamber)+option('senado','Senado',replayState.chamber);
  const series=replayData();
  const intro='<section class="history-replay"><div class="section-head"><div><h2>Historia del escrutinio</h2><p class="card-sub">Avanza de cinco en cinco minutos por los cortes que se conservan.</p></div></div>'+
    '<div class="toolrow"><div class="field-group">'+field('replay-date','Elección histórica',options,'archive')+field('replay-chamber','Cámara histórica',cameras,'building')+'</div>'+
    '<button class="soft-btn" data-replay-action="final">'+icon('bars')+(replayState.date===LIVE?'Ver directo':'Ver resultados definitivos')+'</button></div>';
  if(!series?.points.length)return intro+'<div class="empty">Esta convocatoria o cámara no tiene cortes horarios disponibles en el archivo.</div></section>';
  const max=maxReplayFrame(series);
  const active=Math.min(max,replayState.frame);
  return intro+'<div class="card card-pad replay-controls"><div class="replay-buttons"><button class="soft-btn primary" id="replay-play" data-replay-action="play">'+(replayState.timer?'Pausar':'Reproducir')+'</button>'+
    '<button class="soft-btn" data-replay-action="back">−5 min</button><button class="soft-btn" data-replay-action="forward">+5 min</button></div>'+
    '<input type="range" id="replay-range" min="0" max="'+max+'" step="1" value="'+active+'" aria-label="Hora del escrutinio" aria-valuetext="'+timeLabel(new Date(series.startMs+active*replayStep).toISOString())+'">'+
    '<p class="microcopy">'+(preferences.replayEstimates?'Línea discontinua y ≈ indican estimación entre cortes conocidos. Puedes desactivarla en Ajustes.':'Cada posición conserva el último dato difundido hasta esa hora.')+'</p></div>'+
    '<div id="replay-frame">'+replayFrameContent(series)+'</div></section>';
}
function stopReplay() {
  clearInterval(replayState.timer);
  replayState.timer=null;
  if($('#replay-play'))$('#replay-play').textContent='Reproducir';
}
function setReplayFrame(value) {
  const series=replayData(),range=$('#replay-range'),host=$('#replay-frame');
  if(!series?.points.length||!range||!host)return;
  const max=maxReplayFrame(series);
  replayState.frame=Math.max(0,Math.min(max,value));
  range.value=replayState.frame;
  range.setAttribute('aria-valuetext',timeLabel(new Date(series.startMs+replayState.frame*replayStep).toISOString()));
  const previous=new Map([...host.querySelectorAll('[data-replay-number]')].map(node=>[node.dataset.replayNumber,Number(node.dataset.shown??node.dataset.value)]));
  host.innerHTML=replayFrameContent(series);
  for(const node of host.querySelectorAll('[data-replay-number]')){
    const decimal=node.dataset.percent==='1';
    animateEstimate(node,Number(node.dataset.value),decimal,decimal?' %':'',previous.get(node.dataset.replayNumber));
  }
}
document.addEventListener('input',event=>{
  if(event.target.id!=='replay-range')return;
  stopReplay();
  setReplayFrame(event.target.valueAsNumber);
});
document.addEventListener('change',event=>{
  if(!['replay-date','replay-chamber'].includes(event.target.id))return;
  stopReplay();
  if(event.target.id==='replay-date')replayState.date=event.target.value;
  else replayState.chamber=event.target.value;
  replayState.frame=0;
  renderContent();
});
document.addEventListener('click',event=>{
  const action=event.target.closest('[data-replay-action]')?.dataset.replayAction;
  if(action==='final'){
    stopReplay();
    S.chamber=replayState.chamber;
    S.area='ES';
    gotoTab('resultados');
    changeDate(replayState.date);
  }
  if(action==='back'||action==='forward'){
    stopReplay();
    setReplayFrame(replayState.frame+(action==='back'?-1:1));
  }
  if(action!=='play')return;
  if(replayState.timer){stopReplay();return}
  const max=maxReplayFrame(replayData());
  if(replayState.frame>=max)setReplayFrame(0);
  $('#replay-play').textContent='Pausar';
  replayState.timer=setInterval(()=>{
    if(S.tab!=='historia'||document.hidden||replayState.frame>=max){stopReplay();return}
    setReplayFrame(replayState.frame+1);
  },900);
});
