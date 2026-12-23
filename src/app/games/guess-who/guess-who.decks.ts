export type GuessWhoDeckId = 'mix' | 'cultura_pop' | 'futbol' | 'personajes';

export interface GuessWhoCharacter {
  id: string;
  name: string;
  deck: Exclude<GuessWhoDeckId, 'mix'>;
  emoji: string;
  accent: string; // CSS gradient
  tag: string; // pista visual/temática muy breve (no spoilea)
}

export const GUESS_WHO_DECK_META: Record<
  GuessWhoDeckId,
  { label: string; emoji: string }
> = {
  mix: { label: 'Mix Completo', emoji: '🎲' },
  cultura_pop: { label: 'Cultura Pop', emoji: '🎤' },
  futbol: { label: 'Fútbol', emoji: '⚽' },
  personajes: { label: 'Personajes', emoji: '🧙' },
};

export const GUESS_WHO_QUICK_QUESTIONS: string[] = [
  '¿Es una persona real?',
  '¿Usa sombrero, casco o máscara?',
  '¿Es de América?',
  '¿Tiene poderes o habilidades especiales?',
  '¿Es famoso/a por la música o el cine?',
  '¿Ha ganado un Mundial o gran trofeo?',
];

export const GUESS_WHO_CHARACTERS: GuessWhoCharacter[] = [
  // CULTURA POP
  { id: 'cp_1', name: 'Michael Jackson', deck: 'cultura_pop', emoji: '🕺', accent: 'linear-gradient(135deg,#1f2937,#dc2626)', tag: 'Música' },
  { id: 'cp_2', name: 'Taylor Swift', deck: 'cultura_pop', emoji: '🎸', accent: 'linear-gradient(135deg,#7c3aed,#ec4899)', tag: 'Música' },
  { id: 'cp_3', name: 'Shakira', deck: 'cultura_pop', emoji: '🎤', accent: 'linear-gradient(135deg,#d97706,#f43f5e)', tag: 'Música' },
  { id: 'cp_4', name: 'Bad Bunny', deck: 'cultura_pop', emoji: '🐰', accent: 'linear-gradient(135deg,#0284c7,#6366f1)', tag: 'Urbano' },
  { id: 'cp_5', name: 'Freddie Mercury', deck: 'cultura_pop', emoji: '👑', accent: 'linear-gradient(135deg,#eab308,#b91c1c)', tag: 'Rock' },
  { id: 'cp_6', name: 'Beyoncé', deck: 'cultura_pop', emoji: '🐝', accent: 'linear-gradient(135deg,#ca8a04,#1e293b)', tag: 'Pop' },
  { id: 'cp_7', name: 'Leonardo DiCaprio', deck: 'cultura_pop', emoji: '🎬', accent: 'linear-gradient(135deg,#334155,#0f766e)', tag: 'Cine' },
  { id: 'cp_8', name: 'Jackie Chan', deck: 'cultura_pop', emoji: '🥋', accent: 'linear-gradient(135deg,#dc2626,#78350f)', tag: 'Acción' },
  { id: 'cp_9', name: 'Frida Kahlo', deck: 'cultura_pop', emoji: '🌺', accent: 'linear-gradient(135deg,#0d9488,#db2777)', tag: 'Arte' },
  { id: 'cp_10', name: 'Albert Einstein', deck: 'cultura_pop', emoji: '🧪', accent: 'linear-gradient(135deg,#475569,#1d4ed8)', tag: 'Ciencia' },
  { id: 'cp_11', name: 'Elvis Presley', deck: 'cultura_pop', emoji: '🎵', accent: 'linear-gradient(135deg,#1e3a8a,#eab308)', tag: 'Rock' },
  { id: 'cp_12', name: 'Rosalía', deck: 'cultura_pop', emoji: '🦋', accent: 'linear-gradient(135deg,#be123c,#111827)', tag: 'Pop' },

  // FÚTBOL
  { id: 'fb_1', name: 'Lionel Messi', deck: 'futbol', emoji: '🐐', accent: 'linear-gradient(135deg,#0ea5e9,#1e3a8a)', tag: 'ARG • #10' },
  { id: 'fb_2', name: 'Cristiano Ronaldo', deck: 'futbol', emoji: '🏆', accent: 'linear-gradient(135deg,#dc2626,#14532d)', tag: 'POR • #7' },
  { id: 'fb_3', name: 'Kylian Mbappé', deck: 'futbol', emoji: '⚡', accent: 'linear-gradient(135deg,#1d4ed8,#0f172a)', tag: 'FRA • DEL' },
  { id: 'fb_4', name: 'Neymar Jr.', deck: 'futbol', emoji: '🎉', accent: 'linear-gradient(135deg,#eab308,#16a34a)', tag: 'BRA • #10' },
  { id: 'fb_5', name: 'Pelé', deck: 'futbol', emoji: '👑', accent: 'linear-gradient(135deg,#15803d,#facc15)', tag: 'BRA • Leyenda' },
  { id: 'fb_6', name: 'Diego Maradona', deck: 'futbol', emoji: '✋', accent: 'linear-gradient(135deg,#38bdf8,#1e40af)', tag: 'ARG • Leyenda' },
  { id: 'fb_7', name: 'Erling Haaland', deck: 'futbol', emoji: '🤖', accent: 'linear-gradient(135deg,#0284c7,#334155)', tag: 'NOR • #9' },
  { id: 'fb_8', name: 'Vinícius Jr.', deck: 'futbol', emoji: '🔥', accent: 'linear-gradient(135deg,#f8fafc,#1e3a8a)', tag: 'BRA • EXT' },
  { id: 'fb_9', name: 'Alexia Putellas', deck: 'futbol', emoji: '⭐', accent: 'linear-gradient(135deg,#1e3a8a,#991b1b)', tag: 'ESP • #11' },
  { id: 'fb_10', name: 'Ronaldinho', deck: 'futbol', emoji: '😄', accent: 'linear-gradient(135deg,#ca8a04,#1d4ed8)', tag: 'BRA • Magia' },
  { id: 'fb_11', name: 'Lamine Yamal', deck: 'futbol', emoji: '🌟', accent: 'linear-gradient(135deg,#991b1b,#1d4ed8)', tag: 'ESP • Joven' },
  { id: 'fb_12', name: 'Zinedine Zidane', deck: 'futbol', emoji: '🎯', accent: 'linear-gradient(135deg,#1e40af,#475569)', tag: 'FRA • Leyenda' },

  // PERSONAJES (FICCIÓN Y ANIMACIÓN)
  { id: 'pe_1', name: 'Spider-Man', deck: 'personajes', emoji: '🕷️', accent: 'linear-gradient(135deg,#dc2626,#1d4ed8)', tag: 'Héroe' },
  { id: 'pe_2', name: 'Batman', deck: 'personajes', emoji: '🦇', accent: 'linear-gradient(135deg,#0f172a,#334155)', tag: 'Héroe' },
  { id: 'pe_3', name: 'Harry Potter', deck: 'personajes', emoji: '🪄', accent: 'linear-gradient(135deg,#7f1d1d,#eab308)', tag: 'Magia' },
  { id: 'pe_4', name: 'Darth Vader', deck: 'personajes', emoji: '🪖', accent: 'linear-gradient(135deg,#09090b,#991b1b)', tag: 'Villano' },
  { id: 'pe_5', name: 'Mario', deck: 'personajes', emoji: '🍄', accent: 'linear-gradient(135deg,#ef4444,#2563eb)', tag: 'Gaming' },
  { id: 'pe_6', name: 'Pikachu', deck: 'personajes', emoji: '⚡', accent: 'linear-gradient(135deg,#eab308,#ea580c)', tag: 'Anime' },
  { id: 'pe_7', name: 'Goku', deck: 'personajes', emoji: '🐉', accent: 'linear-gradient(135deg,#f97316,#1d4ed8)', tag: 'Anime' },
  { id: 'pe_8', name: 'Shrek', deck: 'personajes', emoji: '🟢', accent: 'linear-gradient(135deg,#65a30d,#713f12)', tag: 'Animación' },
  { id: 'pe_9', name: 'Elsa', deck: 'personajes', emoji: '❄️', accent: 'linear-gradient(135deg,#06b6d4,#6366f1)', tag: 'Animación' },
  { id: 'pe_10', name: 'Bob Esponja', deck: 'personajes', emoji: '🧽', accent: 'linear-gradient(135deg,#facc15,#0284c7)', tag: 'Animación' },
  { id: 'pe_11', name: 'Sherlock Holmes', deck: 'personajes', emoji: '🕵️', accent: 'linear-gradient(135deg,#78350f,#334155)', tag: 'Detective' },
  { id: 'pe_12', name: 'Iron Man', deck: 'personajes', emoji: '🦾', accent: 'linear-gradient(135deg,#b91c1c,#f59e0b)', tag: 'Héroe' },
];

export function buildGuessWhoBoard(
  deck: GuessWhoDeckId = 'mix',
  size = 12
): GuessWhoCharacter[] {
  const safeSize = Math.max(8, Math.min(16, Math.round(size || 12)));
  const pool =
    deck === 'mix'
      ? [...GUESS_WHO_CHARACTERS]
      : GUESS_WHO_CHARACTERS.filter((c) => c.deck === deck);

  const source = pool.length >= safeSize ? pool : [...GUESS_WHO_CHARACTERS];
  const shuffled = [...source];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, safeSize);
}
