import { GameDefinition } from '../../core/models/game.interface';
import {
  FakeArtistConfig,
  FakeArtistEngine,
  FakeArtistRoundInput,
  FakeArtistRoundResult,
} from './fake-artist.engine';
import { FAKE_ARTIST_RULES } from './fake-artist.rules';
import { FakeArtistScorerComponent } from './components/fake-artist-scorer.component';

export const FAKE_ARTIST_DEFINITION: GameDefinition<
  FakeArtistConfig,
  FakeArtistRoundInput,
  FakeArtistRoundResult
> = {
  metadata: {
    id: 'fake-artist',
    name: 'Falso Artista',
    subtitle: 'Un lienzo compartido, 1 trazo continuo por turno',
    icon: 'brush',
    emoji: '🎨',
    minPlayers: 3,
    maxPlayers: 12,
    defaultRounds: 5,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'Todos conocen la palabra menos el Falso Artista. Dibuja 1 solo trazo continuo por turno y descubre quién miente.',
    theme: {
      primaryColor: '#a855f7',
      secondaryColor: '#f59e0b',
      accentColor: '#ec4899',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(168, 85, 247, 0.24) 0%, rgba(245, 158, 11, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/fake-artist-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'packId',
      label: 'Pack Temático Familiar',
      type: 'select',
      defaultValue: 'mix_familiar',
      options: [
        { label: '🎨 Mix Familiar (Todos los packs)', value: 'mix_familiar' },
        { label: '🐼 Animales', value: 'animales' },
        { label: '🍕 Comida Rica', value: 'comida' },
        { label: '🏠 Casa y Objetos', value: 'casa_objetos' },
        { label: '🌋 Naturaleza y Viajes', value: 'naturaleza_viajes' },
        { label: '🦄 Fantasía y Fiesta', value: 'fantasia_fiesta' },
        { label: '🚀 Deportes y Vehículos', value: 'deportes_transporte' },
      ],
      description: 'También podrás cambiar de pack antes de cada ronda.',
    },
    {
      key: 'strokeRounds',
      label: 'Vueltas de Trazos por Jugador',
      type: 'number',
      defaultValue: 2,
      min: 1,
      max: 3,
      description: 'En el juego original cada jugador dibuja 2 trazos (2 vueltas).',
    },
    {
      key: 'turnTimerSeconds',
      label: 'Tiempo por Trazo (seg, 0 = sin límite)',
      type: 'number',
      defaultValue: 20,
      min: 0,
      max: 60,
      description: 'Temporizador corto para mantener las rondas dinámicas.',
    },
    {
      key: 'allowLastChanceGuess',
      label: 'Última Oportunidad del Falso Artista',
      type: 'boolean',
      defaultValue: true,
      description: 'Si lo atrapan, puede intentar adivinar qué estaban dibujando para robar la ronda.',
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
        { label: 'Libre (Sin límite)', value: 0 },
      ],
    },
  ],
  rules: FAKE_ARTIST_RULES,
  engine: new FakeArtistEngine(),
  scorerComponent: FakeArtistScorerComponent,
};
