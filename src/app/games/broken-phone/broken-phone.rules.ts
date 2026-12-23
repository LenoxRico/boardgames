import { GameRules } from '../../core/models/game.interface';

export const BROKEN_PHONE_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/broken-phone-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'online-only',
          title: 'Solo Salas Privadas (Simultáneo)',
          icon: 'cell_tower',
          content:
            'Cada jugador mantiene cadenas privadas simultáneas desde su móvil mediante código o QR.',
        },
        {
          id: 'loop',
          title: 'Escribir → Dibujar → Adivinar',
          icon: 'draw',
          content:
            'Todos escriben una frase loca. Luego la reciben de forma anónima para dibujarla, y otro jugador adivina qué representa el dibujo. La barra de progreso muestra quién ya entregó su turno.',
        },
        {
          id: 'story',
          title: 'Carrusel Final Tipo Historia',
          icon: 'auto_stories',
          content:
            'Al completar las rondas, se desbloquea el carrusel tipo historia donde toda la sala ve paso a paso cómo mutó cada cadena y quién hizo cada dibujo o frase.',
        },
      ],
      full: [
        {
          id: 'anon',
          title: 'Entrega Anónima',
          icon: 'visibility_off',
          content:
            'Durante la partida nunca verás el autor de la frase o dibujo que te toca continuar. Solo al final en el carrusel se revelan los nombres de toda la cadena.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Broken Telephone (Private Rooms)',
          icon: 'draw',
          content:
            'Write a prompt, pass anonymously, draw it, pass anonymously, guess it! Watch the full hilarious chain evolution in a story-style carousel at the end.',
        },
      ],
      full: [
        {
          id: 'room-en',
          title: 'Room Only',
          icon: 'cell_tower',
          content:
            'Requires a private Firebase room since every player runs simultaneous private chains.',
        },
      ],
    },
  },
};
