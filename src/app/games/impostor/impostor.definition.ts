import { GameDefinition } from '../../core/models/game.interface';
import {
  ImpostorConfig,
  ImpostorEngine,
  ImpostorRoundInput,
  ImpostorRoundResult,
} from './impostor.engine';
import { IMPOSTOR_RULES } from './impostor.rules';
import { ImpostorScorerComponent } from './components/impostor-scorer.component';

export const IMPOSTOR_DEFINITION: GameDefinition<
  ImpostorConfig,
  ImpostorRoundInput,
  ImpostorRoundResult
> = {
  metadata: {
    id: 'impostor',
    name: 'El Impostor',
    subtitle: 'Deducción social de palabras secretas',
    icon: 'visibility_off',
    emoji: '🕵️',
    minPlayers: 3,
    maxPlayers: 12,
    defaultRounds: 5,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Todos conocen la palabra secreta menos el infiltrado. Da pistas sutiles, debate y descubre quién miente.',
    theme: {
      primaryColor: '#f43f5e',
      secondaryColor: '#8b5cf6',
      accentColor: '#f59e0b',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(244, 63, 94, 0.24) 0%, rgba(139, 92, 246, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/impostor-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'gameMode',
      label: 'Modo de Juego',
      type: 'select',
      defaultValue: 'classic',
      options: [
        { label: '🕵️ Clásico (El impostor no ve la palabra)', value: 'classic' },
        { label: '🎭 Palabra diferente / Infiltrado (Recibe palabra parecida)', value: 'infiltrated' },
      ],
      description: 'En modo Infiltrado el impostor recibe una palabra similar y no sabe que es el impostor.',
    },
    {
      key: 'impostorCount',
      label: 'Número de Impostores',
      type: 'number',
      defaultValue: 1,
      min: 1,
      max: 3,
      description: 'Se ajusta automáticamente para mantener mayoría de civiles según el grupo.',
    },
    {
      key: 'category',
      label: 'Categoría Inicial',
      type: 'select',
      defaultValue: 'remix',
      options: [
        { label: '🎲 Remix (Mezcla de todas las categorías)', value: 'remix' },
        { label: '🦁 Animales', value: 'animales' },
        { label: '🍕 Comida y Bebidas', value: 'comida' },
        { label: '🏖️ Lugares y Viajes', value: 'lugares' },
        { label: '🔑 Objetos Cotidianos', value: 'objetos' },
        { label: '⚽ Deportes y Juegos', value: 'deportes' },
        { label: '🎬 Cine, Series y Pop', value: 'cine_tv' },
        { label: '👩‍⚕️ Profesiones', value: 'profesiones' },
        { label: '🎮 Tecnología y Gaming', value: 'tecnologia' },
      ],
      description: 'También podrás cambiar la categoría antes de cada ronda.',
    },
    {
      key: 'difficulty',
      label: 'Dificultad de Palabras',
      type: 'select',
      defaultValue: 'all',
      options: [
        { label: 'Todas las dificultades', value: 'all' },
        { label: 'Fácil', value: 'facil' },
        { label: 'Media', value: 'medio' },
        { label: 'Difícil', value: 'dificil' },
      ],
    },
    {
      key: 'impostorHint',
      label: 'Ayuda para el Impostor (Modo Clásico)',
      type: 'select',
      defaultValue: 'category',
      dependsOn: { key: 'gameMode', value: 'classic' },
      options: [
        { label: 'Solo categoría', value: 'category' },
        { label: 'Solo letra inicial', value: 'first_letter' },
        { label: 'Categoría + letra inicial', value: 'both' },
        { label: 'Ninguna (Modo extremo)', value: 'none' },
      ],
      description: 'Pista opcional para ayudar al impostor a improvisar sin delatarse.',
    },
    {
      key: 'allowLastChanceGuess',
      label: 'Última Oportunidad del Impostor',
      type: 'boolean',
      defaultValue: true,
      description: 'Si descubren al impostor, puede adivinar la palabra secreta para robar la ronda (+3 pts).',
    },
    {
      key: 'clueMode',
      label: 'Formato de Pistas',
      type: 'select',
      defaultValue: 'spoken',
      options: [
        { label: '🗣️ Habladas (En persona o videollamada)', value: 'spoken' },
        { label: '✍️ Escritas en la app (Por turnos)', value: 'written' },
      ],
      description: 'Elige si las pistas se dicen en voz alta o se escriben en el teléfono.',
    },
    {
      key: 'clueRounds',
      label: 'Vueltas de Pistas',
      type: 'number',
      defaultValue: 1,
      min: 1,
      max: 3,
      description: 'Cuántas rondas de pistas se dan antes de votar.',
    },
    {
      key: 'debateTimerSeconds',
      label: 'Temporizador de Debate (segundos)',
      type: 'number',
      defaultValue: 120,
      min: 30,
      max: 300,
    },
    {
      key: 'totalRounds',
      label: 'Duración de la Partida',
      type: 'select',
      defaultValue: 5,
      options: [
        { label: '3 rondas (Rápida)', value: 3 },
        { label: '5 rondas (Clásica)', value: 5 },
        { label: '7 rondas (Larga)', value: 7 },
        { label: '10 rondas (Maratón)', value: 10 },
        { label: 'Libre (Sin límite de rondas)', value: 0 },
      ],
    },
  ],
  rules: IMPOSTOR_RULES,
  engine: new ImpostorEngine(),
  scorerComponent: ImpostorScorerComponent,
};
