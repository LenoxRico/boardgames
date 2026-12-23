import { GameRules } from '../../core/models/game.interface';

export const GUESS_WHO_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/guess-who-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'online-only',
          title: 'Solo Salas Privadas (Tablero Oculto)',
          icon: 'cell_tower',
          content:
            'Cada duelista recibe un personaje secreto en su propio móvil. Con más de 2 jugadores, el resto ve el historial de preguntas en directo y los duelos rotan cada ronda.',
        },
        {
          id: 'grid',
          title: 'Preguntas Sí/No y Descarte',
          icon: 'grid_view',
          content:
            'Haz una pregunta de Sí/No en tu turno. Tu rival responde y tú tocas las caras de la grilla interactiva para descartarlas hasta quedarte con un favorito.',
        },
        {
          id: 'confirm',
          title: 'Confirmación Mutua',
          icon: 'verified',
          content:
            'Cuando creas saber quién es, propón el personaje. Tu rival confirma si acertaste (ganas el punto) o fallaste (el punto pasa a tu rival) y ambos secretos se revelan.',
        },
      ],
      full: [
        {
          id: 'decks',
          title: 'Mazos Temáticos',
          icon: 'style',
          content:
            'Elige entre Cultura Pop, Fútbol, Personajes (ficción/animación) o Mix Completo en tableros de 12 o 16 cartas.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Guess Who (Private Rooms)',
          icon: 'help',
          content:
            '1v1 duels (rotating in bigger groups) with private secret characters in Firebase. Ask Yes/No questions, flip faces on your interactive grid, and resolve rounds with mutual confirmation.',
        },
      ],
      full: [
        {
          id: 'decks-en',
          title: 'Decks',
          icon: 'style',
          content: 'Pop Culture, Football, Fictional Characters, or Full Mix (12 or 16 cards).',
        },
      ],
    },
  },
};
