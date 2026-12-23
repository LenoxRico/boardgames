import { GameRules } from '../../core/models/game.interface';

export const WAVELENGTH_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/wavelength-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'goal',
          title: 'Objetivo del Juego',
          icon: 'waves',
          content:
            'Sintoniza la mente con tu equipo: un Líder (Psíquico) conoce la zona objetivo oculta entre dos extremos opuestos y da una pista. El equipo debate y mueve la aguja para acertar lo más cerca posible.',
        },
        {
          id: 'scoring',
          title: 'Puntos por Cercanía (4, 3, 2)',
          icon: 'target',
          content:
            '• Zona central (Azul): 4 puntos — ¡Centro exacto!\n• Zona media (Naranja): 3 puntos — ¡Muy cerca!\n• Zona exterior (Amarillo): 2 puntos — En la zona.\n• Fuera de las bandas: 0 puntos.',
        },
        {
          id: 'modes',
          title: 'Modos de Juego',
          icon: 'groups',
          content:
            '• Dos Equipos (Clásico): Equipo A vs Equipo B hasta alcanzar la meta de puntos (ej. 10). Incluye opción de bonus rival (+1 pt si aciertan si el objetivo está a la Izquierda o Derecha de la aguja).\n• Grupo / Cooperativo: Todos juegan juntos rotando el rol de Líder durante un número fijo de rondas para lograr el mejor nivel de telepatía.',
        },
        {
          id: 'local-remote',
          title: 'Local o en Sala Remota',
          icon: 'devices',
          content:
            '• Pass & Play local: el líder mira el objetivo en privado, cierra la cortina y pasa el móvil al equipo.\n• Sala Remota (BETA): solo el líder ve el objetivo en su móvil mientras el equipo mueve la aguja en tiempo real desde sus teléfonos.',
        },
      ],
      full: [
        {
          id: 'full-setup',
          title: '1. Preparación',
          icon: 'tune',
          content:
            'En modo Dos Equipos, divide a los jugadores en Equipo A y Equipo B. En modo Grupo / Cooperativo, todos forman un único equipo y van rotando el rol de Líder (Psíquico) en cada turno.',
        },
        {
          id: 'full-clue',
          title: '2. El Líder ve el Objetivo y da una Pista',
          icon: 'visibility_off',
          content:
            'Se muestra una carta con dos extremos opuestos (por ejemplo: "Frío" — "Caliente"). El Líder observa en secreto en qué punto del semicírculo cayó la zona objetivo y da una única pista (una palabra o concepto) que represente esa posición exacta.',
        },
        {
          id: 'full-guess',
          title: '3. Debate y Movimiento de la Aguja',
          icon: 'touch_app',
          content:
            'Con la cortina cerrada, el resto del equipo debate dónde creen que está el objetivo y arrastra la aguja roja por el semicírculo hasta su posición definitiva.',
        },
        {
          id: 'full-rival',
          title: '4. Predicción del Equipo Rival (Opcional)',
          icon: 'compare_arrows',
          content:
            'En modo Dos Equipos con la opción activada, antes de revelar la cortina, el equipo rival decide si el centro real está a la Izquierda o a la Derecha de la aguja. Si aciertan (y el equipo activo no sacó 4 puntos), ganan +1 punto de bonificación.',
        },
        {
          id: 'full-reveal',
          title: '5. Revelación y Puntuación',
          icon: 'auto_awesome',
          content:
            'Pulsa "Revelar" para abrir la cortina con animación y ver dónde cayó la aguja:\n• Centro (Azul): 4 puntos.\n• Media (Naranja): 3 puntos.\n• Exterior (Amarillo): 2 puntos.\n• Fuera: 0 puntos.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Objective',
          icon: 'waves',
          content:
            'Get on the same wavelength as your team! A Psychic sees the hidden target zone on a spectrum between two opposites and gives a clue. The team drags the dial needle to hit the zone.',
        },
        {
          id: 'scoring-en',
          title: 'Scoring (4, 3, 2)',
          icon: 'target',
          content:
            '• Bullseye (Blue): 4 pts\n• Inner band (Orange): 3 pts\n• Outer band (Yellow): 2 pts\n• Miss: 0 pts',
        },
        {
          id: 'modes-en',
          title: 'Modes',
          icon: 'groups',
          content:
            '• Two Teams (Classic): compete to reach the target score with optional Left/Right rival bonus (+1 pt).\n• Group / Coop: play together across set rounds to achieve maximum telepathy.',
        },
      ],
      full: [
        {
          id: 'full-flow-en',
          title: 'How to Play',
          icon: 'play_circle',
          content:
            '1. Psychic peeks secretly at the target zone and gives a clue.\n2. Team debates and moves the needle on the semicircle dial.\n3. In Team mode, rivals optionally guess Left or Right for +1 bonus point.\n4. Tap Reveal to open the shutter and score 4, 3, or 2 points by proximity.',
        },
      ],
    },
  },
};
