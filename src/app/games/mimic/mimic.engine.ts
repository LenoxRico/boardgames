import { GameEngine } from '../../core/models/game.interface';
import {
  MIMIC_CARDS,
  MIMIC_CATEGORY_META,
  MimicCardItem,
  MimicCategoryId,
} from './mimic.words';

export type MimicTeamId = 'A' | 'B';

export interface MimicConfig {
  roundSeconds: number; // 45 | 60 | 90
  targetScore: number; // meta de puntos
  maxSkipsPerTurn: number; // límite de pasos por turno
  category: MimicCategoryId;
  enableSound: boolean;
}

export interface MimicTurnLogEntry {
  text: string;
  type: 'accion' | 'personaje';
  result: 'correct' | 'skip';
}

export interface MimicRoundInput {
  pointsEarned: number;
  teamId: MimicTeamId;
  correctCount: number;
  skipsUsed: number;
  actorPlayerId?: string;
  log?: MimicTurnLogEntry[];
}

export interface MimicRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface MimicTeamTotals {
  teamA: number;
  teamB: number;
  roundsA: number;
  roundsB: number;
  skipsA: number;
  skipsB: number;
}

export function getMimicCategoryMeta(category: MimicCategoryId | string | undefined) {
  if (!category) return MIMIC_CATEGORY_META.mix;
  return MIMIC_CATEGORY_META[category as MimicCategoryId] || MIMIC_CATEGORY_META.mix;
}

export function buildShuffledMimicDeck(
  category: MimicCategoryId = 'mix',
  usedIds: string[] = []
): MimicCardItem[] {
  const pool =
    category === 'mix'
      ? [...MIMIC_CARDS]
      : MIMIC_CARDS.filter((c) => c.category === category);
  const safePool = pool.length > 0 ? pool : [...MIMIC_CARDS];
  const unused = safePool.filter((c) => !usedIds.includes(c.id));
  const target = unused.length >= 6 ? unused : safePool;

  for (let i = target.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [target[i], target[j]] = [target[j], target[i]];
  }
  return target;
}

export function calculateMimicTeamTotals(
  roundsData: Record<string, MimicRoundInput>[]
): MimicTeamTotals {
  const totals: MimicTeamTotals = {
    teamA: 0,
    teamB: 0,
    roundsA: 0,
    roundsB: 0,
    skipsA: 0,
    skipsB: 0,
  };

  for (const r of roundsData) {
    const first = Object.values(r).find((v) => v && v.teamId);
    if (!first) continue;
    if (first.teamId === 'A') {
      totals.teamA += first.correctCount ?? first.pointsEarned ?? 0;
      totals.roundsA += 1;
      totals.skipsA += first.skipsUsed ?? 0;
    } else {
      totals.teamB += first.correctCount ?? first.pointsEarned ?? 0;
      totals.roundsB += 1;
      totals.skipsB += first.skipsUsed ?? 0;
    }
  }
  return totals;
}

export function canSkipInMimicTurn(skipsUsed: number, maxSkips: number): boolean {
  if (maxSkips <= 0) return false;
  return skipsUsed < maxSkips;
}

export function playMimicSound(type: 'correct' | 'skip' | 'tick' | 'finish', enabled = true): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tone = (freq: number, start: number, dur: number, wave: OscillatorType = 'triangle', gain = 0.16) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(gain, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    if (type === 'correct') {
      tone(659.25, now, 0.1, 'triangle', 0.2);
      tone(987.77, now + 0.08, 0.2, 'triangle', 0.22);
    } else if (type === 'skip') {
      tone(290, now, 0.12, 'sawtooth', 0.1);
      tone(210, now + 0.08, 0.16, 'sawtooth', 0.09);
    } else if (type === 'tick') {
      tone(760, now, 0.06, 'sine', 0.08);
    } else if (type === 'finish') {
      tone(523.25, now, 0.14, 'triangle', 0.18);
      tone(659.25, now + 0.12, 0.14, 'triangle', 0.18);
      tone(783.99, now + 0.24, 0.34, 'triangle', 0.2);
    }
    setTimeout(() => {
      try { ctx.close(); } catch {}
    }, 900);
  } catch {}
}

export class MimicEngine
  implements GameEngine<MimicConfig, MimicRoundInput, MimicRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, MimicRoundInput>,
    previousScores: Record<string, number>,
    _config: MimicConfig
  ): Record<string, MimicRoundResult> {
    const results: Record<string, MimicRoundResult> = {};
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
    config: MimicConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const target = Math.max(1, Number(config?.targetScore ?? 15));
    const entries = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
    const topScore = entries[0]?.[1] ?? 0;

    if (topScore >= target) {
      const winnerIds = entries.filter(([, s]) => s === topScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Se alcanzó la meta de ${target} puntos!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
