'use strict';

function settingsPanel() {
  const themeOption = (value, label, symbol) =>
    '<button type="button" class="theme-option" data-theme-option="' + value + '" aria-pressed="' +
    (preferences.theme === value) + '">' + icon(symbol) + ' ' + label + '</button>';

  return '<section id="settings-panel" aria-labelledby="settings-heading">' +
    '<header class="settings-header"><h2 id="settings-heading">Ajustes</h2></header>' +
    '<div class="settings-grid">' +
    '<fieldset class="card card-pad settings-card"><legend>Apariencia</legend>' +
    '<div class="theme-options">' + themeOption('light','Claro','sun') + themeOption('dark','Oscuro','moon') +
    '</div></fieldset>' +
    '<section class="card card-pad settings-card interval-card" aria-labelledby="interval-heading">' +
    '<div class="settings-row"><h3 id="interval-heading"><label for="refresh-interval">Frecuencia de actualización</label></h3>' +
    '<output id="refresh-value" for="refresh-interval">' + preferences.interval + ' s</output></div>' +
    '<input type="range" id="refresh-interval" min="5" max="180" step="1" value="' + preferences.interval + '"' +
    ' aria-valuetext="' + preferences.interval + ' segundos" aria-describedby="interval-description">' +
    '<div class="interval-ends" aria-hidden="true"><span>5 s</span><span>180 s</span></div>' +
    '<p class="secondary" id="interval-description">Este intervalo se aplica a Datos publicados. En Estimación, la consulta es fija cada 10 segundos.</p>' +
    '</section><section class="card card-pad settings-card"><h3>Historia</h3>'+
    '<label class="check-label replay-toggle"><input type="checkbox" id="replay-estimates"'+
    (preferences.replayEstimates?' checked':'')+'> Estimar entre cortes publicados</label>'+
    '<p class="secondary">Interpola entre dos registros conocidos y distingue las cifras estimadas.</p></section></div></section>';
}

$('#settings-host').innerHTML=settingsPanel();

$('#settings-host').addEventListener('click',event=>{
  const option=event.target.closest('[data-theme-option]');
  if(!option)return;
  preferences.setTheme(option.dataset.themeOption);
  for(const button of $('#settings-host').querySelectorAll('[data-theme-option]')){
    button.setAttribute('aria-pressed',String(button===option));
  }
});

function updateInterval(event){
  const {value,valueAsNumber}=event.target;
  if(event.target.id!=='refresh-interval')return;
  $('#refresh-value').value=value+' s';
  event.target.setAttribute('aria-valuetext',value+' segundos');
  if(valueAsNumber===preferences.interval)return;
  preferences.setInterval(valueAsNumber);
  renderStatus();
  scheduleAutoRefresh();
}
$('#settings-host').addEventListener('input',updateInterval);
$('#settings-host').addEventListener('change',updateInterval);
$('#settings-host').addEventListener('change',event=>{
  if(event.target.id==='replay-estimates')preferences.setReplayEstimates(event.target.checked);
});
