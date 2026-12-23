import { GameEngine } from '../../core/models/game.interface';
import {
  BIG_LIE_CATEGORY_META,
  BIG_LIE_QUESTIONS,
  BigLieCategory,
  BigLieQuestion,
} from './big-lie.questions';

export interface BigLieConfig {
  category: BigLieCategory;
  totalRounds: number; // 0 = libre
  writeTimerSeconds: number; // 0 = sin límite
  voteTimerSeconds: number; // 0 = sin límite
}

export interface BigLiePublicOption {
  id: string;
  text: string;
}

export interface BigLieRevealedOption {
  id: string;
  text: string;
  isReal: boolean;
  authorIds: string[];
  voterIds: string[];
}

export interface BigLieRoundInput {
  pointsEarned: number;
  correctGuess: boolean;
  fooledCount: number;
  lieWritten?: string;
  votedText?: string;
  questionPrompt?: string;
  realAnswer?: string;
}

export interface BigLieRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface BigLieRanking {
  playerId: string;
  totalPoints: number;
  truthsFound: number;
  playersFooled: number;
  rank: number;
}

export const BIG_LIE_POINTS = {
  FIND_TRUTH: 2,
  FOOL_PLAYER: 1,
} as const;

export function getBigLieCategoryMeta(category: BigLieCategory | string | undefined) {
  if (!category) return BIG_LIE_CATEGORY_META.mix;
  return BIG_LIE_CATEGORY_META[category as BigLieCategory] || BIG_LIE_CATEGORY_META.mix;
}

export function normalizeLieText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesRealAnswer(lieText: string, realAnswer: string): boolean {
  const l = normalizeLieText(lieText);
  const r = normalizeLieText(realAnswer);
  if (!l || !r) return false;
  return l === r;
}

export function pickRandomBigLieQuestion(
  category: BigLieCategory = 'mix',
  usedIds: string[] = []
): BigLieQuestion {
  const pool =
    category === 'mix'
      ? BIG_LIE_QUESTIONS
      : BIG_LIE_QUESTIONS.filter((q) => q.category === category);
  const safePool = pool.length > 0 ? pool : BIG_LIE_QUESTIONS;
  const unused = safePool.filter((q) => !usedIds.includes(q.id));
  const target = unused.length > 0 ? unused : safePool;
  return target[Math.floor(Math.random() * target.length)];
}

/**
 * Agrupa mentiras iguales (ignorando tildes/mayúsculas), añade la respuesta real
 * y mezcla aleatoriamente todas las opciones.
 */
export function buildShuffledAnswerOptions(
  liesByPlayer: Record<string, string>,
  realAnswer: string
): BigLieRevealedOption[] {
  const buckets = new Map<string, BigLieRevealedOption>();

  const realKey = normalizeLieText(realAnswer);
  buckets.set(realKey, {
    id: 'opt_real',
    text: realAnswer.trim(),
    isReal: true,
    authorIds: [],
    voterIds: [],
  });

  let idx = 0;
  for (const [playerId, rawLie] of Object.entries(liesByPlayer || {})) {
    const cleaned = (rawLie || '').trim();
    if (!cleaned) continue;
    const key = normalizeLieText(cleaned);
    const existing = buckets.get(key);
    if (existing) {
      if (!existing.isReal) {
        existing.authorIds.push(playerId);
      }
      continue;
    }
    buckets.set(key, {
      id: `opt_${++idx}_${Math.random().toString(36).slice(2, 5)}`,
      text: cleaned,
      isReal: false,
      authorIds: [playerId],
      voterIds: [],
    });
  }

  const arr = Array.from(buckets.values());
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Calcula los resultados y puntajes de la ronda:
 * - +2 pts por acertar la respuesta real.
 * - +1 pt por cada jugador que votó tu mentira.
 */
export function calculateBigLieRoundResults(params: {
  playerIds: string[];
  options: BigLieRevealedOption[];
  votes: Record<string, string>; // voterPlayerId -> optionId
}): {
  revealedOptions: BigLieRevealedOption[];
  pointsByPlayer: Record<string, number>;
  correctGuessByPlayer: Record<string, boolean>;
  fooledCountByPlayer: Record<string, number>;
} {
  const { playerIds, options, votes } = params;
  const revealedOptions: BigLieRevealedOption[] = options.map((opt) => ({
    ...opt,
    authorIds: [...opt.authorIds],
    voterIds: [],
  }));

  const optById = new Map(revealedOptions.map((o) => [o.id, o]));
  const pointsByPlayer: Record<string, number> = {};
  const correctGuessByPlayer: Record<string, boolean> = {};
  const fooledCountByPlayer: Record<string, number> = {};

  for (const pid of playerIds) {
    pointsByPlayer[pid] = 0;
    correctGuessByPlayer[pid] = false;
    fooledCountByPlayer[pid] = 0;
  }

  for (const [voterId, optId] of Object.entries(votes || {})) {
    const opt = optById.get(optId);
    if (!opt) continue;
    opt.voterIds.push(voterId);

    if (opt.isReal) {
      correctGuessByPlayer[voterId] = true;
      pointsByPlayer[voterId] = (pointsByPlayer[voterId] ?? 0) + BIG_LIE_POINTS.FIND_TRUTH;
    } else {
      for (const authorId of opt.authorIds) {
        if (authorId === voterId) continue;
        fooledCountByPlayer[authorId] = (fooledCountByPlayer[authorId] ?? 0) + 1;
        pointsByPlayer[authorId] = (pointsByPlayer[authorId] ?? 0) + BIG_LIE_POINTS.FOOL_PLAYER;
      }
    }
  }

  return {
    revealedOptions,
    pointsByPlayer,
    correctGuessByPlayer,
    fooledCountByPlayer,
  };
}

export function rankBigLiePlayers(
  playerIds: string[],
  roundsData: Record<string, BigLieRoundInput>[]
): BigLieRanking[] {
  const stats: Record<string, Omit<BigLieRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    stats[pid] = { playerId: pid, totalPoints: 0, truthsFound: 0, playersFooled: 0 };
  }

  for (const r of roundsData) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      stats[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.correctGuess) stats[pid].truthsFound += 1;
      stats[pid].playersFooled += inp.fooledCount ?? 0;
    }
  }

  const sorted = Object.values(stats).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.playersFooled !== a.playersFooled) return b.playersFooled - a.playersFooled;
    return b.truthsFound - a.truthsFound;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class BigLieEngine
  implements GameEngine<BigLieConfig, BigLieRoundInput, BigLieRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, BigLieRoundInput>,
    previousScores: Record<string, number>,
    _config: BigLieConfig
  ): Record<string, BigLieRoundResult> {
    const results: Record<string, BigLieRoundResult> = {};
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
    config: BigLieConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const limit = Number(config?.totalRounds ?? 0);
    if (limit > 0 && roundsPlayed >= limit) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const maxScore = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${limit} rondas de La Gran Mentira!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
