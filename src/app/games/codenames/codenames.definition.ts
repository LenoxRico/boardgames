import { GameDefinition } from '../../core/models/game.interface';
import {
  CodenamesConfig,
  CodenamesEngine,
  CodenamesRoundInput,
  CodenamesRoundResult,
} from './codenames.engine';
import { CODENAMES_RULES } from './codenames.rules';
import { CodenamesScorerComponent } from './components/codenames-scorer.component';

export const CODENAMES_DEFINITION: GameDefinition<
  CodenamesConfig,
  CodenamesRoundInput,
  CodenamesRoundResult
> = {
  metadata: {
    id: 'codenames',
    name: 'Código Secreto',
    subtitle: '2 Equipos • Pistas, intentos y carta asesino',
    icon: 'grid_view',
    emoji: '🕵️',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 1,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'victorias',
    tagline:
      'Rojo vs Azul. El líder ve la clave secreta y da 1 palabra + número. Encuentra todas tus cartas antes que el rival… ¡y evita al Asesino!',
    theme: {
      primaryColor: '#ef4444',
      secondaryColor: '#3b82f6',
      accentColor: '#f59e0b',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(239, 68, 68, 0.24) 0%, rgba(59, 130, 246, 0.2) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/codenames-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'boardSize',
      label: 'Tamaño del Tablero',
      type: 'select',
      defaultValue: 25,
      options: [
        { label: '5×5 Clásico (25 cartas: 9/8/7/1)', value: 25 },
        { label: '4×4 Rápido (16 cartas: 6/5/4/1)', value: 16 },
      ],
    },
    {
      key: 'pack',
      label: 'Pack de Palabras',
      type: 'select',
      defaultValue: 'all',
      options: [
        { label: '🎲 Mix Espía (Todas)', value: 'all' },
        { label: '🕵️ Clásico / Espionaje', value: 'clasico' },
        { label: '🔑 Objetos y Lugares', value: 'cotidiano' },
        { label: '🎬 Cultura y Animales', value: 'pop' },
      ],
    },
    {
      key: 'targetWins',
      label: 'Victorias para Ganar la Serie',
      type: 'select',
      defaultValue: 1,
      options: [
        { label: '1 ronda (Partida rápida)', value: 1 },
        { label: 'Al mejor de 3 (2 victorias)', value: 2 },
        { label: 'Al mejor de 5 (3 victorias)', value: 3 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
  ],
  rules: CODENAMES_RULES,
  engine: new CodenamesEngine(),
  scorerComponent: CodenamesScorerComponent,
};
