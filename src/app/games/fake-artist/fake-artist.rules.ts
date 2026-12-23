import { GameRules } from '../../core/models/game.interface';

export const FAKE_ARTIST_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/fake-artist-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'brush',
          content:
            'Todos los artistas conocen la palabra secreta y la categoría, excepto el Falso Artista (que solo ve la categoría). Juntos dibujan en el mismo lienzo para descubrir quién finge saber qué están dibujando.',
        },
        {
          id: 'one-stroke',
          title: 'Regla de Oro: ¡1 Solo Trazo!',
          icon: 'gesture',
          content:
            'En cada turno tienes un temporizador corto para hacer EXACTAMENTE 1 trazo continuo sin levantar el dedo ni el ratón. Cuando sueltas, tu turno termina automáticamente y pasa al siguiente artista.',
        },
        {
          id: 'voting',
          title: 'Votación y Última Oportunidad',
          icon: 'how_to_vote',
          content:
            'Tras completar las vueltas de dibujo (normalmente 2 por persona), todos votan quién es el Falso Artista. Si lo descubren, aún puede adivinar la palabra secreta para robar la ronda.',
        },
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            '• Artistas atrapan al Falso Artista: +2 pts para cada Artista.\n• Falso Artista escapa (empate o inocente acusado): +3 pts.\n• Falso Artista atrapado pero adivina la palabra: +3 pts (y +1 pt para Artistas).',
        },
      ],
      full: [
        {
          id: 'full-setup',
          title: '1. Revelación Privada de Roles',
          icon: 'visibility_off',
          content:
            'En Pass & Play local, cada jugador recibe el teléfono en secreto para ver su rol y la categoría. Los verdaderos artistas ven también la palabra secreta; el Falso Artista solo ve "???" y la categoría.\n\nEn Sala Remota (BETA), cada jugador ve su rol en su propio dispositivo sin spoilers.',
        },
        {
          id: 'full-drawing',
          title: '2. Turnos de Dibujo (1 Trazo Continuo)',
          icon: 'draw',
          content:
            'Todos dibujan en el mismo lienzo compartido usando un color único por persona. Cada vez que toca tu turno:\n• Tienes unos segundos (timer corto) para pensar.\n• Dibuja exactamente 1 línea continua sin levantar el dedo.\n• No seas demasiado obvio (si regalas el dibujo, el Falso Artista lo adivinará) ni demasiado raro (parecerás tú el infiltrado).',
        },
        {
          id: 'full-vote',
          title: '3. Debate, Votación y Desenlace',
          icon: 'gavel',
          content:
            'Observando el lienzo final y los colores de cada jugador, debatan qué trazo no encaja y voten. Si señalan al Falso Artista y la Última Oportunidad está activa, tendrá un intento para adivinar la palabra secreta.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'brush',
          content:
            'Everyone knows the secret word and category except the Fake Artist, who only sees the category. Draw together on one shared canvas to expose the fake.',
        },
        {
          id: 'one-stroke-en',
          title: 'One Continuous Stroke Rule',
          icon: 'gesture',
          content:
            'On your turn, draw EXACTLY 1 continuous stroke before the short timer runs out. Lifting your finger ends your turn automatically.',
        },
        {
          id: 'scoring-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '• Artists catch the Fake: +2 pts each.\n• Fake escapes: +3 pts.\n• Fake caught but guesses the word: +3 pts Fake, +1 pt Artists.',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            '1. Privately view your role (word + category, or only category for the Fake Artist).\n2. Take turns adding 1 continuous stroke in your unique color.\n3. Vote on who didn’t know the secret word.',
        },
      ],
    },
  },
};
