'use strict';
const LIVE='2026-11-29', LAST='2023-07-23';
const $=selector=>document.querySelector(selector);
const dateLabel=(date,options)=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',...options}).format(new Date(date.length===10?date+'T12:00:00Z':date));
const shortDate=d=>dateLabel(d,{day:'numeric',month:'short',year:'numeric'}).replaceAll('.','');
const longDate=d=>dateLabel(d,{day:'numeric',month:'long',year:'numeric'});
const timeLabel=d=>d&&Number.isFinite(Date.parse(d))?dateLabel(d,{hour:'2-digit',minute:'2-digit'}):'—';
const fullStamp=d=>d&&Number.isFinite(Date.parse(d))?dateLabel(d,{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const chamberName=()=>S.chamber==='congreso'?'Congreso':'Senado';
const current=()=>S.date===LIVE;
const lastOf=a=>a?.length?a.at(-1):null;
const blankArea={name:'España',parties:[],advances:[],seats:null,census:null,voters:null,turnout:null,blank:null,invalid:null,valid:null,counted:null};
const S={date:LIVE,chamber:'congreso',area:'ES',tab:'resumen',index:[],doc:null,ref:null,refDate:LAST,mode:'snapshot',snapshot:null,viewToken:0,refreshToken:0,mapMode:'participacion',search:'',sort:'seats',pacts:new Set(),municipal:null,municipalId:'',municipalToken:0,loading:false};
const archives=new Map(),liveCache={};
let offlinePromise;
async function localData(path){
  const key=path.replace(/^data\/archive\//,'').replace(/\.json$/,'');
  if(location.protocol!=='file:'){
    try{const resp=await fetch(path);if(!resp.ok)throw Error(resp.status);return await resp.json()}catch(err){if(!window.OfflineArchive&&!offlinePromise)console.warn('Leyendo la copia local del archivo',err)}
  }
  if(!offlinePromise)offlinePromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='data/offline.js';s.onload=resolve;s.onerror=reject;document.head.append(s)});
  await offlinePromise;
  const b64=window.OfflineArchive?.[key];if(!b64)throw Error('Convocatoria no disponible');
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
function archive(id,chamber){
  const key=id+'-'+chamber;
  if(!archives.has(key))archives.set(key,localData('data/archive/'+key+'.json').catch(err=>{archives.delete(key);throw err}));
  return archives.get(key)
}
function liveDoc(snap){
  const areas={};
  function setArea(key,a){if(!a)return;areas[key]={...blankArea,...a,id:key,seats:a.totalSeats??null,blank:a.blankVotes??null,invalid:a.nullVotes??null,valid:Number.isFinite(a.voters)&&Number.isFinite(a.nullVotes)?a.voters-a.nullVotes:null,parties:(a.parties||[]).map(p=>({...p,label:p.label||p.name||p.id})),advances:orderedAdv(a.advances)}}
  setArea('ES',snap?.national);for(const a of snap?.regions||[])setArea('CA'+a.id,a);for(const a of snap?.provinces||[])setArea('PR'+a.id,a);
  if(!areas.ES)areas.ES={...blankArea,seats:S.chamber==='congreso'?350:209};
  return {date:LIVE,chamber:S.chamber,areas,source:snap?.source}
}
function orderedAdv(list){return (list||[]).filter(p=>Number.isFinite(p.hour)&&Number.isFinite(p.pct)&&p.pct>=0&&p.pct<=100).sort((a,b)=>a.hour-b.hour)}
const area=()=>S.doc?.areas?.[S.area]||{...blankArea,name:S.ref?.areas?.[S.area]?.name||'Ámbito seleccionado'};
const refArea=()=>S.ref?.areas?.[S.area]||null;
const hasResults=a=>!!a?.parties?.some(p=>p.seats>0||p.votes>0);
function displayedArea(){const a=area(),r=refArea();return current()&&!hasResults(a)&&hasResults(r)?{a:r,date:S.refDate,fallback:true}:{a,date:S.date,fallback:false}}
function latestTurn(a){return current()?(Number.isFinite(a.turnout)&&a.counted>0?a.turnout:lastOf(orderedAdv(a.advances))?.pct??null):a.turnout}
function nowInMadrid(){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  return {date:parts.year+'-'+parts.month+'-'+parts.day,hour:+parts.hour+parts.minute/60}
}
function estimate(a){
  if(!current()||a.counted>0)return null;
  const q=orderedAdv(a.advances),last=lastOf(q),now=nowInMadrid();if(!last||now.date!==LIVE)return null;
  const prev=q.at(-2)||{hour:9,pct:0},isCanary=S.area==='CA05'||['PR35','PR38'].includes(S.area);
  const hour=Math.min(20,now.hour-(isCanary?1:0));
  if(hour<last.hour||last.hour<=prev.hour)return null;
  const slope=Math.max(0,(last.pct-prev.pct)/(last.hour-prev.hour));
  return {hour,pct:Math.min(100,last.pct+(hour-last.hour)*slope),cut:last.hour,atClose:hour===20}
}
function scopeName(){return S.area==='ES'?'Total nacional':area().name}
function selectedMark(test){return test?' selected':''}
function option(value,name,sel){return '<option value="'+E(value)+'"'+selectedMark(value===sel)+'>'+E(name)+'</option>'}
function field(id,title,options,ico='map'){return '<div class="field">'+icon(ico)+'<select id="'+id+'" aria-label="'+E(title)+'">'+options+'</select>'+icon('chevron')+'</div>'}
const safeUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'?E(url.href):'#'}catch{return '#'}};
function showToast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>el.classList.remove('show'),3200)}
function displayDialog(title,body){$('#dialog-inner').innerHTML='<div class="section-head" style="margin-top:0"><h2>'+E(title)+'</h2><button class="icon-btn" data-action="close" aria-label="Cerrar">'+icon('close')+'</button></div>'+body;$('#dialog').showModal()}
function electionOptions(){return [LIVE,...S.index.map(e=>e.date)].map(d=>option(d,dateLabel(d,{day:'numeric'})+dateLabel(d,{month:'long'})[0].toUpperCase()+' · '+d.slice(0,4),S.date)).join('')}
function yearPic(d){return d?.slice(0,4)||'—'}
function archiveDialog(){
  const grid=S.index.map(e=>'<button class="hist-entry '+(S.date===e.date?'active':'')+'" data-date="'+E(e.date)+'"><b>'+yearPic(e.date)+'</b><small>'+E(dateLabel(e.date,{day:'numeric',month:'long'}))+'</small></button>').join('');
  displayDialog('Archivo histórico','<p class="secondary">Elige una convocatoria para explorar sus resultados por cámara y territorio.</p><div class="hist-grid">'+grid+'</div>')
}
function sourcesDialog(){
  const ref=window.REFERENCE_2023?.sources||[];
  displayDialog('Fuentes y metodología','<article class="method"><h3>Datos del 29N</h3><p>El panel consulta los resultados provisionales difundidos por RTVE a partir del Ministerio del Interior y los avances territoriales recopilados por Mapa Electoral. La hora del dato y la de consulta aparecen por separado. Si una fuente deja de responder se conserva la última lectura disponible.</p><ul><li><a href="https://resultados.29neleccionesgenerales.com/" target="_blank" rel="noopener">Portal oficial del Ministerio del Interior</a></li><li><a href="https://resultados-elecciones.rtve.es/" target="_blank" rel="noopener">Resultados electorales de RTVE</a></li><li><a href="https://mapaelectoral.es/elecciones/resultados-elecciones-generales-2026/" target="_blank" rel="noopener">Datos de la jornada de Mapa Electoral</a></li></ul><h3>Estimación a la hora de consulta</h3><p>Se parte del último porcentaje publicado y se prolonga el ritmo, en puntos por hora, entre los dos últimos avances. Con un único avance se toma como referencia la apertura a las 09:00. El cálculo se limita al 100 % y a las 20:00 de referencia. Al comenzar el escrutinio, la cifra publicada sustituye a la estimación.</p><p>Las afluencias de última hora y el voto por correo pueden cambiar el resultado final. El reloj usa la hora peninsular, con ajuste para Canarias al consultar sus territorios. El total nacional utiliza las 20:00 peninsulares como límite del modelo.</p><h3>Archivo y comparaciones</h3><p>Los resultados históricos proceden de Infoelectoral. El porcentaje de voto al Congreso usa votos válidos, incluidos los votos en blanco. En el Senado, las marcas a candidatos se contabilizan separadamente y un votante puede realizar varias. Los escaños del Senado son los de elección directa. Los cambios de partido se comparan por sigla.</p><p>Los avances horarios reflejan el voto presencial. El cierre provisional del 23J incluye el voto por correo de residentes. El archivo definitivo incorpora el voto exterior y las rectificaciones. Estos porcentajes pueden diferir.</p><ul><li><a href="https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/" target="_blank" rel="noopener">Descargas de Infoelectoral</a></li>'+ref.filter(s=>['video','cierre','metodologia'].includes(s.id)).map(s=>'<li><a href="'+safeUrl(s.url)+'" target="_blank" rel="noopener">'+E(s.name)+'</a></li>').join('')+'</ul><h3>Territorio y escaños</h3><p>El mapa utiliza la división provincial actual del IGN. En el Senado se muestran agregados provinciales cuando existen en la fuente. El simulador suma únicamente los escaños elegidos de la cámara y convocatoria indicadas.</p></article>')
}
function chooseStored(chamber){
  const embedded=window.LIVE_SNAPSHOT?.[chamber];let stored;
  try{stored=JSON.parse(localStorage.getItem('pulso.29N.v1.'+chamber)||'null')}catch{}
  return stored?.national&&Date.parse(stored.updatedAt)>=Date.parse(embedded?.updatedAt||0)?stored:embedded
}
async function loadSelection(){
  cancelAutoRefresh();
  const token=++S.viewToken;S.refreshToken++;S.loading=false;$('#refresh').classList.remove('refreshing');
  const date=S.date,chamber=S.chamber;
  const idx=S.index.findIndex(e=>e.date===date),prev=current()?LAST:S.index[idx+1]?.date;
  S.refDate=prev;$('#content').setAttribute('aria-busy','true');
  try{
    const [doc,ref]=await Promise.all([current()?Promise.resolve(null):archive(date,chamber),prev?archive(prev,chamber):Promise.resolve(null)]);
    if(token!==S.viewToken)return;
    S.ref=ref;
    if(current()){S.snapshot=liveCache[chamber]||chooseStored(chamber);S.mode=S.snapshot?'snapshot':'waiting';S.doc=liveDoc(S.snapshot);rememberPublished(S.doc)}
    else {S.doc=doc;S.snapshot=null;S.mode='archive'}
    if(!S.doc.areas[S.area]&&!S.ref?.areas[S.area])S.area='ES';
    render(true);
    if(current())void refresh()
  }catch(err){if(token!==S.viewToken)return;$('#content').innerHTML='<div class="empty">No se pudo abrir el archivo de esta convocatoria. <button class="tiny-link" data-action="refresh">Reintentar</button></div>';$('#network').textContent='Archivo pendiente de lectura';$('#content').removeAttribute('aria-busy');console.error(err)}
}
async function refresh(manual=false){
  if(!current()){if(manual){await loadSelection();showToast('Archivo histórico consultado')}return}
  if(S.loading)return;
  cancelAutoRefresh();
  S.lastRefreshAt=Date.now();
  S.loading=true;$('#refresh').classList.add('refreshing');
  const token=++S.refreshToken,ch=S.chamber;
  try{
    if(!window.PulseLive)throw Error('Canal no disponible');
    const snap=await window.PulseLive.fetchSnapshot(ch,S.snapshot);
    if(token!==S.refreshToken||!current()||ch!==S.chamber)return;
    if(!snap?.national)throw Error('Lectura incompleta');
    S.snapshot=liveCache[ch]=snap;S.doc=liveDoc(snap);S.mode=snap.partial?'partial':'live';
    rememberPublished(S.doc);
    try{localStorage.setItem('pulso.29N.v1.'+ch,JSON.stringify(snap))}catch{}
    render();if(manual)showToast(snap.partial?'Lectura parcial actualizada':'Consulta completada')
  }catch(err){if(token!==S.refreshToken)return;S.mode='offline';render();if(manual)showToast('Fuente sin conexión. Se conserva la última lectura.')}
  finally{if(token===S.refreshToken){S.loading=false;$('#refresh').classList.remove('refreshing');scheduleAutoRefresh()}}
}
function renderStatus(){
  const m=S.mode;
  const info={archive:['Archivo histórico','Resultados de la convocatoria'],live:['Seguimiento en vivo','Consulta automática cada '+activeRefreshInterval()+' s'],partial:['Cobertura parcial','Se conservan las últimas cifras disponibles'],snapshot:['Última lectura guardada','Consultando las fuentes'],offline:['Sin conexión a la fuente','Última lectura disponible'],waiting:['Esperando datos','Consultando las fuentes']}[m];
  const checkedAt=S.snapshot?.checkedAt;
  const checkedTime=Number.isFinite(Date.parse(checkedAt))?
    dateLabel(checkedAt,{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
  $('#network').innerHTML='<span class="state-mark '+(m==='archive'?'archive':['partial','offline','snapshot'].includes(m)?'warn':'')+'"></span><strong>'+info[0]+'</strong><span>·</span><span>'+info[1]+'</span><span class="stamp">'+icon('clock')+(current()?'Dato '+E(fullStamp(S.snapshot?.updatedAt))+' · Consulta '+E(checkedTime):'Archivo de Infoelectoral')+'</span>'
}
const numberHistory=new Map();
function animateNumber(el,key,value,decimals){
  if(!Number.isFinite(value)){el.textContent='—';numberHistory.delete(key);return}
  const old=numberHistory.get(key);numberHistory.set(key,value);
  const fmt=decimals?pfmt:nfmt;
  if(old==null||old===value||(liveValueMode==='estimated'&&el.dataset.liveField)||matchMedia('(prefers-reduced-motion: reduce)').matches){el.textContent=fmt.format(value);return}
  const start=performance.now(),duration=650;
  function run(t){if(!el.isConnected)return;const f=Math.min(1,(t-start)/duration);el.textContent=fmt.format(decimals?old+(value-old)*(1-Math.pow(1-f,3)):Math.round(old+(value-old)*(1-Math.pow(1-f,3))));if(f<1)requestAnimationFrame(run)}requestAnimationFrame(run)
}
function renderKpis(){
  const a=area(),isLive=current(),adv=lastOf(orderedAdv(a.advances)),est=estimate(a),published=latestTurn(a),counted=isLive?a.counted:100,ref=refArea();
  const total=a.seats??(S.area==='ES'?(S.chamber==='congreso'?350:209):null);
  const data=[
    {label:'Participación',v:published,unit:'%',icon:'people',color:'#087b60',tint:'#dff4e9',foot:isLive?(a.counted>0?'Participación del recuento':adv?'Avance de las '+adv.hour+':00':'Avance pendiente'):'Sobre el censo total'},
    isLive?{label:'Participación estimada',v:est?.pct,unit:'%',icon:'trend',color:'#5366b7',tint:'#ebedfb',foot:est?(est.atClose?'Estimación al cierre':'Estimación a esta hora'):(a.counted>0?'Escrutinio en curso':'Sin ventana de estimación')}:{label:'Votantes',v:a.voters,icon:'ballot',color:'#5366b7',tint:'#ebedfb',foot:'Papeletas contabilizadas'},
    {label:'Escaños '+(isLive?'en juego':'elegidos'),v:total,icon:'building',color:'#4d7299',tint:'#e6eff9',foot:S.chamber==='congreso'?'Congreso de los Diputados':'Senadores de elección directa'},
    {label:'Escrutinio',v:counted,unit:'%',icon:'pie',color:'#ab753b',tint:'#fcf0df',foot:isLive?counted>0?'Recuento provisional':'Pendiente de recuento':'Recuento histórico cerrado'}
  ];
  $('#kpis').innerHTML=data.map((x,i)=>'<article class="kpi" style="--tile:'+x.color+';--tint:'+x.tint+'"><div class="kpi-label"><span class="icon-tile">'+icon(x.icon)+'</span>'+x.label+'</div><div class="kpi-value"><span id="value'+i+'"></span>'+(x.unit&&Number.isFinite(x.v)?'<span class="unit">'+x.unit+'</span>':'')+'</div><div class="kpi-foot">'+x.foot+'</div></article>').join('');
  data.forEach((v,i)=>{
    const node=$('#value'+i);
    if(isLive&&Number.isFinite(v.v)&&(i===0||i===3)&&(i===3||a.counted>0)){
      node.dataset.liveField=i===0?'turnout':'counted';
      node.dataset.liveArea=S.area;
      node.dataset.percent='1';
    }
    animateNumber(node,v.label,v.v,!!v.unit);
  })
}
function changeDate(date){
  if(date!==LIVE&&!S.index.some(e=>e.date===date))return;
  S.date=date;S.pacts.clear();S.search='';S.municipal=null;$('#election').value=date;void loadSelection()
}
function render(animate=false){
  const a=area();$('#title-year').textContent=yearPic(S.date);$('#election-date').textContent=longDate(S.date);$('#territory-caption').textContent=scopeName();$('#election').value=S.date;
  $('#nav-panel').classList.toggle('chosen',current());$('#nav-archive').classList.toggle('chosen',!current());
  document.querySelectorAll('[data-chamber]').forEach(el=>el.setAttribute('aria-pressed',String(S.chamber===el.dataset.chamber)));
  renderNavigation();
  renderStatus();
  if(S.tab!=='ajustes'){
    if(S.tab!=='historia')renderKpis();
    renderContent(animate);
  }
  updateLiveReadout();
  document.title=chamberName()+' '+yearPic(S.date)+' · '+a.name+' | Pulso Electoral'
}
function renderNavigation(){
  const settingsOpen=S.tab==='ajustes';
  $('#settings-host').hidden=!settingsOpen;
  $('#content').hidden=settingsOpen;
  $('#kpis').hidden=settingsOpen||S.tab==='historia';
  showValueModes();
  for(const button of document.querySelectorAll('[data-tab]')){
    const selected=button.dataset.tab===S.tab;
    button.classList.toggle('selected',selected);
    if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
}
function renderContent(animate=false){
  const el=$('#content');
  const active=document.activeElement,id=active?.id,selection=typeof active?.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null;
  const openDetails=!animate?[...el.querySelectorAll('.seat-method[open]')].map(node=>node.id):[];
  const countTables=['#count-party-table','.territory-count','.seat-margins'].map(selector=>{
    const wrapper=el.querySelector(selector)?.querySelector('.table-scroll')||el.querySelector(selector)?.closest('.table-scroll');
    return [selector,!animate&&wrapper?[wrapper.scrollLeft,wrapper.scrollTop]:null];
  });
  if(S.tab==='resumen')el.innerHTML=summaryPanel();
  if(S.tab==='resultados')el.innerHTML=resultsPanel();
  if(S.tab==='escrutinio')el.innerHTML=scrutinyPanel();
  if(S.tab==='territorio')el.innerHTML=territoryPanel();
  if(S.tab==='participacion')el.innerHTML=participationPanel();
  if(S.tab==='pactos')el.innerHTML=pactPanel();
  if(S.tab==='historia')el.innerHTML=historyPanel();
  for(const detailId of openDetails){
    const detail=document.getElementById(detailId);
    if(detail)detail.open=true;
  }
  for(const wrapper of el.querySelectorAll('.table-scroll')){
    const title=wrapper.closest('.card')?.querySelector('h2,h3')?.textContent;
    wrapper.tabIndex=0;
    wrapper.setAttribute('role','region');
    wrapper.setAttribute('aria-label',title?'Tabla · '+title:'Tabla de resultados');
  }
  for(const [selector,scroll] of countTables){
    if(!scroll)continue;
    const node=el.querySelector(selector);
    const wrapper=node?.querySelector('.table-scroll')||node?.closest('.table-scroll');
    wrapper?.scrollTo(...scroll);
  }
  if(id&&el.querySelector('#'+CSS.escape(id))){const next=document.getElementById(id);next.focus({preventScroll:true});if(selection&&next.setSelectionRange)next.setSelectionRange(...selection)}
  el.querySelectorAll('[data-animated-value]').forEach(node=>animateNumber(node,node.dataset.numKey,Number(node.dataset.animatedValue),node.dataset.percent==='1')); el.setAttribute('aria-busy','false');if(animate){el.classList.remove('enter');void el.offsetWidth;el.classList.add('enter')}
}
function gotoTab(tab){
  if(!['resumen','resultados','escrutinio','territorio','participacion','pactos','ajustes','historia'].includes(tab))return;
  if(S.tab==='historia'&&tab!=='historia')stopReplay();
  S.tab=tab;
  if(location.hash!=='#'+tab)history.replaceState(null,'','#'+tab);
  if(S.doc)render(true);else renderNavigation();
}
function setArea(id){S.area=id;S.search='';S.pacts.clear();S.municipal=null;S.municipalId='';S.municipalToken++;render(true)}

