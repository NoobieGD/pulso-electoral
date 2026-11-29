'use strict';
const nfmt = new Intl.NumberFormat('es-ES',{useGrouping:'always'});
const pfmt = new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
const number = value => Number.isFinite(value) ? nfmt.format(value) : '—';
const pct = value => Number.isFinite(value) ? pfmt.format(value)+' %' : '—';
const escapeText = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const E = escapeText;
const partyPalette = [
  [/^(PP($|[- /+])|PARTIDO POPULAR|P\.P\.)/,'#4397ed'],[/^(PSOE|PSE-|PSC|P\.S\.O\.E\.)/,'#ee535a'],
  [/^VOX/i,'#83bf47'],[/SUMAR/i,'#ec539c'],[/PODEM|UNIDAS P|UNIDOS P/i,'#995ebb'],
  [/ESQUERRA|^ERC/i,'#eabc4e'],[/JUNTS|JxCAT/i,'#39b7ac'],[/BILDU/i,'#b1c84a'],[/PNV|EAJ/i,'#348b64'],
  [/^BNG|BLOQUE NACIONALISTA GALEGO/i,'#75bad7'],[/^CCa?$|^CC[-+ /]|COALICIÓN CANARIA/i,'#e6c956'],
  [/^UPN|UNIÓN DEL PUEBLO NAVARRO/i,'#d57886'],[/^UCD|UNIÓN DE CENTRO DEMOCRÁTICO/i,'#6ba756'],
  [/CIUDADANOS|^C['’]?s($|-)/i,'#f29049'],[/^IU|IZQUIERDA UNIDA|^PCE/i,'#b64b56'],
  [/^AP($|-)|ALIANZA POPULAR/i,'#5583b7'],[/^CiU|CONVERGÈNCIA I UNIÓ/i,'#558bb9']
];
function partyColor(p){const label=String(p.label||p.id||p.name||'');const rule=partyPalette.find(([r])=>r.test(label.toUpperCase())||r.test(String(p.name).toUpperCase()));if(rule)return rule[1];let h=0;for(const c of label)h=(h*31+c.charCodeAt(0))>>>0;return 'hsl('+h%360+' 42% 57%)'}
function partyLabel(p){return p.label||p.id||p.name}
function paintParties(list){return [...(list||[])].map(p=>({...p,color:partyColor(p)})).sort((a,b)=>(b.seats??0)-(a.seats??0)||(b.votes??0)-(a.votes??0))}
function hemicycle(parties,total){
  if(!total)return '';
  const seats=parties.filter(p=>p.seats>0);
  const bands=Math.min(8,Math.max(1,Math.round(Math.sqrt(total)/2.5)));
  const radii=Array.from({length:bands},(_,i)=>bands===1?130:80+i*80/(bands-1));
  const sum=radii.reduce((a,b)=>a+b,0);
  const fractions=radii.map(r=>total*r/sum);
  const counts=fractions.map(Math.floor);
  const remaining=total-counts.reduce((a,b)=>a+b,0);
  fractions.map((f,i)=>[f-counts[i],i]).sort((a,b)=>b[0]-a[0]).slice(0,remaining).forEach(([,i])=>counts[i]++);
  const dots=[];
  counts.forEach((count,row)=>{for(let i=0;i<count;i++){const angle=Math.PI-((i+.5)/count)*Math.PI;dots.push({angle,row,x:180+Math.cos(angle)*radii[row],y:168-Math.sin(angle)*radii[row]})}});
  dots.sort((a,b)=>b.angle-a.angle||a.row-b.row);
  let pos=0;
  const dotR=Math.min(6,Math.max(2.4,Math.PI*sum/total*.41));
  const groups=[...seats,{id:'unassigned',label:'Pendientes',seats:Math.max(0,total-seats.reduce((a,b)=>a+b.seats,0)),color:'#49616b'}].filter(p=>p.seats>0).map(p=>{
    const group=dots.slice(pos,pos+p.seats);pos+=p.seats;
    return '<g data-party="'+E(String(p.id))+'" fill="'+E(p.color)+'"><title>'+E(partyLabel(p))+' · '+number(p.seats)+' escaños</title>'+group.map(d=>'<circle cx="'+d.x.toFixed(2)+'" cy="'+d.y.toFixed(2)+'" r="'+dotR.toFixed(2)+'"/>').join('')+'</g>'
  });
  return '<svg class="hemi-svg" viewBox="0 0 360 181" aria-label="Hemiciclo de '+number(total)+' escaños" role="img"><path d="M13 168a167 167 0 0 1 334 0" fill="none" stroke="#779298" stroke-opacity=".24" stroke-dasharray="1 4"/>'+groups.join('')+'<text class="hemi-total" x="180" y="148" text-anchor="middle">'+number(total)+'</text><text class="hemi-label" x="180" y="165" text-anchor="middle">ESCAÑOS</text></svg>'
}
function lineChart(current,comparison,estimate,year,prevYear){
  const isPresent=current.length>0||comparison.length>0;
  if(!isPresent)return '<div class="empty">No hay avances horarios para este ámbito.</div>';
  const W=490,H=184,L=42,R=18,T=19,B=29;
  const max=Math.min(100,Math.max(80,Math.ceil(Math.max(0,...[...current,...comparison,...(estimate?[estimate]:[])].map(p=>p.pct))/20)*20));
  const x=h=>L+(W-L-R)*(h-9)/11, y=p=>H-B-(H-B-T)*p/max;
  const point=p=>x(p.hour).toFixed(1)+' '+y(p.pct).toFixed(1);
  const path=pts=>'M'+pts.map(point).join(' L');
  const baseline={hour:9,pct:0};
  let svg='<defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#17a580" stop-opacity=".2"/><stop offset="100%" stop-color="#17a580" stop-opacity=".02"/></linearGradient></defs>';
  for(let i=0;i<=max;i+=20){svg+='<path d="M'+L+' '+y(i)+'H'+(W-R)+'" stroke="#dce5e4" stroke-dasharray="3 4"/><text class="axis-label" x="'+(L-8)+'" y="'+(y(i)+4)+'" text-anchor="end">'+i+' %</text>'}
  for(const h of [9,12,14,16,18,20])svg+='<text class="axis-label" x="'+x(h)+'" y="'+(H-6)+'" text-anchor="middle">'+(h===20?'Cierre':String(h).padStart(2,'0')+' h')+'</text>';
  if(comparison.length){svg+='<path d="'+path([baseline,...comparison])+'" fill="none" stroke="#9ca9b7" stroke-width="2.3" stroke-dasharray="5 4"/>';for(const p of comparison)svg+='<circle cx="'+x(p.hour)+'" cy="'+y(p.pct)+'" r="3.4" fill="white" stroke="#95a3b0" stroke-width="1.8"><title>'+E(prevYear)+' · '+p.hour+' h · '+pct(p.pct)+'</title></circle>'}
  if(current.length){const pts=[baseline,...current],last=pts.at(-1);svg+='<path d="'+path(pts)+' L'+x(last.hour)+' '+y(0)+' L'+x(9)+' '+y(0)+' Z" fill="url(#areaFill)"/><path d="'+path(pts)+'" fill="none" stroke="#078667" stroke-width="3" stroke-linejoin="round"/>';
    for(const p of current)svg+='<circle cx="'+x(p.hour)+'" cy="'+y(p.pct)+'" r="4" fill="white" stroke="#078667" stroke-width="2.5"><title>'+E(year)+' · '+p.hour+' h · '+pct(p.pct)+'</title></circle>';
    if(estimate&&estimate.hour>last.hour)svg+='<path d="'+path([last,estimate])+'" fill="none" stroke="#09856b" stroke-width="2.4" stroke-dasharray="3 4"/><circle cx="'+x(estimate.hour)+'" cy="'+y(estimate.pct)+'" r="3.8" fill="#8dd8ba" stroke="#138365"><title>Estimación · '+pct(estimate.pct)+'</title></circle>';
    const lx=Math.min(W-44,Math.max(60,x(last.hour)));svg+='<rect x="'+(lx-34)+'" y="'+(y(last.pct)-28)+'" width="68" height="21" rx="6" fill="#dff4e9"/><text x="'+lx+'" y="'+(y(last.pct)-13)+'" text-anchor="middle" class="plot-text" fill="#087155">'+pct(last.pct)+'</text>'
  }
  return '<svg class="line-chart" role="img" aria-label="Evolución de la participación. '+E(current.map(p=>p.hour+' horas, '+pct(p.pct)).join('. '))+'" viewBox="0 0 '+W+' '+H+'">'+svg+'</svg>'
}

