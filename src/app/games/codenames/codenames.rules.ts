import { GameRules } from '../../core/models/game.interface';

export const CODENAMES_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/codenames-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo',
          icon: 'grid_view',
          content:
            'Dos equipos (Rojo y Azul) compiten por encontrar primero todas sus cartas secretas en el tablero (9/8 en 5×5 o 6/5 en 4×4).',
        },
        {
          id: 'roles',
          title: 'Líder vs Agentes',
          icon: 'visibility_off',
          content:
            '• Líder (Spymaster): ve la clave de colores oculta y da una pista de 1 palabra + número.\n• Equipo (Agentes): solo ve las palabras e intenta revelar las suyas antes que el rival.',
        },
        {
          id: 'guesses',
          title: 'Intentos y Carta Negra',
          icon: 'warning',
          content:
            'El equipo dispone de (número + 1) intentos (o ilimitados si la pista es 0/∞). Si acierta puede seguir o pasar turno. Si toca una carta neutral o rival, termina su turno. ¡Si toca al Asesino (negro), pierde al instante!',
        },
      ],
      full: [
        {
          id: 'modes',
          title: 'Local y Salas Privadas',
          icon: 'cell_tower',
          content:
            'En Pass & Play local, el líder abre su vista secreta con pantalla de privacidad antes de pasar el móvil al equipo. En Salas Privadas con Firebase, la clave de colores se almacena de forma privada únicamente para los líderes.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'How to Play',
          icon: 'grid_view',
          content:
            'Red vs Blue teams race to reveal all their secret words using 1-word + number clues from their Spymaster. You get clue + 1 guesses. Touching the black Assassin card loses instantly!',
        },
      ],
      full: [
        {
          id: 'modes-en',
          title: 'Local & Private Rooms',
          icon: 'cell_tower',
          content:
            'Pass & Play uses a private Spymaster peek screen. Private Firebase rooms keep the color key hidden in per-player secret documents accessible only to team leaders.',
        },
      ],
    },
  },
};
