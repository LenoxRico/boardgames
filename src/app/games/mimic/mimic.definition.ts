import { GameDefinition } from '../../core/models/game.interface';
import {
  MimicConfig,
  MimicEngine,
  MimicRoundInput,
  MimicRoundResult,
} from './mimic.engine';
import { MIMIC_RULES } from './mimic.rules';
import { MimicScorerComponent } from './components/mimic-scorer.component';

export const MIMIC_DEFINITION: GameDefinition<
  MimicConfig,
  MimicRoundInput,
  MimicRoundResult
> = {
  metadata: {
    id: 'mimic',
    name: 'Mímica por Equipos',
    subtitle: 'Acciones y personajes • Pass & Play local',
    icon: 'theater_comedy',
    emoji: '🎭',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 6,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Dos equipos actúan acciones y personajes sin hablar. Tarjeta ocultable con un toque, pasos limitados y marcador global.',
    theme: {
      primaryColor: '#f97316',
      secondaryColor: '#ec4899',
      accentColor: '#38bdf8',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(249, 115, 22, 0.24) 0%, rgba(236, 72, 153, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/mimic-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'roundSeconds',
      label: 'Tiempo por Ronda',
      type: 'select',
      defaultValue: 60,
      options: [
        { label: '45 segundos (Rápida)', value: 45 },
        { label: '60 segundos (Clásica)', value: 60 },
        { label: '90 segundos (Relajada)', value: 90 },
      ],
      description: 'Duración del temporizador para cada turno de mímica.',
    },
    {
      key: 'targetScore',
      label: 'Meta de Puntos',
      type: 'number',
      defaultValue: 15,
      min: 5,
      max: 50,
      description: 'Primer equipo en alcanzar este puntaje gana la partida.',
    },
    {
      key: 'maxSkipsPerTurn',
      label: 'Límite de Pasos por Turno',
      type: 'number',
      defaultValue: 3,
      min: 0,
      max: 10,
      description: 'Cuántas tarjetas puede saltar cada equipo en un mismo turno.',
    },
    {
      key: 'category',
      label: 'Categoría Inicial',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎭 Mix Total (Acciones y personajes)', value: 'mix' },
        { label: '🤸 Acciones', value: 'acciones' },
        { label: '🦸 Personajes', value: 'personajes' },
        { label: '🎬 Oficios y Escenas', value: 'oficios_escenas' },
      ],
    },
    {
      key: 'enableSound',
      label: 'Efectos de Sonido',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  rules: MIMIC_RULES,
  engine: new MimicEngine(),
  scorerComponent: MimicScorerComponent,
};
