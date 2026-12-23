import { GameEngine } from '../../core/models/game.interface';
import { TabooCategory } from './taboo.words';

export type TabooActionKind = 'hit' | 'skip' | 'taboo';

export interface TabooConfig {
  category: TabooCategory;
  roundTimerSeconds: number; // 45 | 60 | 90
  maxSkipsPerTurn: number; // 0 = ilimitados
  roundsPerPlayer: number; // 1 | 2 | 0 (libre)
  tabooPenalty: boolean; // true = -1 por infracción, false = 0
}

export interface TabooRoundInput {
  pointsEarned: number;
  hits: number;
  skips: number;
  taboos: number;
}

export interface TabooRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface TabooTurnSummary {
  hits: number;
  skips: number;
  taboos: number;
  score: number;
}

export interface TabooActionLog {
  seq: number;
  word: string;
  action: TabooActionKind;
  byName?: string;
}

export interface TabooRanking {
  playerId: string;
  totalPoints: number;
  totalHits: number;
  totalTaboos: number;
  rank: number;
}

/**
 * Calcula la puntuación de un turno de Palabras Prohibidas:
 * - Cada acierto: +1
 * - Cada infracción (tabú): -1 si tabooPenalty es true, si no 0
 * - Cada omisión: 0
 */
export function computeTabooTurnScore(
  hits: number,
  taboos: number,
  tabooPenalty = true
): number {
  const penalty = tabooPenalty ? Math.max(0, taboos) : 0;
  return Math.max(0, hits) - penalty;
}

/**
 * Aplica de forma pura y atómica una acción (`hit`, `skip`, `taboo`) validando `expectedCardSeq`
 * para evitar doble puntuación por pulsaciones simultáneas.
 */
export function applyAtomicTabooAction(params: {
  activeCardSeq: number;
  expectedCardSeq: number;
  action: TabooActionKind;
  hits: number;
  skips: number;
  taboos: number;
  maxSkipsPerTurn: number;
  tabooPenalty: boolean;
}): {
  applied: boolean;
  reason?: 'stale_card' | 'skip_limit';
  nextCardSeq: number;
  hits: number;
  skips: number;
  taboos: number;
  turnScore: number;
} {
  const {
    activeCardSeq,
    expectedCardSeq,
    action,
    hits,
    skips,
    taboos,
    maxSkipsPerTurn,
    tabooPenalty,
  } = params;

  if (activeCardSeq !== expectedCardSeq) {
    return {
      applied: false,
      reason: 'stale_card',
      nextCardSeq: activeCardSeq,
      hits,
      skips,
      taboos,
      turnScore: computeTabooTurnScore(hits, taboos, tabooPenalty),
    };
  }

  if (action === 'skip' && maxSkipsPerTurn > 0 && skips >= maxSkipsPerTurn) {
    return {
      applied: false,
      reason: 'skip_limit',
      nextCardSeq: activeCardSeq,
      hits,
      skips,
      taboos,
      turnScore: computeTabooTurnScore(hits, taboos, tabooPenalty),
    };
  }

  const nextHits = action === 'hit' ? hits + 1 : hits;
  const nextSkips = action === 'skip' ? skips + 1 : skips;
  const nextTaboos = action === 'taboo' ? taboos + 1 : taboos;

  return {
    applied: true,
    nextCardSeq: activeCardSeq + 1,
    hits: nextHits,
    skips: nextSkips,
    taboos: nextTaboos,
    turnScore: computeTabooTurnScore(nextHits, nextTaboos, tabooPenalty),
  };
}

export function rankTabooPlayers(
  playerIds: string[],
  roundsData: Record<string, TabooRoundInput>[]
): TabooRanking[] {
  const stats: Record<string, Omit<TabooRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    stats[pid] = { playerId: pid, totalPoints: 0, totalHits: 0, totalTaboos: 0 };
  }

  for (const r of roundsData) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      stats[pid].totalPoints += inp.pointsEarned ?? 0;
      stats[pid].totalHits += inp.hits ?? 0;
      stats[pid].totalTaboos += inp.taboos ?? 0;
    }
  }

  const sorted = Object.values(stats).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.totalHits !== a.totalHits) return b.totalHits - a.totalHits;
    return a.totalTaboos - b.totalTaboos;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalPoints !== sorted[idx - 1].totalPoints) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class TabooEngine implements GameEngine<TabooConfig, TabooRoundInput, TabooRoundResult> {
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, TabooRoundInput>,
    previousScores: Record<string, number>,
    _config: TabooConfig
  ): Record<string, TabooRoundResult> {
    const results: Record<string, TabooRoundResult> = {};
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
    config: TabooConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const turnsPerPlayer = Number(config?.roundsPerPlayer ?? 1);
    const totalPlayers = Object.keys(totalScores).length || 1;
    const totalTargetRounds = turnsPerPlayer > 0 ? turnsPerPlayer * totalPlayers : 0;

    if (totalTargetRounds > 0 && roundsPlayed >= totalTargetRounds) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const maxScore = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === maxScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se completaron las ${totalTargetRounds} rondas de Palabras Prohibidas!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
