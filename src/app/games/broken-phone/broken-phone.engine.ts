import { GameEngine } from '../../core/models/game.interface';

export type BrokenPhoneStepKind = 'write' | 'draw' | 'guess';

export interface BrokenPhoneConfig {
  /** 0 = tantos pasos como jugadores (clásico), 3..7 = límite máximo de pasos por cadena */
  maxSteps: number;
  writeTimerSeconds: number; // default 45, 0 = sin límite
  drawTimerSeconds: number; // default 75, 0 = sin límite
}

export interface BrokenPhoneEntry {
  step: number;
  chainIndex: number;
  kind: BrokenPhoneStepKind;
  /** Frase de texto o DataURL JPEG/WebP comprimido del dibujo */
  value: string;
  authorId: string;
  authorName: string;
  submittedAt: number;
}

export interface BrokenPhoneChainEvolution {
  chainIndex: number;
  ownerId: string;
  ownerName: string;
  entries: BrokenPhoneEntry[];
}

export interface BrokenPhoneRoundInput {
  pointsEarned: number;
}

export interface BrokenPhoneRoundResult {
  playerId: string;
  roundScore: number;
  cumulativeScore: number;
}

export const BROKEN_PHONE_PROMPT_IDEAS: string[] = [
  'Un pingüino tomando café en Marte',
  'Gato ninja cocinando pizza',
  'Un dinosaurio intentando usar un paraguas',
  'Pirata buscando su cargador del móvil',
  'Perro conduciendo un autobús escolar',
  'Vaca volando con globos de fiesta',
  'Robot enamorado de una tostadora',
  'Tortuga ganando una carrera en patineta',
  'Pulpo tocando la batería en un concierto',
  'Astronauta paseando a un flamenco',
  'Un mago sacando un taco de su sombrero',
  'Un oso polar tomando el sol en la playa',
];

export function pickRandomPromptIdea(): string {
  return BROKEN_PHONE_PROMPT_IDEAS[
    Math.floor(Math.random() * BROKEN_PHONE_PROMPT_IDEAS.length)
  ];
}

/**
 * Determina el tipo de ronda según el índice de paso (0-based):
 * - Paso 0: 'write' (frase inicial)
 * - Paso impar (1, 3, 5...): 'draw' (dibujar la frase anterior)
 * - Paso par > 0 (2, 4, 6...): 'guess' (adivinar qué representa el dibujo anterior)
 */
export function getBrokenPhoneStepKind(step: number): BrokenPhoneStepKind {
  if (step <= 0) return 'write';
  return step % 2 === 1 ? 'draw' : 'guess';
}

/**
 * Calcula cuántos pasos tendrá cada cadena según la cantidad de jugadores y el tope configurado.
 * Garantiza al menos 3 pasos (escribir -> dibujar -> adivinar) cuando hay 3+ jugadores, o 2 con 2 jugadores.
 */
export function computeTotalBrokenPhoneSteps(playerCount: number, maxSteps = 0): number {
  const safePlayers = Math.max(2, Math.floor(playerCount || 2));
  if (maxSteps > 0) {
    return Math.max(2, Math.min(safePlayers, Math.floor(maxSteps)));
  }
  return safePlayers;
}

/**
 * Rotación circular para entrega anónima por turno:
 * En cada paso `s`, cada jugador recibe una cadena diferente sin repetir autor.
 */
export function getAssignedChainIndex(
  playerIndex: number,
  step: number,
  playerCount: number
): number {
  if (playerCount <= 0) return 0;
  return (((playerIndex - step) % playerCount) + playerCount) % playerCount;
}

/**
 * Devuelve la clave de mapa usada dentro de `brokenPhoneState.entries`.
 */
export function makeBrokenPhoneEntryKey(step: number, chainIndex: number): string {
  return `${step}_${chainIndex}`;
}

/**
 * Reconstruye la evolución completa de todas las cadenas para el carrusel final tipo historia.
 */
export function buildBrokenPhoneEvolutions(
  players: { id: string; name: string }[],
  entries: Record<string, BrokenPhoneEntry>,
  totalSteps: number
): BrokenPhoneChainEvolution[] {
  return players.map((owner, chainIndex) => {
    const chainEntries: BrokenPhoneEntry[] = [];
    for (let s = 0; s < totalSteps; s++) {
      const e = entries[makeBrokenPhoneEntryKey(s, chainIndex)];
      if (e) chainEntries.push(e);
    }
    return {
      chainIndex,
      ownerId: owner.id,
      ownerName: owner.name,
      entries: chainEntries,
    };
  });
}

export class BrokenPhoneEngine
  implements GameEngine<BrokenPhoneConfig, BrokenPhoneRoundInput, BrokenPhoneRoundResult>
{
  calculateRound(
    _roundIndex: number,
    inputs: Record<string, BrokenPhoneRoundInput>,
    previousScores: Record<string, number>,
    _config: BrokenPhoneConfig
  ): Record<string, BrokenPhoneRoundResult> {
    const results: Record<string, BrokenPhoneRoundResult> = {};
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
    _config: BrokenPhoneConfig
  ): { isGameOver: boolean; reason?: string; winnerIds: string[]; loserIds?: string[] } {
    if (roundsPlayed >= 1) {
      return {
        isGameOver: true,
        reason: '¡Se completaron todas las cadenas del Teléfono Descompuesto!',
        winnerIds: Object.keys(totalScores),
      };
    }
    return { isGameOver: false, winnerIds: [] };
  }
}
