import { GameDefinition } from '../../core/models/game.interface';
import {
  StopConfig,
  StopEngine,
  StopRoundInput,
  StopRoundResult,
} from './stop.engine';
import { STOP_RULES } from './stop.rules';

export const STOP_DEFINITION: GameDefinition<
  StopConfig,
  StopRoundInput,
  StopRoundResult
> = {
  metadata: {
    id: 'stop',
    name: 'Stop (Basta)',
    subtitle: 'Solo Salas Privadas • Contrarreloj simultáneo',
    icon: 'pan_tool',
    emoji: '🛑',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 5,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Letra aleatoria, categorías simultáneas, pulsa ¡STOP! para congelar el reloj de todos y vota las respuestas antes de sumar.',
    theme: {
      primaryColor: '#ef4444',
      secondaryColor: '#f59e0b',
      accentColor: '#10b981',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(239, 68, 68, 0.25) 0%, rgba(245, 158, 11, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/stop-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'categoryCount',
      label: 'Número de Categorías',
      type: 'number',
      defaultValue: 6,
      min: 4,
      max: 8,
      description: 'Nombre, Lugar, Comida, Animal, Objeto, Color, Profesión, Película.',
    },
    {
      key: 'totalRounds',
      label: 'Rondas Totales',
      type: 'select',
      defaultValue: 5,
      options: [
        { label: '3 rondas (Rápida)', value: 3 },
        { label: '5 rondas (Clásica)', value: 5 },
        { label: '8 rondas (Larga)', value: 8 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
    {
      key: 'roundTimerSeconds',
      label: 'Temporizador por Ronda',
      type: 'select',
      defaultValue: 90,
      options: [
        { label: '60 segundos (Frenético)', value: 60 },
        { label: '90 segundos (Clásico)', value: 90 },
        { label: '120 segundos (Relajado)', value: 120 },
        { label: 'Sin límite (Solo ¡STOP!)', value: 0 },
      ],
    },
    {
      key: 'easyLettersOnly',
      label: 'Solo Letras Fáciles',
      type: 'boolean',
      defaultValue: true,
      description: 'Evita letras difíciles (K, Q, U, W, X, Y, Z).',
    },
  ],
  rules: STOP_RULES,
  engine: new StopEngine(),
  loadScorerComponent: () =>
    import('./components/stop-scorer.component').then((m) => m.StopScorerComponent),
};
