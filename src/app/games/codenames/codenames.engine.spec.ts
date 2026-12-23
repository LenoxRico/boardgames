import { describe, it, expect } from 'vitest';
import { getCodenamesWordPool } from './codenames.words';
import {
  CodenamesConfig,
  CodenamesEngine,
  applyCodenamesGuess,
  assignCodenamesTeamsAndLeaders,
  computeGuessesAllowed,
  countRemainingAgents,
  decodeCodenamesKey,
  encodeCodenamesKey,
  generateCodenamesBoard,
} from './codenames.engine';

describe('Codenames Engine & Helpers', () => {
  it('generates valid 5x5 (9/8/7/1) and 4x4 (6/5/4/1) boards', () => {
    const pool = getCodenamesWordPool('all');
    expect(pool.length).toBeGreaterThanOrEqual(50);

    const b25 = generateCodenamesBoard(pool, 'red', 25);
    expect(b25.cards.length).toBe(25);
    expect(b25.key.length).toBe(25);
    expect(b25.key.filter((r) => r === 'red').length).toBe(9);
    expect(b25.key.filter((r) => r === 'blue').length).toBe(8);
    expect(b25.key.filter((r) => r === 'neutral').length).toBe(7);
    expect(b25.key.filter((r) => r === 'assassin').length).toBe(1);

    const b16 = generateCodenamesBoard(pool, 'blue', 16);
    expect(b16.cards.length).toBe(16);
    expect(b16.key.filter((r) => r === 'blue').length).toBe(6);
    expect(b16.key.filter((r) => r === 'red').length).toBe(5);
    expect(b16.key.filter((r) => r === 'neutral').length).toBe(4);
    expect(b16.key.filter((r) => r === 'assassin').length).toBe(1);
  });

  it('encodes and decodes secret key losslessly for player_secrets hint field', () => {
    const sample = ['red', 'blue', 'neutral', 'assassin', 'red'] as const;
    const encoded = encodeCodenamesKey([...sample]);
    expect(encoded).toBe('RBNAR');
    expect(decodeCodenamesKey(encoded)).toEqual([...sample]);
  });

  it('computeGuessesAllowed grants clue + 1 guesses and unlimited for 0', () => {
    expect(computeGuessesAllowed(2)).toBe(3);
    expect(computeGuessesAllowed(1)).toBe(2);
    expect(computeGuessesAllowed(0)).toBe(99);
  });

  it('assignCodenamesTeamsAndLeaders splits evenly and picks one leader per team', () => {
    const res = assignCodenamesTeamsAndLeaders(['p1', 'p2', 'p3', 'p4']);
    expect(res.teamAssignments).toEqual({
      p1: 'red',
      p2: 'blue',
      p3: 'red',
      p4: 'blue',
    });
    expect(res.redLeaderId).toBe('p1');
    expect(res.blueLeaderId).toBe('p2');
  });

  it('applyCodenamesGuess ends turn on neutral/rival, decrements on hit, and triggers instant loss on assassin', () => {
    const key = ['red', 'red', 'blue', 'neutral', 'assassin'] as const;
    const cards = key.map((_, index) => ({
      index,
      word: `W${index}`,
      revealed: false,
      revealedRole: null,
    }));

    // Acierto rojo con 2 intentos -> sigue turno rojo con 1 intento
    const hit = applyCodenamesGuess({
      cards,
      key: [...key],
      cardIndex: 0,
      activeTeam: 'red',
      guessesRemaining: 2,
    });
    expect(hit.turnEnded).toBe(false);
    expect(hit.nextTeam).toBe('red');
    expect(hit.nextGuessesRemaining).toBe(1);
    expect(hit.remainingRed).toBe(1);

    // Neutral -> termina turno y cambia a azul
    const neutral = applyCodenamesGuess({
      cards: hit.cards,
      key: [...key],
      cardIndex: 3,
      activeTeam: 'red',
      guessesRemaining: 1,
    });
    expect(neutral.turnEnded).toBe(true);
    expect(neutral.nextTeam).toBe('blue');
    expect(neutral.nextPhase).toBe('clue');

    // Asesino tocado por azul -> victoria inmediata para rojo
    const boom = applyCodenamesGuess({
      cards: neutral.cards,
      key: [...key],
      cardIndex: 4,
      activeTeam: 'blue',
      guessesRemaining: 2,
    });
    expect(boom.winnerTeam).toBe('red');
    expect(boom.winReason).toBe('assassin');
    expect(boom.nextPhase).toBe('round_over');
  });

  it('applyCodenamesGuess awards victory when last agent of a team is found', () => {
    const key = ['red', 'blue', 'assassin'] as const;
    const cards = key.map((_, index) => ({
      index,
      word: `W${index}`,
      revealed: false,
      revealedRole: null,
    }));

    const win = applyCodenamesGuess({
      cards,
      key: [...key],
      cardIndex: 0,
      activeTeam: 'red',
      guessesRemaining: 2,
    });
    expect(win.winnerTeam).toBe('red');
    expect(win.winReason).toBe('all_found');
    expect(win.nextPhase).toBe('round_over');
    expect(countRemainingAgents(win.cards, [...key]).red).toBe(0);
  });

  it('CodenamesEngine evaluates match completion by targetWins', () => {
    const engine = new CodenamesEngine();
    const cfg: CodenamesConfig = { boardSize: 25, pack: 'all', targetWins: 2 };
    expect(engine.evaluateMatchStatus({ p1: 1, p2: 0 }, 1, cfg).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 2, p2: 1 }, 3, cfg);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1']);
  });
});
