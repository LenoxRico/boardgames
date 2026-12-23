import { GameDefinition } from '../../core/models/game.interface';
import {
  QuickTriviaEngine,
  TriviaConfig,
  TriviaRoundInput,
  TriviaRoundResult,
} from './quick-trivia.engine';
import { QUICK_TRIVIA_RULES } from './quick-trivia.rules';
import { QuickTriviaScorerComponent } from './components/quick-trivia-scorer.component';

export const QUICK_TRIVIA_DEFINITION: GameDefinition<
  TriviaConfig,
  TriviaRoundInput,
  TriviaRoundResult
> = {
  metadata: {
    id: 'quick-trivia',
    name: 'Trivia Rápida',
    subtitle: 'Clásica, Año (Hitster) y Logo/Foto • Comodines 50/50 y x2',
    icon: 'bolt',
    emoji: '⚡',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 10,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Responde en sofá o en sala privada sincronizada. Reutiliza packs temáticos, añade modos Año (Hitster) y Logo/Foto, y usa 50/50 o x2.',
    theme: {
      primaryColor: '#ec4899',
      secondaryColor: '#8b5cf6',
      accentColor: '#06b6d4',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(236, 72, 153, 0.25) 0%, rgba(139, 92, 246, 0.2) 50%, rgba(6, 182, 212, 0.08) 85%)',
      bgImageUrl: '/assets/games/quick-trivia-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'mode',
      label: 'Modo de Trivia',
      type: 'select',
      defaultValue: 'mix',
      options: [
        { label: '🎲 Mix Completo (Clásica + Año + Logo/Foto)', value: 'mix' },
        { label: '⚡ Clásica (Opción múltiple)', value: 'classic' },
        { label: '💿 Año (Estilo Hitster)', value: 'year' },
        { label: '🖼️ Logo / Foto (Emblemas y banderas)', value: 'visual' },
      ],
    },
    {
      key: 'pack',
      label: 'Pack Temático',
      type: 'select',
      defaultValue: 'all',
      options: [
        { label: '🎲 Todos los Packs', value: 'all' },
        { label: '🎵 Música (Hitster)', value: 'musica' },
        { label: '✨ Logos y Símbolos', value: 'logos' },
        { label: '🌍 Mundo y Leyes', value: 'mundo' },
        { label: '🏛️ Historia Rara', value: 'historia' },
        { label: '🔬 Ciencia y Cuerpo', value: 'ciencia' },
        { label: '🎬 Cine y Cultura', value: 'pop' },
        { label: '🦙 Animales', value: 'animales' },
      ],
      description: 'Reutiliza los packs temáticos de La Gran Mentira + música y logos.',
    },
    {
      key: 'playFormat',
      label: 'Formato de Partida',
      type: 'select',
      defaultValue: 'duel',
      options: [
        { label: '⚔️ Duelo / Individual', value: 'duel' },
        { label: '👥 Equipos (Equipo A vs Equipo B)', value: 'teams' },
      ],
    },
    {
      key: 'totalQuestions',
      label: 'Preguntas Totales',
      type: 'select',
      defaultValue: 10,
      options: [
        { label: '6 preguntas (Exprés)', value: 6 },
        { label: '10 preguntas (Clásica)', value: 10 },
        { label: '15 preguntas (Intensa)', value: 15 },
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
    {
      key: 'timerSeconds',
      label: 'Tiempo por Pregunta',
      type: 'select',
      defaultValue: 20,
      options: [
        { label: '15 segundos (Rápido)', value: 15 },
        { label: '20 segundos (Clásico)', value: 20 },
        { label: '30 segundos (Tranquilo)', value: 30 },
        { label: 'Sin límite', value: 0 },
      ],
    },
    {
      key: 'lifelinesPerSide',
      label: 'Comodines por Jugador/Equipo',
      type: 'number',
      defaultValue: 1,
      min: 0,
      max: 3,
      description: 'Cantidad de usos de 50/50 y x2 Doblar puntos por participante.',
    },
  ],
  rules: QUICK_TRIVIA_RULES,
  engine: new QuickTriviaEngine(),
  scorerComponent: QuickTriviaScorerComponent,
};
