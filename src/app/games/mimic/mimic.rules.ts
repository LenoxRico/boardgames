import { GameRules } from '../../core/models/game.interface';

export const MIMIC_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/mimic-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'theater_comedy',
          content:
            'Dos equipos compiten para alcanzar primero la meta de puntos. En cada turno, un actor representa con mímica (sin hablar ni hacer sonidos) tantas acciones y personajes como pueda antes de que acabe el tiempo.',
        },
        {
          id: 'privacy',
          title: 'Tarjeta Ocultable con un Toque',
          icon: 'touch_app',
          content:
            'Toca la tarjeta gigante para ocultarla o mostrarla al instante. Ideal para que nadie que esté mirando por encima de tu hombro descubra la palabra.',
        },
        {
          id: 'skips',
          title: 'Acertó y Pasar (con Límite)',
          icon: 'skip_next',
          content:
            '• "Acertó": suma +1 punto al equipo y saca la siguiente tarjeta.\n• "Pasar": salta una tarjeta difícil, pero solo tienes una cantidad limitada de pasos por turno.',
        },
        {
          id: 'config',
          title: 'Tiempo y Meta Configurables',
          icon: 'timer',
          content:
            'Configura el tiempo por ronda (45s, 60s o 90s), la meta de puntos, el límite de pasos y los nombres de los 2 equipos.',
        },
      ],
      full: [
        {
          id: 'full-flow',
          title: '1. Desarrollo de la Partida',
          icon: 'play_circle',
          content:
            '1. Divide al grupo en Equipo A y Equipo B (puedes renombrarlos en la pantalla de inicio).\n2. Elige un actor para el equipo en turno y pulsa "Iniciar Turno".\n3. El actor lee su tarjeta en grande (puede tocarla para ocultarla mientras actúa).\n4. Está prohibido hablar, señalar objetos literales que resuelvan la palabra o hacer sonidos.\n5. Pulsa "Acertó" por cada respuesta correcta o "Pasar" si decides usar uno de tus pasos disponibles.\n6. Al finalizar el tiempo verás el resumen de la ronda y el marcador global entre equipos antes de ceder el turno.',
        },
        {
          id: 'full-victory',
          title: '2. Victoria',
          icon: 'emoji_events',
          content:
            'El primer equipo en alcanzar o superar la meta de puntos configurada gana la partida de Mímica.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'theater_comedy',
          content:
            'Two teams race to reach the target score. Act out actions and characters with pure mime before the timer runs out.',
        },
        {
          id: 'controls-en',
          title: 'Controls',
          icon: 'touch_app',
          content:
            'Tap the large card to hide or reveal it instantly. Use "Got it" (+1 pt) and "Pass" (limited skips per turn).',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            'Local Pass & Play for 2 teams. Configure round duration (45s/60s/90s), target score, and skip limit, then rotate actors each round until one team reaches the goal.',
        },
      ],
    },
  },
};
