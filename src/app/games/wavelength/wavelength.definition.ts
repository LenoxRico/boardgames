import { GameDefinition } from '../../core/models/game.interface';
import {
  WavelengthConfig,
  WavelengthEngine,
  WavelengthRoundInput,
  WavelengthRoundResult,
} from './wavelength.engine';
import { WAVELENGTH_RULES } from './wavelength.rules';
import { WavelengthScorerComponent } from './components/wavelength-scorer.component';

export const WAVELENGTH_DEFINITION: GameDefinition<
  WavelengthConfig,
  WavelengthRoundInput,
  WavelengthRoundResult
> = {
  metadata: {
    id: 'wavelength',
    name: 'Longitud de Onda',
    subtitle: 'Sintonía mental entre dos extremos opuestos',
    icon: 'waves',
    emoji: '📡',
    minPlayers: 2,
    maxPlayers: 12,
    defaultRounds: 7,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'puntos',
    tagline:
      'El líder conoce la zona objetivo oculta y da una pista. Mueve la aguja del semicírculo para clavar el centro (4, 3, 2 pts).',
    theme: {
      primaryColor: '#06b6d4',
      secondaryColor: '#f97316',
      accentColor: '#facc15',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(6, 182, 212, 0.24) 0%, rgba(249, 115, 22, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/wavelength-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'gameMode',
      label: 'Modo de Juego',
      type: 'select',
      defaultValue: 'teams',
      options: [
        { label: '⚔️ Dos Equipos (Clásico con contra-predicción)', value: 'teams' },
        { label: '🤝 Grupo / Cooperativo (Todos en sintonía)', value: 'coop' },
      ],
      description: 'Compite entre Equipo A y Equipo B o juega en grupo para alcanzar el mejor rango telepático.',
    },
    {
      key: 'targetScore',
      label: 'Puntaje Meta para Ganar',
      type: 'number',
      defaultValue: 10,
      min: 6,
      max: 25,
      dependsOn: { key: 'gameMode', value: 'teams' },
      description: 'Primer equipo en alcanzar este puntaje gana la partida.',
    },
    {
      key: 'enableLeftRightGuess',
      label: 'Bonus Izquierda / Derecha (+1 pt)',
      type: 'boolean',
      defaultValue: true,
      dependsOn: { key: 'gameMode', value: 'teams' },
      description: 'El equipo rival puede apostar si el objetivo está a la izquierda o derecha de la aguja.',
    },
    {
      key: 'totalRounds',
      label: 'Rondas Totales (Cooperativo)',
      type: 'number',
      defaultValue: 7,
      min: 3,
      max: 15,
      dependsOn: { key: 'gameMode', value: 'coop' },
      description: 'Cantidad de tarjetas que jugará el grupo.',
    },
    {
      key: 'category',
      label: 'Categoría Inicial',
      type: 'select',
      defaultValue: 'all',
      options: [
        { label: '🎲 Todas las categorías mezcladas', value: 'all' },
        { label: '⚖️ Clásico / Cotidiano', value: 'clasico' },
        { label: '🎬 Cine, Música y Pop', value: 'pop' },
        { label: '💬 Opiniones y Debate', value: 'debate' },
        { label: '🍕 Comida y Bebidas', value: 'comida' },
        { label: '🚀 Ciencia y Fantasía', value: 'fantasia' },
      ],
    },
    {
      key: 'timerSeconds',
      label: 'Temporizador de Debate (seg, 0 = sin límite)',
      type: 'number',
      defaultValue: 90,
      min: 0,
      max: 240,
    },
  ],
  rules: WAVELENGTH_RULES,
  engine: new WavelengthEngine(),
  scorerComponent: WavelengthScorerComponent,
};
