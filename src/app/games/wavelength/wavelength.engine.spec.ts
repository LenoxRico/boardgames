import { describe, it, expect } from 'vitest';
import {
  WavelengthConfig,
  WavelengthEngine,
  calculateWavelengthOutcome,
  clampDialValue,
  dialValueToAngle,
  generateTargetPosition,
  getCoopSyncRank,
  pickRandomSpectrumCard,
} from './wavelength.engine';
import { WAVELENGTH_CARDS } from './wavelength.cards';

describe('WavelengthEngine & helpers', () => {
  const engine = new WavelengthEngine();
  const teamConfig: WavelengthConfig = {
    gameMode: 'teams',
    targetScore: 10,
    totalRounds: 0,
    enableLeftRightGuess: true,
    category: 'all',
    timerSeconds: 90,
  };

  it('has a diverse bank of spectrum cards with distinct opposite labels', () => {
    expect(WAVELENGTH_CARDS.length).toBeGreaterThanOrEqual(70);
    for (const card of WAVELENGTH_CARDS) {
      expect(card.left.trim().length).toBeGreaterThan(0);
      expect(card.right.trim().length).toBeGreaterThan(0);
      expect(card.left).not.toBe(card.right);
    }
  });

  it('clamps dial values and maps them to semicircle angles [-90, +90]', () => {
    expect(clampDialValue(-12)).toBe(0);
    expect(clampDialValue(125)).toBe(100);
    expect(clampDialValue(42.34)).toBe(42.3);

    expect(dialValueToAngle(0)).toBe(-90);
    expect(dialValueToAngle(50)).toBe(0);
    expect(dialValueToAngle(100)).toBe(90);
  });

  it('generates target positions within safe bounds', () => {
    for (let i = 0; i < 40; i++) {
      const pos = generateTargetPosition(10, 90);
      expect(pos).toBeGreaterThanOrEqual(10);
      expect(pos).toBeLessThanOrEqual(90);
    }
  });

  it('picks spectrum cards respecting category and avoiding repeats', () => {
    const popCards = WAVELENGTH_CARDS.filter((c) => c.category === 'pop');
    const used = popCards.slice(0, -1).map((c) => c.id);
    const picked = pickRandomSpectrumCard('pop', used);
    expect(picked.category).toBe('pop');
    expect(picked.id).toBe(popCards[popCards.length - 1].id);
  });

  it('awards 4, 3, 2, and 0 points accurately by proximity', () => {
    expect(calculateWavelengthOutcome(50, 50).points).toBe(4);
    expect(calculateWavelengthOutcome(50, 53.5).points).toBe(4);
    expect(calculateWavelengthOutcome(50, 58).points).toBe(3);
    expect(calculateWavelengthOutcome(50, 39.5).points).toBe(3);
    expect(calculateWavelengthOutcome(50, 65).points).toBe(2);
    expect(calculateWavelengthOutcome(50, 32).points).toBe(2);
    expect(calculateWavelengthOutcome(50, 72).points).toBe(0);
    expect(calculateWavelengthOutcome(50, 20).points).toBe(0);
  });

  it('awards +1 rival Left/Right bonus only when active team does not hit 4 pts', () => {
    const rivalRight = calculateWavelengthOutcome(70, 55, 'right', true);
    expect(rivalRight.points).toBe(2);
    expect(rivalRight.rivalCorrect).toBe(true);
    expect(rivalRight.rivalBonus).toBe(1);

    const rivalWrong = calculateWavelengthOutcome(30, 50, 'right', true);
    expect(rivalWrong.rivalCorrect).toBe(false);
    expect(rivalWrong.rivalBonus).toBe(0);

    const bullseyeBlocksBonus = calculateWavelengthOutcome(50, 48, 'right', true);
    expect(bullseyeBlocksBonus.points).toBe(4);
    expect(bullseyeBlocksBonus.rivalCorrect).toBe(false);
    expect(bullseyeBlocksBonus.rivalBonus).toBe(0);
  });

  it('evaluates match completion for teams and coop modes', () => {
    expect(engine.evaluateMatchStatus({ p1: 6, p2: 4 }, 3, teamConfig).isGameOver).toBe(false);
    const teamsDone = engine.evaluateMatchStatus({ p1: 10, p2: 7 }, 5, teamConfig);
    expect(teamsDone.isGameOver).toBe(true);
    expect(teamsDone.winnerIds).toEqual(['p1']);

    const coopConfig: WavelengthConfig = { ...teamConfig, gameMode: 'coop', totalRounds: 5 };
    expect(engine.evaluateMatchStatus({ p1: 12 }, 4, coopConfig).isGameOver).toBe(false);
    expect(engine.evaluateMatchStatus({ p1: 16 }, 5, coopConfig).isGameOver).toBe(true);
    expect(getCoopSyncRank(18, 5).title).toBe('Telepatía Absoluta');
  });
});
