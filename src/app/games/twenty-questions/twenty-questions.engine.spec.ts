import { describe, it, expect } from 'vitest';
import {
  TWENTY_Q_POINTS,
  TwentyQConfig,
  TwentyQLogEntry,
  TwentyQuestionsEngine,
  calculateTwentyQPoints,
  computeRemainingQuestions,
  getTwentyQAnswerMeta,
  pickRandomTwentyQWord,
  rankTwentyQPlayers,
} from './twenty-questions.engine';
import { TWENTY_Q_WORDS } from './twenty-questions.words';

describe('TwentyQuestionsEngine & helpers', () => {
  const engine = new TwentyQuestionsEngine();
  const baseConfig: TwentyQConfig = {
    category: 'mix',
    maxQuestions: 20,
    roundsPerPlayer: 1,
  };

  it('has a curated bank of secret words across all categories', () => {
    expect(TWENTY_Q_WORDS.length).toBeGreaterThanOrEqual(70);
    const categories = new Set(TWENTY_Q_WORDS.map((w) => w.category));
    expect(categories.size).toBe(5);
  });

  it('picks random words filtering by category and avoiding repeats', () => {
    const places = TWENTY_Q_WORDS.filter((w) => w.category === 'lugares');
    const used = places.slice(0, -1).map((w) => w.id);
    const picked = pickRandomTwentyQWord('lugares', used);
    expect(picked.category).toBe('lugares');
    expect(picked.id).toBe(places[places.length - 1].id);
  });

  it('computes remaining questions from 20 down to 0 ignoring guessed marker', () => {
    const sampleHistory: TwentyQLogEntry[] = [
      { id: '1', number: 1, question: '¿Es un animal?', answer: 'yes', timestamp: 1 },
      { id: '2', number: 2, question: '¿Vuela?', answer: 'no', timestamp: 2 },
      { id: '3', number: 3, question: '¿Vive en el agua?', answer: 'maybe', timestamp: 3 },
      { id: '4', number: 4, question: '¡Pulpo!', answer: 'guessed', timestamp: 4 },
    ];
    expect(computeRemainingQuestions(sampleHistory, 20)).toBe(17);

    const maxed: TwentyQLogEntry[] = Array.from({ length: 22 }, (_, i) => ({
      id: String(i),
      number: i + 1,
      question: `Q${i}`,
      answer: 'no' as const,
      timestamp: i,
    }));
    expect(computeRemainingQuestions(maxed, 20)).toBe(0);
    expect(getTwentyQAnswerMeta('maybe').label).toBe('A veces / Depende');
  });

  it('calculates points for guessed (with and without exact bonus) and guardian win', () => {
    const guessedWithBonus = calculateTwentyQPoints({
      playerIds: ['g', 'p1', 'p2'],
      guardianId: 'g',
      guessed: true,
      winnerGuesserId: 'p1',
    });
    expect(guessedWithBonus['g']).toBe(0);
    expect(guessedWithBonus['p1']).toBe(
      TWENTY_Q_POINTS.GUESSER_TEAM_WIN + TWENTY_Q_POINTS.EXACT_GUESSER_BONUS
    );
    expect(guessedWithBonus['p2']).toBe(TWENTY_Q_POINTS.GUESSER_TEAM_WIN);

    const guardianWins = calculateTwentyQPoints({
      playerIds: ['g', 'p1', 'p2'],
      guardianId: 'g',
      guessed: false,
    });
    expect(guardianWins['g']).toBe(TWENTY_Q_POINTS.GUARDIAN_WIN);
    expect(guardianWins['p1']).toBe(0);
    expect(guardianWins['p2']).toBe(0);
  });

  it('ranks players and evaluates match completion properly', () => {
    const ranking = rankTwentyQPlayers(
      ['g', 'p1', 'p2'],
      [
        {
          g: { pointsEarned: 0, role: 'guardian', guessed: true, questionsUsed: 12 },
          p1: { pointsEarned: 3, role: 'guesser', guessed: true, questionsUsed: 12 },
          p2: { pointsEarned: 1, role: 'guesser', guessed: true, questionsUsed: 12 },
        },
      ]
    );
    expect(ranking[0].playerId).toBe('p1');
    expect(ranking[0].totalPoints).toBe(3);
    expect(ranking[0].winsAsGuesser).toBe(1);

    expect(engine.evaluateMatchStatus({ g: 0, p1: 3, p2: 1 }, 2, baseConfig).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ g: 3, p1: 4, p2: 2 }, 3, baseConfig);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);

    const freeMode = { ...baseConfig, roundsPerPlayer: 0 };
    expect(engine.evaluateMatchStatus({ g: 9, p1: 3 }, 10, freeMode).isGameOver).toBe(false);
  });
});
