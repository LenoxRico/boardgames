import { describe, it, expect } from 'vitest';
import {
  ImpostorConfig,
  ImpostorEngine,
  IMPOSTOR_POINTS,
  assignImpostorIds,
  buildRoundInputsFromOutcome,
  calculateRoundOutcome,
  getEffectiveImpostorCount,
  getWordInitialLetter,
  isLastChanceGuessCorrect,
  normalizeGuessText,
  pickRandomWordPair,
  rankImpostorPlayers,
  tallyVotes,
} from './impostor.engine';
import { IMPOSTOR_WORD_BANK } from './impostor.words';

describe('ImpostorEngine & helpers', () => {
  const engine = new ImpostorEngine();
  const baseConfig: ImpostorConfig = {
    gameMode: 'classic',
    impostorCount: 1,
    category: 'remix',
    difficulty: 'all',
    impostorHint: 'category',
    allowLastChanceGuess: true,
    clueMode: 'spoken',
    clueRounds: 1,
    debateTimerSeconds: 120,
    totalRounds: 5,
  };

  it('has a curated word bank with infiltrate word pairs across categories', () => {
    expect(IMPOSTOR_WORD_BANK.length).toBeGreaterThan(100);
    for (const pair of IMPOSTOR_WORD_BANK) {
      expect(pair.word.trim().length).toBeGreaterThan(0);
      expect(pair.infiltrateWord.trim().length).toBeGreaterThan(0);
      expect(pair.word).not.toBe(pair.infiltrateWord);
    }
  });

  it('calculates effective impostor count safely by player count', () => {
    expect(getEffectiveImpostorCount(3, 3)).toBe(1);
    expect(getEffectiveImpostorCount(2, 4)).toBe(1);
    expect(getEffectiveImpostorCount(2, 5)).toBe(2);
    expect(getEffectiveImpostorCount(3, 6)).toBe(2);
    expect(getEffectiveImpostorCount(3, 7)).toBe(3);
    expect(getEffectiveImpostorCount(0, 5)).toBe(1);
  });

  it('assigns requested impostor count from distinct player ids', () => {
    const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    const impostors = assignImpostorIds(players, 2);
    expect(impostors.length).toBe(2);
    expect(new Set(impostors).size).toBe(2);
    for (const imp of impostors) {
      expect(players).toContain(imp);
    }
  });

  it('picks words respecting category and avoids used ids when possible', () => {
    const animales = IMPOSTOR_WORD_BANK.filter((w) => w.category === 'animales');
    const used = animales.slice(0, -1).map((w) => w.id);
    const picked = pickRandomWordPair('animales', 'all', used);
    expect(picked.category).toBe('animales');
    expect(picked.id).toBe(animales[animales.length - 1].id);
  });

  it('normalizes and checks last chance guesses case- and accent-insensitively', () => {
    expect(normalizeGuessText('  Avión  de Papel! ')).toBe('avion de papel');
    expect(isLastChanceGuessCorrect('pajaro', 'Pájaro')).toBe(true);
    expect(isLastChanceGuessCorrect('  LEON ', 'León')).toBe(true);
    expect(isLastChanceGuessCorrect('Tigre', 'León')).toBe(false);
    expect(getWordInitialLetter('pingüino')).toBe('P');
  });

  it('tallies votes accurately and detects ties', () => {
    const clear = tallyVotes({ p1: 'p3', p2: 'p3', p3: 'p1', p4: 'p2' });
    expect(clear.isTie).toBe(false);
    expect(clear.accusedPlayerId).toBe('p3');
    expect(clear.maxVotes).toBe(2);
    expect(clear.totalVotes).toBe(4);

    const tied = tallyVotes({ p1: 'p2', p2: 'p1', p3: 'p2', p4: 'p1' });
    expect(tied.isTie).toBe(true);
    expect(tied.accusedPlayerId).toBeNull();
    expect(tied.topPlayerIds.sort()).toEqual(['p1', 'p2']);
  });

  it('scores civilians win when impostor is caught without guessing', () => {
    const outcome = calculateRoundOutcome({
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      impostorIds: ['p3'],
      accusedPlayerId: 'p3',
      isTie: false,
      lastChanceSuccess: false,
    });
    expect(outcome.winnerSide).toBe('civilians');
    expect(outcome.impostorCaught).toBe(true);
    expect(outcome.pointsByPlayer['p1']).toBe(IMPOSTOR_POINTS.CIVILIAN_WIN);
    expect(outcome.pointsByPlayer['p2']).toBe(IMPOSTOR_POINTS.CIVILIAN_WIN);
    expect(outcome.pointsByPlayer['p3']).toBe(0);
    expect(outcome.pointsByPlayer['p4']).toBe(IMPOSTOR_POINTS.CIVILIAN_WIN);
  });

  it('scores impostor steal when caught impostor guesses the secret word', () => {
    const outcome = calculateRoundOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      impostorIds: ['p2'],
      accusedPlayerId: 'p2',
      isTie: false,
      lastChanceSuccess: true,
    });
    expect(outcome.winnerSide).toBe('impostor_guessed');
    expect(outcome.pointsByPlayer['p2']).toBe(IMPOSTOR_POINTS.IMPOSTOR_GUESSED_WORD);
    expect(outcome.pointsByPlayer['p1']).toBe(IMPOSTOR_POINTS.CIVILIAN_PARTIAL_WHEN_GUESSED);
    expect(outcome.pointsByPlayer['p3']).toBe(IMPOSTOR_POINTS.CIVILIAN_PARTIAL_WHEN_GUESSED);
  });

  it('scores impostor win on tie or wrong accusation', () => {
    const wrong = calculateRoundOutcome({
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      impostorIds: ['p4'],
      accusedPlayerId: 'p1',
      isTie: false,
    });
    expect(wrong.winnerSide).toBe('impostors');
    expect(wrong.pointsByPlayer['p4']).toBe(IMPOSTOR_POINTS.IMPOSTOR_SURVIVE);
    expect(wrong.pointsByPlayer['p1']).toBe(0);

    const tie = calculateRoundOutcome({
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      impostorIds: ['p2', 'p4'],
      accusedPlayerId: null,
      isTie: true,
    });
    expect(tie.winnerSide).toBe('impostors');
    expect(tie.pointsByPlayer['p2']).toBe(IMPOSTOR_POINTS.IMPOSTOR_SURVIVE);
    expect(tie.pointsByPlayer['p4']).toBe(IMPOSTOR_POINTS.IMPOSTOR_SURVIVE);
    expect(tie.pointsByPlayer['p1']).toBe(0);
  });

  it('computes round scores, rankings and match completion properly', () => {
    const r1Outcome = calculateRoundOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      impostorIds: ['p1'],
      accusedPlayerId: 'p2',
      isTie: false,
    });
    const r1Inputs = buildRoundInputsFromOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      impostorIds: ['p1'],
      outcome: r1Outcome,
      votes: { p1: 'p2', p2: 'p1', p3: 'p2' },
      voteCounts: { p2: 2, p1: 1 },
      secretWord: 'Pizza',
      category: 'comida',
    });

    const calc = engine.calculateRound(0, r1Inputs, { p1: 0, p2: 0, p3: 0 }, baseConfig);
    expect(calc['p1'].cumulativeScore).toBe(3);
    expect(calc['p2'].cumulativeScore).toBe(0);

    const ranking = rankImpostorPlayers(['p1', 'p2', 'p3'], [r1Inputs]);
    expect(ranking[0].playerId).toBe('p1');
    expect(ranking[0].rank).toBe(1);
    expect(ranking[0].winsAsImpostor).toBe(1);

    expect(engine.evaluateMatchStatus({ p1: 3, p2: 0, p3: 0 }, 4, baseConfig).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 9, p2: 4, p3: 4 }, 5, baseConfig);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);

    const freeMode = { ...baseConfig, totalRounds: 0 };
    expect(engine.evaluateMatchStatus({ p1: 20, p2: 5 }, 10, freeMode).isGameOver).toBe(false);
  });
});
