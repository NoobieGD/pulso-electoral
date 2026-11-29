'use strict';
function exportCsv(){
  const {a,date,fallback}=S.tab==='escrutinio'?{a:area(),date:S.date,fallback:false}:displayedArea();
  const rows=[['Convocatoria','Cámara','Territorio','Lectura','Candidatura','Nombre','Votos o marcas','Porcentaje','Escaños','Censo','Votantes','Blancos','Nulos','Participación publicada','Escrutinio']];
  const parties=a.parties?.length?a.parties:[{}];
  for(const p of parties)rows.push([date,chamberName(),a.name,fallback?'Archivo histórico de referencia':current()?'Provisional':'Archivo histórico',partyLabel(p),p.name,p.votes,p.pct,p.seats,a.census,a.voters,a.blank,a.invalid,fallback?a.turnout:latestTurn(a),fallback||!current()?100:a.counted]);
  const quote=v=>{let s=typeof v==='number'?String(v).replace('.',','):String(v??'');if(/^[=+@\-]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),aTag=document.createElement('a');aTag.href=url;aTag.download='pulso-'+date+'-'+S.chamber+'-'+S.area+'.csv';document.body.append(aTag);aTag.click();aTag.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  showToast('CSV preparado · '+shortDate(date))
}
async function loadMunicipalities(silent=false){
  const id=S.area.slice(2),token=++S.municipalToken;
  if(!silent){S.municipal={loading:true};renderContent()}
  try{const data=await window.PulseLive.fetchMunicipalities(id);if(token!==S.municipalToken||!current()||S.chamber!=='congreso'||S.area!=='PR'+id)return;S.municipal=data}
  catch{if(token!==S.municipalToken)return;if(!silent)S.municipal={error:true}}
  if(S.tab==='territorio')renderContent()
}
async function changeComparison(date){
  if(!S.index.some(q=>q.date===date&&q.date<S.date))return;
  const token=++S.viewToken;
  try{const doc=await archive(date,S.chamber);if(token!==S.viewToken)return;S.refDate=date;S.ref=doc;renderContent(true)}
  catch{showToast('No se pudo consultar la referencia');renderContent()}
}
function openParty(id){
  const {a,date}=displayedArea(),p=a.parties.find(p=>String(p.id)===id);
  if(!p)return;
  const info=detailList([['Cámara',chamberName()],['Territorio',a.name],['Convocatoria',shortDate(date)],[S.chamber==='congreso'?'Votos':'Marcas',number(p.votes)],['Porcentaje',pct(p.pct)],['Escaños',number(p.seats)]]);
  displayDialog(String(partyLabel(p)),'<p class="secondary">'+E(p.name)+'</p>'+info)
}
document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-action],[data-goto],[data-tab],[data-date],[data-chamber],[data-province],[data-area],[data-party]');if(!el)return;
  const d=el.dataset;
  if(d.action==='home'||d.action==='panel'){ev.preventDefault();S.area='ES';S.tab='resumen';gotoTab('resumen');changeDate(LIVE)}
  if(d.action==='archive')archiveDialog();
  if(d.action==='sources')sourcesDialog();
  if(d.action==='turn-details'){if(S.tab==='participacion')sourcesDialog();else gotoTab('participacion')}
  if(d.action==='close')$('#dialog').close();
  if(d.action==='refresh')void refresh(true);
  if(d.action==='csv')exportCsv();
  if(d.action==='reset-pact'){S.pacts.clear();renderContent()}
  if(d.action==='municipal')void loadMunicipalities();
  if(d.date){$('#dialog').close();changeDate(d.date)}
  if(d.tab||d.goto)gotoTab(d.tab||d.goto);
  if(d.chamber&&d.chamber!==S.chamber){S.chamber=d.chamber;S.pacts.clear();S.search='';S.municipal=null;S.municipalToken++;void loadSelection()}
  if(d.province){S.tab='territorio';history.replaceState(null,'','#territorio');setArea(d.province)}
  if(d.area&&d.action!=='count-scope')setArea(d.area);
  if(d.party)openParty(d.party)
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.id==='election')changeDate(el.value);
  if(el.id==='scope')setArea(el.value);
  if(el.id==='map-mode'){S.mapMode=el.value;renderContent()}
  if(el.id==='order'){S.sort=el.value;renderContent()}
  if(el.id==='compare-date')void changeComparison(el.value);
  if(el.id==='town'){S.municipalId=el.value;renderContent()}
  if(el.hasAttribute('data-pact')){if(el.checked)S.pacts.add(el.dataset.pact);else S.pacts.delete(el.dataset.pact);renderContent();document.querySelector('[data-pact="'+CSS.escape(el.dataset.pact)+'"]')?.focus({preventScroll:true})}
});
document.addEventListener('input',ev=>{if(ev.target.id==='party-search'){S.search=ev.target.value;const {a,fallback}=displayedArea();$('#result-table').innerHTML=tableMarkup(paintParties(a.parties),{comparison:fallback?null:refArea(),tracking:!fallback});updateLiveReadout()}});
function showMapTip(e){const p=e.target.closest?.('[data-map-tip]'),tip=$('#map-tip');if(p&&tip)tip.textContent=p.dataset.mapTip}
document.addEventListener('pointerover',showMapTip);document.addEventListener('focusin',showMapTip);
document.addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches('[data-province]')){ev.preventDefault();ev.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
$('#dialog').addEventListener('click',ev=>{if(ev.target===$('#dialog')){const r=ev.target.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)ev.target.close()}});
window.addEventListener('hashchange',()=>gotoTab(location.hash.slice(1)));
let autoRefreshTimer;
function cancelAutoRefresh(){
  clearTimeout(autoRefreshTimer);
}
function scheduleAutoRefresh(){
  cancelAutoRefresh();
  if(document.hidden||!current()||S.doc?.date!==S.date||S.doc.chamber!==S.chamber||S.loading)return;
  const elapsed=Date.now()-(S.lastRefreshAt??0);
  autoRefreshTimer=setTimeout(runAutoRefresh,Math.max(0,activeRefreshInterval()*1000-elapsed));
}
async function runAutoRefresh(){
  if(document.hidden||!current()||S.doc?.date!==S.date||S.doc.chamber!==S.chamber||S.loading)return;
  await refresh();
  if(current()&&S.tab==='territorio'&&S.municipal?.municipalities)void loadMunicipalities(true);
}
document.addEventListener('visibilitychange',scheduleAutoRefresh);
window.addEventListener('online',()=>{if(current()&&S.doc)void refresh()});
(async function start(){
  gotoTab(location.hash.slice(1)||'resumen');
  try{const index=await localData('data/archive/index.json');S.index=index.elections.slice().sort((a,b)=>b.date.localeCompare(a.date));$('#election').innerHTML=electionOptions();await loadSelection()}
  catch(err){$('#content').innerHTML='<div class="empty">No se pudo abrir el índice electoral. Abre la carpeta completa en un navegador actualizado.</div>';$('#network').textContent='Error al leer el archivo';console.error(err)}
})();

