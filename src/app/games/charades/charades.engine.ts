import { GameEngine } from '../../core/models/game.interface';
import {
  CHARADES_DECKS,
  CHARADES_WORDS,
  CharadesDeckId,
  CharadesWordItem,
} from './charades.words';

export type CharadesTiltAction = 'correct' | 'pass' | 'neutral';

export interface CharadesConfig {
  deckId: CharadesDeckId;
  roundSeconds: number; // default 60
  roundsPerPlayer: number; // vueltas por jugador (ej. 1, 2 o 3; 0 = libre)
  enableTilt: boolean;
  enableSound: boolean;
  enableVibration: boolean;
}

export interface CharadesRoundEntry {
  word: string;
  deck: string;
  result: 'correct' | 'pass';
}

export interface CharadesRoundInput {
  pointsEarned: number;
  correctCount: number;
  passCount: number;
  deckId?: CharadesDeckId;
  wordsLog?: CharadesRoundEntry[];
}

export interface CharadesRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export interface CharadesPlayerRanking {
  playerId: string;
  totalCorrect: number;
  totalPassed: number;
  roundsPlayed: number;
  bestRound: number;
  rank: number;
}

/**
 * Mezcla y devuelve las palabras del mazo seleccionado evitando repetir las usadas.
 */
export function buildShuffledDeck(
  deckId: CharadesDeckId = 'mix_familiar',
  usedIds: string[] = []
): CharadesWordItem[] {
  const pool =
    deckId === 'mix_familiar'
      ? [...CHARADES_WORDS]
      : CHARADES_WORDS.filter((w) => w.deck === deckId);
  const safePool = pool.length > 0 ? pool : [...CHARADES_WORDS];
  const unused = safePool.filter((w) => !usedIds.includes(w.id));
  const target = unused.length >= 6 ? unused : safePool;

  for (let i = target.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [target[i], target[j]] = [target[j], target[i]];
  }
  return target;
}

export function getCharadesDeckMeta(deckId: CharadesDeckId | string | undefined) {
  if (!deckId) return CHARADES_DECKS.mix_familiar;
  return CHARADES_DECKS[deckId as CharadesDeckId] || CHARADES_DECKS.mix_familiar;
}

/**
 * Interpreta la inclinación del dispositivo en modo horizontal (en la frente)
 * usando el ángulo `gamma` de DeviceOrientationEvent:
 * - En posición vertical perpendicular a la frente, |gamma| ≈ 70°..90°.
 * - Al inclinar la pantalla hacia el SUELO (Acierto): `|gamma|` baja de ~45°.
 * - Con `beta` o `gamma` según orientación, devolvemos 'correct', 'pass' o 'neutral'
 *   usando histéresis para evitar disparos repetidos.
 *
 * Para simplificar en ambos lados horizontales (`orientation: 90` y `-90`):
 * - `tiltValue` representa la inclinación firmada hacia abajo (+) o hacia arriba (-),
 *   en grados respecto a la posición neutra perpendicular.
 */
export function evaluateTiltAction(
  signedTiltDegrees: number,
  threshold = 38,
  neutralZone = 18
): CharadesTiltAction {
  if (!Number.isFinite(signedTiltDegrees)) return 'neutral';
  if (signedTiltDegrees >= threshold) return 'correct';
  if (signedTiltDegrees <= -threshold) return 'pass';
  if (Math.abs(signedTiltDegrees) <= neutralZone) return 'neutral';
  return 'neutral';
}

/**
 * Convierte `gamma` de DeviceOrientationEvent (en landscape) a una inclinación firmada
 * donde positivo = inclinar pantalla hacia abajo (Acierto) y negativo = hacia arriba (Paso).
 */
export function computeForeheadTilt(
  gamma: number | null | undefined,
  landscapeSign: 1 | -1 = 1
): number {
  if (gamma === null || gamma === undefined || Number.isNaN(gamma)) return 0;
  // Cuando el móvil está recto en la frente en horizontal:
  // gamma está cerca de -90° (o +90° según el lado por el que se gire).
  const g = gamma * landscapeSign;
  // Distancia firmada desde la vertical (±90°):
  // En landscape izquierdo, normal ~ -90°: hacia abajo pasa por -45°..0°, hacia arriba cruza a +90° -> +45°
  if (g < 0) {
    return 90 + g; // -90 -> 0, -45 -> +45 (hacia abajo / acierto)
  }
  return g - 90; // +90 -> 0, +45 -> -45 (hacia arriba / paso)
}

/**
 * Reproduce un sonido corto sintetizado con Web Audio API (sin depender de archivos mp3 externos).
 */
export function playCharadesSound(
  type: 'correct' | 'pass' | 'tick' | 'finish',
  enabled = true
): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, wave: OscillatorType = 'sine', gain = 0.16) => {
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
      tone(587.33, now, 0.12, 'triangle', 0.2);
      tone(880, now + 0.09, 0.22, 'triangle', 0.22);
    } else if (type === 'pass') {
      tone(300, now, 0.14, 'sawtooth', 0.1);
      tone(220, now + 0.1, 0.2, 'sawtooth', 0.1);
    } else if (type === 'tick') {
      tone(740, now, 0.06, 'sine', 0.08);
    } else if (type === 'finish') {
      tone(523.25, now, 0.15, 'triangle', 0.18);
      tone(659.25, now + 0.14, 0.15, 'triangle', 0.18);
      tone(783.99, now + 0.28, 0.35, 'triangle', 0.2);
    }

    setTimeout(() => {
      try { ctx.close(); } catch {}
    }, 900);
  } catch {}
}

/**
 * Feedback háptico seguro en dispositivos compatibles.
 */
export function triggerCharadesVibration(
  type: 'correct' | 'pass' | 'finish',
  enabled = true
): void {
  if (!enabled || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    if (type === 'correct') navigator.vibrate(60);
    else if (type === 'pass') navigator.vibrate([45, 40, 45]);
    else if (type === 'finish') navigator.vibrate([100, 60, 180]);
  } catch {}
}

export function rankCharadesPlayers(
  playerIds: string[],
  roundsInputs: Record<string, CharadesRoundInput>[]
): CharadesPlayerRanking[] {
  const map: Record<string, Omit<CharadesPlayerRanking, 'rank'>> = {};
  for (const pid of playerIds) {
    map[pid] = {
      playerId: pid,
      totalCorrect: 0,
      totalPassed: 0,
      roundsPlayed: 0,
      bestRound: 0,
    };
  }

  for (const r of roundsInputs) {
    for (const pid of playerIds) {
      const inp = r[pid];
      if (!inp) continue;
      if ((inp.correctCount ?? 0) > 0 || (inp.passCount ?? 0) > 0 || (inp.wordsLog?.length ?? 0) > 0) {
        map[pid].roundsPlayed += 1;
      }
      map[pid].totalCorrect += inp.correctCount ?? 0;
      map[pid].totalPassed += inp.passCount ?? 0;
      if ((inp.correctCount ?? 0) > map[pid].bestRound) {
        map[pid].bestRound = inp.correctCount ?? 0;
      }
    }
  }

  const sorted = Object.values(map).sort((a, b) => {
    if (b.totalCorrect !== a.totalCorrect) return b.totalCorrect - a.totalCorrect;
    if (b.bestRound !== a.bestRound) return b.bestRound - a.bestRound;
    return a.totalPassed - b.totalPassed;
  });

  let rank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && item.totalCorrect !== sorted[idx - 1].totalCorrect) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export class CharadesEngine
  implements GameEngine<CharadesConfig, CharadesRoundInput, CharadesRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, CharadesRoundInput>,
    previousScores: Record<string, number>,
    _config: CharadesConfig
  ): Record<string, CharadesRoundResult> {
    const results: Record<string, CharadesRoundResult> = {};
    for (const [playerId, input] of Object.entries(inputs)) {
      const prev = previousScores[playerId] ?? 0;
      const roundScore = input?.pointsEarned ?? input?.correctCount ?? 0;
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
    config: CharadesConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    const playerCount = Math.max(1, Object.keys(totalScores).length);
    const rpp = Number(config?.roundsPerPlayer ?? 1);
    if (rpp > 0 && roundsPlayed >= rpp * playerCount) {
      const sorted = Object.entries(totalScores).sort((a, b) => b[1] - a[1]);
      const max = sorted[0]?.[1] ?? 0;
      const winnerIds = sorted.filter(([, s]) => s === max).map(([id]) => id);
      return {
        isGameOver: true,
        reason: `¡Todos completaron ${rpp} ${rpp === 1 ? 'turno' : 'turnos'}!`,
        winnerIds,
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
