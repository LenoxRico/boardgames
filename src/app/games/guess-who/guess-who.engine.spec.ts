import { describe, it, expect } from 'vitest';
import { buildGuessWhoBoard } from './guess-who.decks';
import {
  GuessWhoConfig,
  GuessWhoEngine,
  pickDuelistsForRound,
  rankGuessWhoPlayers,
  resolveMutualGuessWinner,
} from './guess-who.engine';

describe('Guess Who (Adivina el Personaje) Engine & Decks', () => {
  it('buildGuessWhoBoard filters by deck and respects board size with fallback', () => {
    const football12 = buildGuessWhoBoard('futbol', 12);
    expect(football12.length).toBe(12);
    expect(football12.every((c) => c.deck === 'futbol')).toBe(true);
    expect(new Set(football12.map((c) => c.id)).size).toBe(12);

    const mix16 = buildGuessWhoBoard('mix', 16);
    expect(mix16.length).toBe(16);
    expect(new Set(mix16.map((c) => c.id)).size).toBe(16);

    // Fallback a mix si un mazo temático tiene menos de 16 cartas
    const pop16 = buildGuessWhoBoard('cultura_pop', 16);
    expect(pop16.length).toBe(16);
  });

  it('pickDuelistsForRound pairs distinct players and rotates across rounds', () => {
    const players = ['p1', 'p2', 'p3', 'p4'];
    const r0 = pickDuelistsForRound(players, 0);
    const r1 = pickDuelistsForRound(players, 1);
    const r2 = pickDuelistsForRound(players, 2);

    expect(r0.duelistAId).not.toBe(r0.duelistBId);
    expect(r1.duelistAId).not.toBe(r1.duelistBId);
    expect(r2.duelistAId).not.toBe(r2.duelistBId);
    expect(r0.duelistAId).toBe('p1');
    expect(r1.duelistAId).toBe('p2');
    expect(r2.duelistAId).toBe('p3');
  });

  it('resolveMutualGuessWinner awards win to guesser on correct or opponent on wrong', () => {
    const correct = resolveMutualGuessWinner({
      guesserId: 'p1',
      duelistAId: 'p1',
      duelistBId: 'p2',
      isCorrect: true,
    });
    expect(correct).toEqual({ winnerId: 'p1', loserId: 'p2' });

    const wrong = resolveMutualGuessWinner({
      guesserId: 'p1',
      duelistAId: 'p1',
      duelistBId: 'p2',
      isCorrect: false,
    });
    expect(wrong).toEqual({ winnerId: 'p2', loserId: 'p1' });
  });

  it('rankGuessWhoPlayers handles ties properly', () => {
    const ranked = rankGuessWhoPlayers(['p1', 'p2', 'p3'], {
      p1: 2,
      p2: 1,
      p3: 2,
    });
    expect(ranked[0].totalPoints).toBe(2);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[1].rank).toBe(1);
    expect(ranked[2].playerId).toBe('p2');
    expect(ranked[2].rank).toBe(3);
  });

  it('GuessWhoEngine calculates cumulative scores and ends match at targetWins', () => {
    const engine = new GuessWhoEngine();
    const cfg: GuessWhoConfig = {
      deck: 'mix',
      boardSize: 12,
      targetWins: 2,
    };

    const res = engine.calculateRound(
      0,
      { p1: { pointsEarned: 1, wonDuel: true }, p2: { pointsEarned: 0 } },
      { p1: 1, p2: 0 },
      cfg
    );
    expect(res['p1'].cumulativeScore).toBe(2);
    expect(res['p2'].cumulativeScore).toBe(0);

    expect(engine.evaluateMatchStatus({ p1: 1, p2: 1 }, 2, cfg).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 2, p2: 1 }, 3, cfg);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);
  });
});
