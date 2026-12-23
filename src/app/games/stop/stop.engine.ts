import { GameEngine } from '../../core/models/game.interface';

export interface StopCategoryDef {
  id: string;
  label: string;
  emoji: string;
}

export const STOP_DEFAULT_CATEGORIES: StopCategoryDef[] = [
  { id: 'nombre', label: 'Nombre', emoji: '👤' },
  { id: 'lugar', label: 'Lugar / País', emoji: '🌍' },
  { id: 'comida', label: 'Comida', emoji: '🍕' },
  { id: 'animal', label: 'Animal', emoji: '🦁' },
  { id: 'objeto', label: 'Objeto', emoji: '🔑' },
  { id: 'color', label: 'Color', emoji: '🎨' },
  { id: 'profesion', label: 'Profesión', emoji: '👩‍⚕️' },
  { id: 'pelicula', label: 'Película / Serie', emoji: '🎬' },
];

export const STOP_LETTERS_EASY = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
  'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'V',
];

export const STOP_LETTERS_FULL = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

export const STOP_POINTS = {
  UNIQUE: 100,
  DUPLICATE: 50,
  INVALID: 0,
} as const;

export interface StopConfig {
  totalRounds: number; // default 5, 0 = libre
  categoryCount: number; // 4..8 default 6
  roundTimerSeconds: number; // default 90, 0 = solo STOP
  easyLettersOnly: boolean; // evita K, Q, U, W, X, Y, Z
}

export interface StopRoundInput {
  pointsEarned: number;
  letter?: string;
  answers?: Record<string, string>;
  stoppedBy?: boolean;
}

export interface StopRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface StopRanking {
  playerId: string;
  totalPoints: number;
  stopsPressed: number;
  rank: number;
}

export interface StopWordEvaluation {
  playerId: string;
  categoryId: string;
  rawText: string;
  normalizedText: string;
  startsWithLetter: boolean;
  isDuplicate: boolean;
  approveVotes: number;
  rejectVotes: number;
  isApproved: boolean;
  points: number;
  status: 'unique' | 'duplicate' | 'rejected' | 'empty' | 'wrong_letter';
}

export function normalizeStopWord(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickRandomStopLetter(
  usedLetters: string[] = [],
  easyOnly = true
): string {
  const pool = easyOnly ? STOP_LETTERS_EASY : STOP_LETTERS_FULL;
  const unused = pool.filter((l) => !usedLetters.includes(l));
  const target = unused.length > 0 ? unused : pool;
  return target[Math.floor(Math.random() * target.length)];
}

export function getActiveStopCategories(count = 6): StopCategoryDef[] {
  const safe = Math.max(4, Math.min(STOP_DEFAULT_CATEGORIES.length, Math.round(count || 6)));
  return STOP_DEFAULT_CATEGORIES.slice(0, safe);
}

/**
 * Comprueba si una palabra empieza por la letra sorteada (ignorando tildes/mayúsculas).
 */
export function startsWithStopLetter(word: string, letter: string): boolean {
  const normWord = normalizeStopWord(word);
  const normLetter = normalizeStopWord(letter);
  if (!normWord || !normLetter) return false;
  return normWord.startsWith(normLetter);
}

/**
 * Evalúa todas las respuestas de la ronda aplicando:
 * - 0 pts si está vacía, no empieza por la letra sorteada o fue rechazada por votación.
 * - 50 pts si es válida y otro jugador escribió exactamente la misma palabra.
 * - 100 pts si es válida y única.
 */
export function evaluateStopRound(params: {
  letter: string;
  categories: StopCategoryDef[];
  playerIds: string[];
  answersByPlayer: Record<string, Record<string, string>>;
  /** reviewVotes[categoryId][targetPlayerId][voterPlayerId] = true (aprobar) | false (rechazar) */
  reviewVotes: Record<string, Record<string, Record<string, boolean>>>;
}): {
  evaluations: Record<string, Record<string, StopWordEvaluation>>; // [categoryId][playerId]
  pointsByPlayer: Record<string, number>;
} {
  const { letter, categories, playerIds, answersByPlayer, reviewVotes } = params;
  const evaluations: Record<string, Record<string, StopWordEvaluation>> = {};
  const pointsByPlayer: Record<string, number> = {};

  for (const pid of playerIds) {
    pointsByPlayer[pid] = 0;
  }

  for (const cat of categories) {
    evaluations[cat.id] = {};
    const catVotes = reviewVotes?.[cat.id] || {};

    // Primera pasada: validar letra + votación para saber cuáles palabras válidas están duplicadas
    const validNormalizedCounts: Record<string, number> = {};
    const pre: Record<
      string,
      {
        rawText: string;
        normalizedText: string;
        startsOk: boolean;
        approveVotes: number;
        rejectVotes: number;
        isApproved: boolean;
      }
    > = {};

    for (const pid of playerIds) {
      const rawText = (answersByPlayer?.[pid]?.[cat.id] || '').trim();
      const normalizedText = normalizeStopWord(rawText);
      const startsOk = startsWithStopLetter(rawText, letter);

      const votesForWord = catVotes?.[pid] || {};
      let approveVotes = 0;
      let rejectVotes = 0;
      for (const v of Object.values(votesForWord)) {
        if (v === true) approveVotes += 1;
        else if (v === false) rejectVotes += 1;
      }

      // Por defecto se aprueba si hay empate o no hay rechazos mayoritarios
      const isApproved = !!normalizedText && startsOk && rejectVotes <= approveVotes;

      pre[pid] = {
        rawText,
        normalizedText,
        startsOk,
        approveVotes,
        rejectVotes,
        isApproved,
      };

      if (isApproved) {
        validNormalizedCounts[normalizedText] = (validNormalizedCounts[normalizedText] || 0) + 1;
      }
    }

    // Segunda pasada: asignar 100 / 50 / 0 puntos
    for (const pid of playerIds) {
      const info = pre[pid];
      let points: number = STOP_POINTS.INVALID;
      let status: StopWordEvaluation['status'] = 'empty';
      let isDuplicate = false;

      if (!info.normalizedText) {
        status = 'empty';
        points = STOP_POINTS.INVALID;
      } else if (!info.startsOk) {
        status = 'wrong_letter';
        points = STOP_POINTS.INVALID;
      } else if (!info.isApproved) {
        status = 'rejected';
        points = STOP_POINTS.INVALID;
      } else {
        isDuplicate = (validNormalizedCounts[info.normalizedText] || 0) > 1;
        status = isDuplicate ? 'duplicate' : 'unique';
        points = isDuplicate ? STOP_POINTS.DUPLICATE : STOP_POINTS.UNIQUE;
      }

      evaluations[cat.id][pid] = {
        playerId: pid,
        categoryId: cat.id,
        rawText: info.rawText,
        normalizedText: info.normalizedText,
        startsWithLetter: info.startsOk,
        isDuplicate,
        approveVotes: info.approveVotes,
        rejectVotes: info.rejectVotes,
        isApproved: info.isApproved,
        points,
        status,
      };

      pointsByPlayer[pid] = (pointsByPlayer[pid] ?? 0) + points;
    }
  }

  return { evaluations, pointsByPlayer };
}

export function rankStopPlayers(
  playerIds: string[],
  roundsData: Record<string, StopRoundInput>[]
): StopRanking[] {
  const stats: Record<string, Omit<StopRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    stats[pid] = { playerId: pid, totalPoints: 0, stopsPressed: 0 };
  }

  for (const r of roundsData) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      stats[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.stoppedBy) stats[pid].stopsPressed += 1;
    }
  }

  const sorted = Object.values(stats).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.stopsPressed - a.stopsPressed;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class StopEngine implements GameEngine<StopConfig, StopRoundInput, StopRoundResult> {
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, StopRoundInput>,
    previousScores: Record<string, number>,
    _config: StopConfig
  ): Record<string, StopRoundResult> {
    const results: Record<string, StopRoundResult> = {};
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
    config: StopConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const limit = Number(config?.totalRounds ?? 5);
    if (limit > 0 && roundsPlayed >= limit) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const maxScore = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${limit} rondas de Stop!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
