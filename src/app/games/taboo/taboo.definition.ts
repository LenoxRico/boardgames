import { GameDefinition } from '../../core/models/game.interface';
import {
  TabooConfig,
  TabooEngine,
  TabooRoundInput,
  TabooRoundResult,
} from './taboo.engine';
import { TABOO_RULES } from './taboo.rules';
import { TabooScorerComponent } from './components/taboo-scorer.component';

export const TABOO_DEFINITION: GameDefinition<
  TabooConfig,
  TabooRoundInput,
  TabooRoundResult
> = {
  metadata: {
    id: 'taboo',
    name: 'Palabras Prohibidas',
    subtitle: 'Describe sin decir las 5 palabras tabú',
    icon: 'do_not_disturb_on',
    emoji: '🚫',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 1,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Haz que adivinen la palabra evitando las 5 prohibidas. Incluye pantalla de privacidad en local y botones sincronizados con control atómico en salas.',
    theme: {
      primaryColor: '#f43f5e',
      secondaryColor: '#fb923c',
      accentColor: '#10b981',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(244, 63, 94, 0.25) 0%, rgba(251, 146, 60, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/taboo-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'category',
      label: 'Mazo Temático',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎲 Mix Familiar (Todas)', value: 'mix' },
        { label: '🍕 Comida y Cocina', value: 'comida' },
        { label: '🦁 Animales', value: 'animales' },
        { label: '🏖️ Lugares', value: 'lugares' },
        { label: '🔑 Objetos', value: 'objetos' },
        { label: '🎬 Cine y Cultura', value: 'cine_tv' },
      ],
    },
    {
      key: 'roundTimerSeconds',
      label: 'Tiempo por Turno',
      type: 'select',
      defaultValue: 60,
      options: [
        { label: '45 segundos (Rápido)', value: 45 },
        { label: '60 segundos (Clásico)', value: 60 },
        { label: '90 segundos (Relajado)', value: 90 },
      ],
    },
    {
      key: 'maxSkipsPerTurn',
      label: 'Límite de Omisiones (0 = ilimitadas)',
      type: 'number',
      defaultValue: 3,
      min: 0,
      max: 10,
    },
    {
      key: 'roundsPerPlayer',
      label: 'Turnos por Jugador',
      type: 'select',
      defaultValue: 1,
      options: [
        { label: '1 turno cada uno', value: 1 },
        { label: '2 turnos cada uno', value: 2 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
    {
      key: 'tabooPenalty',
      label: 'Penalizar Infracción (-1 pt)',
      type: 'boolean',
      defaultValue: true,
      description: 'Si está activo, cada palabra prohibida resta 1 punto al turno.',
    },
  ],
  rules: TABOO_RULES,
  engine: new TabooEngine(),
  scorerComponent: TabooScorerComponent,
};
