import { GameDefinition } from '../../core/models/game.interface';
import {
  GuessWhoConfig,
  GuessWhoEngine,
  GuessWhoRoundInput,
  GuessWhoRoundResult,
} from './guess-who.engine';
import { GUESS_WHO_RULES } from './guess-who.rules';

export const GUESS_WHO_DEFINITION: GameDefinition<
  GuessWhoConfig,
  GuessWhoRoundInput,
  GuessWhoRoundResult
> = {
  metadata: {
    id: 'guess-who',
    name: 'Adivina el Personaje',
    subtitle: 'Solo Salas Privadas • Estilo Quién es quién',
    icon: 'face_retouching_natural',
    emoji: '🕵️‍♀️',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 2,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'duelos',
    tagline:
      'Duelos con tablero oculto en Firebase: pregunta Sí/No, descarta caras en tu grilla interactiva y resuelve con confirmación mutua.',
    theme: {
      primaryColor: '#14b8a6',
      secondaryColor: '#3b82f6',
      accentColor: '#f59e0b',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(20, 184, 166, 0.25) 0%, rgba(59, 130, 246, 0.18) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/guess-who-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'deck',
      label: 'Mazo Temático',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎲 Mix Completo', value: 'mix' },
        { label: '🎤 Cultura Pop', value: 'cultura_pop' },
        { label: '⚽ Fútbol', value: 'futbol' },
        { label: '🧙 Personajes (Ficción)', value: 'personajes' },
      ],
    },
    {
      key: 'boardSize',
      label: 'Tamaño de la Grilla',
      type: 'select',
      defaultValue: 12,
      options: [
        { label: '12 personajes (Rápido)', value: 12 },
        { label: '16 personajes (Estratégico)', value: 16 },
      ],
    },
    {
      key: 'targetWins',
      label: 'Duelos para Ganar',
      type: 'select',
      defaultValue: 2,
      options: [
        { label: '1 victoria (Exprés)', value: 1 },
        { label: '2 victorias (Clásico)', value: 2 },
        { label: '3 victorias (Torneo)', value: 3 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
  ],
  rules: GUESS_WHO_RULES,
  engine: new GuessWhoEngine(),
  loadScorerComponent: () =>
    import('./components/guess-who-scorer.component').then((m) => m.GuessWhoScorerComponent),
};
