'use strict';

function settingsPanel() {
  const themeOption = (value, label, symbol) =>
    '<label class="theme-option"><input type="radio" name="color-theme" value="' + value + '"' +
    (preferences.theme === value ? ' checked' : '') + '><span>' + icon(symbol) + ' ' + label + '</span></label>';

  return '<section id="settings-panel" aria-labelledby="settings-heading">' +
    '<header class="settings-header"><h2 id="settings-heading">Ajustes</h2></header>' +
    '<div class="settings-grid">' +
    '<fieldset class="card card-pad settings-card"><legend>Apariencia</legend>' +
    '<div class="theme-options">' + themeOption('light','Claro','sun') + themeOption('dark','Oscuro','moon') +
    '</div></fieldset>' +
    '<section class="card card-pad settings-card interval-card" aria-labelledby="interval-heading">' +
    '<div class="settings-row"><h3 id="interval-heading"><label for="refresh-interval">Frecuencia de actualización</label></h3>' +
    '<output id="refresh-value" for="refresh-interval">' + preferences.interval + ' s</output></div>' +
    '<input type="range" id="refresh-interval" min="5" max="90" step="1" value="' + preferences.interval + '"' +
    ' aria-valuetext="' + preferences.interval + ' segundos" aria-describedby="interval-description">' +
    '<div class="interval-ends" aria-hidden="true"><span>5 s</span><span>90 s</span></div>' +
    '<p class="secondary" id="interval-description">El panel consulta las fuentes con este intervalo mientras la página está visible.</p>' +
    '</section></div></section>';
}

document.addEventListener('input', event => {
  const slider = event.target;
  if (slider.id !== 'refresh-interval') return;
  $('#refresh-value').value = slider.value + ' s';
  slider.setAttribute('aria-valuetext', slider.value + ' segundos');
});

document.addEventListener('change', event => {
  const control = event.target;
  if (control.name === 'color-theme') preferences.setTheme(control.value);
  if (control.id !== 'refresh-interval') return;
  preferences.setInterval(control.valueAsNumber);
  renderStatus();
  scheduleAutoRefresh();
});
