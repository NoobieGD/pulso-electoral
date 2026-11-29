'use strict';

const preferences = (() => {
  const key = 'pulso.preferences.v2';
  const validInterval = value => Number.isInteger(value) && value >= 5 && value <= 180;
  let saved,prior;
  try {
    saved = JSON.parse(localStorage.getItem(key));
    if(!saved)prior=JSON.parse(localStorage.getItem('pulso.preferences.v1'));
  } catch {}

  let theme = (saved?.theme??prior?.theme) === 'dark' ? 'dark' : 'light';
  const savedInterval=saved?.interval??prior?.interval;
  let interval = validInterval(savedInterval) ? savedInterval : 180;
  let replayEstimates=saved?.replayEstimates!==false;

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#101c24' : '#f4f6f8';
  }
  function store() {
    try { localStorage.setItem(key, JSON.stringify({ theme, interval, replayEstimates })); } catch {}
  }
  applyTheme();

  return {
    get theme() { return theme; },
    get interval() { return interval; },
    get replayEstimates() { return replayEstimates; },
    setReplayEstimates(enabled) {
      replayEstimates=Boolean(enabled);
      store();
    },
    setTheme(value) {
      if (value !== 'light' && value !== 'dark') return;
      theme = value;
      applyTheme();
      store();
    },
    setInterval(value) {
      if (!validInterval(value)) return;
      interval = value;
      store();
    }
  };
})();
