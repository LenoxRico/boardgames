import { GameDefinition } from '../../core/models/game.interface';
import {
  BigLieConfig,
  BigLieEngine,
  BigLieRoundInput,
  BigLieRoundResult,
} from './big-lie.engine';
import { BIG_LIE_RULES } from './big-lie.rules';
import { BigLieScorerComponent } from './components/big-lie-scorer.component';

export const BIG_LIE_DEFINITION: GameDefinition<
  BigLieConfig,
  BigLieRoundInput,
  BigLieRoundResult
> = {
  metadata: {
    id: 'big-lie',
    name: 'La Gran Mentira',
    subtitle: 'Inventa mentiras creíbles y atrapa la verdad',
    icon: 'psychology',
    emoji: '🤥',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 5,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Completa datos curiosos con un farol creíble. Gana +2 pts por hallar la verdad y +1 pt por cada jugador engañado.',
    theme: {
      primaryColor: '#eab308',
      secondaryColor: '#8b5cf6',
      accentColor: '#ec4899',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(234, 179, 8, 0.24) 0%, rgba(139, 92, 246, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/big-lie-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'category',
      label: 'Categoría de Preguntas',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎲 Mix Curioso (Todas)', value: 'mix' },
        { label: '🌍 Mundo y Leyes', value: 'mundo' },
        { label: '🏛️ Historia Rara', value: 'historia' },
        { label: '🔬 Ciencia y Cuerpo', value: 'ciencia' },
        { label: '🎬 Cine y Cultura', value: 'pop' },
        { label: '🦙 Animales', value: 'animales' },
      ],
      description: 'También podrás cambiar de categoría antes de cada ronda.',
    },
    {
      key: 'totalRounds',
      label: 'Rondas Totales',
      type: 'select',
      defaultValue: 5,
      options: [
        { label: '3 rondas (Rápida)', value: 3 },
        { label: '5 rondas (Clásica)', value: 5 },
        { label: '7 rondas (Larga)', value: 7 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
    {
      key: 'writeTimerSeconds',
      label: 'Tiempo para Escribir Mentira (seg, 0 = sin límite)',
      type: 'number',
      defaultValue: 45,
      min: 0,
      max: 120,
    },
    {
      key: 'voteTimerSeconds',
      label: 'Tiempo para Votar (seg, 0 = sin límite)',
      type: 'number',
      defaultValue: 30,
      min: 0,
      max: 90,
    },
  ],
  rules: BIG_LIE_RULES,
  engine: new BigLieEngine(),
  scorerComponent: BigLieScorerComponent,
};
