import { describe, it, expect } from 'vitest';
import {
  BIG_LIE_POINTS,
  BigLieConfig,
  BigLieEngine,
  buildShuffledAnswerOptions,
  calculateBigLieRoundResults,
  matchesRealAnswer,
  normalizeLieText,
  pickRandomBigLieQuestion,
  rankBigLiePlayers,
} from './big-lie.engine';
import { BIG_LIE_QUESTIONS } from './big-lie.questions';

describe('BigLieEngine & helpers', () => {
  const engine = new BigLieEngine();
  const baseConfig: BigLieConfig = {
    category: 'mix',
    totalRounds: 5,
    writeTimerSeconds: 45,
    voteTimerSeconds: 30,
  };

  it('has a curated bank of fill-in-the-blank questions across categories', () => {
    expect(BIG_LIE_QUESTIONS.length).toBeGreaterThanOrEqual(45);
    for (const q of BIG_LIE_QUESTIONS) {
      expect(q.prompt).toContain('____');
      expect(q.answer.trim().length).toBeGreaterThan(0);
    }
  });

  it('detects when a player writes the real answer ignoring case and accents', () => {
    expect(normalizeLieText('  MúSICA  lenta! ')).toBe('musica lenta');
    expect(matchesRealAnswer('ketchup', 'kétchup')).toBe(true);
    expect(matchesRealAnswer('  Dinosaurios Robot ', 'dinosaurios robot')).toBe(true);
    expect(matchesRealAnswer('gatos robot', 'dinosaurios robot')).toBe(false);
  });

  it('picks questions filtering by category and avoiding repeats', () => {
    const sci = BIG_LIE_QUESTIONS.filter((q) => q.category === 'ciencia');
    const used = sci.slice(0, -1).map((q) => q.id);
    const picked = pickRandomBigLieQuestion('ciencia', used);
    expect(picked.category).toBe('ciencia');
    expect(picked.id).toBe(sci[sci.length - 1].id);
  });

  it('groups duplicate lies, includes real answer, and shuffles options', () => {
    const options = buildShuffledAnswerOptions(
      {
        p1: 'gatos ninjas',
        p2: 'Gatos Ninjas',
        p3: 'monos astronautas',
      },
      'dinosaurios robot'
    );
    expect(options.length).toBe(3); // 1 real + 1 merged lie + 1 unique lie
    const real = options.find((o) => o.isReal);
    expect(real?.text).toBe('dinosaurios robot');
    const merged = options.find((o) => o.authorIds.length === 2);
    expect(merged?.authorIds.sort()).toEqual(['p1', 'p2']);
  });

  it('awards +2 for finding the real answer and +1 per player fooled by your lie', () => {
    const options = [
      { id: 'opt_real', text: 'canela', isReal: true, authorIds: [], voterIds: [] },
      { id: 'opt_a', text: 'harina', isReal: false, authorIds: ['p1'], voterIds: [] },
      { id: 'opt_b', text: 'confeti', isReal: false, authorIds: ['p2'], voterIds: [] },
    ];
    const res = calculateBigLieRoundResults({
      playerIds: ['p1', 'p2', 'p3'],
      options,
      votes: {
        p1: 'opt_real', // +2 truth
        p2: 'opt_a', // fooled by p1 (+1 to p1)
        p3: 'opt_a', // fooled by p1 (+1 to p1)
      },
    });
    expect(res.pointsByPlayer['p1']).toBe(BIG_LIE_POINTS.FIND_TRUTH + 2 * BIG_LIE_POINTS.FOOL_PLAYER);
    expect(res.correctGuessByPlayer['p1']).toBe(true);
    expect(res.fooledCountByPlayer['p1']).toBe(2);
    expect(res.pointsByPlayer['p2']).toBe(0);
    expect(res.pointsByPlayer['p3']).toBe(0);
  });

  it('ranks players and evaluates match completion correctly', () => {
    const ranking = rankBigLiePlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 4, correctGuess: true, fooledCount: 2 },
          p2: { pointsEarned: 2, correctGuess: true, fooledCount: 0 },
          p3: { pointsEarned: 1, correctGuess: false, fooledCount: 1 },
        },
      ]
    );
    expect(ranking[0].playerId).toBe('p1');
    expect(ranking[0].playersFooled).toBe(2);

    expect(engine.evaluateMatchStatus({ p1: 4, p2: 2 }, 4, baseConfig).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 10, p2: 6 }, 5, baseConfig);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);
  });
});
