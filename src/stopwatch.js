/**
 * Cronômetro como máquina de estados pura.
 *
 * O tempo nunca é acumulado por "ticks" de setInterval, que atrasam quando a aba fica
 * em segundo plano. Guardamos só o instante de início e o tempo já acumulado; o tempo
 * decorrido é sempre calculado a partir do relógio.
 *
 * O relógio é injetável. No navegador usamos `performance.timeOrigin + performance.now()`:
 * monotônico (não muda se o relógio do sistema for ajustado) e em milissegundos de época,
 * o que permite retomar o cronômetro depois de recarregar a página.
 */

export const STATUS = { idle: 'idle', running: 'running', paused: 'paused' };
export const MAX_LAPS = 999;

export function browserClock() {
  return performance.timeOrigin + performance.now();
}

export function initialState() {
  return { status: STATUS.idle, accumulated: 0, startedAt: null, laps: [] };
}

/** Tempo total decorrido em ms. */
export function elapsed(state, now) {
  return state.status === STATUS.running ? state.accumulated + Math.max(0, now - state.startedAt) : state.accumulated;
}

/** Tempo da volta em andamento. */
export function currentLap(state, now) {
  const lastTotal = state.laps.at(-1)?.total ?? 0;
  return elapsed(state, now) - lastTotal;
}

export function start(state, now) {
  if (state.status === STATUS.running) return state;
  return { ...state, status: STATUS.running, startedAt: now };
}

export function pause(state, now) {
  if (state.status !== STATUS.running) return state;
  return { ...state, status: STATUS.paused, accumulated: elapsed(state, now), startedAt: null };
}

export function reset() {
  return initialState();
}

export function lap(state, now) {
  if (state.status !== STATUS.running || state.laps.length >= MAX_LAPS) return state;
  const total = elapsed(state, now);
  const previous = state.laps.at(-1)?.total ?? 0;
  if (total === previous) return state; // evita voltas de 0 ms por clique duplo
  return { ...state, laps: [...state.laps, { number: state.laps.length + 1, time: total - previous, total }] };
}

/**
 * Melhor, pior e média das voltas concluídas.
 * Só faz sentido destacar melhor/pior a partir de 2 voltas.
 */
export function lapStats(laps) {
  if (laps.length === 0) return null;
  let best = laps[0];
  let worst = laps[0];
  for (const item of laps) {
    if (item.time < best.time) best = item;
    if (item.time > worst.time) worst = item;
  }
  const average = laps.reduce((sum, item) => sum + item.time, 0) / laps.length;
  return { best: best.number, worst: worst.number, average, count: laps.length, comparable: laps.length >= 2 };
}

/**
 * Formata ms como MM:SS.cc (ou H:MM:SS.cc a partir de 1 hora).
 * Trunca em vez de arredondar: um cronômetro nunca mostra um tempo que ainda não passou.
 */
export function formatTime(ms, { showHours = false } = {}) {
  const value = Math.max(0, Math.floor(ms));
  const centis = Math.floor((value % 1000) / 10);
  const totalSeconds = Math.floor(value / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  const tail = `${pad(minutes)}:${pad(seconds)}.${pad(centis)}`;
  return hours > 0 || showHours ? `${hours}:${tail}` : tail;
}

/** Diferença em relação a uma referência, com sinal: "+0.42" / "−1.05". */
export function formatDelta(ms) {
  const sign = ms > 0 ? '+' : ms < 0 ? '−' : '±';
  const abs = Math.abs(ms);
  const seconds = Math.floor(abs / 1000);
  const centis = Math.floor((abs % 1000) / 10);
  return `${sign}${seconds}.${String(centis).padStart(2, '0')}`;
}

/** CSV com ";" e BOM, para abrir direto no Excel em português. */
export function lapsToCSV(laps) {
  const rows = laps.map((item) => [item.number, formatTime(item.time, { showHours: true }), formatTime(item.total, { showHours: true }), item.time, item.total].join(';'));
  return '﻿' + ['volta;tempo_volta;tempo_total;volta_ms;total_ms', ...rows].join('\r\n') + '\r\n';
}

/** Valida um estado vindo do localStorage; qualquer inconsistência descarta o estado. */
export function restore(raw) {
  try {
    const state = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!state || !Object.values(STATUS).includes(state.status)) return initialState();
    if (!Number.isFinite(state.accumulated) || state.accumulated < 0) return initialState();
    if (state.status === STATUS.running && !Number.isFinite(state.startedAt)) return initialState();
    if (!Array.isArray(state.laps) || state.laps.length > MAX_LAPS) return initialState();

    let previous = 0;
    for (const [index, item] of state.laps.entries()) {
      const valid =
        item?.number === index + 1 &&
        Number.isFinite(item.time) &&
        Number.isFinite(item.total) &&
        item.time > 0 &&
        Math.abs(item.total - previous - item.time) < 1e-6;
      if (!valid) return initialState();
      previous = item.total;
    }
    return {
      status: state.status,
      accumulated: state.accumulated,
      startedAt: state.status === STATUS.running ? state.startedAt : null,
      laps: state.laps,
    };
  } catch {
    return initialState();
  }
}
