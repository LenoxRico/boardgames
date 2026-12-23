import { GameRules } from '../../core/models/game.interface';

export const CHARADES_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/charades-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'psychology_alt',
          content:
            'Coloca el móvil en horizontal contra tu frente con la pantalla mirando hacia el grupo. Tus amigos te darán pistas (sin decir la palabra) para que adivines la mayor cantidad posible en 60 segundos.',
        },
        {
          id: 'controls',
          title: 'Giroscopio o Botones Grandes',
          icon: 'screen_rotation',
          content:
            '• Inclina hacia ABAJO (o pulsa verde): ¡ACIERTO! (+1 punto).\n• Inclina hacia ARRIBA (o pulsa rojo): PASO (salta la palabra).\n• Vuelve el móvil recto a tu frente para mostrar la siguiente palabra.',
        },
        {
          id: 'local-only',
          title: 'Exclusivo Pass & Play Local',
          icon: 'smartphone',
          content:
            'No necesita internet ni Firebase: todos juegan alrededor de un solo teléfono con feedback de sonido y vibración en vivo.',
        },
        {
          id: 'decks',
          title: 'Mazos Familiares',
          icon: 'style',
          content:
            'Elige antes de cada turno entre Mix Familiar, Animales, Películas, Comida, Deportes y Profesiones.',
        },
      ],
      full: [
        {
          id: 'full-flow',
          title: '1. Cómo jugar cada turno',
          icon: 'play_circle',
          content:
            '1. Elige un mazo familiar y pulsa "¡Colocar en la frente!".\n2. Tendrás una cuenta regresiva de 3 segundos para ponerte el móvil horizontal en la frente.\n3. Los demás actúan, hacen sonidos o describen la palabra sin decirla ni deletrearla.\n4. Al acertar, inclina el teléfono hacia abajo (destello verde + sonido + vibración). Para omitir, inclínalo hacia arriba (destello rojo). Si tu dispositivo no tiene giroscopio, usa los botones táctiles grandes de los laterales.\n5. Al llegar a 00:00 verás el resumen con todas las palabras acertadas y omitidas.',
        },
        {
          id: 'full-tips',
          title: '2. Consejos para iPhone / Android',
          icon: 'tips_and_updates',
          content:
            'En iPhone (Safari), al pulsar "¡Colocar en la frente!" se solicitará permiso para usar los sensores de movimiento. También puedes girar el móvil en horizontal o activar el modo "Rotar vista 90°" si tienes el bloqueo de orientación activado.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'psychology_alt',
          content:
            'Hold the phone horizontally against your forehead facing the group. Friends give clues so you guess as many words as possible in 60 seconds.',
        },
        {
          id: 'controls-en',
          title: 'Tilt or Tap',
          icon: 'screen_rotation',
          content:
            '• Tilt DOWN (or tap green): CORRECT (+1 pt).\n• Tilt UP (or tap red): PASS.\n• Bring back upright for the next word.',
        },
      ],
      full: [
        {
          id: 'full-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            'Local Pass & Play only (no Firebase). Pick a family deck, hold the phone horizontally on your forehead, act out clues, and review your guessed and skipped words at the end of the 60s timer.',
        },
      ],
    },
  },
};
