import { GameRules } from '../../core/models/game.interface';

export const QUICK_TRIVIA_RULES: GameRules = {
  languages: ['es', 'en'],
  coverImage: '/assets/games/quick-trivia-rules.svg',
  content: {
    es: {
      summary: [
        {
          id: 'modes',
          title: '3 Modos (Incluye Hitster)',
          icon: 'bolt',
          content:
            '• Clásica: cultura general y packs curiosos reutilizados de La Gran Mentira.\n• Año (Hitster): adivina el año exacto de éxitos musicales, cine e historia.\n• Logo / Foto: banderas, emblemas y siluetas minimalistas.',
        },
        {
          id: 'lifelines',
          title: 'Comodines Estratégicos',
          icon: 'auto_awesome',
          content:
            '• 50/50: elimina 2 respuestas incorrectas.\n• x2 Doblar puntos: duplica el valor de la pregunta (incluyendo el bono de velocidad).',
        },
        {
          id: 'formats',
          title: 'Duelo o Equipos • Local o Sala',
          icon: 'groups',
          content:
            'Juega por turnos en un solo móvil (sofá) o crea una Sala Privada con Firebase para responder todos a la vez con preguntas sincronizadas.',
        },
      ],
      full: [
        {
          id: 'scoring',
          title: 'Puntuación',
          icon: 'emoji_events',
          content:
            'Cada acierto vale 100 pts base más hasta 25 pts por rapidez (si hay temporizador). Con el comodín x2 ganas el doble. Si fallas, sumas 0 pts.',
        },
      ],
    },
    en: {
      summary: [
        {
          id: 'goal-en',
          title: 'Quick Trivia',
          icon: 'bolt',
          content:
            'Play Pass & Play on one phone or synced in a private Firebase room. Choose Classic, Year (Hitster aesthetic), Logo/Photo, or Mix. Use 50/50 and x2 Double lifelines in Duel or Teams mode.',
        },
      ],
      full: [
        {
          id: 'score-en',
          title: 'Scoring',
          icon: 'emoji_events',
          content:
            '100 base points + up to 25 speed bonus. Activating x2 doubles the total points earned for that question.',
        },
      ],
    },
  },
};
