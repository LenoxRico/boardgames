import { GameEngine } from '../../core/models/game.interface';
import { GuessWhoDeckId } from './guess-who.decks';

export type GuessWhoAnswer = 'yes' | 'no' | 'unsure';

export interface GuessWhoConfig {
  deck: GuessWhoDeckId;
  boardSize: 12 | 16;
  targetWins: number; // 1, 2, 3 o 0 (libre)
}

export interface GuessWhoQuestionEntry {
  id: string;
  number: number;
  askedById: string;
  askedByName: string;
  question: string;
  answer: GuessWhoAnswer | null;
  timestamp: number;
}

export interface GuessWhoProposal {
  guesserId: string;
  guesserName: string;
  characterId: string;
  characterName: string;
  status: 'pending' | 'confirmed_correct' | 'confirmed_wrong';
  confirmedByOpponent: boolean;
}

export interface GuessWhoRoundInput {
  pointsEarned: number;
  wonDuel?: boolean;
}

export interface GuessWhoRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface GuessWhoRanking {
  playerId: string;
  totalPoints: number;
  rank: number;
}

/**
 * Selecciona una pareja de duelistas distinta en cada ronda (rotación circular).
 */
export function pickDuelistsForRound(
  playerIds: string[],
  roundIndex: number
): { duelistAId: string; duelistBId: string } {
  if (playerIds.length === 0) return { duelistAId: '', duelistBId: '' };
  if (playerIds.length === 1) return { duelistAId: playerIds[0], duelistBId: playerIds[0] };
  const n = playerIds.length;
  const idxA = roundIndex % n;
  const offset = 1 + (Math.floor(roundIndex / n) % (n - 1));
  const idxB = (idxA + offset) % n;
  return {
    duelistAId: playerIds[idxA],
    duelistBId: playerIds[idxB],
  };
}

/**
 * Resuelve el ganador de un duelo tras la confirmación mutua:
 * - Si el oponente confirma 'confirmed_correct' -> gana quien adivinó.
 * - Si el oponente confirma 'confirmed_wrong' -> gana el oponente.
 */
export function resolveMutualGuessWinner(params: {
  guesserId: string;
  duelistAId: string;
  duelistBId: string;
  isCorrect: boolean;
}): { winnerId: string; loserId: string } {
  const { guesserId, duelistAId, duelistBId, isCorrect } = params;
  const opponentId = guesserId === duelistAId ? duelistBId : duelistAId;
  return isCorrect
    ? { winnerId: guesserId, loserId: opponentId }
    : { winnerId: opponentId, loserId: guesserId };
}

export function rankGuessWhoPlayers(
  playerIds: string[],
  totalScores: Record<string, number>
): GuessWhoRanking[] {
  const sorted = playerIds
    .map((pid) => ({ playerId: pid, totalPoints: totalScores[pid] ?? 0 }))
    .sort((a, b) => b.totalPoints - a.totalPoints);

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class GuessWhoEngine
  implements GameEngine<GuessWhoConfig, GuessWhoRoundInput, GuessWhoRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, GuessWhoRoundInput>,
    previousScores: Record<string, number>,
    _config: GuessWhoConfig
  ): Record<string, GuessWhoRoundResult> {
    const results: Record<string, GuessWhoRoundResult> = {};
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
    config: GuessWhoConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const target = Number(config?.targetWins ?? 2);
    if (target > 0) {
      const winners = Object.entries(totalScores).filter(([, s]) => s >= target);
      if (winners.length > 0) {
        const maxScore = Math.max(...winners.map(([, s]) => s));
        return {
          isGameOver: true,
          reason: `¡Se alcanzó la meta de ${target} victoria(s) en Adivina el Personaje!`,
          winnerIds: winners.filter(([, s]) => s === maxScore).map(([id]) => id),
        };
      }
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
