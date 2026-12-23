import { GameEngine } from '../../core/models/game.interface';
import {
  TriviaConfigMode,
  TriviaPack,
  TriviaQuestion,
} from './quick-trivia.questions';

export type TriviaPlayFormat = 'duel' | 'teams';
export type TriviaTeamId = 'A' | 'B';

export interface TriviaConfig {
  mode: TriviaConfigMode;
  pack: TriviaPack;
  playFormat: TriviaPlayFormat; // 'duel' = individual, 'teams' = 2 equipos
  totalQuestions: number; // default 10, 0 = libre
  timerSeconds: number; // default 20, 0 = sin límite
  lifelinesPerSide: number; // default 1 (1x 50/50 y 1x Doblar por jugador/equipo)
}

export interface TriviaLifelinesUsage {
  fiftyFiftyLeft: number;
  doubleLeft: number;
}

export interface TriviaRoundInput {
  pointsEarned: number;
  correct?: boolean;
  doubled?: boolean;
  usedFiftyFifty?: boolean;
  questionId?: string;
}

export interface TriviaRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface TriviaRanking {
  playerId: string;
  totalPoints: number;
  correctCount: number;
  rank: number;
}

export const TRIVIA_POINTS = {
  BASE: 100,
  SPEED_BONUS_MAX: 25,
} as const;

export function buildTeamAssignments(playerIds: string[]): Record<string, TriviaTeamId> {
  const map: Record<string, TriviaTeamId> = {};
  playerIds.forEach((pid, idx) => {
    map[pid] = idx % 2 === 0 ? 'A' : 'B';
  });
  return map;
}

/**
 * Devuelve 2 índices incorrectos que se ocultarán al usar el comodín 50/50.
 */
export function getEliminatedIndicesForFiftyFifty(
  question: Pick<TriviaQuestion, 'options' | 'correctIndex'>
): number[] {
  const wrongIndices = question.options
    .map((_, idx) => idx)
    .filter((idx) => idx !== question.correctIndex);

  if (wrongIndices.length <= 2) return wrongIndices;
  // Selección determinista para que se sincronice idéntico entre clientes
  const seed = Math.max(1, question.correctIndex + 1);
  const picked: number[] = [];
  let cursor = seed % wrongIndices.length;
  while (picked.length < 2) {
    const idx = wrongIndices[cursor % wrongIndices.length];
    if (!picked.includes(idx)) picked.push(idx);
    cursor += 1;
  }
  return picked.sort((a, b) => a - b);
}

/**
 * Calcula los puntos ganados en una respuesta:
 * - Incorrecta o sin respuesta: 0 pts
 * - Correcta: 100 base + bono velocidad (0..25), y ×2 si activó "Doblar puntos".
 */
export function calculateTriviaPoints(params: {
  isCorrect: boolean;
  doubled?: boolean;
  remainingSeconds?: number;
  totalTimerSeconds?: number;
}): number {
  const { isCorrect, doubled = false, remainingSeconds = 0, totalTimerSeconds = 0 } = params;
  if (!isCorrect) return 0;

  let speedBonus = 0;
  if (totalTimerSeconds > 0 && remainingSeconds > 0) {
    const ratio = Math.min(1, Math.max(0, remainingSeconds / totalTimerSeconds));
    speedBonus = Math.round(ratio * TRIVIA_POINTS.SPEED_BONUS_MAX);
  }

  const subtotal = TRIVIA_POINTS.BASE + speedBonus;
  return doubled ? subtotal * 2 : subtotal;
}

export function pickNextTriviaQuestion(
  pool: TriviaQuestion[],
  usedIds: string[] = []
): TriviaQuestion {
  const unused = pool.filter((q) => !usedIds.includes(q.id));
  const target = unused.length > 0 ? unused : pool;
  return target[Math.floor(Math.random() * target.length)];
}

export function rankTriviaPlayers(
  playerIds: string[],
  roundsData: Record<string, TriviaRoundInput>[]
): TriviaRanking[] {
  const stats: Record<string, Omit<TriviaRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    stats[pid] = { playerId: pid, totalPoints: 0, correctCount: 0 };
  }

  for (const r of roundsData) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      stats[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.correct) stats[pid].correctCount += 1;
    }
  }

  const sorted = Object.values(stats).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.correctCount - a.correctCount;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class QuickTriviaEngine
  implements GameEngine<TriviaConfig, TriviaRoundInput, TriviaRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, TriviaRoundInput>,
    previousScores: Record<string, number>,
    _config: TriviaConfig
  ): Record<string, TriviaRoundResult> {
    const results: Record<string, TriviaRoundResult> = {};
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
    roundsPlayed: number,
    config: TriviaConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const limit = Number(config?.totalQuestions ?? 10);
    if (limit > 0 && roundsPlayed >= limit) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const maxScore = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${limit} preguntas de Trivia Rápida!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
