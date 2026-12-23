import { GameDefinition } from '../../core/models/game.interface';
import {
  TwentyQConfig,
  TwentyQuestionsEngine,
  TwentyQRoundInput,
  TwentyQRoundResult,
} from './twenty-questions.engine';
import { TWENTY_Q_RULES } from './twenty-questions.rules';
import { TwentyQuestionsScorerComponent } from './components/twenty-questions-scorer.component';

export const TWENTY_QUESTIONS_DEFINITION: GameDefinition<
  TwentyQConfig,
  TwentyQRoundInput,
  TwentyQRoundResult
> = {
  metadata: {
    id: 'twenty-questions',
    name: '20 Preguntas',
    subtitle: 'Guardián del secreto • Sí, No o A veces',
    icon: 'help_center',
    emoji: '❓',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 1,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'El Guardián conoce la palabra secreta. Haz preguntas de Sí o No y descúbrela antes de llegar a 0.',
    theme: {
      primaryColor: '#3b82f6',
      secondaryColor: '#10b981',
      accentColor: '#f59e0b',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(59, 130, 246, 0.24) 0%, rgba(16, 185, 129, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/twenty-q-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'category',
      label: 'Categoría Inicial',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎲 Mix General (Todas)', value: 'mix' },
        { label: '🔑 Objetos', value: 'objetos' },
        { label: '🦊 Animales', value: 'animales' },
        { label: '🗼 Lugares', value: 'lugares' },
        { label: '🍔 Comida', value: 'comida' },
        { label: '🧙 Personajes', value: 'personajes' },
      ],
      description: 'También podrás escribir una palabra personalizada antes de empezar.',
    },
    {
      key: 'maxQuestions',
      label: 'Preguntas por Ronda',
      type: 'number',
      defaultValue: 20,
      min: 5,
      max: 30,
      description: 'Clásico: 20 preguntas disponibles.',
    },
    {
      key: 'roundsPerPlayer',
      label: 'Veces como Guardián por Jugador',
      type: 'select',
      defaultValue: 1,
      options: [
        { label: '1 vez cada uno (Clásica)', value: 1 },
        { label: '2 veces cada uno (Larga)', value: 2 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
  ],
  rules: TWENTY_Q_RULES,
  engine: new TwentyQuestionsEngine(),
  scorerComponent: TwentyQuestionsScorerComponent,
};
