import './style.css';
import {
  browserClock,
  initialState,
  start,
  pause,
  reset,
  lap,
  elapsed,
  currentLap,
  lapStats,
  formatTime,
  formatDelta,
  lapsToCSV,
  restore,
  STATUS,
  MAX_LAPS,
} from './stopwatch.js';

const STORAGE_KEY = 'stopwatch-laps:state:v1';
const BASE_TITLE = document.title;
const $ = (selector) => document.querySelector(selector);

const el = {
  app: $('#app'),
  status: $('#status-text'),
  total: $('#total'),
  lapNumber: $('#lap-number'),
  lapTime: $('#lap-time'),
  primary: $('#primary'),
  secondary: $('#secondary'),
  best: $('#stat-best'),
  worst: $('#stat-worst'),
  avg: $('#stat-avg'),
  count: $('#stat-count'),
  laps: $('#laps'),
  lapsEmpty: $('#laps-empty'),
  export: $('#export'),
};

let state = load();
let frame = null;

/* ---------- Persistência ---------- */

function load() {
  try {
    return restore(localStorage.getItem(STORAGE_KEY));
  } catch {
    return initialState();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Sem persistência: o cronômetro funciona normalmente nesta aba.
  }
}

/* ---------- Ações ---------- */

function dispatch(action) {
  const now = browserClock();
  const next = action(state, now);
  if (next === state) return;
  state = next;
  save();
  renderControls();
  renderLaps();
  tick();
  if (state.status === STATUS.running) loop();
}

function togglePrimary() {
  dispatch(state.status === STATUS.running ? pause : start);
}

function triggerSecondary() {
  if (state.status === STATUS.running) dispatch(lap);
  else if (state.status === STATUS.paused) dispatch(reset);
}

/* ---------- Renderização ---------- */

/** Atualiza só os números, a cada quadro (barato). */
function tick() {
  const now = browserClock();
  const total = formatTime(elapsed(state, now));
  el.total.textContent = total;
  el.lapTime.textContent = formatTime(currentLap(state, now));
  el.lapNumber.textContent = Math.min(state.laps.length + 1, MAX_LAPS);
  document.title = state.status === STATUS.running ? `${total.slice(0, -3)} · ${BASE_TITLE}` : BASE_TITLE;
}

function loop() {
  cancelAnimationFrame(frame);
  const step = () => {
    tick();
    if (state.status === STATUS.running) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

const LABELS = {
  [STATUS.idle]: { status: 'Pronto', primary: 'Iniciar', secondary: 'Volta' },
  [STATUS.running]: { status: 'Em andamento', primary: 'Pausar', secondary: 'Volta' },
  [STATUS.paused]: { status: 'Pausado', primary: 'Retomar', secondary: 'Zerar' },
};

function renderControls() {
  const labels = LABELS[state.status];
  el.app.dataset.status = state.status;
  el.status.textContent = labels.status;
  el.primary.textContent = labels.primary;
  el.secondary.textContent = labels.secondary;
  el.secondary.disabled = state.status === STATUS.idle || (state.status === STATUS.running && state.laps.length >= MAX_LAPS);
}

function renderLaps() {
  const stats = lapStats(state.laps);
  el.count.textContent = state.laps.length;
  el.export.disabled = state.laps.length === 0;
  el.lapsEmpty.hidden = state.laps.length > 0;

  if (!stats) {
    el.best.textContent = el.worst.textContent = el.avg.textContent = '—';
    el.laps.replaceChildren();
    return;
  }

  const byNumber = new Map(state.laps.map((item) => [item.number, item]));
  el.best.textContent = stats.comparable ? `${formatTime(byNumber.get(stats.best).time)} (V${stats.best})` : '—';
  el.worst.textContent = stats.comparable ? `${formatTime(byNumber.get(stats.worst).time)} (V${stats.worst})` : '—';
  el.avg.textContent = formatTime(stats.average);

  const longest = Math.max(...state.laps.map((item) => item.time));
  const items = [...state.laps].reverse().map((item) => {
    const li = document.createElement('li');
    li.className = 'lap';
    if (stats.comparable && item.number === stats.best) li.classList.add('lap--best');
    if (stats.comparable && item.number === stats.worst) li.classList.add('lap--worst');
    li.style.setProperty('--ratio', (item.time / longest).toFixed(4));

    const number = document.createElement('span');
    number.className = 'lap__number';
    number.textContent = `V${item.number}`;

    const bar = document.createElement('span');
    bar.className = 'lap__bar';
    bar.setAttribute('aria-hidden', 'true');

    const time = document.createElement('span');
    time.className = 'lap__time';
    time.textContent = formatTime(item.time);

    const delta = document.createElement('span');
    delta.className = 'lap__delta';
    const diff = item.time - stats.average;
    delta.textContent = stats.comparable ? formatDelta(diff) : '';
    delta.title = 'Diferença em relação à média';
    if (stats.comparable) delta.dataset.sign = diff > 0 ? 'slower' : 'faster';

    const total = document.createElement('span');
    total.className = 'lap__total';
    total.textContent = formatTime(item.total);

    li.append(number, bar, time, delta, total);
    return li;
  });
  el.laps.replaceChildren(...items);
}

/* ---------- Eventos ---------- */

el.primary.addEventListener('click', togglePrimary);
el.secondary.addEventListener('click', triggerSecondary);

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === ' ') {
    event.preventDefault(); // evita rolar a página e "clicar" no botão focado
    togglePrimary();
  } else if (key === 'v' && state.status === STATUS.running) {
    dispatch(lap);
  } else if (key === 'z' && state.status === STATUS.paused) {
    dispatch(reset);
  }
});

el.export.addEventListener('click', () => {
  const blob = new Blob([lapsToCSV(state.laps)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `voltas-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Outra aba com o mesmo cronômetro alterou o estado: sincroniza.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  state = restore(event.newValue);
  renderControls();
  renderLaps();
  tick();
  if (state.status === STATUS.running) loop();
});

/* ---------- Início ---------- */

renderControls();
renderLaps();
tick();
if (state.status === STATUS.running) loop();
