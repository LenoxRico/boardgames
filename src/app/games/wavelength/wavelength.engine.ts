import { GameEngine } from '../../core/models/game.interface';
import {
  WAVELENGTH_CARDS,
  WAVELENGTH_CATEGORY_LABELS,
  WavelengthCategory,
  WavelengthSpectrumCard,
} from './wavelength.cards';

export type WavelengthMode = 'teams' | 'coop';
export type WavelengthTeamId = 'A' | 'B';
export type WavelengthSideGuess = 'left' | 'right';

export interface WavelengthConfig {
  gameMode: WavelengthMode;
  targetScore: number; // En modo equipos: meta para ganar (ej. 10)
  totalRounds: number; // En modo coop: rondas fijas (ej. 7); en equipos 0 = hasta meta
  enableLeftRightGuess: boolean;
  category: WavelengthCategory;
  timerSeconds: number; // 0 = sin límite
}

export interface WavelengthRoundInput {
  pointsEarned: number;
  teamId?: WavelengthTeamId;
  activeTeamPoints?: number;
  rivalBonusPoints?: number;
  targetPosition?: number;
  guessPosition?: number;
  leftLabel?: string;
  rightLabel?: string;
  clue?: string;
  rivalGuess?: WavelengthSideGuess | null;
  rivalCorrect?: boolean;
}

export interface WavelengthRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface WavelengthScoreOutcome {
  distance: number;
  points: 0 | 2 | 3 | 4;
  label: string;
  actualSideFromGuess: 'left' | 'right' | 'exact';
  rivalCorrect: boolean;
  rivalBonus: 0 | 1;
}

/**
 * Radios / distancias (en escala 0..100) para las zonas de puntuación del semicírculo:
 * - Centro (4 pts): ±3.5 (7% del arco)
 * - Zona media (3 pts): ±10.5 (21% del arco)
 * - Zona exterior (2 pts): ±18 (36% del arco)
 */
export const WAVELENGTH_BANDS = {
  FOUR_HALF_WIDTH: 3.5,
  THREE_HALF_WIDTH: 10.5,
  TWO_HALF_WIDTH: 18,
} as const;

/**
 * Limita un valor numérico al rango [0, 100].
 */
export function clampDialValue(value: number): number {
  if (Number.isNaN(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

/**
 * Convierte un valor de escala [0, 100] a ángulo de semicírculo [-90°, +90°].
 */
export function dialValueToAngle(value: number): number {
  const clamped = clampDialValue(value);
  return (clamped / 100) * 180 - 90;
}

/**
 * Calcula una posición objetivo aleatoria dentro de un rango cómodo [10, 90]
 * para que las bandas sean siempre visibles y jugables.
 */
export function generateTargetPosition(min = 10, max = 90): number {
  const safeMin = Math.max(4, min);
  const safeMax = Math.min(96, max);
  return Math.round(safeMin + Math.random() * (safeMax - safeMin));
}

/**
 * Selecciona una tarjeta de espectro aleatoria evitando repetir las ya usadas.
 */
export function pickRandomSpectrumCard(
  category: WavelengthCategory = 'all',
  usedIds: string[] = []
): WavelengthSpectrumCard {
  const pool =
    category === 'all'
      ? WAVELENGTH_CARDS
      : WAVELENGTH_CARDS.filter((c) => c.category === category);
  const safePool = pool.length > 0 ? pool : WAVELENGTH_CARDS;
  const unused = safePool.filter((c) => !usedIds.includes(c.id));
  const finalPool = unused.length > 0 ? unused : safePool;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

export function getWavelengthCategoryMeta(category: WavelengthCategory | string | undefined) {
  if (!category) return WAVELENGTH_CATEGORY_LABELS.all;
  return (
    WAVELENGTH_CATEGORY_LABELS[category as WavelengthCategory] || {
      label: String(category),
      emoji: '📡',
    }
  );
}

/**
 * Calcula los puntos obtenidos por cercanía entre la aguja y el objetivo (4, 3, 2 o 0),
 * además del bonus opcional de Izquierda / Derecha para el equipo rival.
 */
export function calculateWavelengthOutcome(
  targetPosition: number,
  guessPosition: number,
  rivalGuess: WavelengthSideGuess | null = null,
  enableLeftRightBonus = true
): WavelengthScoreOutcome {
  const t = clampDialValue(targetPosition);
  const g = clampDialValue(guessPosition);
  const distance = Math.round(Math.abs(t - g) * 10) / 10;

  let points: 0 | 2 | 3 | 4 = 0;
  let label = '¡Fuera de onda!';
  if (distance <= WAVELENGTH_BANDS.FOUR_HALF_WIDTH) {
    points = 4;
    label = '🎯 ¡Centro exacto!';
  } else if (distance <= WAVELENGTH_BANDS.THREE_HALF_WIDTH) {
    points = 3;
    label = '🔥 ¡Súper cerca!';
  } else if (distance <= WAVELENGTH_BANDS.TWO_HALF_WIDTH) {
    points = 2;
    label = '✨ ¡En la zona!';
  }

  const actualSideFromGuess: 'left' | 'right' | 'exact' =
    Math.abs(t - g) < 0.05 ? 'exact' : t < g ? 'left' : 'right';

  // El rival acierta +1 pt solo si el equipo activo NO clavó el centro (4 pts)
  const rivalCorrect =
    enableLeftRightBonus &&
    points < 4 &&
    rivalGuess !== null &&
    actualSideFromGuess !== 'exact' &&
    rivalGuess === actualSideFromGuess;

  return {
    distance,
    points,
    label,
    actualSideFromGuess,
    rivalCorrect,
    rivalBonus: rivalCorrect ? 1 : 0,
  };
}

/**
 * Evalúa el nivel de sintonía grupal para el modo cooperativo.
 */
export function getCoopSyncRank(score: number, roundsPlayed: number): {
  title: string;
  emoji: string;
} {
  const maxPossible = Math.max(1, roundsPlayed * 4);
  const ratio = score / maxPossible;
  if (ratio >= 0.85) return { title: 'Telepatía Absoluta', emoji: '🧠' };
  if (ratio >= 0.68) return { title: 'Mentes Conectadas', emoji: '⚡' };
  if (ratio >= 0.5) return { title: 'Buena Sintonía', emoji: '📡' };
  if (ratio >= 0.3) return { title: 'Interferencia Leve', emoji: '📻' };
  return { title: 'Fuera de Frecuencia', emoji: '🌪️' };
}

export class WavelengthEngine
  implements GameEngine<WavelengthConfig, WavelengthRoundInput, WavelengthRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, WavelengthRoundInput>,
    previousScores: Record<string, number>,
    _config: WavelengthConfig
  ): Record<string, WavelengthRoundResult> {
    const results: Record<string, WavelengthRoundResult> = {};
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
    config: WavelengthConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const mode = config?.gameMode || 'teams';
    const entries = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);

    if (mode === 'coop') {
      const limit = Number(config?.totalRounds || 7);
      if (limit > 0 && roundsPlayed >= limit) {
        const winnerIds = entries.map(([id]) => id);
        return {
          isGameOver: true,
          reason: `¡Completaron las ${limit} rondas en sintonía!`,
          winnerIds,
        };
      }
      return { isGameOver: false, winnerIds: [] };
    }

    // Modo equipos: termina cuando se alcanza el puntaje meta (o límite de rondas si > 0)
    const target = Number(config?.targetScore || 10);
    const topScore = entries[0]?.[1] ?? 0;
    const roundLimit = Number(config?.totalRounds || 0);

    if (topScore >= target || (roundLimit > 0 && roundsPlayed >= roundLimit)) {
      const winnerIds = entries.filter(([, s]) => s === topScore).map(([id]) => id);
      return {
        isGameOver: true,
        reason:
          topScore >= target
            ? `¡Se alcanzó la meta de ${target} puntos!`
            : `¡Se completaron las ${roundLimit} rondas!`,
        winnerIds,
      };
    }

    return { isGameOver: false, winnerIds: [] };
  }
}
