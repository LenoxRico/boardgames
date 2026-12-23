import { GameEngine } from '../../core/models/game.interface';
import {
  TWENTY_Q_CATEGORY_META,
  TWENTY_Q_WORDS,
  TwentyQCategory,
  TwentyQWord,
} from './twenty-questions.words';

export type TwentyQAnswerType = 'yes' | 'no' | 'maybe' | 'guessed';

export interface TwentyQLogEntry {
  id: string;
  number: number; // 1..maxQuestions
  question: string; // opcional si se hizo en voz alta
  answer: TwentyQAnswerType;
  askedByName?: string;
  timestamp: number;
}

export interface TwentyQConfig {
  category: TwentyQCategory;
  maxQuestions: number; // default 20
  roundsPerPlayer: number; // 0 = libre
}

export interface TwentyQRoundInput {
  pointsEarned: number;
  role: 'guardian' | 'guesser';
  guessed: boolean;
  questionsUsed: number;
  secretWord?: string;
  winnerGuesserId?: string | null;
}

export interface TwentyQRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface TwentyQRanking {
  playerId: string;
  totalPoints: number;
  winsAsGuardian: number;
  winsAsGuesser: number;
  rank: number;
}

export const TWENTY_Q_POINTS = {
  GUESSER_TEAM_WIN: 1,
  EXACT_GUESSER_BONUS: 2, // Total +3 si señaló quién adivinó
  GUARDIAN_WIN: 3, // Cuando llegan a 0 preguntas sin adivinar
} as const;

export function getTwentyQCategoryMeta(category: TwentyQCategory | string | undefined) {
  if (!category) return TWENTY_Q_CATEGORY_META.mix;
  return TWENTY_Q_CATEGORY_META[category as TwentyQCategory] || TWENTY_Q_CATEGORY_META.mix;
}

export function getTwentyQAnswerMeta(answer: TwentyQAnswerType): {
  label: string;
  emoji: string;
} {
  switch (answer) {
    case 'yes':
      return { label: 'Sí', emoji: '✅' };
    case 'no':
      return { label: 'No', emoji: '❌' };
    case 'maybe':
      return { label: 'A veces / Depende', emoji: '🟡' };
    case 'guessed':
      return { label: '¡Adivinó!', emoji: '🎉' };
  }
}

export function pickRandomTwentyQWord(
  category: TwentyQCategory = 'mix',
  usedIds: string[] = []
): TwentyQWord {
  const pool =
    category === 'mix'
      ? TWENTY_Q_WORDS
      : TWENTY_Q_WORDS.filter((w) => w.category === category);
  const safePool = pool.length > 0 ? pool : TWENTY_Q_WORDS;
  const unused = safePool.filter((w) => !usedIds.includes(w.id));
  const target = unused.length > 0 ? unused : safePool;
  return target[Math.floor(Math.random() * target.length)];
}

export function computeRemainingQuestions(
  history: TwentyQLogEntry[],
  maxQuestions = 20
): number {
  const used = (history || []).filter((h) => h.answer !== 'guessed').length;
  return Math.max(0, maxQuestions - used);
}

export function calculateTwentyQPoints(params: {
  playerIds: string[];
  guardianId: string;
  guessed: boolean;
  winnerGuesserId?: string | null;
}): Record<string, number> {
  const { playerIds, guardianId, guessed, winnerGuesserId } = params;
  const pts: Record<string, number> = {};

  for (const pid of playerIds) {
    if (guessed) {
      if (pid === guardianId) {
        pts[pid] = 0;
      } else {
        pts[pid] =
          TWENTY_Q_POINTS.GUESSER_TEAM_WIN +
          (winnerGuesserId && pid === winnerGuesserId
            ? TWENTY_Q_POINTS.EXACT_GUESSER_BONUS
            : 0);
      }
    } else {
      pts[pid] = pid === guardianId ? TWENTY_Q_POINTS.GUARDIAN_WIN : 0;
    }
  }
  return pts;
}

export function rankTwentyQPlayers(
  playerIds: string[],
  roundsData: Record<string, TwentyQRoundInput>[]
): TwentyQRanking[] {
  const map: Record<string, Omit<TwentyQRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    map[pid] = {
      playerId: pid,
      totalPoints: 0,
      winsAsGuardian: 0,
      winsAsGuesser: 0,
    };
  }

  for (const r of roundsData) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      map[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.role === 'guardian' && !inp.guessed) {
        map[pid].winsAsGuardian += 1;
      } else if (inp.role === 'guesser' && inp.guessed) {
        map[pid].winsAsGuesser += 1;
      }
    }
  }

  const sorted = Object.values(map).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.winsAsGuesser - a.winsAsGuesser;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class TwentyQuestionsEngine
  implements GameEngine<TwentyQConfig, TwentyQRoundInput, TwentyQRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, TwentyQRoundInput>,
    previousScores: Record<string, number>,
    _config: TwentyQConfig
  ): Record<string, TwentyQRoundResult> {
    const results: Record<string, TwentyQRoundResult> = {};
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
    config: TwentyQConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const playerCount = Math.max(1, Object.keys(totalScores).length);
    const rpp = Number(config?.roundsPerPlayer ?? 1);
    if (rpp > 0 && roundsPlayed >= rpp * playerCount) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const max = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === max).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Cada jugador ya fue Guardián ${rpp} ${rpp === 1 ? 'vez' : 'veces'}!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
