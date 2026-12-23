import { describe, it, expect } from 'vitest';
import {
  STOP_DEFAULT_CATEGORIES,
  STOP_LETTERS_EASY,
  STOP_LETTERS_FULL,
  StopConfig,
  StopEngine,
  evaluateStopRound,
  getActiveStopCategories,
  normalizeStopWord,
  pickRandomStopLetter,
  rankStopPlayers,
  startsWithStopLetter,
} from './stop.engine';

describe('Stop Engine & Helpers', () => {
  it('normalizeStopWord removes accents, punctuation and normalizes whitespace', () => {
    expect(normalizeStopWord('  Águila   Real! ')).toBe('aguila real');
    expect(normalizeStopWord('Café')).toBe('cafe');
    expect(normalizeStopWord('')).toBe('');
  });

  it('startsWithStopLetter ignores case and diacritics', () => {
    expect(startsWithStopLetter('Árbol', 'A')).toBe(true);
    expect(startsWithStopLetter('aguacate', 'A')).toBe(true);
    expect(startsWithStopLetter('Mesa', 'A')).toBe(false);
    expect(startsWithStopLetter('', 'A')).toBe(false);
  });

  it('pickRandomStopLetter respects easy vs full pool and avoids used letters', () => {
    const used = STOP_LETTERS_EASY.slice(0, STOP_LETTERS_EASY.length - 1);
    const remaining = STOP_LETTERS_EASY[STOP_LETTERS_EASY.length - 1];
    expect(pickRandomStopLetter(used, true)).toBe(remaining);

    const pickedFull = pickRandomStopLetter([], false);
    expect(STOP_LETTERS_FULL).toContain(pickedFull);
  });

  it('getActiveStopCategories clamps between 4 and max default categories', () => {
    expect(getActiveStopCategories(2).length).toBe(4);
    expect(getActiveStopCategories(6).length).toBe(6);
    expect(getActiveStopCategories(99).length).toBe(STOP_DEFAULT_CATEGORIES.length);
  });

  it('evaluateStopRound scores 100 unique, 50 duplicate (accent-insensitive), 0 empty/wrong letter/rejected', () => {
    const categories = [
      { id: 'nombre', label: 'Nombre', emoji: '👤' },
      { id: 'animal', label: 'Animal', emoji: '🦁' },
      { id: 'comida', label: 'Comida', emoji: '🍕' },
    ];
    const playerIds = ['p1', 'p2', 'p3'];

    const res = evaluateStopRound({
      letter: 'A',
      categories,
      playerIds,
      answersByPlayer: {
        p1: {
          nombre: 'Ana',       // única -> 100
          animal: 'Águila',    // duplicada con p2 -> 50
          comida: 'Arroz',     // rechazada por mayoría (p2=false, p3=false) -> 0
        },
        p2: {
          nombre: 'Alberto',   // única -> 100
          animal: 'aguila',    // duplicada con p1 -> 50
          comida: 'Perro',     // letra incorrecta -> 0
        },
        p3: {
          nombre: '',          // vacía -> 0
          animal: 'Araña',     // única -> 100
          comida: 'Arepa',     // única -> 100
        },
      },
      reviewVotes: {
        comida: {
          p1: { p2: false, p3: false },
          p3: { p1: true, p2: false }, // empate 1-1 => aprobada
        },
      },
    });

    expect(res.evaluations['nombre']['p1'].status).toBe('unique');
    expect(res.evaluations['nombre']['p1'].points).toBe(100);
    expect(res.evaluations['nombre']['p3'].status).toBe('empty');
    expect(res.evaluations['nombre']['p3'].points).toBe(0);

    expect(res.evaluations['animal']['p1'].status).toBe('duplicate');
    expect(res.evaluations['animal']['p1'].points).toBe(50);
    expect(res.evaluations['animal']['p2'].status).toBe('duplicate');
    expect(res.evaluations['animal']['p2'].points).toBe(50);
    expect(res.evaluations['animal']['p3'].status).toBe('unique');
    expect(res.evaluations['animal']['p3'].points).toBe(100);

    expect(res.evaluations['comida']['p1'].status).toBe('rejected');
    expect(res.evaluations['comida']['p1'].points).toBe(0);
    expect(res.evaluations['comida']['p2'].status).toBe('wrong_letter');
    expect(res.evaluations['comida']['p2'].points).toBe(0);
    expect(res.evaluations['comida']['p3'].status).toBe('unique');
    expect(res.evaluations['comida']['p3'].points).toBe(100);

    expect(res.pointsByPlayer).toEqual({
      p1: 150,
      p2: 150,
      p3: 200,
    });
  });

  it('evaluateStopRound treats duplicate word as unique if the other copy was rejected', () => {
    const categories = [{ id: 'animal', label: 'Animal', emoji: '🦁' }];
    const res = evaluateStopRound({
      letter: 'M',
      categories,
      playerIds: ['p1', 'p2'],
      answersByPlayer: {
        p1: { animal: 'Mono' },
        p2: { animal: 'Mono' },
      },
      reviewVotes: {
        animal: {
          p2: { p1: false },
        },
      },
    });

    expect(res.evaluations['animal']['p2'].status).toBe('rejected');
    expect(res.evaluations['animal']['p1'].status).toBe('unique');
    expect(res.evaluations['animal']['p1'].points).toBe(100);
  });

  it('rankStopPlayers orders by total points and breaks ties by stopsPressed', () => {
    const ranked = rankStopPlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 200, stoppedBy: false },
          p2: { pointsEarned: 200, stoppedBy: true },
          p3: { pointsEarned: 350, stoppedBy: false },
        },
      ]
    );

    expect(ranked[0].playerId).toBe('p3');
    expect(ranked[0].rank).toBe(1);
    expect(ranked[1].playerId).toBe('p2');
    expect(ranked[1].rank).toBe(2);
    expect(ranked[2].playerId).toBe('p1');
    expect(ranked[2].rank).toBe(2);
  });

  it('StopEngine calculates cumulative scores and detects game over by totalRounds', () => {
    const engine = new StopEngine();
    const cfg: StopConfig = {
      totalRounds: 3,
      categoryCount: 6,
      roundTimerSeconds: 90,
      easyLettersOnly: true,
    };

    const r1 = engine.calculateRound(
      0,
      { p1: { pointsEarned: 300 }, p2: { pointsEarned: 250 } },
      { p1: 100, p2: 150 },
      cfg
    );
    expect(r1['p1'].cumulativeScore).toBe(400);
    expect(r1['p2'].cumulativeScore).toBe(400);

    expect(engine.evaluateMatchStatus({ p1: 400, p2: 400 }, 2, cfg).isGameOver).toBe(false);
    const over = engine.evaluateMatchStatus({ p1: 600, p2: 450 }, 3, cfg);
    expect(over.isGameOver).toBe(true);
    expect(over.winnerIds).toEqual(['p1']);

    const freeCfg: StopConfig = { ...cfg, totalRounds: 0 };
    expect(engine.evaluateMatchStatus({ p1: 1000 }, 10, freeCfg).isGameOver).toBe(false);
  });
});
