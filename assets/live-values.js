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
    const sameSource=!stored?.current.scope.resultSource||!scope.resultSource||stored.current.scope.resultSource===scope.resultSource;
    const prior=(sameSource?stored?.current:null)||
      (id==='ES'?previousReplayCapture(doc.chamber,at,scope.resultSource):null);
    areas.set(id,{current:{at,scope},previous:prior,older:sameSource?stored?.previous:null});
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
  const elapsed=Math.min(projectionHorizon,Math.max(0,now-current.at));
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
  const accumulating=(a,b,c)=>Number.isFinite(a)?Math.round(Math.max(a,project(a,b,c))):a;
  const values={counted:Math.max(next.counted,project(next.counted,old.counted,recent?.counted,100)),
    turnout:project(next.turnout,old.turnout,recent?.turnout,100),voters:accumulating(next.voters,old.voters,recent?.voters),
    valid:accumulating(next.valid,old.valid,recent?.valid),blank:accumulating(next.blank,old.blank,recent?.blank),
    invalid:accumulating(next.invalid,old.invalid,recent?.invalid)};
  if(Number.isFinite(next.census)&&next.census>=next.voters&&Number.isFinite(values.voters))values.voters=Math.min(values.voters,next.census);
  if(Number.isFinite(values.voters)&&Number.isFinite(values.invalid)&&Number.isFinite(next.valid)){
    values.invalid=Math.min(values.invalid,values.voters);
    values.valid=values.voters-values.invalid;
  }
  if(Number.isFinite(values.valid)&&Number.isFinite(values.blank))values.blank=Math.min(values.blank,values.valid);
  const oldParties=new Map(old.parties.map(p=>[nameKey(p),p]));
  const earlierParties=new Map((recent?.parties||[]).map(p=>[nameKey(p),p]));
  const parties=next.parties.map(p=>{
    const key=nameKey(p);
    return {...p,votes:accumulating(p.votes,oldParties.get(key)?.votes,earlierParties.get(key)?.votes)};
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
    if(values.valid>=realSum&&values.valid>0)p.pct=100*p.votes/values.valid;
    else if(base.votes>0&&previousList>0&&realSum>0)p.pct=Math.min(100,base.pct*(p.votes/base.votes)*(previousList/realSum));
  }
  if(parties.length&&parties.every(p=>Number.isFinite(p.votes))){
    const totals={left:0,right:0,other:0};
    for(const p of parties)totals[caucusOf(p)]+=p.votes;
    Object.assign(values,{leftVotes:totals.left,rightVotes:totals.right,otherVotes:totals.other,voteGap:totals.right-totals.left});
  }
  return {values,parties:new Map(parties.map(p=>[String(p.id),p]))};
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
function updateLiveReadout(now=Date.now()) {
  const host=$('#value-modes');
  if(!host||host.hidden||document.hidden)return;
  const estimated=liveValueMode==='estimated';
  const pair=estimated?projectionPair(S.area):null;
  const note=$('#value-mode-note');
  const estimateStatus=
    area().counted>=100?'Escrutinio completo. Se muestran las cifras publicadas.':
    pair?(now-pair.current.at>=projectionHorizon?'Estimación pausada a los 3 min del último envío.':'Cada nuevo envío reajusta el cálculo. El reparto y los márgenes usan cifras publicadas.'):
      'Datos publicados hasta disponer de dos envíos comparables.';
  const newNote=estimated?'Consulta fija cada '+estimatedRefreshInterval+' s. '+estimateStatus:
    'Consulta cada '+preferences.interval+' s mientras la página está visible. Las cifras cambian al llegar un nuevo envío.';
  if(note.textContent!==newNote)note.textContent=newNote;
  if(!estimated)return;
  const scopes=new Map();
  for(const node of document.querySelectorAll('[data-live-field]')){
    const {liveArea:id,liveParty:party,liveField:field}=node.dataset;
    if(!scopes.has(id)){
      const entry=projectionPair(id);
      scopes.set(id,entry?projectArea(entry,now):null);
    }
    const model=scopes.get(id);
    if(!model)continue;
    const value=party==null?model.values[field]:model.parties.get(party)?.[field];
    if(!Number.isFinite(value))continue;
    if(node.dataset.liveBar==='1'){node.style.width=Math.max(0,Math.min(100,value))+'%';continue}
    if(field==='voteGap'){
      const next=blocGap(value,S.chamber==='senado'?'marcas':'votos');
      if(node.textContent!==next)node.textContent=next;
      continue;
    }
    const withUnit=node.dataset.livePct==='1';
    const decimal=withUnit||node.dataset.percent==='1';
    const next=(decimal?pfmt:nfmt).format(value)+(withUnit?' %':'');
    if(node.textContent!==next)node.textContent=next;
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
