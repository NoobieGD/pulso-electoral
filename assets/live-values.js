'use strict';

const projectionHorizon=180000;
const projectionSamples=new Map();
const estimatedRefreshInterval=10;
let liveValueMode='published';

function activeRefreshInterval(){
  return liveValueMode==='estimated'?estimatedRefreshInterval:preferences.interval;
}

function rememberPublished(doc) {
  let areas=projectionSamples.get(doc.chamber);
  if(!areas){areas=new Map();projectionSamples.set(doc.chamber,areas)}
  for(const [id,scope] of Object.entries(doc.areas)){
    const at=Date.parse(scope.resultUpdatedAt);
    if(!Number.isFinite(at)||!(scope.counted>0))continue;
    const stored=areas.get(id);
    if(stored&&at<=stored.current.at)continue;
    const sourceKey=id+'|'+(scope.resultSource||'');
    const comparable=areas.get(sourceKey);
    const latestComparable=comparable&&at-comparable.current.at>=1000?comparable.current:comparable?.previous;
    const prior=latestComparable||
      (id==='ES'?previousReplayCapture(doc.chamber,at,scope.resultSource):null);
    const series={current:{at,scope},previous:prior,older:comparable?.previous};
    areas.set(sourceKey,series);
    areas.set(id,series);
  }
  recordLiveHistory(doc);
}

function projectionPair(id) {
  const pair=projectionSamples.get(S.chamber)?.get(id);
  if(!pair?.previous||pair.current.scope.counted>=100||
      pair.current.at-pair.previous.at<1000||pair.current.scope.counted<pair.previous.scope.counted)return null;
  return pair;
}

function projectArea(pair,now) {
  const {current,previous,older}=pair;
  const next=current.scope,old=previous.scope;
  const lag=Math.max(0,now-current.at);
  const elapsed=lag<=projectionHorizon?lag:projectionHorizon+60000*(1-Math.exp(-(lag-projectionHorizon)/60000));
  const duration=current.at-previous.at;
  const priorDuration=older?previous.at-older.at:0;
  const recent=priorDuration>=1000&&current.at-older.at<=projectionHorizon?older.scope:null;
  function project(a,b,c,limit=Infinity){
    if(!Number.isFinite(a)||!Number.isFinite(b))return a;
    const latestRate=(a-b)/duration;
    const earlierRate=recent&&Number.isFinite(c)?(b-c)/priorDuration:latestRate;
    // The last interval leads. An earlier rate cannot prolong a stall or reverse a new trend.
    const rate=latestRate*earlierRate>0?latestRate*.75+earlierRate*.25:latestRate;
    return Math.max(0,Math.min(limit,a+rate*elapsed));
  }
  const accumulating=(a,b,c)=>Number.isFinite(a)?Math.round(Math.max(a,project(a,b,c,Math.max(a,40000000)))):a;
  const values={counted:Math.max(next.counted,project(next.counted,old.counted,recent?.counted,100)),
    turnout:project(next.turnout,old.turnout,recent?.turnout,100),voters:accumulating(next.voters,old.voters,recent?.voters),
    valid:accumulating(next.valid,old.valid,recent?.valid),blank:accumulating(next.blank,old.blank,recent?.blank),
    invalid:accumulating(next.invalid,old.invalid,recent?.invalid),
    countedCensus:accumulating(next.countedCensus,old.countedCensus,recent?.countedCensus)};
  const estimatedFields=new Set(Object.keys(values).filter(field=>Number.isFinite(next[field])&&Number.isFinite(old[field])));
  if(Number.isFinite(next.census)&&next.census>=next.voters&&Number.isFinite(values.voters))values.voters=Math.min(values.voters,next.census);
  if(Number.isFinite(values.voters)&&Number.isFinite(values.invalid)&&Number.isFinite(next.valid)){
    values.invalid=Math.min(values.invalid,values.voters);
    values.valid=values.voters-values.invalid;
    if(estimatedFields.has('voters')&&estimatedFields.has('invalid'))estimatedFields.add('valid');
  }
  if(Number.isFinite(values.turnout)){values.abstention=100-values.turnout;if(estimatedFields.has('turnout'))estimatedFields.add('abstention')}
  if(values.voters>0&&Number.isFinite(values.invalid)){
    values.nullShare=100*values.invalid/values.voters;
    if(estimatedFields.has('voters')&&estimatedFields.has('invalid'))estimatedFields.add('nullShare');
  }
  if(Number.isFinite(values.valid)&&Number.isFinite(values.blank))values.blank=Math.min(values.blank,values.valid);
  const oldParties=new Map(old.parties.map(p=>[nameKey(p),p]));
  const earlierParties=new Map((recent?.parties||[]).map(p=>[nameKey(p),p]));
  const parties=next.parties.map(p=>{
    const key=nameKey(p);
    const prior=oldParties.get(key)?.votes;
    return {...p,estimatedVotes:Number.isFinite(p.votes)&&Number.isFinite(prior),votes:accumulating(p.votes,prior,earlierParties.get(key)?.votes)};
  });
  const sum=parties.reduce((n,p)=>n+(p.votes||0),0);
  const previousList=next.parties.reduce((n,p)=>n+(p.votes||0),0);
  const listLimit=Number.isFinite(values.valid)&&Number.isFinite(values.blank)?values.valid-values.blank:null;
  let realSum=sum;
  if(listLimit!=null && sum>listLimit && listLimit>=previousList && sum>previousList){
    const fraction=(listLimit-previousList)/(sum-previousList);
    for(const [i,p] of parties.entries())if(Number.isFinite(p.votes)){
      const published=next.parties[i].votes;
      p.votes=published+Math.floor((p.votes-published)*fraction);
    }
    realSum=parties.reduce((n,p)=>n+(p.votes||0),0);
  }
  for(const [i,p] of parties.entries()){
    const base=next.parties[i];
    if(!Number.isFinite(base.pct)||!Number.isFinite(p.votes)||!elapsed)continue;
    if(values.valid>=realSum&&values.valid>0){p.pct=100*p.votes/values.valid;p.estimatedPct=p.estimatedVotes||estimatedFields.has('valid')}
    else if(base.votes>0&&previousList>0&&realSum>0){p.pct=Math.min(100,base.pct*(p.votes/base.votes)*(previousList/realSum));p.estimatedPct=p.estimatedVotes}
  }
  if(parties.length&&parties.every(p=>Number.isFinite(p.votes))){
    const totals={left:0,right:0,other:0};
    for(const p of parties)totals[caucusOf(p)]+=p.votes;
    Object.assign(values,{leftVotes:totals.left,rightVotes:totals.right,otherVotes:totals.other,voteGap:totals.right-totals.left});
    if(parties.some(p=>p.estimatedVotes))for(const field of ['leftVotes','rightVotes','otherVotes','voteGap'])estimatedFields.add(field);
  }
  return {values,estimatedFields,parties:new Map(parties.map(p=>[String(p.id),p]))};
}

function provincialSeatForecast(id,model){
  const scope=S.doc.areas[id];
  const parties=[...model.parties.values()].map(p=>({...p,id:String(p.id)}));
  if(!scope.seats||parties.some(p=>!Number.isFinite(p.votes))||
      scope.parties.reduce((n,p)=>n+(p.seats||0),0)!==scope.seats)return null;
  const threshold=['PR51','PR52'].includes(id)?0:3;
  const base=validVoteBounds(scope,scope.parties);
  if(threshold&&!base)return null;
  const listed=parties.reduce((n,p)=>n+p.votes,0);
  const published=scope.parties.reduce((n,p)=>n+p.votes,0);
  const results=(base||[published,published]).map(valid=>{
    const estimatedValid=model.estimatedFields.has('valid')?model.values.valid:
      listed+Math.max(0,valid-published);
    const winners=electionSeats(parties,scope.seats,Math.max(listed,estimatedValid),threshold);
    if(winners.length!==scope.seats)return null;
    const counts=new Map(parties.map(p=>[p.id,0]));
    for(const {party} of winners)counts.set(party.id,counts.get(party.id)+1);
    return counts;
  });
  if(!results.every(Boolean)||parties.some(p=>results[0].get(p.id)!==results[1].get(p.id)))return null;
  return results[0];
}
function seatForecast(id,modelAt){
  if(S.chamber!=='congreso')return null;
  const scope=S.doc?.areas[id];
  if(!scope?.parties?.length)return null;
  if(id.startsWith('PR')){
    const model=modelAt(id);
    const seats=model&&provincialSeatForecast(id,model);
    return seats?{seats,covered:1,total:1}:null;
  }
  const provinces=(window.ELECTION_MAP?.provinces||[]).filter(p=>id==='ES'||id==='CA'+p.ccaa);
  const seats=new Map(scope.parties.map(p=>[String(p.id),p.seats||0]));
  const idsByLabel=new Map(scope.parties.map(p=>[nameKey(p),String(p.id)]));
  let covered=0;
  for(const p of provinces){
    const key='PR'+p.id,model=modelAt(key);
    const forecast=model&&provincialSeatForecast(key,model);
    if(!forecast)continue;
    const changes=new Map();
    let usable=true;
    for(const party of S.doc.areas[key].parties){
      const delta=forecast.get(String(party.id))-(party.seats||0);
      if(!delta)continue;
      const group=seats.has(String(party.id))?String(party.id):idsByLabel.get(nameKey(party));
      if(group==null){usable=false;break}
      changes.set(group,(changes.get(group)||0)+delta);
    }
    if(!usable||[...changes].some(([group,delta])=>seats.get(group)+delta<0))continue;
    for(const [group,delta] of changes)seats.set(group,seats.get(group)+delta);
    covered++;
  }
  return covered?{seats,covered,total:provinces.length}:null;
}

function trackValue(field,id=S.area,party=null) {
  if(!current()||!field)return '';
  return ' data-live-field="'+E(field)+'" data-live-area="'+E(id)+'"'+
    (party==null?'':' data-live-party="'+E(party)+'"');
}
function trackedText(value,field,{id=S.area,percent=false,party=null}={}) {
  return '<span'+trackValue(field,id,party)+' data-live-pct="'+Number(percent)+'">'+
    (percent?pct(value):number(value))+'</span>';
}
function showValueModes(){
  const host=$('#value-modes');
  host.hidden=!current()||['ajustes','historia'].includes(S.tab);
  for(const option of host.querySelectorAll('[data-value-mode]')){
    option.setAttribute('aria-pressed',String(option.dataset.valueMode===liveValueMode));
  }
}
const estimateAnimations=new WeakMap();
function animateEstimate(node,value,decimal,suffix='',initial){
  const existing=estimateAnimations.get(node);
  if(existing?.target===value)return;
  const state={target:value,shown:existing?.shown??initial??value};
  estimateAnimations.set(node,state);
  const format=n=>{node.dataset.shown=n;node.textContent='≈ '+(decimal?pfmt:nfmt).format(decimal?n:Math.round(n))+suffix};
  if(state.shown===value||matchMedia('(prefers-reduced-motion: reduce)').matches){format(value);return}
  const from=state.shown,start=performance.now();
  function step(time){
    if(!node.isConnected||estimateAnimations.get(node)!==state)return;
    const t=Math.max(0,Math.min(1,(time-start)/550));
    state.shown=from+(value-from)*(1-(1-t)**3);
    format(state.shown);
    if(t<1)requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function updateLiveReadout(now=Date.now()) {
  const host=$('#value-modes');
  if(!host||host.hidden||document.hidden)return;
  const estimated=liveValueMode==='estimated';
  const pair=estimated?projectionPair(S.area):null;
  const note=$('#value-mode-note');
  const estimateStatus=
    area().counted>=100?'Escrutinio completo. Se muestran las cifras publicadas.':
    pair?(now-pair.current.at>=projectionHorizon?'La proyección desacelera mientras llega un nuevo envío.':'Cada nuevo envío reajusta el cálculo. Los márgenes se basan en los votos publicados.'):
      'Datos publicados hasta disponer de dos envíos comparables.';
  const newNote=estimated?'Cada '+estimatedRefreshInterval+' s · ≈ estimado · Sin símbolo: publicado. '+estimateStatus:
    'Consulta cada '+preferences.interval+' s mientras la página está visible. Las cifras cambian al llegar un nuevo envío.';
  if(note.textContent!==newNote)note.textContent=newNote;
  if(!estimated)return;
  const scopes=new Map();
  function modelAt(id){
    if(!scopes.has(id)){
      const entry=projectionPair(id);
      scopes.set(id,entry?projectArea(entry,now):null);
    }
    return scopes.get(id);
  }
  const forecasts=new Map();
  function forecastAt(id){
    if(!forecasts.has(id))forecasts.set(id,seatForecast(id,modelAt));
    return forecasts.get(id);
  }
  for(const node of document.querySelectorAll('[data-live-field]')){
    const {liveArea:id,liveParty:party,liveField:field}=node.dataset;
    const model=modelAt(id);
    if(field==='seats'&&party!=null){
      const value=forecastAt(id)?.seats.get(party);
      const published=S.doc?.areas[id]?.parties.find(p=>String(p.id)===party)?.seats;
      if(Number.isFinite(value))animateEstimate(node,value,false,'',published);
      else{estimateAnimations.delete(node);node.textContent=number(published)}
      continue;
    }
    if(!model)continue;
    const row=party==null?null:model.parties.get(party);
    const value=row?row[field]:model.values[field];
    const isEstimate=row?(field==='votes'?row.estimatedVotes:row.estimatedPct):model.estimatedFields.has(field);
    if(!Number.isFinite(value)||!isEstimate)continue;
    if(node.dataset.mapEstimate){
      const scope=S.doc.areas[id],v=mapStat({...scope,turnout:value});
      const label=node.dataset.mapEstimate+' · ≈ '+v.label;
      node.setAttribute('fill',v.fill);
      node.setAttribute('aria-label',label);
      node.dataset.mapTip=label;
      const title=node.querySelector('title');
      if(title)title.textContent=label;
      continue;
    }
    if(node.dataset.liveBar==='1'){node.style.width=Math.max(0,Math.min(100,value))+'%';continue}
    if(field==='voteGap'){
      const next='≈ '+blocGap(value,S.chamber==='senado'?'marcas':'votos');
      if(node.textContent!==next)node.textContent=next;
      continue;
    }
    const withUnit=node.dataset.livePct==='1';
    const decimal=withUnit||node.dataset.percent==='1';
    const published=row?S.doc.areas[id]?.parties.find(p=>String(p.id)===party)?.[field]:S.doc.areas[id]?.[field];
    animateEstimate(node,value,decimal,withUnit?' %':'',published);
  }
  const pact=$('#pact-forecast');
  const coverage=$('#seat-forecast-coverage');
  if(pact||coverage){
    const forecast=forecastAt(S.area);
    const detail=forecast?'Cálculo en '+forecast.covered+' de '+forecast.total+' circunscripciones. Las demás aportan sus escaños publicados.':
      'Se muestra el reparto publicado. La estimación de escaños requiere votos comparables por circunscripción del Congreso.';
    if(coverage&&coverage.textContent!==detail)coverage.textContent=detail;
    if(pact){
      const choices=[...S.pacts];
      const value=forecast?choices.reduce((sum,id)=>sum+(forecast.seats.get(id)||0),0):null;
      if(choices.length&&value!=null)animateEstimate(pact,value,false,' escaños',Number($('#pact-number')?.textContent)||0);
      else{estimateAnimations.delete(pact);pact.textContent='—'}
      const gap=$('#pact-forecast-gap');
      const majority=Math.floor((area().seats||0)/2)+1;
      gap.textContent=!choices.length?'Selecciona candidaturas.':value==null?'':value>=majority?
        'Supera el umbral en la estimación.':'Faltan ≈ '+number(majority-value)+' escaños para el umbral.';
    }
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-value-mode]');
  if(!button||button.dataset.valueMode===liveValueMode)return;
  liveValueMode=button.dataset.valueMode;
  if(S.doc)render();
  scheduleAutoRefresh();
});
setInterval(()=>{if(liveValueMode==='estimated')updateLiveReadout()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&liveValueMode==='estimated')updateLiveReadout()});
