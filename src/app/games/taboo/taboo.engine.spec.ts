import { describe, it, expect } from 'vitest';
import {
  decodeForbiddenList,
  encodeForbiddenList,
  getTabooDeck,
  pickNextTabooCard,
} from './taboo.words';
import {
  TabooConfig,
  TabooEngine,
  applyAtomicTabooAction,
  computeTabooTurnScore,
  rankTabooPlayers,
} from './taboo.engine';

describe('Taboo (Palabras Prohibidas) Engine & Helpers', () => {
  it('encodes and decodes forbidden word lists losslessly', () => {
    const words = ['Arena', 'Mar', 'Sol', 'Verano', 'Olas'];
    const encoded = encodeForbiddenList(words);
    expect(decodeForbiddenList(encoded)).toEqual(words);
  });

  it('filters deck by category and avoids repeating cards until exhausted', () => {
    const food = getTabooDeck('comida');
    expect(food.length).toBeGreaterThanOrEqual(6);
    expect(food.every((c) => c.category === 'comida')).toBe(true);

    const used = food.slice(0, food.length - 1).map((c) => c.id);
    const remaining = food[food.length - 1];
    expect(pickNextTabooCard(food, used).id).toBe(remaining.id);
  });

  it('computeTabooTurnScore respects tabooPenalty toggle', () => {
    expect(computeTabooTurnScore(5, 2, true)).toBe(3);
    expect(computeTabooTurnScore(5, 2, false)).toBe(5);
    expect(computeTabooTurnScore(0, 1, true)).toBe(-1);
  });

  it('applyAtomicTabooAction prevents double scoring on stale card sequence', () => {
    const first = applyAtomicTabooAction({
      activeCardSeq: 3,
      expectedCardSeq: 3,
      action: 'hit',
      hits: 2,
      skips: 1,
      taboos: 0,
      maxSkipsPerTurn: 3,
      tabooPenalty: true,
    });
    expect(first.applied).toBe(true);
    expect(first.nextCardSeq).toBe(4);
    expect(first.hits).toBe(3);
    expect(first.turnScore).toBe(3);

    // Segunda pulsación simultánea con la misma secuencia esperada (3) -> rechazada
    const duplicate = applyAtomicTabooAction({
      activeCardSeq: first.nextCardSeq,
      expectedCardSeq: 3,
      action: 'taboo',
      hits: first.hits,
      skips: first.skips,
      taboos: first.taboos,
      maxSkipsPerTurn: 3,
      tabooPenalty: true,
    });
    expect(duplicate.applied).toBe(false);
    expect(duplicate.reason).toBe('stale_card');
    expect(duplicate.hits).toBe(3);
    expect(duplicate.taboos).toBe(0);
    expect(duplicate.nextCardSeq).toBe(4);
  });

  it('applyAtomicTabooAction enforces maxSkipsPerTurn when > 0', () => {
    const blocked = applyAtomicTabooAction({
      activeCardSeq: 2,
      expectedCardSeq: 2,
      action: 'skip',
      hits: 1,
      skips: 3,
      taboos: 0,
      maxSkipsPerTurn: 3,
      tabooPenalty: true,
    });
    expect(blocked.applied).toBe(false);
    expect(blocked.reason).toBe('skip_limit');

    const unlimited = applyAtomicTabooAction({
      activeCardSeq: 2,
      expectedCardSeq: 2,
      action: 'skip',
      hits: 1,
      skips: 5,
      taboos: 0,
      maxSkipsPerTurn: 0,
      tabooPenalty: true,
    });
    expect(unlimited.applied).toBe(true);
    expect(unlimited.skips).toBe(6);
  });

  it('rankTabooPlayers orders by points, then hits, then fewest taboos', () => {
    const ranked = rankTabooPlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 3, hits: 4, skips: 1, taboos: 1 },
          p2: { pointsEarned: 3, hits: 3, skips: 0, taboos: 0 },
          p3: { pointsEarned: 5, hits: 5, skips: 0, taboos: 0 },
        },
      ]
    );
    expect(ranked.map((r) => r.playerId)).toEqual(['p3', 'p1', 'p2']);
  });

  it('TabooEngine calculates cumulative scores and completes after roundsPerPlayer * players', () => {
    const engine = new TabooEngine();
    const cfg: TabooConfig = {
      category: 'mix',
      roundTimerSeconds: 60,
      maxSkipsPerTurn: 3,
      roundsPerPlayer: 1,
      tabooPenalty: true,
    };

    const res = engine.calculateRound(
      0,
      {
        p1: { pointsEarned: 4, hits: 4, skips: 1, taboos: 0 },
        p2: { pointsEarned: 0, hits: 0, skips: 0, taboos: 0 },
      },
      { p1: 1, p2: 2 },
      cfg
    );
    expect(res['p1'].cumulativeScore).toBe(5);
    expect(res['p2'].cumulativeScore).toBe(2);

    expect(engine.evaluateMatchStatus({ p1: 5, p2: 2 }, 1, cfg).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 5, p2: 2 }, 2, cfg);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);
  });
});
