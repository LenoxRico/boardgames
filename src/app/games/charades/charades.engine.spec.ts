import { describe, it, expect } from 'vitest';
import {
  CharadesConfig,
  CharadesEngine,
  buildShuffledDeck,
  computeForeheadTilt,
  evaluateTiltAction,
  rankCharadesPlayers,
} from './charades.engine';
import { CHARADES_DECKS, CHARADES_WORDS } from './charades.words';

describe('CharadesEngine & helpers', () => {
  const engine = new CharadesEngine();
  const baseConfig: CharadesConfig = {
    deckId: 'mix_familiar',
    roundSeconds: 60,
    roundsPerPlayer: 1,
    enableTilt: true,
    enableSound: true,
    enableVibration: true,
  };

  it('includes all required family decks with plenty of words', () => {
    expect(Object.keys(CHARADES_DECKS)).toEqual([
      'mix_familiar',
      'animales',
      'peliculas',
      'comida',
      'deportes',
      'profesiones',
    ]);
    expect(CHARADES_WORDS.length).toBeGreaterThanOrEqual(100);
    for (const deck of ['animales', 'peliculas', 'comida', 'deportes', 'profesiones']) {
      expect(CHARADES_WORDS.filter((w) => w.deck === deck).length).toBeGreaterThanOrEqual(20);
    }
  });

  it('builds shuffled decks filtering by category', () => {
    const movies = buildShuffledDeck('peliculas');
    expect(movies.length).toBeGreaterThanOrEqual(20);
    for (const w of movies) {
      expect(w.deck).toBe('peliculas');
    }

    const mix = buildShuffledDeck('mix_familiar');
    expect(mix.length).toBe(CHARADES_WORDS.length);
  });

  it('computes forehead tilt and evaluates correct / pass / neutral actions', () => {
    // Upright perpendicular in landscape (-90 -> 0)
    expect(computeForeheadTilt(-90, 1)).toBe(0);
    expect(evaluateTiltAction(0)).toBe('neutral');

    // Tilted forward/down (-45 -> +45 -> correct)
    const downTilt = computeForeheadTilt(-45, 1);
    expect(downTilt).toBe(45);
    expect(evaluateTiltAction(downTilt)).toBe('correct');

    // Tilted backward/up (+45 -> -45 -> pass)
    const upTilt = computeForeheadTilt(45, 1);
    expect(upTilt).toBe(-45);
    expect(evaluateTiltAction(upTilt)).toBe('pass');

    // Neutral / slight wobble
    expect(evaluateTiltAction(15)).toBe('neutral');
    expect(evaluateTiltAction(-15)).toBe('neutral');
  });

  it('ranks players by total correct words and best round tiebreaker', () => {
    const ranking = rankCharadesPlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 5, correctCount: 5, passCount: 2 },
          p2: { pointsEarned: 0, correctCount: 0, passCount: 0 },
          p3: { pointsEarned: 0, correctCount: 0, passCount: 0 },
        },
        {
          p1: { pointsEarned: 0, correctCount: 0, passCount: 0 },
          p2: { pointsEarned: 7, correctCount: 7, passCount: 1 },
          p3: { pointsEarned: 0, correctCount: 0, passCount: 0 },
        },
      ]
    );
    expect(ranking[0].playerId).toBe('p2');
    expect(ranking[0].totalCorrect).toBe(7);
    expect(ranking[1].playerId).toBe('p1');
    expect(ranking[1].rank).toBe(2);
  });

  it('evaluates match completion according to roundsPerPlayer', () => {
    expect(engine.evaluateMatchStatus({ p1: 5, p2: 3 }, 1, baseConfig).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 5, p2: 8 }, 2, baseConfig);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p2']);

    const freeMode = { ...baseConfig, roundsPerPlayer: 0 };
    expect(engine.evaluateMatchStatus({ p1: 20, p2: 15 }, 10, freeMode).isGameOver).toBe(false);
  });
});
