import {
  BIG_LIE_CATEGORY_META,
  BIG_LIE_QUESTIONS,
  BigLieCategory,
} from '../big-lie/big-lie.questions';

export type TriviaQuestionMode = 'classic' | 'year' | 'visual';
export type TriviaConfigMode = 'mix' | TriviaQuestionMode;
export type TriviaPack =
  | 'all'
  | 'mundo'
  | 'historia'
  | 'ciencia'
  | 'pop'
  | 'animales'
  | 'musica'
  | 'logos';

export interface TriviaQuestion {
  id: string;
  mode: TriviaQuestionMode;
  pack: Exclude<TriviaPack, 'all'>;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  /** Solo para modo 'year' (estética Hitster) */
  hitsterLabel?: string;
  hitsterSublabel?: string;
  hitsterYear?: number;
  /** Solo para modo 'visual' (Logo/Foto minimalista offline-safe) */
  visualKey?: string;
  visualAccent?: string;
  visualCaption?: string;
}

export const TRIVIA_MODE_META: Record<
  TriviaConfigMode,
  { label: string; emoji: string; desc: string }
> = {
  mix: { label: 'Mix Completo', emoji: '🎲', desc: 'Clásica + Año + Logo/Foto' },
  classic: { label: 'Clásica', emoji: '⚡', desc: 'Cultura rápida y packs curiosos' },
  year: { label: 'Año (Hitster)', emoji: '💿', desc: 'Adivina el año exacto de éxitos e hitos' },
  visual: { label: 'Logo / Foto', emoji: '🖼️', desc: 'Reconoce banderas, emblemas y siluetas' },
};

export const TRIVIA_PACK_META: Record<
  TriviaPack,
  { label: string; emoji: string }
> = {
  all: { label: 'Todos los Packs', emoji: '🎲' },
  musica: { label: 'Música (Hitster)', emoji: '🎵' },
  logos: { label: 'Logos y Símbolos', emoji: '✨' },
  mundo: { label: BIG_LIE_CATEGORY_META.mundo.label, emoji: BIG_LIE_CATEGORY_META.mundo.emoji },
  historia: { label: BIG_LIE_CATEGORY_META.historia.label, emoji: BIG_LIE_CATEGORY_META.historia.emoji },
  ciencia: { label: BIG_LIE_CATEGORY_META.ciencia.label, emoji: BIG_LIE_CATEGORY_META.ciencia.emoji },
  pop: { label: BIG_LIE_CATEGORY_META.pop.label, emoji: BIG_LIE_CATEGORY_META.pop.emoji },
  animales: { label: BIG_LIE_CATEGORY_META.animales.label, emoji: BIG_LIE_CATEGORY_META.animales.emoji },
};

export interface TriviaVisualBadge {
  bg: string;
  symbol: string;
  sub?: string;
  shape: 'circle' | 'rounded' | 'flag' | 'diamond';
}

/**
 * Insignias visuales minimalistas (100% offline, sin imágenes externas rotas).
 * Se combinan en la tarjeta "Logo/Foto" estilo disco/ficha de Hitster.
 */
export const TRIVIA_VISUAL_BADGES: Record<string, TriviaVisualBadge> = {
  flag_japan: { bg: 'linear-gradient(135deg,#ffffff,#f3f4f6)', symbol: '🔴', sub: 'ISLA • ASIA', shape: 'flag' },
  flag_brazil: { bg: 'linear-gradient(135deg,#16a34a,#15803d)', symbol: '🔷', sub: 'SUDAMÉRICA', shape: 'flag' },
  flag_argentina: { bg: 'linear-gradient(135deg,#7dd3fc,#ffffff 50%,#7dd3fc)', symbol: '☀️', sub: 'CONO SUR', shape: 'flag' },
  flag_canada: { bg: 'linear-gradient(135deg,#ef4444 0%,#ffffff 28%,#ffffff 72%,#ef4444 100%)', symbol: '🍁', sub: 'NORTEAMÉRICA', shape: 'flag' },
  flag_mexico: { bg: 'linear-gradient(135deg,#16a34a 0%,#ffffff 34%,#ffffff 66%,#dc2626 100%)', symbol: '🦅', sub: 'NORTEAMÉRICA', shape: 'flag' },
  flag_italy: { bg: 'linear-gradient(135deg,#16a34a 0%,#ffffff 34%,#ffffff 66%,#dc2626 100%)', symbol: '🍕', sub: 'EUROPA', shape: 'flag' },
  logo_spotify: { bg: 'linear-gradient(135deg,#1db954,#064e3b)', symbol: '((●))', sub: 'STREAMING', shape: 'circle' },
  logo_apple: { bg: 'linear-gradient(135deg,#334155,#0f172a)', symbol: '', sub: 'TECH', shape: 'rounded' },
  logo_play: { bg: 'linear-gradient(135deg,#ef4444,#991b1b)', symbol: '▶', sub: 'VIDEO', shape: 'rounded' },
  logo_netflix: { bg: 'linear-gradient(135deg,#0f172a,#7f1d1d)', symbol: 'N', sub: 'SERIES', shape: 'rounded' },
  logo_olympics: { bg: 'linear-gradient(135deg,#1d4ed8,#0284c7)', symbol: '◎◎◎', sub: 'DEPORTE', shape: 'rounded' },
  logo_playstation: { bg: 'linear-gradient(135deg,#1e3a8a,#312e81)', symbol: '△ ○ ✕ □', sub: 'GAMING', shape: 'rounded' },
  logo_nike: { bg: 'linear-gradient(135deg,#111827,#374151)', symbol: '✔', sub: 'DEPORTE', shape: 'rounded' },
  logo_twitter_x: { bg: 'linear-gradient(135deg,#0f172a,#1e293b)', symbol: '𝕏', sub: 'RED SOCIAL', shape: 'circle' },
  photo_eiffel: { bg: 'linear-gradient(135deg,#1e293b,#7c3aed)', symbol: '🗼', sub: '330 m', shape: 'diamond' },
  photo_colosseum: { bg: 'linear-gradient(135deg,#78350f,#d97706)', symbol: '🏛️', sub: 'SIGLO I', shape: 'diamond' },
  photo_saturn: { bg: 'linear-gradient(135deg,#312e81,#ec4899)', symbol: '🪐', sub: 'ANILLOS', shape: 'circle' },
  photo_vinyl: { bg: 'linear-gradient(135deg,#111827,#ec4899)', symbol: '💿', sub: '33 RPM', shape: 'circle' },
  photo_cinema: { bg: 'linear-gradient(135deg,#4c1d95,#f59e0b)', symbol: '🎬', sub: 'HOLLYWOOD', shape: 'rounded' },
  photo_guitar: { bg: 'linear-gradient(135deg,#06b6d4,#1e3a8a)', symbol: '🎸', sub: '6 CUERDAS', shape: 'circle' },
};

const CURATED_CLASSIC_QUESTIONS: TriviaQuestion[] = [
  {
    id: 'qt_cl_1',
    mode: 'classic',
    pack: 'mundo',
    prompt: '¿Cuál es el río más caudaloso del mundo?',
    options: ['Nilo', 'Amazonas', 'Yangtsé', 'Misisipi'],
    correctIndex: 1,
    explanation: 'El Amazonas transporta más agua que los siguientes siete ríos más grandes juntos.',
  },
  {
    id: 'qt_cl_2',
    mode: 'classic',
    pack: 'ciencia',
    prompt: '¿Cuál es el planeta con el día más largo (rotación sobre su eje) en el Sistema Solar?',
    options: ['Mercurio', 'Venus', 'Marte', 'Saturno'],
    correctIndex: 1,
    explanation: 'Un día en Venus dura más que su propio año orbital (243 días terrestres).',
  },
  {
    id: 'qt_cl_3',
    mode: 'classic',
    pack: 'pop',
    prompt: '¿Qué película animada de Pixar fue la primera en estrenarse en cines?',
    options: ['Bichos', 'Monsters, Inc.', 'Toy Story', 'Buscando a Nemo'],
    correctIndex: 2,
    explanation: 'Toy Story revolucionó la animación 3D en 1995.',
  },
  {
    id: 'qt_cl_4',
    mode: 'classic',
    pack: 'musica',
    prompt: '¿Cuántas teclas estándar tiene un piano acústico completo?',
    options: ['61', '76', '88', '96'],
    correctIndex: 2,
    explanation: '52 blancas y 36 negras suman 88 teclas.',
  },
  {
    id: 'qt_cl_5',
    mode: 'classic',
    pack: 'historia',
    prompt: '¿En qué país comenzó la Revolución Industrial del siglo XVIII?',
    options: ['Francia', 'Alemania', 'Reino Unido', 'Estados Unidos'],
    correctIndex: 2,
    explanation: 'Gran Bretaña impulsó la máquina de vapor y la industria textil.',
  },
  {
    id: 'qt_cl_6',
    mode: 'classic',
    pack: 'animales',
    prompt: '¿Cuántos corazones tiene un pulpo?',
    options: ['1', '2', '3', '4'],
    correctIndex: 2,
    explanation: 'Dos bombean sangre a las branquias y uno al resto del cuerpo.',
  },
  {
    id: 'qt_cl_7',
    mode: 'classic',
    pack: 'ciencia',
    prompt: '¿Qué elemento químico tiene el símbolo "Au"?',
    options: ['Plata', 'Aluminio', 'Oro', 'Argón'],
    correctIndex: 2,
    explanation: 'Proviene del latín "aurum", que significa aurora brillante.',
  },
  {
    id: 'qt_cl_8',
    mode: 'classic',
    pack: 'musica',
    prompt: '¿Qué banda británica lanzó el álbum "Abbey Road"?',
    options: ['The Rolling Stones', 'The Beatles', 'Queen', 'Pink Floyd'],
    correctIndex: 1,
    explanation: 'Publicado en 1969 con su icónica portada cruzando la calle.',
  },
  {
    id: 'qt_cl_9',
    mode: 'classic',
    pack: 'mundo',
    prompt: '¿Cuál es la capital de Australia?',
    options: ['Sídney', 'Melbourne', 'Canberra', 'Perth'],
    correctIndex: 2,
    explanation: 'Canberra fue elegida como compromiso entre Sídney y Melbourne.',
  },
  {
    id: 'qt_cl_10',
    mode: 'classic',
    pack: 'pop',
    prompt: '¿Cómo se llama el villano principal de la saga de videojuegos "The Legend of Zelda"?',
    options: ['Bowser', 'Ganondorf', 'Sephiroth', 'Dr. Eggman'],
    correctIndex: 1,
    explanation: 'Ganondorf es la reencarnación de la maldición del Heraldo de la Muerte.',
  },
  {
    id: 'qt_cl_11',
    mode: 'classic',
    pack: 'historia',
    prompt: '¿Qué civilización antigua construyó Machu Picchu?',
    options: ['Azteca', 'Maya', 'Inca', 'Olmeca'],
    correctIndex: 2,
    explanation: 'Edificada en el siglo XV en los Andes peruanos.',
  },
  {
    id: 'qt_cl_12',
    mode: 'classic',
    pack: 'animales',
    prompt: '¿Cuál es el mamífero terrestre más rápido del mundo?',
    options: ['León', 'Guepardo', 'Antílope', 'Caballo'],
    correctIndex: 1,
    explanation: 'Puede alcanzar más de 110 km/h en carreras cortas.',
  },
];

/**
 * Modo "Año" conectado a la estética de Hitster (vinilo + año de lanzamiento).
 */
const YEAR_HITSTER_QUESTIONS: TriviaQuestion[] = [
  {
    id: 'qt_yr_1',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año se lanzó "Bohemian Rhapsody" de Queen?',
    hitsterLabel: 'Bohemian Rhapsody',
    hitsterSublabel: 'Queen',
    hitsterYear: 1975,
    options: ['1971', '1975', '1979', '1982'],
    correctIndex: 1,
    explanation: 'Publicado en octubre de 1975 dentro de "A Night at the Opera".',
  },
  {
    id: 'qt_yr_2',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año salió "Thriller" de Michael Jackson?',
    hitsterLabel: 'Thriller',
    hitsterSublabel: 'Michael Jackson',
    hitsterYear: 1982,
    options: ['1979', '1982', '1985', '1988'],
    correctIndex: 1,
    explanation: 'El álbum más vendido de la historia salió a finales de 1982.',
  },
  {
    id: 'qt_yr_3',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año se estrenó "Despacito" de Luis Fonsi y Daddy Yankee?',
    hitsterLabel: 'Despacito',
    hitsterSublabel: 'Luis Fonsi ft. Daddy Yankee',
    hitsterYear: 2017,
    options: ['2015', '2016', '2017', '2019'],
    correctIndex: 2,
    explanation: 'Se lanzó en enero de 2017 y rompió récords mundiales en streaming.',
  },
  {
    id: 'qt_yr_4',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año nació "Smells Like Teen Spirit" de Nirvana?',
    hitsterLabel: 'Smells Like Teen Spirit',
    hitsterSublabel: 'Nirvana',
    hitsterYear: 1991,
    options: ['1989', '1991', '1994', '1996'],
    correctIndex: 1,
    explanation: 'Fue el himno grunge de 1991 en el disco "Nevermind".',
  },
  {
    id: 'qt_yr_5',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año salió "Blinding Lights" de The Weeknd?',
    hitsterLabel: 'Blinding Lights',
    hitsterSublabel: 'The Weeknd',
    hitsterYear: 2019,
    options: ['2017', '2019', '2021', '2022'],
    correctIndex: 1,
    explanation: 'Se estrenó como sencillo en noviembre de 2019.',
  },
  {
    id: 'qt_yr_6',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año sonó por primera vez "La Macarena" de Los del Río?',
    hitsterLabel: 'Macarena',
    hitsterSublabel: 'Los del Río',
    hitsterYear: 1993,
    options: ['1990', '1993', '1996', '1999'],
    correctIndex: 1,
    explanation: 'Salió originalmente en 1993 y explotó globalmente con su remix de 1995.',
  },
  {
    id: 'qt_yr_7',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año salió "Waka Waka" de Shakira (Mundial de Sudáfrica)?',
    hitsterLabel: 'Waka Waka',
    hitsterSublabel: 'Shakira',
    hitsterYear: 2010,
    options: ['2006', '2008', '2010', '2014'],
    correctIndex: 2,
    explanation: 'Fue la canción oficial del Mundial FIFA 2010 en Sudáfrica.',
  },
  {
    id: 'qt_yr_8',
    mode: 'year',
    pack: 'pop',
    prompt: '¿En qué año se estrenó la primera película de "Star Wars"?',
    hitsterLabel: 'Star Wars: Episodio IV',
    hitsterSublabel: 'George Lucas',
    hitsterYear: 1977,
    options: ['1975', '1977', '1980', '1983'],
    correctIndex: 1,
    explanation: 'Llegó a los cines en mayo de 1977.',
  },
  {
    id: 'qt_yr_9',
    mode: 'year',
    pack: 'pop',
    prompt: '¿En qué año se estrenó "Titanic" de James Cameron?',
    hitsterLabel: 'Titanic',
    hitsterSublabel: 'Cine',
    hitsterYear: 1997,
    options: ['1995', '1997', '1999', '2001'],
    correctIndex: 1,
    explanation: 'Ganó 11 premios Óscar tras su estreno en diciembre de 1997.',
  },
  {
    id: 'qt_yr_10',
    mode: 'year',
    pack: 'pop',
    prompt: '¿En qué año salió el primer "Minecraft" (versión 1.0 oficial)?',
    hitsterLabel: 'Minecraft 1.0',
    hitsterSublabel: 'Videojuegos',
    hitsterYear: 2011,
    options: ['2009', '2011', '2013', '2015'],
    correctIndex: 1,
    explanation: 'Aunque su alfa empezó en 2009, la versión 1.0 se lanzó en 2011.',
  },
  {
    id: 'qt_yr_11',
    mode: 'year',
    pack: 'historia',
    prompt: '¿En qué año llegó el ser humano a la Luna (Apolo 11)?',
    hitsterLabel: 'Apolo 11',
    hitsterSublabel: 'Historia',
    hitsterYear: 1969,
    options: ['1965', '1969', '1972', '1974'],
    correctIndex: 1,
    explanation: 'Neil Armstrong caminó sobre la Luna el 20 de julio de 1969.',
  },
  {
    id: 'qt_yr_12',
    mode: 'year',
    pack: 'historia',
    prompt: '¿En qué año cayó el Muro de Berlín?',
    hitsterLabel: 'Muro de Berlín',
    hitsterSublabel: 'Historia',
    hitsterYear: 1989,
    options: ['1985', '1987', '1989', '1991'],
    correctIndex: 2,
    explanation: 'Cayó el 9 de noviembre de 1989.',
  },
  {
    id: 'qt_yr_13',
    mode: 'year',
    pack: 'ciencia',
    prompt: '¿En qué año se presentó el primer iPhone?',
    hitsterLabel: 'Primer iPhone',
    hitsterSublabel: 'Tecnología',
    hitsterYear: 2007,
    options: ['2005', '2007', '2008', '2010'],
    correctIndex: 1,
    explanation: 'Steve Jobs lo anunció en enero de 2007.',
  },
  {
    id: 'qt_yr_14',
    mode: 'year',
    pack: 'musica',
    prompt: '¿En qué año se lanzó "Gasolina" de Daddy Yankee?',
    hitsterLabel: 'Gasolina',
    hitsterSublabel: 'Daddy Yankee',
    hitsterYear: 2004,
    options: ['2001', '2004', '2007', '2009'],
    correctIndex: 1,
    explanation: 'Del álbum "Barrio Fino", lanzado en 2004.',
  },
];

/**
 * Modo "Logo/Foto" (emblemas SVG minimalistas y banderas/siluetas offline-safe).
 */
const VISUAL_LOGO_QUESTIONS: TriviaQuestion[] = [
  {
    id: 'qt_vs_1',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿A qué plataforma de streaming musical pertenece este estilo de ondas verdes?',
    visualKey: 'logo_spotify',
    visualAccent: '#1db954',
    visualCaption: 'LOGO MINIMAL',
    options: ['Apple Music', 'Spotify', 'Deezer', 'Tidal'],
    correctIndex: 1,
    explanation: 'Spotify se fundó en Suecia en 2006.',
  },
  {
    id: 'qt_vs_2',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿Qué consola clásica utiliza exactamente estos cuatro botones?',
    visualKey: 'logo_playstation',
    visualAccent: '#3b82f6',
    visualCaption: 'SÍMBOLOS ICÓNICOS',
    options: ['Xbox', 'Nintendo Switch', 'PlayStation', 'Atari'],
    correctIndex: 2,
    explanation: 'Triángulo, círculo, equis y cuadrado debutaron en PS1 (1994).',
  },
  {
    id: 'qt_vs_3',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿De qué gigante de series y películas es esta inicial roja sobre fondo oscuro?',
    visualKey: 'logo_netflix',
    visualAccent: '#ef4444',
    visualCaption: 'LOGO MINIMAL',
    options: ['HBO', 'Netflix', 'Prime Video', 'Disney+'],
    correctIndex: 1,
    explanation: 'Netflix nació en 1997 alquilando DVD por correo.',
  },
  {
    id: 'qt_vs_4',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿Qué marca deportiva lleva este famoso emblema de "verificación"?',
    visualKey: 'logo_nike',
    visualAccent: '#94a3b8',
    visualCaption: 'EMBLEMA',
    options: ['Adidas', 'Puma', 'Nike', 'Reebok'],
    correctIndex: 2,
    explanation: 'El "Swoosh" de Nike fue diseñado en 1971 por Carolyn Davidson.',
  },
  {
    id: 'qt_vs_5',
    mode: 'visual',
    pack: 'mundo',
    prompt: '¿A qué país pertenece la bandera blanca con un disco rojo central?',
    visualKey: 'flag_japan',
    visualAccent: '#ef4444',
    visualCaption: 'BANDERA',
    options: ['Corea del Sur', 'Japón', 'Suiza', 'Indonesia'],
    correctIndex: 1,
    explanation: 'Conocida como Nisshōki, la "bandera del sol naciente".',
  },
  {
    id: 'qt_vs_6',
    mode: 'visual',
    pack: 'mundo',
    prompt: '¿Qué país tiene una hoja de arce roja en el centro de su bandera?',
    visualKey: 'flag_canada',
    visualAccent: '#ef4444',
    visualCaption: 'BANDERA',
    options: ['Australia', 'Canadá', 'Austria', 'Dinamarca'],
    correctIndex: 1,
    explanation: 'Adoptada oficialmente en 1965.',
  },
  {
    id: 'qt_vs_7',
    mode: 'visual',
    pack: 'mundo',
    prompt: '¿Qué país sudamericano luce dos franjas celestes y un Sol de Mayo?',
    visualKey: 'flag_argentina',
    visualAccent: '#38bdf8',
    visualCaption: 'BANDERA',
    options: ['Uruguay', 'Argentina', 'Chile', 'Paraguay'],
    correctIndex: 1,
    explanation: 'El Sol de Mayo simboliza la independencia.',
  },
  {
    id: 'qt_vs_8',
    mode: 'visual',
    pack: 'mundo',
    prompt: '¿Qué monumento icónico alcanza aproximadamente 330 metros en París?',
    visualKey: 'photo_eiffel',
    visualAccent: '#8b5cf6',
    visualCaption: 'POSTAL',
    options: ['Big Ben', 'Torre de Pisa', 'Torre Eiffel', 'Obelisco'],
    correctIndex: 2,
    explanation: 'Se inauguró para la Exposición Universal de 1889.',
  },
  {
    id: 'qt_vs_9',
    mode: 'visual',
    pack: 'ciencia',
    prompt: '¿Qué planeta del Sistema Solar destaca por sus enormes anillos brillantes?',
    visualKey: 'photo_saturn',
    visualAccent: '#ec4899',
    visualCaption: 'CIENCIA VISUAL',
    options: ['Júpiter', 'Saturno', 'Venus', 'Neptuno'],
    correctIndex: 1,
    explanation: 'Sus anillos están formados principalmente por partículas de hielo y roca.',
  },
  {
    id: 'qt_vs_10',
    mode: 'visual',
    pack: 'musica',
    prompt: '¿Qué formato físico clásico inspira directamente las fichas de Hitster?',
    visualKey: 'photo_vinyl',
    visualAccent: '#ec4899',
    visualCaption: 'ESTÉTICA HITSTER',
    options: ['Casete VHS', 'Disco de vinilo', 'Disquete', 'USB'],
    correctIndex: 1,
    explanation: 'El vinilo LP gira habitualmente a 33 1/3 RPM.',
  },
  {
    id: 'qt_vs_11',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿Qué plataforma de video global tiene como icono un botón blanco de "play" sobre rojo?',
    visualKey: 'logo_play',
    visualAccent: '#ef4444',
    visualCaption: 'LOGO MINIMAL',
    options: ['Twitch', 'YouTube', 'Vimeo', 'TikTok'],
    correctIndex: 1,
    explanation: 'El primer video se subió a YouTube en abril de 2005.',
  },
  {
    id: 'qt_vs_12',
    mode: 'visual',
    pack: 'logos',
    prompt: '¿Qué red social cambió su emblemático pájaro azul por la letra "X"?',
    visualKey: 'logo_twitter_x',
    visualAccent: '#94a3b8',
    visualCaption: 'REBRANDING',
    options: ['Meta', 'X (antes Twitter)', 'Reddit', 'Snapchat'],
    correctIndex: 1,
    explanation: 'El cambio de nombre ocurrió en julio de 2023.',
  },
];

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = Math.abs(seed) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Reutiliza dinámicamente el pack existente de "La Gran Mentira" (`BIG_LIE_QUESTIONS`)
 * convirtiéndolo en preguntas de trivia de opción múltiple (con 3 distractores de la misma categoría).
 */
export function buildQuestionsFromBigLiePack(): TriviaQuestion[] {
  const byCategory: Record<string, string[]> = {};
  for (const q of BIG_LIE_QUESTIONS) {
    if (!byCategory[q.category]) byCategory[q.category] = [];
    if (!byCategory[q.category].includes(q.answer)) {
      byCategory[q.category].push(q.answer);
    }
  }

  return BIG_LIE_QUESTIONS.map((q, idx) => {
    const cat = q.category as Exclude<BigLieCategory, 'mix'>;
    const pool = (byCategory[cat] || []).filter(
      (ans) => ans.toLowerCase() !== q.answer.toLowerCase()
    );
    const distractors = deterministicShuffle(pool, idx * 31 + 7).slice(0, 3);
    while (distractors.length < 3) {
      distractors.push(`Opción ${distractors.length + 1}`);
    }
    const rawOptions = [q.answer, ...distractors];
    const shuffled = deterministicShuffle(rawOptions, idx * 17 + 3);
    const correctIndex = shuffled.indexOf(q.answer);

    return {
      id: `bl_tr_${q.id}`,
      mode: 'classic' as const,
      pack: cat,
      prompt: q.prompt.replace('____', '______'),
      options: shuffled,
      correctIndex: Math.max(0, correctIndex),
      explanation: `Respuesta real: ${q.answer}.`,
    };
  });
}

let cachedAllPool: TriviaQuestion[] | null = null;

export function getAllTriviaQuestions(): TriviaQuestion[] {
  if (!cachedAllPool) {
    cachedAllPool = [
      ...CURATED_CLASSIC_QUESTIONS,
      ...YEAR_HITSTER_QUESTIONS,
      ...VISUAL_LOGO_QUESTIONS,
      ...buildQuestionsFromBigLiePack(),
    ];
  }
  return cachedAllPool;
}

/**
 * Filtra el banco de preguntas según el modo (`mix`, `classic`, `year`, `visual`) y pack temático.
 * Si la combinación exacta no tiene preguntas suficientes, relaja el pack automáticamente para no bloquear el juego.
 */
export function buildTriviaQuestionPool(
  mode: TriviaConfigMode = 'mix',
  pack: TriviaPack = 'all'
): TriviaQuestion[] {
  const all = getAllTriviaQuestions();
  let filtered = all.filter((q) => {
    const modeOk = mode === 'mix' || q.mode === mode;
    const packOk = pack === 'all' || q.pack === pack;
    return modeOk && packOk;
  });

  if (filtered.length < 4 && pack !== 'all') {
    filtered = all.filter((q) => mode === 'mix' || q.mode === mode);
  }
  if (filtered.length === 0) {
    return all;
  }
  return filtered;
}
