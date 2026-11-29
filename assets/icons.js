'use strict';
const paths = {
  activity:'<path d="M2 12h5l3-8 4 16 3-10 2 2h3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  book:'<path d="M4 19a2 2 0 0 1 2-2h13V3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h13M8 7h7"/>',
  archive:'<rect x="3" y="3" width="18" height="5" rx="1.5"/><path d="M5 8v12h14V8M9 12h6"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>', refresh:'<path d="M20 4v6h-6M4 20v-6h6"/><path d="M19.6 9A8 8 0 0 0 6 6M4.4 15A8 8 0 0 0 18 18"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bars:'<path d="M4 20h16M7 16v-5m5 5V4m5 12V8"/>',
  map:'<path d="m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15m8-12v15"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  trend:'<path d="m3 16 6-6 4 4 8-9m-6 0h6v6"/>',
  building:'<path d="m2 9 10-6 10 6H2Zm2 12h16M6 11v7m4-7v7m4-7v7m4-7v7"/>',
  ballot:'<path d="m8 8 6-6 5 5-6 6-5-5Zm-3 4-3 4v5h20v-5l-3-4M3 16h18"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>', check:'<path d="m4 12 5 5L20 6"/>',
  pin:'<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 14 0Z"/><circle cx="12" cy="9" r="2"/>',
  signal:'<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4m8.4-8.4a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  flag:'<path d="M4 21V3m0 1c5-3 10 3 16 0v10c-6 3-11-3-16 0"/>',
  pie:'<path d="M11 3a9 9 0 1 0 10 10H11V3Z"/><path d="M14 2v8h8a9 9 0 0 0-8-8Z"/>',
  settings:'<path d="M4 6h16M4 12h16M4 18h16"/><path stroke-width="3" d="M8 4v4m8 2v4m-5 2v4"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  moon:'<path d="M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z"/>'
};
function icon(name){return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||'')+'</svg>'}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
