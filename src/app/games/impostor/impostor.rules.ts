import { GameRules } from '../../core/models/game.interface';

export const IMPOSTOR_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/impostor-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'visibility_off',
          content:
            'Todos los jugadores conocen la misma palabra secreta excepto el Impostor. Los Civiles deben descubrir quién finge conocerla; el Impostor debe pasar desapercibido o adivinar la palabra secreta.',
        },
        {
          id: 'round-flow',
          title: 'Dinámica de una Ronda',
          icon: 'groups',
          content:
            '1. Reparto secreto: cada jugador ve su rol y palabra (en un solo móvil pasándolo o cada uno en su móvil en modo Sala).\n2. Pistas por turnos: cada participante dice (o escribe) una sola palabra relacionada con el concepto secreto.\n3. Debate y votación secreta: el grupo discute quién dio la pista más sospechosa y vota.\n4. Desenlace: si atrapan al impostor y la "Última oportunidad" está activa, puede adivinar la palabra para robar la victoria.',
        },
        {
          id: 'modes',
          title: 'Modos y Ayudas',
          icon: 'tune',
          content:
            '• Clásico: el impostor no ve la palabra (puede ver categoría, letra inicial, ambas o ninguna).\n• Palabra diferente (Infiltrado): el impostor recibe una palabra parecida y no sabe que es el infiltrado.\n• Múltiples impostores: puedes jugar con 1, 2 o hasta 3 impostores según la cantidad de personas.',
        },
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            '• Civiles atrapan al Impostor (sin robo): +2 pts para cada Civil.\n• Impostor atrapado pero adivina la palabra: +3 pts para el Impostor y +1 pt para cada Civil.\n• El Impostor sobrevive (empate o inocente votado): +3 pts para cada Impostor.',
        },
      ],
      full: [
        {
          id: 'full-prep',
          title: '1. Preparación (Local o en Sala Remota)',
          icon: 'settings',
          content:
            'Reúne entre 3 y 12 jugadores. Elige la categoría (o Remix para mezclar todas), el modo de juego (Clásico o Palabra diferente), la cantidad de impostores y si las pistas serán habladas o escritas dentro de la app.\n\n• Modo Local: un solo teléfono se pasa entre los jugadores. Cada uno toca para revelar su tarjeta en secreto y la oculta antes de pasarla.\n• Sala Remota (BETA): crea una sala con código de 6 letras o código QR. Cada jugador recibe su rol en su propio móvil de forma privada y vota desde allí.',
        },
        {
          id: 'full-clues',
          title: '2. Ronda de Pistas',
          icon: 'record_voice_over',
          content:
            'Comenzando por el jugador sorteado, cada participante da UNA sola palabra o pista muy breve relacionada con la palabra secreta.\n\n• No seas demasiado obvio: si tu pista regala la respuesta, el impostor podrá disimular o adivinarla al final.\n• No seas demasiado ambiguo: podrías levantar sospechas y terminar expulsado siendo civil.\n\nPuedes configurar entre 1 y 3 vueltas de pistas antes de pasar al debate y votación.',
        },
        {
          id: 'full-voting',
          title: '3. Debate y Votación Secreta',
          icon: 'how_to_vote',
          content:
            'Usa el temporizador de debate para discutir quién dudó, copió pistas o dijo algo fuera de lugar. Luego todos votan en secreto al principal sospechoso.\n\n• Si hay un empate en votos, nadie es expulsado y el impostor logra sobrevivir.\n• Si el más votado es un inocente, los impostores ganan la ronda.',
        },
        {
          id: 'full-last-chance',
          title: '4. Última Oportunidad del Impostor',
          icon: 'psychology',
          content:
            'Si esta opción está activada y los civiles aciertan al votar por el impostor, el jugador descubierto tiene un único intento para decir o escribir la palabra secreta.\n\n• Si acierta la palabra exacta, ¡roba la ronda y suma +3 puntos! (Los civiles igual reciben +1 punto por haberlo descubierto).\n• Si falla, los civiles ganan la ronda con +2 puntos cada uno.',
        },
        {
          id: 'full-victory',
          title: '5. Fin de la Partida',
          icon: 'military_tech',
          content:
            'Al completar la cantidad de rondas configuradas (3, 5, 7 o 10), el jugador con más puntos acumulados se corona ganador. En modo libre puedes jugar tantas rondas como quieran y finalizar manualmente cuando lo decidan.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'visibility_off',
          content:
            'Everyone receives the same secret word except the Impostor. Civilians try to expose who is bluffing; the Impostor tries to blend in or guess the secret word.',
        },
        {
          id: 'round-flow-en',
          title: 'Round Flow',
          icon: 'groups',
          content:
            '1. Secret deal: each player privately sees their role and word.\n2. Clue turns: give a single subtle word related to the secret.\n3. Debate & secret vote: discuss suspicious clues and vote someone out.\n4. Last chance: if caught, the Impostor may try to guess the secret word to steal the round.',
        },
        {
          id: 'modes-en',
          title: 'Modes & Hints',
          icon: 'tune',
          content:
            '• Classic: Impostor sees no word (optional category / initial letter hint).\n• Undercover (Different Word): Impostor gets a similar word without knowing they are the infiltrator.\n• Multiple Impostors: 1, 2 or 3 depending on player count.',
        },
        {
          id: 'scoring-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '• Civilians catch Impostor: +2 pts per Civilian.\n• Impostor caught but guesses the word: +3 pts Impostor, +1 pt Civilians.\n• Impostor survives (tie or innocent voted): +3 pts per Impostor.',
        },
      ],
      full: [
        {
          id: 'full-prep-en',
          title: '1. Setup (Local or Remote Room)',
          icon: 'settings',
          content:
            'Gather 3 to 12 players. Choose a category (or Remix), game mode (Classic or Undercover), number of impostors, and spoken or written clues. Play pass-and-play on one phone or create a private room with a 6-character code or QR.',
        },
        {
          id: 'full-clues-en',
          title: '2. Clue Round',
          icon: 'record_voice_over',
          content:
            'Each player takes turns giving a single subtle clue. Too obvious helps the Impostor; too vague makes you look suspicious.',
        },
        {
          id: 'full-voting-en',
          title: '3. Debate & Secret Vote',
          icon: 'how_to_vote',
          content:
            'Debate with the countdown timer, then cast secret votes. Ties or voting out an innocent let the Impostor win.',
        },
        {
          id: 'full-last-chance-en',
          title: '4. Last Chance Guess',
          icon: 'psychology',
          content:
            'When enabled, a caught Impostor gets one chance to guess the secret word to steal the round (+3 pts vs +1 pt for civilians).',
        },
      ],
    },
  },
};
