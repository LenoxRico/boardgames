import { GameRules } from '../../core/models/game.interface';

export const TABOO_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/taboo-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo',
          icon: 'record_voice_over',
          content:
            'Haz que tu grupo adivine la palabra principal sin pronunciar ninguna de las 5 palabras prohibidas antes de que acabe el reloj.',
        },
        {
          id: 'controls',
          title: 'Aciertos, Omisiones e Infracciones',
          icon: 'gavel',
          content:
            '• ¡Acierto!: +1 punto.\n• Omitir (Pasar): 0 puntos (puedes configurar límite de omisiones).\n• ¡Infracción! (Tabú): -1 punto si está activada la penalización.',
        },
        {
          id: 'atomic',
          title: 'Control Atómico en Salas',
          icon: 'verified',
          content:
            'En Salas Privadas con Firebase, solo el emisor ve la tarjeta secreta. Si dos personas pulsan Acierto o Infracción a la vez, la transacción atómica evita doble puntuación.',
        },
      ],
      full: [
        {
          id: 'modes',
          title: 'Modos Local y Remoto',
          icon: 'cell_tower',
          content:
            'En Pass & Play local aparece la pantalla "Pasa el dispositivo a [Jugador]" para proteger la tarjeta antes de iniciar el temporizador. En Sala Privada, los demás jugadores tienen botones sincronizados de ¡Acierto! e ¡Infracción! mientras escuchan.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Forbidden Words',
          icon: 'record_voice_over',
          content:
            'Describe the secret word without saying any of the 5 forbidden words. Includes Pass & Play handoff privacy screen and private Firebase rooms with atomic double-score protection.',
        },
      ],
      full: [
        {
          id: 'scoring-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            'Hit: +1 pt • Skip: 0 pts (optional limit) • Taboo penalty: -1 pt (configurable).',
        },
      ],
    },
  },
};
