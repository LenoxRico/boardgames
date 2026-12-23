import { GameEngine } from '../../core/models/game.interface';
import { CodenamesPack } from './codenames.words';

export type CodenamesTeam = 'red' | 'blue';
export type CodenamesCardRole = 'red' | 'blue' | 'neutral' | 'assassin';
export type CodenamesBoardSize = 16 | 25;

export interface CodenamesBoardCard {
  index: number;
  word: string;
  revealed: boolean;
  revealedRole: CodenamesCardRole | null;
}

export interface CodenamesClue {
  word: string;
  count: number; // 0 = intentos ilimitados (∞)
  team: CodenamesTeam;
  timestamp: number;
}

export interface CodenamesConfig {
  boardSize: CodenamesBoardSize; // 16 (4x4 rápida) | 25 (5x5 clásica)
  pack: CodenamesPack;
  targetWins: number; // 1, 2, 3 o 0 (libre)
}

export interface CodenamesRoundInput {
  pointsEarned: number; // 1 al equipo ganador de la ronda
  team?: CodenamesTeam;
  winReason?: 'all_found' | 'assassin';
}

export interface CodenamesRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export function getRoleDistribution(
  boardSize: CodenamesBoardSize,
  startingTeam: CodenamesTeam
): { red: number; blue: number; neutral: number; assassin: number } {
  const other = startingTeam === 'red' ? 'blue' : 'red';
  if (boardSize === 16) {
    return {
      red: startingTeam === 'red' ? 6 : 5,
      blue: startingTeam === 'blue' ? 6 : 5,
      neutral: 4,
      assassin: 1,
      [other]: 5,
    };
  }
  return {
    red: startingTeam === 'red' ? 9 : 8,
    blue: startingTeam === 'blue' ? 9 : 8,
    neutral: 7,
    assassin: 1,
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateCodenamesBoard(
  wordPool: string[],
  startingTeam: CodenamesTeam = 'red',
  boardSize: CodenamesBoardSize = 25
): {
  cards: CodenamesBoardCard[];
  key: CodenamesCardRole[];
  startingTeam: CodenamesTeam;
} {
  const pickedWords = shuffle(wordPool).slice(0, boardSize);
  const dist = getRoleDistribution(boardSize, startingTeam);

  const roles: CodenamesCardRole[] = [
    ...Array<CodenamesCardRole>(dist.red).fill('red'),
    ...Array<CodenamesCardRole>(dist.blue).fill('blue'),
    ...Array<CodenamesCardRole>(dist.neutral).fill('neutral'),
    ...Array<CodenamesCardRole>(dist.assassin).fill('assassin'),
  ];
  const key = shuffle(roles);

  const cards: CodenamesBoardCard[] = pickedWords.map((word, index) => ({
    index,
    word,
    revealed: false,
    revealedRole: null,
  }));

  return { cards, key, startingTeam };
}

/**
 * Codifica el mapa de colores (16 o 25 cartas) en una cadena compacta ('R','B','N','A')
 * para guardarla dentro del campo permitido `hint` de `rooms/{roomId}/player_secrets/{uid}`.
 */
export function encodeCodenamesKey(key: CodenamesCardRole[]): string {
  return key
    .map((r) => (r === 'red' ? 'R' : r === 'blue' ? 'B' : r === 'assassin' ? 'A' : 'N'))
    .join('');
}

export function decodeCodenamesKey(encoded: string | null | undefined): CodenamesCardRole[] {
  if (!encoded) return [];
  return encoded.split('').map((ch) => {
    if (ch === 'R') return 'red';
    if (ch === 'B') return 'blue';
    if (ch === 'A') return 'assassin';
    return 'neutral';
  });
}

export function computeGuessesAllowed(clueCount: number): number {
  const n = Math.max(0, Math.floor(Number(clueCount) || 0));
  if (n === 0) return 99; // ∞ / libre
  return n + 1;
}

export function countRemainingAgents(
  cards: CodenamesBoardCard[],
  key: CodenamesCardRole[]
): { red: number; blue: number } {
  let red = 0;
  let blue = 0;
  cards.forEach((c, idx) => {
    if (c.revealed) return;
    const role = key[idx];
    if (role === 'red') red += 1;
    else if (role === 'blue') blue += 1;
  });
  return { red, blue };
}

export function assignCodenamesTeamsAndLeaders(playerIds: string[]): {
  teamAssignments: Record<string, CodenamesTeam>;
  redLeaderId: string | null;
  blueLeaderId: string | null;
} {
  const teamAssignments: Record<string, CodenamesTeam> = {};
  let redLeaderId: string | null = null;
  let blueLeaderId: string | null = null;

  playerIds.forEach((pid, idx) => {
    const team: CodenamesTeam = idx % 2 === 0 ? 'red' : 'blue';
    teamAssignments[pid] = team;
    if (team === 'red' && !redLeaderId) redLeaderId = pid;
    if (team === 'blue' && !blueLeaderId) blueLeaderId = pid;
  });

  // Si solo hay 2 jugadores, ambos son líderes de su equipo
  return { teamAssignments, redLeaderId, blueLeaderId };
}

export function applyCodenamesGuess(params: {
  cards: CodenamesBoardCard[];
  key: CodenamesCardRole[];
  cardIndex: number;
  activeTeam: CodenamesTeam;
  guessesRemaining: number;
}): {
  cards: CodenamesBoardCard[];
  revealedRole: CodenamesCardRole;
  remainingRed: number;
  remainingBlue: number;
  nextTeam: CodenamesTeam;
  nextPhase: 'clue' | 'guessing' | 'round_over';
  nextGuessesRemaining: number;
  winnerTeam: CodenamesTeam | null;
  winReason: 'all_found' | 'assassin' | null;
  turnEnded: boolean;
} {
  const { cards, key, cardIndex, activeTeam, guessesRemaining } = params;
  const target = cards[cardIndex];
  if (!target || target.revealed) {
    const rem = countRemainingAgents(cards, key);
    return {
      cards,
      revealedRole: target?.revealedRole || 'neutral',
      remainingRed: rem.red,
      remainingBlue: rem.blue,
      nextTeam: activeTeam,
      nextPhase: 'guessing',
      nextGuessesRemaining: guessesRemaining,
      winnerTeam: null,
      winReason: null,
      turnEnded: false,
    };
  }

  const revealedRole = key[cardIndex] || 'neutral';
  const nextCards = cards.map((c, idx) =>
    idx === cardIndex ? { ...c, revealed: true, revealedRole } : c
  );

  const rem = countRemainingAgents(nextCards, key);
  const otherTeam: CodenamesTeam = activeTeam === 'red' ? 'blue' : 'red';

  // 1) Carta eliminatoria (Asesino / Negro)
  if (revealedRole === 'assassin') {
    return {
      cards: nextCards,
      revealedRole,
      remainingRed: rem.red,
      remainingBlue: rem.blue,
      nextTeam: activeTeam,
      nextPhase: 'round_over',
      nextGuessesRemaining: 0,
      winnerTeam: otherTeam,
      winReason: 'assassin',
      turnEnded: true,
    };
  }

  // 2) Alguno de los equipos completó todas sus cartas
  if (rem.red === 0) {
    return {
      cards: nextCards,
      revealedRole,
      remainingRed: 0,
      remainingBlue: rem.blue,
      nextTeam: 'red',
      nextPhase: 'round_over',
      nextGuessesRemaining: 0,
      winnerTeam: 'red',
      winReason: 'all_found',
      turnEnded: true,
    };
  }
  if (rem.blue === 0) {
    return {
      cards: nextCards,
      revealedRole,
      remainingRed: rem.red,
      remainingBlue: 0,
      nextTeam: 'blue',
      nextPhase: 'round_over',
      nextGuessesRemaining: 0,
      winnerTeam: 'blue',
      winReason: 'all_found',
      turnEnded: true,
    };
  }

  // 3) Acierto del equipo activo
  if (revealedRole === activeTeam) {
    const nextLeft = guessesRemaining >= 90 ? 99 : Math.max(0, guessesRemaining - 1);
    if (nextLeft === 0) {
      return {
        cards: nextCards,
        revealedRole,
        remainingRed: rem.red,
        remainingBlue: rem.blue,
        nextTeam: otherTeam,
        nextPhase: 'clue',
        nextGuessesRemaining: 0,
        winnerTeam: null,
        winReason: null,
        turnEnded: true,
      };
    }
    return {
      cards: nextCards,
      revealedRole,
      remainingRed: rem.red,
      remainingBlue: rem.blue,
      nextTeam: activeTeam,
      nextPhase: 'guessing',
      nextGuessesRemaining: nextLeft,
      winnerTeam: null,
      winReason: null,
      turnEnded: false,
    };
  }

  // 4) Neutral o carta del equipo rival -> termina turno inmediatamente
  return {
    cards: nextCards,
    revealedRole,
    remainingRed: rem.red,
    remainingBlue: rem.blue,
    nextTeam: otherTeam,
    nextPhase: 'clue',
    nextGuessesRemaining: 0,
    winnerTeam: null,
    winReason: null,
    turnEnded: true,
  };
}

export class CodenamesEngine
  implements GameEngine<CodenamesConfig, CodenamesRoundInput, CodenamesRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, CodenamesRoundInput>,
    previousScores: Record<string, number>,
    _config: CodenamesConfig
  ): Record<string, CodenamesRoundResult> {
    const results: Record<string, CodenamesRoundResult> = {};
    for (const [playerId, input] of Object.entries(inputs)) {
      const prev = previousScores[playerId] ?? 0;
      const roundScore = input?.pointsEarned ?? 0;
      results[playerId] = {
        playerId,
        roundScore,
        cumulativeScore: prev + roundScore,
      };
    }
    return results;
  }

  evaluateMatchStatus(
    totalScores: Record<string, number>,
    _roundsPlayed: number,
    config: CodenamesConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const target = Number(config?.targetWins ?? 1);
    if (target > 0) {
      const winners = Object.entries(totalScores).filter(([, s]) => s >= target);
      if (winners.length > 0) {
        const maxScore = Math.max(...winners.map(([, s]) => s));
        return {
          isGameOver: true,
          reason: `¡Se alcanzó la meta de ${target} victoria(s)!`,
          winnerIds: winners.filter(([, s]) => s === maxScore).map(([id]) => id),
        };
      }
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
