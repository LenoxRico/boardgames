import { GameEngine } from '../../core/models/game.interface';
import {
  IMPOSTOR_CATEGORY_LABELS,
  IMPOSTOR_WORD_BANK,
  ImpostorCategory,
  ImpostorDifficulty,
  ImpostorWordPair,
} from './impostor.words';

export type ImpostorMode = 'classic' | 'infiltrated';
export type ImpostorHintType = 'none' | 'category' | 'first_letter' | 'both';
export type ImpostorClueMode = 'spoken' | 'written';

export type ImpostorWinnerSide = 'civilians' | 'impostors' | 'impostor_guessed';

export interface ImpostorConfig {
  gameMode: ImpostorMode;
  impostorCount: number;
  category: ImpostorCategory;
  difficulty: ImpostorDifficulty;
  impostorHint: ImpostorHintType;
  allowLastChanceGuess: boolean;
  clueMode: ImpostorClueMode;
  clueRounds: number;
  debateTimerSeconds: number;
  totalRounds: number; // 0 = libre / ilimitado
}

export interface ImpostorRoundInput {
  pointsEarned: number;
  role: 'civilian' | 'impostor';
  wonRound: boolean;
  votedForId?: string | null;
  votesReceived?: number;
  wasAccused?: boolean;
  secretWord?: string;
  infiltrateWord?: string;
  category?: ImpostorCategory;
  winnerSide?: ImpostorWinnerSide;
  lastChanceGuess?: string | null;
  lastChanceSuccess?: boolean;
}

export interface ImpostorRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface ImpostorClueEntry {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  clueRound: number;
  timestamp: number;
}

export interface ImpostorVoteTally {
  counts: Record<string, number>;
  topPlayerIds: string[];
  maxVotes: number;
  isTie: boolean;
  accusedPlayerId: string | null;
  totalVotes: number;
}

export interface ImpostorRoundOutcome {
  winnerSide: ImpostorWinnerSide;
  accusedPlayerId: string | null;
  isTie: boolean;
  impostorCaught: boolean;
  lastChanceSuccess: boolean;
  pointsByPlayer: Record<string, number>;
  reason: string;
}

export interface ImpostorPlayerRanking {
  playerId: string;
  totalPoints: number;
  roundsWon: number;
  winsAsImpostor: number;
  winsAsCivilian: number;
  rank: number;
}

export const IMPOSTOR_POINTS = {
  CIVILIAN_WIN: 2,
  CIVILIAN_PARTIAL_WHEN_GUESSED: 1,
  IMPOSTOR_SURVIVE: 3,
  IMPOSTOR_GUESSED_WORD: 3,
};

/**
 * Calcula cuántos impostores reales se pueden asignar según la cantidad de jugadores.
 * Siempre debe quedar una mayoría clara de civiles (al menos 2 civiles si hay >= 4 jugadores).
 */
export function getEffectiveImpostorCount(requested: number, playerCount: number): number {
  if (playerCount <= 2) return 1;
  const maxAllowed =
    playerCount <= 4 ? 1 : playerCount <= 6 ? 2 : Math.min(3, Math.floor((playerCount - 1) / 2));
  return Math.max(1, Math.min(Math.round(requested || 1), maxAllowed));
}

/**
 * Normaliza un texto para comparar intentos de adivinanza sin tildes, mayúsculas ni espacios extra.
 */
export function normalizeGuessText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifica si el intento de última oportunidad coincide con la palabra secreta.
 */
export function isLastChanceGuessCorrect(guess: string, secretWord: string): boolean {
  const g = normalizeGuessText(guess);
  const target = normalizeGuessText(secretWord);
  if (!g || !target) return false;
  return g === target;
}

/**
 * Devuelve la letra inicial legible para usar como pista al impostor.
 */
export function getWordInitialLetter(word: string): string {
  const trimmed = (word || '').trim();
  if (!trimmed) return '?';
  return trimmed.charAt(0).toUpperCase();
}

/**
 * Devuelve la etiqueta en español de una categoría.
 */
export function getCategoryLabel(category: ImpostorCategory | string | undefined): {
  label: string;
  emoji: string;
} {
  if (!category) return IMPOSTOR_CATEGORY_LABELS.remix;
  return (
    IMPOSTOR_CATEGORY_LABELS[category as ImpostorCategory] || {
      label: String(category),
      emoji: '🎭',
    }
  );
}

/**
 * Selecciona una pareja de palabras aleatoria evitando las ya usadas en la partida.
 */
export function pickRandomWordPair(
  category: ImpostorCategory = 'remix',
  difficulty: ImpostorDifficulty = 'all',
  usedWordIds: string[] = []
): ImpostorWordPair {
  let pool = IMPOSTOR_WORD_BANK.filter((item) => {
    const matchCategory = category === 'remix' || item.category === category;
    const matchDifficulty = difficulty === 'all' || item.difficulty === difficulty;
    return matchCategory && matchDifficulty;
  });

  // Si el filtro de dificultad deja el pool vacío, ignoramos la dificultad
  if (pool.length === 0) {
    pool = IMPOSTOR_WORD_BANK.filter((item) => category === 'remix' || item.category === category);
  }
  if (pool.length === 0) {
    pool = [...IMPOSTOR_WORD_BANK];
  }

  const unused = pool.filter((item) => !usedWordIds.includes(item.id));
  const finalPool = unused.length > 0 ? unused : pool;
  const idx = Math.floor(Math.random() * finalPool.length);
  return finalPool[idx];
}

/**
 * Mezcla un arreglo (Fisher-Yates) sin mutar el original.
 */
export function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Asigna aleatoriamente quién(es) será(n) el(los) impostor(es) de la ronda.
 */
export function assignImpostorIds(playerIds: string[], requestedCount: number): string[] {
  if (playerIds.length === 0) return [];
  const effectiveCount = getEffectiveImpostorCount(requestedCount, playerIds.length);
  const shuffled = shuffleList(playerIds);
  return shuffled.slice(0, effectiveCount);
}

/**
 * Contabiliza los votos secretos y determina si hay acusado único o empate.
 */
export function tallyVotes(votes: Record<string, string>): ImpostorVoteTally {
  const counts: Record<string, number> = {};
  let totalVotes = 0;

  for (const targetId of Object.values(votes || {})) {
    if (!targetId) continue;
    counts[targetId] = (counts[targetId] || 0) + 1;
    totalVotes += 1;
  }

  let maxVotes = 0;
  for (const count of Object.values(counts)) {
    if (count > maxVotes) maxVotes = count;
  }

  const topPlayerIds =
    maxVotes > 0
      ? Object.entries(counts)
          .filter(([, count]) => count === maxVotes)
          .map(([pid]) => pid)
      : [];

  const isTie = topPlayerIds.length > 1;
  const accusedPlayerId = !isTie && topPlayerIds.length === 1 ? topPlayerIds[0] : null;

  return {
    counts,
    topPlayerIds,
    maxVotes,
    isTie,
    accusedPlayerId,
    totalVotes,
  };
}

/**
 * Calcula el resultado y los puntos de la ronda según el acusado, los impostores
 * y si hubo robo en Última Oportunidad.
 */
export function calculateRoundOutcome(params: {
  playerIds: string[];
  impostorIds: string[];
  accusedPlayerId: string | null;
  isTie: boolean;
  lastChanceSuccess?: boolean;
}): ImpostorRoundOutcome {
  const { playerIds, impostorIds, accusedPlayerId, isTie, lastChanceSuccess = false } = params;
  const impostorSet = new Set(impostorIds);
  const impostorCaught = !isTie && accusedPlayerId !== null && impostorSet.has(accusedPlayerId);
  const pointsByPlayer: Record<string, number> = {};

  let winnerSide: ImpostorWinnerSide;
  let reason: string;

  if (impostorCaught) {
    if (lastChanceSuccess) {
      winnerSide = 'impostor_guessed';
      reason = '¡El Impostor fue descubierto pero adivinó la palabra secreta y robó la ronda!';
      for (const pid of playerIds) {
        pointsByPlayer[pid] = impostorSet.has(pid)
          ? IMPOSTOR_POINTS.IMPOSTOR_GUESSED_WORD
          : IMPOSTOR_POINTS.CIVILIAN_PARTIAL_WHEN_GUESSED;
      }
    } else {
      winnerSide = 'civilians';
      reason = '¡Los Civiles descubrieron al Impostor!';
      for (const pid of playerIds) {
        pointsByPlayer[pid] = impostorSet.has(pid) ? 0 : IMPOSTOR_POINTS.CIVILIAN_WIN;
      }
    }
  } else {
    winnerSide = 'impostors';
    reason = isTie
      ? '¡Empate en la votación! El Impostor logra escapar.'
      : '¡Acusaron a un inocente! El Impostor gana la ronda.';
    for (const pid of playerIds) {
      pointsByPlayer[pid] = impostorSet.has(pid) ? IMPOSTOR_POINTS.IMPOSTOR_SURVIVE : 0;
    }
  }

  return {
    winnerSide,
    accusedPlayerId,
    isTie,
    impostorCaught,
    lastChanceSuccess,
    pointsByPlayer,
    reason,
  };
}

/**
 * Construye los datos de ronda para guardar en MatchManager.
 */
export function buildRoundInputsFromOutcome(params: {
  playerIds: string[];
  impostorIds: string[];
  outcome: ImpostorRoundOutcome;
  votes: Record<string, string>;
  voteCounts: Record<string, number>;
  secretWord: string;
  infiltrateWord?: string;
  category: ImpostorCategory;
  lastChanceGuess?: string | null;
}): Record<string, ImpostorRoundInput> {
  const {
    playerIds,
    impostorIds,
    outcome,
    votes,
    voteCounts,
    secretWord,
    infiltrateWord,
    category,
    lastChanceGuess,
  } = params;
  const impostorSet = new Set(impostorIds);
  const result: Record<string, ImpostorRoundInput> = {};

  for (const pid of playerIds) {
    const isImp = impostorSet.has(pid);
    const wonRound =
      outcome.winnerSide === 'civilians'
        ? !isImp
        : outcome.winnerSide === 'impostors' || outcome.winnerSide === 'impostor_guessed'
          ? isImp
          : false;

    result[pid] = {
      pointsEarned: outcome.pointsByPlayer[pid] ?? 0,
      role: isImp ? 'impostor' : 'civilian',
      wonRound,
      votedForId: votes[pid] ?? null,
      votesReceived: voteCounts[pid] ?? 0,
      wasAccused: outcome.accusedPlayerId === pid,
      secretWord,
      infiltrateWord,
      category,
      winnerSide: outcome.winnerSide,
      lastChanceGuess: lastChanceGuess ?? null,
      lastChanceSuccess: outcome.lastChanceSuccess,
    };
  }

  return result;
}

/**
 * Calcula estadísticas y ranking acumulados de los jugadores a lo largo de la partida.
 */
export function rankImpostorPlayers(
  playerIds: string[],
  roundsInputs: Record<string, ImpostorRoundInput>[]
): ImpostorPlayerRanking[] {
  const statsMap: Record<string, Omit<ImpostorPlayerRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    statsMap[pid] = {
      playerId: pid,
      totalPoints: 0,
      roundsWon: 0,
      winsAsImpostor: 0,
      winsAsCivilian: 0,
    };
  }

  for (const roundData of roundsInputs) {
    for (const pid of playerIds) {
      const inp = roundData[pid];
      if (!inp) continue;
      statsMap[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.wonRound) {
        statsMap[pid].roundsWon += 1;
        if (inp.role === 'impostor') {
          statsMap[pid].winsAsImpostor += 1;
        } else {
          statsMap[pid].winsAsCivilian += 1;
        }
      }
    }
  }

  const sorted = Object.values(statsMap).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.winsAsImpostor !== a.winsAsImpostor) return b.winsAsImpostor - a.winsAsImpostor;
    return b.roundsWon - a.roundsWon;
  });

  let currentRank = 1;
  return sorted.map((item, idx) => {
    if (
      idx > 0 &&
      (item.totalPoints !== sorted[idx - 1].totalPoints ||
        item.winsAsImpostor !== sorted[idx - 1].winsAsImpostor)
    ) {
      currentRank = idx + 1;
    }
    return { ...item, rank: currentRank };
  });
}

export class ImpostorEngine
  implements GameEngine<ImpostorConfig, ImpostorRoundInput, ImpostorRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, ImpostorRoundInput>,
    previousScores: Record<string, number>,
    _config: ImpostorConfig
  ): Record<string, ImpostorRoundResult> {
    const results: Record<string, ImpostorRoundResult> = {};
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
    config: ImpostorConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const limit = Number(config?.totalRounds ?? 0);
    const entries = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);

    if (limit > 0 && roundsPlayed >= limit) {
      const maxScore = entries[0]?.[1] ?? 0;
      const winnerIds = entries.filter(([, score]) => score === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${limit} rondas de El Impostor!`,
        winnerIds,
      };
    }

    return {
      isGameOver: false,
      winnerIds: [],
    };
  }
}
