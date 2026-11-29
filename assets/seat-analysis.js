'use strict';

// Sin total publicado, las cotas abarcan el redondeo y el truncado a dos
// decimales. Ambas se usan en todo el cálculo.
function validVoteBounds(scope, parties) {
  const listed = parties.reduce((total,p) => total+p.votes,0);
  if (Number.isSafeInteger(scope.valid) && scope.valid >= listed &&
      (!current() || (Number.isSafeInteger(scope.blank) && scope.valid === listed + scope.blank))) {
    return [scope.valid,scope.valid];
  }
  let min = listed;
  let max = Infinity;
  for (const {votes,pct:share} of parties) {
    if (!votes || !Number.isFinite(share) || share < 0 || share > 100) continue;
    const scaled = Math.round(200 * share);
    min = Math.max(min,Math.ceil(votes*20000/(scaled+2)));
    if (scaled > 1) max = Math.min(max,Math.floor(votes*20000/(scaled-1)));
  }
  return Number.isSafeInteger(max) && min<=max ? [min,max] : null;
}

function electionSeats(parties,houseSize,valid,threshold) {
  const quotients=[];
  for (const party of parties) {
    if (!party.votes || 100*party.votes < threshold*valid) continue;
    for (let divisor=1;divisor<=houseSize;divisor++) quotients.push({party,divisor});
  }
  quotients.sort((a,b)=>b.party.votes*a.divisor-a.party.votes*b.divisor ||
    b.party.votes-a.party.votes || a.party.id.localeCompare(b.party.id,'es'));
  return quotients.slice(0,houseSize);
}

function extraVotes(party,divisor,parties,houseSize,targetBase,rivalBase,threshold) {
  if (divisor>houseSize) return null;
  const slotsAhead=houseSize-divisor;
  function wins(extra) {
    const votes=party.votes+extra;
    if (votes===0 || 100*votes<threshold*(targetBase+extra))return false;
    let ahead=0;
    for (const rival of parties) {
      if (rival.id===party.id || !rival.votes || 100*rival.votes<threshold*(rivalBase+extra)) continue;
      const numerator=rival.votes*divisor;
      ahead+=Math.floor((numerator-1)/votes);
      if (numerator%votes===0 && rival.votes>=votes) ahead++;
      if (ahead>slotsAhead) return false;
    }
    return true;
  }
  // Un cociente empatado con el mismo voto total queda sujeto a sorteo.
  // Pedimos los votos suficientes para ganar incluso con ese desempate en contra.
  let low=0;
  let high=Math.max(targetBase,rivalBase)*(houseSize+1)+1;
  if(!wins(high))return null;
  while(low+1<high){
    const mid=Math.floor((low+high)/2);
    if(wins(mid))high=mid;else low=mid;
  }
  return high;
}

function districtSeatAnalysis(id,scope) {
  if (!id.startsWith('PR') || !scope || S.date<'1986-06-22' ||
      !Number.isSafeInteger(scope.seats) || scope.seats<1 || !scope.parties?.length ||
      scope.parties.some(p=>!Number.isSafeInteger(p.votes) || p.votes<0)) return null;
  const parties=scope.parties.map(p=>({...p,id:String(p.id)}));
  const singleCity=id==='PR51'||id==='PR52';
  const threshold=singleCity?0:3;
  const listed=parties.reduce((total,p)=>total+p.votes,0);
  const limits=singleCity?[listed,listed]:validVoteBounds(scope,parties);
  if(!limits || !limits[0])return null;
  const [min,max]=limits;
  const houseSize=scope.seats;
  const lower=electionSeats(parties,houseSize,min,threshold);
  const upper=max===min?lower:electionSeats(parties,houseSize,max,threshold);
  if(lower.length!==houseSize || lower.some((seat,i)=>seat.party.id!==upper[i]?.party.id))return null;
  const byParty=new Map();
  for(const {party} of lower)byParty.set(party.id,(byParty.get(party.id)||0)+1);
  // En algunas mesas la cifra de votos y el reparto llegan con desfase.
  // Se omiten esos ámbitos hasta que el reparto se reconcilia con los votos.
  if(parties.some(p=>!Number.isSafeInteger(p.seats) || p.seats!==(byParty.get(p.id)||0)))return null;

  const margins=parties.flatMap(party=>{
    const divisor=party.seats+1;
    const a=extraVotes(party,divisor,parties,houseSize,min,max,threshold);
    const b=max===min?a:extraVotes(party,divisor,parties,houseSize,max,min,threshold);
    return a==null||b==null?[]:[{party,min:a,max:b}];
  }).sort((a,b)=>a.min-b.min||a.max-b.max||b.party.votes-a.party.votes);
  return margins.length?{margins,last:lower.at(-1).party}:null;
}

const blocKeys={
  left:new Set(['PSOE','PSC','PSEEE','PSEEEPSOE','PSOEMES','PSCPSOE','SDP',
    'SUMAR','FAMPLIO','FA','FRENTEAMPLIO','COMUNS','COMUNSFAMPLI','COMUNSFAMPLIO','PODEMOS','UNIDASPODEMOS','UNIDOSPODEMOS','UP',
    'IU','IZQUIERDAUNIDA','PCE','PSUC','ERC','EHBILDU','BILDU','ERCEHBILDU','BNG','AA','ADELANTEANDALUCIA',
    'COMPROMIS','COMPFV','COMPROMISFRONTVALENCIA','CUP','CUPPR','AMAIUR','ICV','EQUO','PCTE']),
  right:new Set(['PP','PPE','PPSV','PPUPN','UPNPP','PPFORO','FOROPP','PPPAR','AP','APPDP','APDP','APPL','CP',
    'ALIANZAPOPULAR','VOX','UPN','SALF','SEACABOLAFIESTA','FEDLASJONS','FEDELASJONS','FN','FUERZANUEVA'])
};
function caucusOf(party) {
  const marks=[party.id,party.label].filter(Boolean).map(label=>nameKey({label}));
  for(const [bloc,aliases] of Object.entries(blocKeys))if(marks.some(mark=>aliases.has(mark)))return bloc;
  if(marks.some(mark=>mark.startsWith('FRENTEAMPLIO')||mark.startsWith('ADELANTEANDALUCIA')))return 'left';
  return 'other';
}
function blocGap(gap,unit){
  if(gap==null)return '—';
  return gap===0?'Empate · 0 '+unit:(gap>0?'Derecha':'Izquierda')+' +'+number(Math.abs(gap))+' '+unit;
}

function blocSummary(scope) {
  const all=paintParties(scope.parties);
  if(!hasResults(scope))return '';
  const marks=S.chamber==='senado';
  const votesPublished=all.every(p=>Number.isSafeInteger(p.votes));
  const blocs=[{key:'left',label:'Izquierda',className:'seat-left'},
    {key:'right',label:'Derecha',className:'seat-right'},
    {key:'other',label:'Sin clasificar',className:'seat-other'}];
  for(const bloc of blocs){
    const parties=all.filter(p=>caucusOf(p)===bloc.key);
    bloc.seats=parties.reduce((n,p)=>n+(p.seats||0),0);
    bloc.votes=votesPublished?parties.reduce((n,p)=>n+p.votes,0):null;
    bloc.names=parties.filter(p=>p.seats>0 || p.votes>0).map(partyLabel);
  }
  const [left,right]=blocs;
  const voteDelta=votesPublished?right.votes-left.votes:null;
  const seatDelta=right.seats-left.seats;
  const rows=blocs.map(bloc=>'<tr><th scope="row"><i class="bloc-dot '+bloc.className+'"></i>'+bloc.label+'</th><td>'+trackedText(bloc.votes,bloc.key+'Votes')+'</td><td>'+number(bloc.seats)+'</td></tr>').join('');
  const names=blocs.map(bloc=>'<li><b>'+bloc.label+'</b> · '+E(bloc.names.join(', ')||'Ninguna en este envío')+'</li>').join('');
  return '<section class="card card-pad seat-blocs"><div class="card-top"><div><h2>Izquierda y derecha</h2><p class="card-sub">'+E(scopeName())+' · '+E(chamberName())+'</p></div></div>'+
    '<div class="seat-differences"><div><small>Ventaja en escaños</small><strong>'+blocGap(seatDelta,'escaños')+'</strong></div><div><small>Ventaja en '+(marks?'marcas':'votos')+'</small><strong'+trackValue('voteGap')+'>'+blocGap(voteDelta,marks?'marcas':'votos')+'</strong></div></div>'+
    '<div class="table-scroll"><table class="result-table seat-bloc-table"><thead><tr><th scope="col">Bloque</th><th scope="col">'+(marks?'Marcas':'Votos')+'</th><th scope="col">Escaños</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    (!votesPublished?'<p class="microcopy">El envío actual incluye escaños. Las marcas agrupadas aún no figuran en la fuente.</p>':'')+
    '<details class="seat-method" id="bloc-method"><summary>Agrupación de candidaturas</summary><p>Izquierda y derecha incluyen sus espacios de centroizquierda y centroderecha. Las listas sin clasificación aquí aparecen por separado. Esta suma no equivale a un pacto.</p><ul>'+names+'</ul></details></section>';
}

function marginLabel(margin) {
  return '+'+number(margin.min)+(margin.max===margin.min?'':'–'+number(margin.max));
}
function seatMarginPanel() {
  if(S.chamber!=='congreso')return '';
  const province=S.area.startsWith('PR');
  const areas=Object.entries(S.doc?.areas||{}).filter(([id])=>id.startsWith('PR')&&
    (province?id===S.area:S.area==='ES'||window.ELECTION_MAP?.provinces.some(p=>'PR'+p.id===id&&'CA'+p.ccaa===S.area)));
  const analyses=areas.map(([id,scope])=>({id,scope,analysis:districtSeatAnalysis(id,scope)})).filter(row=>row.analysis);
  const district=province?analyses[0]?.analysis:null;
  let body='<div class="empty">A la espera de un recuento provincial coherente de votos y escaños.</div>';
  if(S.date<'1986-06-22')body='<div class="empty">Cálculo disponible para las convocatorias del Congreso desde 1986.</div>';
  if(district){
    const rows=district.margins.map(({party,min,max})=>'<tr><td>'+E(partyLabel(party))+'</td><td>'+number(party.seats)+'</td><td><strong>'+marginLabel({min,max})+'</strong></td></tr>').join('');
    body='<p class="microcopy seat-last">Último escaño del reparto actual · <b>'+E(partyLabel(district.last))+'</b></p><div class="table-scroll"><table class="result-table seat-margin-table"><thead><tr><th scope="col">Candidatura</th><th scope="col">Escaños</th><th scope="col">Votos extra</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }
  if(!province&&analyses.length){
    const rows=analyses.sort((a,b)=>a.analysis.margins[0].min-b.analysis.margins[0].min).map(({id,scope,analysis})=>{
      const m=analysis.margins[0];
      return '<tr><td><button class="count-area" data-action="count-scope" data-area="'+E(id)+'">'+E(scope.name)+'</button></td><td>'+E(partyLabel(m.party))+'</td><td><strong>'+marginLabel(m)+'</strong></td></tr>';
    }).join('');
    body='<p class="microcopy seat-last">'+number(analyses.length)+' de '+number(areas.length)+' circunscripciones con cálculo disponible.</p><div class="table-scroll"><table class="result-table seat-margin-table"><thead><tr><th scope="col">Circunscripción</th><th scope="col">Candidatura</th><th scope="col">Votos extra</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  }
  const title=province?'Votos para el siguiente escaño':'Escaños más disputados';
  return '<section class="card card-pad seat-margins"><h2>'+title+'</h2><p class="card-sub">'+
    (province?'Votos adicionales necesarios si los demás votos se mantienen.':'La candidatura más cercana al siguiente escaño en cada circunscripción.')+'</p>'+body+
    '<details class="seat-method" id="margin-method"><summary>Cómo se calcula</summary><p>Mantiene fijos los votos de las demás listas y vuelve a aplicar D’Hondt y el umbral del 3 %. En Ceuta y Melilla gana la lista más votada. Si los porcentajes redondeados cambian el resultado, se muestra un intervalo. Es un margen del recuento publicado.</p><p><a href="https://www.boe.es/buscar/act.php?id=BOE-A-1985-11672#a163" target="_blank" rel="noopener">Artículo 163 de la ley electoral</a></p></details></section>';
}
