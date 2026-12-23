import { GameRules } from '../../core/models/game.interface';

export const STOP_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/stop-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'online-only',
          title: 'Solo Salas Privadas (Simultáneo)',
          icon: 'cell_tower',
          content:
            'Stop se juega contrarreloj y de forma simultánea: cada participante necesita su propio móvil unido a la sala privada con código o QR.',
        },
        {
          id: 'goal',
          title: 'Cómo se Juega',
          icon: 'edit',
          content:
            '1. Se sortea una letra aleatoria.\n2. Todos escriben lo más rápido posible una palabra para cada categoría (Nombre, Lugar, Comida, Animal, etc.) que empiece por esa letra.\n3. El primero en completar todas pulsa el botón ¡STOP! y cierra el reloj para todos.',
        },
        {
          id: 'review',
          title: 'Votación Rápida de Palabras',
          icon: 'thumbs_up_down',
          content:
            'Antes de sumar puntos, todos ven las palabras por categoría y pueden aprobarlas (👍) o rechazarlas (👎) si no encajan o están inventadas.',
        },
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            '• Palabra válida y única: 100 puntos.\n• Palabra válida repetida por otro jugador: 50 puntos.\n• Vacía, letra incorrecta o rechazada por mayoría: 0 puntos.',
        },
      ],
      full: [
        {
          id: 'full-stop',
          title: '1. Desarrollo de la Ronda',
          icon: 'pan_tool',
          content:
            'El anfitrión crea la sala y comparte el código/QR. Al iniciar la ronda aparece una letra aleatoria (puedes activar "Solo letras fáciles" para omitir K, Q, U, W, X, Y y Z). Todos completan su formulario a la vez. Cuando alguien termina todas las categorías, se habilita el botón rojo ¡STOP!, que detiene inmediatamente el reloj en todos los dispositivos y recoge lo que cada uno alcanzó a escribir.',
        },
        {
          id: 'full-vote',
          title: '2. Validación y Puntos',
          icon: 'gavel',
          content:
            'En la fase de revisión, las respuestas que no empiezan por la letra sorteada se marcan automáticamente con 0 pts. El resto comienza aprobado y cualquier jugador puede marcar Rechazar (👎) o Aprobar (👍). Al confirmar la ronda, el sistema detecta palabras duplicadas (50 pts) y únicas (100 pts) y suma al marcador global.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'How to Play (Private Rooms)',
          icon: 'pan_tool',
          content:
            'Requires a private Firebase room since everyone races simultaneously. Fill in every category starting with the random letter, slam STOP to lock everyone’s clock, vote to approve/reject answers, and score 100 (unique) / 50 (duplicate) / 0.',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '• Unique valid word: 100 pts\n• Duplicate valid word: 50 pts\n• Empty, wrong letter, or majority rejected: 0 pts',
        },
      ],
    },
  },
};
