import { GameRules } from '../../core/models/game.interface';

export const TWENTY_Q_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/twenty-q-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'help_center',
          content:
            'Un jugador es el Guardián del secreto y conoce una palabra. El resto del grupo debe descubrirla haciendo hasta 20 preguntas que se respondan con Sí o No.',
        },
        {
          id: 'answers',
          title: 'Botones Rápidos del Guardián',
          icon: 'checklist',
          content:
            '• Sí (verde): la pista es verdadera.\n• No (rojo): la pista es falsa.\n• A veces / Depende (amarillo): no es un sí ni un no rotundo.\n• ¡Adivinó! (dorado): termina la ronda con victoria para el grupo.',
        },
        {
          id: 'history',
          title: 'Contador e Historial Visible',
          icon: 'history',
          content:
            'El contador baja de 20 a 0 automáticamente con cada pregunta. El historial queda visible para todos (y sincronizado en Sala Remota) para repasar las pistas reveladas.',
        },
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            '• Si adivinan: +1 pt para cada investigador y +2 pts extra para quien dio la respuesta exacta.\n• Si llegan a 0 preguntas sin adivinar: +3 pts para el Guardián.',
        },
      ],
      full: [
        {
          id: 'full-flow',
          title: '1. Preparación',
          icon: 'shield',
          content:
            'Elige quién será el Guardián de la ronda. Puede recibir una palabra secreta aleatoria por categoría o escribir una palabra propia. En Pass & Play, la palabra se oculta tras leerla; en Sala Remota, se envía únicamente al móvil del Guardián.',
        },
        {
          id: 'full-play',
          title: '2. Preguntas y Pistas',
          icon: 'question_answer',
          content:
            'Los demás jugadores hacen preguntas de Sí o No (en voz alta o escribiéndolas en la app). El Guardián pulsa el botón rápido correspondiente y puede añadir o editar el texto de la pregunta para que el historial quede claro para todos.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'help_center',
          content:
            'One player is the Guardian holding a secret word (random or custom). Everyone else asks up to 20 Yes/No questions to guess it.',
        },
        {
          id: 'scoring-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '• Guessed in time: +1 pt for investigators (+2 bonus for the exact guesser).\n• Out of questions: +3 pts for the Guardian.',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            'Play Pass & Play or in a private Firebase room. Track remaining questions from 20 down to 0, respond with Yes / No / Maybe / Guessed!, and review the visible clue history.',
        },
      ],
    },
  },
};
