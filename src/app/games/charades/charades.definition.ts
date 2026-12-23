import { GameDefinition } from '../../core/models/game.interface';
import {
  CharadesConfig,
  CharadesEngine,
  CharadesRoundInput,
  CharadesRoundResult,
} from './charades.engine';
import { CHARADES_RULES } from './charades.rules';
import { CharadesScorerComponent } from './components/charades-scorer.component';

export const CHARADES_DEFINITION: GameDefinition<
  CharadesConfig,
  CharadesRoundInput,
  CharadesRoundResult
> = {
  metadata: {
    id: 'charades',
    name: 'Charadas / En la Frente',
    subtitle: 'Pass & Play horizontal con giroscopio',
    icon: 'screen_rotation',
    emoji: '🤯',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 1,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'aciertos',
    tagline:
      'Sostén el móvil en tu frente, escucha pistas del grupo e inclina para acertar o pasar en 60 segundos.',
    theme: {
      primaryColor: '#10b981',
      secondaryColor: '#06b6d4',
      accentColor: '#f59e0b',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(16, 185, 129, 0.24) 0%, rgba(6, 182, 212, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/charades-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'deckId',
      label: 'Mazo Familiar Inicial',
      type: 'select',
      defaultValue: 'mix_familiar',
      options: [
        { label: '🎉 Mix Familiar (Todos los mazos)', value: 'mix_familiar' },
        { label: '🦁 Animales', value: 'animales' },
        { label: '🎬 Películas', value: 'peliculas' },
        { label: '🍕 Comida', value: 'comida' },
        { label: '⚽ Deportes', value: 'deportes' },
        { label: '👩‍🚒 Profesiones', value: 'profesiones' },
      ],
      description: 'También podrás cambiar de mazo antes de cada turno.',
    },
    {
      key: 'roundSeconds',
      label: 'Duración del Turno (segundos)',
      type: 'number',
      defaultValue: 60,
      min: 30,
      max: 120,
      description: 'Temporizador clásico de 60 segundos por turno.',
    },
    {
      key: 'roundsPerPlayer',
      label: 'Turnos por Jugador',
      type: 'select',
      defaultValue: 1,
      options: [
        { label: '1 turno por jugador (Rápida)', value: 1 },
        { label: '2 turnos por jugador (Clásica)', value: 2 },
        { label: '3 turnos por jugador (Fiesta)', value: 3 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
    {
      key: 'enableTilt',
      label: 'Detección por Inclinación / Giroscopio',
      type: 'boolean',
      defaultValue: true,
      description: 'Inclina abajo para Acierto y arriba para Paso (siempre con botones táctiles disponibles).',
    },
    {
      key: 'enableSound',
      label: 'Efectos de Sonido',
      type: 'boolean',
      defaultValue: true,
    },
    {
      key: 'enableVibration',
      label: 'Vibración Háptica',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  rules: CHARADES_RULES,
  engine: new CharadesEngine(),
  scorerComponent: CharadesScorerComponent,
};
