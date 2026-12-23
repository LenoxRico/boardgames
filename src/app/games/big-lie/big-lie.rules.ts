import { GameRules } from '../../core/models/game.interface';

export const BIG_LIE_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/big-lie-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'psychology',
          content:
            'Engaña a tus amigos inventando respuestas falsas tan creíbles que parezcan el dato real... y usa tu instinto para descubrir cuál es la verdadera.',
        },
        {
          id: 'flow',
          title: 'Cómo se Juega',
          icon: 'format_quote',
          content:
            '1. Aparece un dato curioso con un espacio en blanco (____).\n2. Cada jugador inventa una mentira creíble en secreto.\n3. El juego mezcla todas las mentiras con la respuesta real.\n4. Todos votan cuál creen que es la verdad (¡no puedes votar tu propia mentira!).',
        },
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            '• Acertar la respuesta real: +2 puntos.\n• Cada jugador que caiga en tu mentira: +1 punto.',
        },
        {
          id: 'modes',
          title: 'Pass & Play y Sala Remota',
          icon: 'devices',
          content:
            '• Local: incluye pantalla intermedia "Pasa el dispositivo a [Jugador]" antes de escribir y antes de votar.\n• Sala Remota (BETA): todos inventan y votan a la vez desde sus teléfonos sin spoilers.',
        },
      ],
      full: [
        {
          id: 'full-1',
          title: '1. Inventar la Mentira',
          icon: 'edit_note',
          content:
            'Si por casualidad escribes exactamente la respuesta real, la app te avisará en secreto para que escribas otra mentira. Intenta escribir en minúsculas y con un tono similar al de un dato enciclopédico para despistar mejor.',
        },
        {
          id: 'full-2',
          title: '2. Votación y Revelación',
          icon: 'how_to_vote',
          content:
            'Las opciones se mezclan al azar. Si dos jugadores escriben la misma mentira, se agrupan en una sola opción y ambos ganan puntos por cada persona que la vote. Al revelar verás quién escribió cada farol y quién picó.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'psychology',
          content:
            'Fill in the blank of a bizarre fact with a believable lie. Spot the real answer while fooling your friends with yours.',
        },
        {
          id: 'scoring-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '• Find the real answer: +2 pts.\n• Each player fooled by your lie: +1 pt.',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            'Play Pass & Play with privacy handoff screens between players, or host a private Firebase room where everyone writes and votes simultaneously.',
        },
      ],
    },
  },
};
