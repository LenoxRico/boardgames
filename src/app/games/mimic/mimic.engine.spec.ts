import { describe, it, expect } from 'vitest';
import {
  MimicConfig,
  MimicEngine,
  buildShuffledMimicDeck,
  calculateMimicTeamTotals,
  canSkipInMimicTurn,
} from './mimic.engine';
import { MIMIC_CARDS } from './mimic.words';

describe('MimicEngine & helpers', () => {
  const engine = new MimicEngine();
  const baseConfig: MimicConfig = {
    roundSeconds: 60,
    targetScore: 15,
    maxSkipsPerTurn: 3,
    category: 'mix',
    enableSound: true,
  };

  it('provides both action and character cards across categories', () => {
    expect(MIMIC_CARDS.length).toBeGreaterThanOrEqual(70);
    expect(MIMIC_CARDS.filter((c) => c.type === 'accion').length).toBeGreaterThanOrEqual(25);
    expect(MIMIC_CARDS.filter((c) => c.type === 'personaje').length).toBeGreaterThanOrEqual(25);
  });

  it('filters shuffled deck by category', () => {
    const actions = buildShuffledMimicDeck('acciones');
    expect(actions.length).toBeGreaterThanOrEqual(20);
    for (const card of actions) {
      expect(card.category).toBe('acciones');
    }
  });

  it('enforces skip limits per turn properly', () => {
    expect(canSkipInMimicTurn(0, 3)).toBe(true);
    expect(canSkipInMimicTurn(2, 3)).toBe(true);
    expect(canSkipInMimicTurn(3, 3)).toBe(false);
    expect(canSkipInMimicTurn(0, 0)).toBe(false);
  });

  it('aggregates global team totals accurately across rounds', () => {
    const totals = calculateMimicTeamTotals([
      {
        p1: { pointsEarned: 4, teamId: 'A', correctCount: 4, skipsUsed: 1 },
        p2: { pointsEarned: 0, teamId: 'A', correctCount: 4, skipsUsed: 1 },
      },
      {
        p1: { pointsEarned: 0, teamId: 'B', correctCount: 6, skipsUsed: 2 },
        p2: { pointsEarned: 6, teamId: 'B', correctCount: 6, skipsUsed: 2 },
      },
    ]);
    expect(totals.teamA).toBe(4);
    expect(totals.teamB).toBe(6);
    expect(totals.roundsA).toBe(1);
    expect(totals.roundsB).toBe(1);
    expect(totals.skipsA).toBe(1);
    expect(totals.skipsB).toBe(2);
  });

  it('evaluates match completion when target score is reached', () => {
    expect(engine.evaluateMatchStatus({ p1: 12, p2: 14 }, 4, baseConfig).isGameOver).toBe(false);
    const win = engine.evaluateMatchStatus({ p1: 16, p2: 14 }, 5, baseConfig);
    expect(win.isGameOver).toBe(true);
    expect(win.winnerIds).toEqual(['p1']);
  });
});
