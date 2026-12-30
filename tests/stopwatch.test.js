import { describe, it, expect } from 'vitest';
import {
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
} from '../src/stopwatch.js';

/** Aplica ações num relógio falso: [['start', 0], ['lap', 1500], …]. */
function run(actions) {
  const fns = { start, pause, lap, reset: () => reset() };
  return actions.reduce((state, [action, at]) => fns[action](state, at), initialState());
}

describe('máquina de estados', () => {
  it('começa parado e zerado', () => {
    expect(initialState()).toEqual({ status: STATUS.idle, accumulated: 0, startedAt: null, laps: [] });
    expect(elapsed(initialState(), 99999)).toBe(0);
  });

  it('conta o tempo a partir do relógio', () => {
    const state = run([['start', 1000]]);
    expect(elapsed(state, 1000)).toBe(0);
    expect(elapsed(state, 4250)).toBe(3250);
  });

  it('pausa e retoma sem perder nem ganhar tempo', () => {
    const state = run([
      ['start', 0],
      ['pause', 2000],
      ['start', 10_000], // 8 s parado não contam
    ]);
    expect(state.status).toBe(STATUS.running);
    expect(elapsed(state, 11_500)).toBe(3500);
  });

  it('ignora comandos fora de hora', () => {
    const running = run([['start', 0]]);
    expect(start(running, 500)).toBe(running);
    expect(pause(initialState(), 10)).toEqual(initialState());
    expect(lap(initialState(), 10)).toEqual(initialState());
  });

  it('reset volta ao estado inicial', () => {
    expect(run([['start', 0], ['lap', 100], ['reset']])).toEqual(initialState());
  });

  it('tolera relógio que volta (não gera tempo negativo)', () => {
    expect(elapsed(run([['start', 5000]]), 4000)).toBe(0);
  });
});

describe('voltas', () => {
  const state = run([
    ['start', 0],
    ['lap', 1500],
    ['lap', 2700],
    ['lap', 5000],
  ]);

  it('registra tempo da volta e total', () => {
    expect(state.laps).toEqual([
      { number: 1, time: 1500, total: 1500 },
      { number: 2, time: 1200, total: 2700 },
      { number: 3, time: 2300, total: 5000 },
    ]);
  });

  it('calcula a volta em andamento', () => {
    expect(currentLap(state, 5400)).toBe(400);
  });

  it('volta em andamento continua certa após pausa', () => {
    const paused = pause(state, 6000);
    expect(currentLap(paused, 999_999)).toBe(1000);
  });

  it('ignora volta de 0 ms (clique duplo)', () => {
    expect(lap(state, 5000)).toBe(state);
  });

  it('não registra voltas pausado', () => {
    expect(lap(pause(state, 6000), 7000).laps).toHaveLength(3);
  });

  it('respeita o limite de voltas', () => {
    let full = start(initialState(), 0);
    for (let i = 1; i <= MAX_LAPS + 5; i += 1) full = lap(full, i * 10);
    expect(full.laps).toHaveLength(MAX_LAPS);
  });
});

describe('lapStats', () => {
  it('identifica melhor, pior e média', () => {
    const { laps } = run([['start', 0], ['lap', 1500], ['lap', 2700], ['lap', 5000]]);
    expect(lapStats(laps)).toEqual({ best: 2, worst: 3, average: 5000 / 3, count: 3, comparable: true });
  });

  it('não compara com uma volta só', () => {
    expect(lapStats([{ number: 1, time: 10, total: 10 }]).comparable).toBe(false);
    expect(lapStats([])).toBeNull();
  });

  it('em empate, mantém a primeira ocorrência', () => {
    const laps = [
      { number: 1, time: 100, total: 100 },
      { number: 2, time: 100, total: 200 },
    ];
    expect(lapStats(laps)).toMatchObject({ best: 1, worst: 1 });
  });
});

describe('formatação', () => {
  it.each([
    [0, '00:00.00'],
    [9, '00:00.00'],
    [10, '00:00.01'],
    [999, '00:00.99'],
    [61_230, '01:01.23'],
    [3_599_999, '59:59.99'],
    [3_600_000, '1:00:00.00'],
    [-50, '00:00.00'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });

  it('pode forçar as horas', () => {
    expect(formatTime(1500, { showHours: true })).toBe('0:00:01.50');
  });

  it('formatDelta mostra o sinal', () => {
    expect(formatDelta(420)).toBe('+0.42');
    expect(formatDelta(-1050)).toBe('−1.05');
    expect(formatDelta(0)).toBe('±0.00');
  });
});

describe('CSV', () => {
  it('gera cabeçalho, BOM e uma linha por volta', () => {
    const csv = lapsToCSV([{ number: 1, time: 1500, total: 1500 }]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).trim().split('\r\n')).toEqual([
      'volta;tempo_volta;tempo_total;volta_ms;total_ms',
      '1;0:00:01.50;0:00:01.50;1500;1500',
    ]);
  });
});

describe('restore', () => {
  it('restaura um estado válido (inclusive em execução)', () => {
    const state = run([['start', 1000], ['lap', 2000]]);
    expect(restore(JSON.stringify(state))).toEqual(state);
  });

  it('descarta estados corrompidos', () => {
    const bad = [
      '{lixo',
      null,
      JSON.stringify({ status: 'voando' }),
      JSON.stringify({ ...initialState(), accumulated: -1 }),
      JSON.stringify({ ...initialState(), status: 'running', startedAt: 'x' }),
      JSON.stringify({ ...initialState(), laps: [{ number: 1, time: 10, total: 99 }] }),
      JSON.stringify({ ...initialState(), laps: [{ number: 2, time: 10, total: 10 }] }),
    ];
    for (const raw of bad) expect(restore(raw)).toEqual(initialState());
  });

  it('zera startedAt de estados parados', () => {
    expect(restore({ ...initialState(), status: 'paused', accumulated: 50, startedAt: 123 }).startedAt).toBeNull();
  });
});
