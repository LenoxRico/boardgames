import { GameEngine } from '../../core/models/game.interface';
import {
  FAKE_ARTIST_PACKS,
  FAKE_ARTIST_WORDS,
  FakeArtistPackId,
  FakeArtistWordItem,
} from './fake-artist.words';

export interface FakeArtistPoint {
  /** Coordenada normalizada 0..1000 para máxima compacidad en Firestore */
  x: number;
  y: number;
}

export interface FakeArtistStroke {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  roundLap: number;
  points: FakeArtistPoint[];
  timestamp: number;
}

export interface FakeArtistConfig {
  packId: FakeArtistPackId;
  strokeRounds: number; // vueltas de trazos por jugador (estándar: 2)
  turnTimerSeconds: number; // timer corto por turno de trazo (ej. 20s)
  allowLastChanceGuess: boolean;
  totalRounds: number; // 0 = libre
}

export type FakeArtistWinnerSide = 'artists' | 'fake_artist' | 'fake_artist_guessed';

export interface FakeArtistRoundInput {
  pointsEarned: number;
  role: 'artist' | 'fake_artist';
  wonRound: boolean;
  votedForId?: string | null;
  votesReceived?: number;
  secretWord?: string;
  category?: FakeArtistPackId;
  winnerSide?: FakeArtistWinnerSide;
}

export interface FakeArtistRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface FakeArtistVoteTally {
  counts: Record<string, number>;
  topPlayerIds: string[];
  maxVotes: number;
  isTie: boolean;
  accusedPlayerId: string | null;
  totalVotes: number;
}

export interface FakeArtistRoundOutcome {
  winnerSide: FakeArtistWinnerSide;
  accusedPlayerId: string | null;
  isTie: boolean;
  fakeCaught: boolean;
  lastChanceSuccess: boolean;
  pointsByPlayer: Record<string, number>;
  reason: string;
}

export interface FakeArtistRanking {
  playerId: string;
  totalPoints: number;
  winsAsFake: number;
  winsAsArtist: number;
  rank: number;
}

export const FAKE_ARTIST_COLORS = [
  '#2563eb', // Azul
  '#10b981', // Esmeralda
  '#f59e0b', // Ámbar
  '#ec4899', // Rosa
  '#7c3aed', // Violeta
  '#06b6d4', // Cian
  '#ef4444', // Rojo
  '#84cc16', // Lima
  '#f97316', // Naranja
  '#14b8a6', // Turquesa
  '#6366f1', // Índigo
  '#475569', // Pizarra
];

export const FAKE_ARTIST_POINTS = {
  ARTIST_WIN: 2,
  FAKE_WIN_SURVIVE: 3,
  FAKE_WIN_GUESS: 3,
  ARTIST_PARTIAL_WHEN_GUESSED: 1,
} as const;

export function getFakeArtistColor(index: number): string {
  return FAKE_ARTIST_COLORS[index % FAKE_ARTIST_COLORS.length];
}

export function getFakeArtistPackMeta(packId: FakeArtistPackId | string | undefined) {
  if (!packId) return FAKE_ARTIST_PACKS.mix_familiar;
  return (
    FAKE_ARTIST_PACKS[packId as FakeArtistPackId] || {
      label: String(packId),
      emoji: '🎨',
      description: '',
    }
  );
}

export function pickRandomFakeArtistWord(
  packId: FakeArtistPackId = 'mix_familiar',
  usedIds: string[] = []
): FakeArtistWordItem {
  const pool =
    packId === 'mix_familiar'
      ? FAKE_ARTIST_WORDS
      : FAKE_ARTIST_WORDS.filter((w) => w.category === packId);
  const safePool = pool.length > 0 ? pool : FAKE_ARTIST_WORDS;
  const unused = safePool.filter((w) => !usedIds.includes(w.id));
  const finalPool = unused.length > 0 ? unused : safePool;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

export function shuffleFakeArtistOrder(playerIds: string[]): string[] {
  const copy = [...playerIds];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeTextForGuess(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isFakeArtistGuessCorrect(guess: string, secretWord: string): boolean {
  const g = normalizeTextForGuess(guess);
  const target = normalizeTextForGuess(secretWord);
  if (!g || !target) return false;
  return g === target;
}

/**
 * Reduce un trazo denso de pointermove a un máximo controlado de puntos
 * manteniendo suavidad y un payload ligero para Firestore.
 */
export function compactStrokePoints(
  points: FakeArtistPoint[],
  maxPoints = 90
): FakeArtistPoint[] {
  const cleaned = points.map((p) => ({
    x: Math.max(0, Math.min(1000, Math.round(p.x))),
    y: Math.max(0, Math.min(1000, Math.round(p.y))),
  }));
  if (cleaned.length <= maxPoints) return cleaned;
  const result: FakeArtistPoint[] = [cleaned[0]];
  const step = (cleaned.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    result.push(cleaned[Math.round(i * step)]);
  }
  result.push(cleaned[cleaned.length - 1]);
  return result;
}

export function tallyFakeArtistVotes(votes: Record<string, string>): FakeArtistVoteTally {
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
  return { counts, topPlayerIds, maxVotes, isTie, accusedPlayerId, totalVotes };
}

export function calculateFakeArtistOutcome(params: {
  playerIds: string[];
  fakeArtistId: string;
  accusedPlayerId: string | null;
  isTie: boolean;
  lastChanceSuccess?: boolean;
}): FakeArtistRoundOutcome {
  const { playerIds, fakeArtistId, accusedPlayerId, isTie, lastChanceSuccess = false } = params;
  const fakeCaught = !isTie && accusedPlayerId === fakeArtistId;
  const pointsByPlayer: Record<string, number> = {};

  let winnerSide: FakeArtistWinnerSide;
  let reason: string;

  if (fakeCaught) {
    if (lastChanceSuccess) {
      winnerSide = 'fake_artist_guessed';
      reason = '¡Atraparon al Falso Artista, pero adivinó la obra y robó la ronda!';
      for (const pid of playerIds) {
        pointsByPlayer[pid] =
          pid === fakeArtistId
            ? FAKE_ARTIST_POINTS.FAKE_WIN_GUESS
            : FAKE_ARTIST_POINTS.ARTIST_PARTIAL_WHEN_GUESSED;
      }
    } else {
      winnerSide = 'artists';
      reason = '¡Los Artistas descubrieron al Falso Artista!';
      for (const pid of playerIds) {
        pointsByPlayer[pid] = pid === fakeArtistId ? 0 : FAKE_ARTIST_POINTS.ARTIST_WIN;
      }
    }
  } else {
    winnerSide = 'fake_artist';
    reason = isTie
      ? '¡Empate en la votación! El Falso Artista escapa.'
      : '¡Acusaron a un verdadero artista! Gana el Falso Artista.';
    for (const pid of playerIds) {
      pointsByPlayer[pid] = pid === fakeArtistId ? FAKE_ARTIST_POINTS.FAKE_WIN_SURVIVE : 0;
    }
  }

  return {
    winnerSide,
    accusedPlayerId,
    isTie,
    fakeCaught,
    lastChanceSuccess,
    pointsByPlayer,
    reason,
  };
}

export function rankFakeArtistPlayers(
  playerIds: string[],
  roundsInputs: Record<string, FakeArtistRoundInput>[]
): FakeArtistRanking[] {
  const stats: Record<string, Omit<FakeArtistRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    stats[pid] = { playerId: pid, totalPoints: 0, winsAsFake: 0, winsAsArtist: 0 };
  }

  for (const r of roundsInputs) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      stats[pid].totalPoints += inp.pointsEarned ?? 0;
      if (inp.wonRound) {
        if (inp.role === 'fake_artist') stats[pid].winsAsFake += 1;
        else stats[pid].winsAsArtist += 1;
      }
    }
  }

  const sorted = Object.values(stats).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.winsAsFake - a.winsAsFake;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class FakeArtistEngine
  implements GameEngine<FakeArtistConfig, FakeArtistRoundInput, FakeArtistRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, FakeArtistRoundInput>,
    previousScores: Record<string, number>,
    _config: FakeArtistConfig
  ): Record<string, FakeArtistRoundResult> {
    const results: Record<string, FakeArtistRoundResult> = {};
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
    config: FakeArtistConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const limit = Number(config?.totalRounds ?? 0);
    if (limit > 0 && roundsPlayed >= limit) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const maxScore = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${limit} rondas de Falso Artista!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
