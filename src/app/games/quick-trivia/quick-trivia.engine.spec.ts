import { describe, it, expect } from 'vitest';
import {
  buildQuestionsFromBigLiePack,
  buildTriviaQuestionPool,
  getAllTriviaQuestions,
} from './quick-trivia.questions';
import {
  QuickTriviaEngine,
  TriviaConfig,
  buildTeamAssignments,
  calculateTriviaPoints,
  getEliminatedIndicesForFiftyFifty,
  pickNextTriviaQuestion,
  rankTriviaPlayers,
} from './quick-trivia.engine';

describe('Quick Trivia Engine & Packs', () => {
  it('reuses BIG_LIE_QUESTIONS to generate valid 4-option classic questions', () => {
    const reused = buildQuestionsFromBigLiePack();
    expect(reused.length).toBeGreaterThan(20);
    for (const q of reused.slice(0, 10)) {
      expect(q.options.length).toBe(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(4);
      expect(q.mode).toBe('classic');
    }
  });

  it('builds pools for classic, year (Hitster), visual (Logo/Foto) and mix modes', () => {
    const yearPool = buildTriviaQuestionPool('year', 'all');
    const visualPool = buildTriviaQuestionPool('visual', 'all');
    const classicPool = buildTriviaQuestionPool('classic', 'all');
    const mixPool = buildTriviaQuestionPool('mix', 'all');

    expect(yearPool.length).toBeGreaterThanOrEqual(10);
    expect(yearPool.every((q) => q.mode === 'year' && !!q.hitsterYear)).toBe(true);
    expect(visualPool.length).toBeGreaterThanOrEqual(10);
    expect(visualPool.every((q) => q.mode === 'visual' && !!q.visualKey)).toBe(true);
    expect(classicPool.length).toBeGreaterThan(20);
    expect(mixPool.length).toBe(getAllTriviaQuestions().length);
  });

  it('getEliminatedIndicesForFiftyFifty returns 2 unique wrong indices', () => {
    const q = { options: ['A', 'B', 'C', 'D'], correctIndex: 2 };
    const eliminated = getEliminatedIndicesForFiftyFifty(q);
    expect(eliminated.length).toBe(2);
    expect(new Set(eliminated).size).toBe(2);
    expect(eliminated).not.toContain(2);
  });

  it('calculateTriviaPoints handles base points, speed bonus and x2 double lifeline', () => {
    expect(calculateTriviaPoints({ isCorrect: false, doubled: true, remainingSeconds: 20, totalTimerSeconds: 20 })).toBe(0);
    expect(calculateTriviaPoints({ isCorrect: true, doubled: false, remainingSeconds: 0, totalTimerSeconds: 20 })).toBe(100);
    expect(calculateTriviaPoints({ isCorrect: true, doubled: false, remainingSeconds: 20, totalTimerSeconds: 20 })).toBe(125);
    expect(calculateTriviaPoints({ isCorrect: true, doubled: true, remainingSeconds: 20, totalTimerSeconds: 20 })).toBe(250);
  });

  it('buildTeamAssignments alternates players into teams A and B', () => {
    expect(buildTeamAssignments(['p1', 'p2', 'p3', 'p4'])).toEqual({
      p1: 'A',
      p2: 'B',
      p3: 'A',
      p4: 'B',
    });
  });

  it('pickNextTriviaQuestion avoids already used ids until exhausted', () => {
    const pool = buildTriviaQuestionPool('year', 'musica');
    const used = pool.slice(0, pool.length - 1).map((q) => q.id);
    const remaining = pool[pool.length - 1];
    expect(pickNextTriviaQuestion(pool, used).id).toBe(remaining.id);
  });

  it('rankTriviaPlayers orders by total points and breaks ties by correctCount', () => {
    const ranked = rankTriviaPlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 200, correct: true },
          p2: { pointsEarned: 100, correct: true },
          p3: { pointsEarned: 100, correct: true },
        },
        {
          p1: { pointsEarned: 0, correct: false },
          p2: { pointsEarned: 100, correct: true },
          p3: { pointsEarned: 0, correct: false },
        },
      ]
    );
    expect(ranked[0].playerId).toBe('p2');
    expect(ranked[1].playerId).toBe('p1');
    expect(ranked[2].playerId).toBe('p3');
  });

  it('QuickTriviaEngine calculates cumulative scores and ends after totalQuestions', () => {
    const engine = new QuickTriviaEngine();
    const cfg: TriviaConfig = {
      mode: 'mix',
      pack: 'all',
      playFormat: 'duel',
      totalQuestions: 5,
      timerSeconds: 20,
      lifelinesPerSide: 1,
    };

    const res = engine.calculateRound(0, { p1: { pointsEarned: 250 }, p2: { pointsEarned: 100 } }, { p1: 100, p2: 150 }, cfg);
    expect(res['p1'].cumulativeScore).toBe(350);
    expect(res['p2'].cumulativeScore).toBe(250);

    expect(engine.evaluateMatchStatus({ p1: 350, p2: 250 }, 4, cfg).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 350, p2: 250 }, 5, cfg);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);
  });
});
