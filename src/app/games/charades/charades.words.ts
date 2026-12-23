export type CharadesDeckId =
  | 'mix_familiar'
  | 'animales'
  | 'peliculas'
  | 'comida'
  | 'deportes'
  | 'profesiones';

export interface CharadesDeckMeta {
  id: CharadesDeckId;
  label: string;
  emoji: string;
  description: string;
  accentColor: string;
}

export interface CharadesWordItem {
  id: string;
  text: string;
  deck: Exclude<CharadesDeckId, 'mix_familiar'>;
}

export const CHARADES_DECKS: Record<CharadesDeckId, CharadesDeckMeta> = {
  mix_familiar: {
    id: 'mix_familiar',
    label: 'Mix Familiar',
    emoji: '🎉',
    description: 'Todas las categorías mezcladas para máxima risa',
    accentColor: '#10b981',
  },
  animales: {
    id: 'animales',
    label: 'Animales',
    emoji: '🦁',
    description: 'Sonidos, imitación y fauna del mundo',
    accentColor: '#f59e0b',
  },
  peliculas: {
    id: 'peliculas',
    label: 'Películas',
    emoji: '🎬',
    description: 'Clásicos del cine, animación y sagas famosas',
    accentColor: '#8b5cf6',
  },
  comida: {
    id: 'comida',
    label: 'Comida',
    emoji: '🍕',
    description: 'Platos típicos, frutas, postres y antojos',
    accentColor: '#ef4444',
  },
  deportes: {
    id: 'deportes',
    label: 'Deportes',
    emoji: '⚽',
    description: 'Actividades, atletas y juegos con balón',
    accentColor: '#06b6d4',
  },
  profesiones: {
    id: 'profesiones',
    label: 'Profesiones',
    emoji: '👩‍🚒',
    description: 'Oficios, trabajos y personajes cotidianos',
    accentColor: '#ec4899',
  },
};

export const CHARADES_WORDS: CharadesWordItem[] = [
  // ANIMALES
  { id: 'ch_an_1', text: 'León', deck: 'animales' },
  { id: 'ch_an_2', text: 'Pingüino', deck: 'animales' },
  { id: 'ch_an_3', text: 'Elefante', deck: 'animales' },
  { id: 'ch_an_4', text: 'Canguro', deck: 'animales' },
  { id: 'ch_an_5', text: 'Delfín', deck: 'animales' },
  { id: 'ch_an_6', text: 'Jirafa', deck: 'animales' },
  { id: 'ch_an_7', text: 'Mono', deck: 'animales' },
  { id: 'ch_an_8', text: 'Cocodrilo', deck: 'animales' },
  { id: 'ch_an_9', text: 'Tiburón', deck: 'animales' },
  { id: 'ch_an_10', text: 'Gallina', deck: 'animales' },
  { id: 'ch_an_11', text: 'Serpiente', deck: 'animales' },
  { id: 'ch_an_12', text: 'Rana', deck: 'animales' },
  { id: 'ch_an_13', text: 'Pulpo', deck: 'animales' },
  { id: 'ch_an_14', text: 'Flamenco', deck: 'animales' },
  { id: 'ch_an_15', text: 'Oso polar', deck: 'animales' },
  { id: 'ch_an_16', text: 'Caballo', deck: 'animales' },
  { id: 'ch_an_17', text: 'Mariposa', deck: 'animales' },
  { id: 'ch_an_18', text: 'Loro', deck: 'animales' },
  { id: 'ch_an_19', text: 'Tortuga', deck: 'animales' },
  { id: 'ch_an_20', text: 'Gorila', deck: 'animales' },
  { id: 'ch_an_21', text: 'Perro salchicha', deck: 'animales' },
  { id: 'ch_an_22', text: 'Gato dormilón', deck: 'animales' },

  // PELÍCULAS
  { id: 'ch_pe_1', text: 'El Rey León', deck: 'peliculas' },
  { id: 'ch_pe_2', text: 'Titanic', deck: 'peliculas' },
  { id: 'ch_pe_3', text: 'Harry Potter', deck: 'peliculas' },
  { id: 'ch_pe_4', text: 'Toy Story', deck: 'peliculas' },
  { id: 'ch_pe_5', text: 'Shrek', deck: 'peliculas' },
  { id: 'ch_pe_6', text: 'Jurassic Park', deck: 'peliculas' },
  { id: 'ch_pe_7', text: 'Star Wars', deck: 'peliculas' },
  { id: 'ch_pe_8', text: 'Frozen', deck: 'peliculas' },
  { id: 'ch_pe_9', text: 'Spider-Man', deck: 'peliculas' },
  { id: 'ch_pe_10', text: 'Buscando a Nemo', deck: 'peliculas' },
  { id: 'ch_pe_11', text: 'Coco', deck: 'peliculas' },
  { id: 'ch_pe_12', text: 'Los Increíbles', deck: 'peliculas' },
  { id: 'ch_pe_13', text: 'Batman', deck: 'peliculas' },
  { id: 'ch_pe_14', text: 'Avatar', deck: 'peliculas' },
  { id: 'ch_pe_15', text: 'Ratatouille', deck: 'peliculas' },
  { id: 'ch_pe_16', text: 'Piratas del Caribe', deck: 'peliculas' },
  { id: 'ch_pe_17', text: 'Indiana Jones', deck: 'peliculas' },
  { id: 'ch_pe_18', text: 'Mi Villano Favorito', deck: 'peliculas' },
  { id: 'ch_pe_19', text: 'Barbie', deck: 'peliculas' },
  { id: 'ch_pe_20', text: 'E.T.', deck: 'peliculas' },
  { id: 'ch_pe_21', text: 'Monsters Inc.', deck: 'peliculas' },
  { id: 'ch_pe_22', text: 'Matrix', deck: 'peliculas' },

  // COMIDA
  { id: 'ch_co_1', text: 'Pizza', deck: 'comida' },
  { id: 'ch_co_2', text: 'Hamburguesa', deck: 'comida' },
  { id: 'ch_co_3', text: 'Espagueti', deck: 'comida' },
  { id: 'ch_co_4', text: 'Taco', deck: 'comida' },
  { id: 'ch_co_5', text: 'Sushi', deck: 'comida' },
  { id: 'ch_co_6', text: 'Helado', deck: 'comida' },
  { id: 'ch_co_7', text: 'Sandía', deck: 'comida' },
  { id: 'ch_co_8', text: 'Palomitas', deck: 'comida' },
  { id: 'ch_co_9', text: 'Churros', deck: 'comida' },
  { id: 'ch_co_10', text: 'Empanada', deck: 'comida' },
  { id: 'ch_co_11', text: 'Paella', deck: 'comida' },
  { id: 'ch_co_12', text: 'Guacamole', deck: 'comida' },
  { id: 'ch_co_13', text: 'Dona', deck: 'comida' },
  { id: 'ch_co_14', text: 'Hot dog', deck: 'comida' },
  { id: 'ch_co_15', text: 'Panqueques', deck: 'comida' },
  { id: 'ch_co_16', text: 'Plátano', deck: 'comida' },
  { id: 'ch_co_17', text: 'Limón', deck: 'comida' },
  { id: 'ch_co_18', text: 'Algodón de azúcar', deck: 'comida' },
  { id: 'ch_co_19', text: 'Chocolate', deck: 'comida' },
  { id: 'ch_co_20', text: 'Sopa caliente', deck: 'comida' },
  { id: 'ch_co_21', text: 'Huevo frito', deck: 'comida' },
  { id: 'ch_co_22', text: 'Papas fritas', deck: 'comida' },

  // DEPORTES
  { id: 'ch_de_1', text: 'Fútbol', deck: 'deportes' },
  { id: 'ch_de_2', text: 'Baloncesto', deck: 'deportes' },
  { id: 'ch_de_3', text: 'Tenis', deck: 'deportes' },
  { id: 'ch_de_4', text: 'Natación', deck: 'deportes' },
  { id: 'ch_de_5', text: 'Boxeo', deck: 'deportes' },
  { id: 'ch_de_6', text: 'Golf', deck: 'deportes' },
  { id: 'ch_de_7', text: 'Béisbol', deck: 'deportes' },
  { id: 'ch_de_8', text: 'Voleibol', deck: 'deportes' },
  { id: 'ch_de_9', text: 'Surf', deck: 'deportes' },
  { id: 'ch_de_10', text: 'Esquí', deck: 'deportes' },
  { id: 'ch_de_11', text: 'Karate', deck: 'deportes' },
  { id: 'ch_de_12', text: 'Bolos', deck: 'deportes' },
  { id: 'ch_de_13', text: 'Patinaje', deck: 'deportes' },
  { id: 'ch_de_14', text: 'Ciclismo', deck: 'deportes' },
  { id: 'ch_de_15', text: 'Gimnasia', deck: 'deportes' },
  { id: 'ch_de_16', text: 'Esgrima', deck: 'deportes' },
  { id: 'ch_de_17', text: 'Tiro con arco', deck: 'deportes' },
  { id: 'ch_de_18', text: 'Pesas', deck: 'deportes' },
  { id: 'ch_de_19', text: 'Ping pong', deck: 'deportes' },
  { id: 'ch_de_20', text: 'Yoga', deck: 'deportes' },
  { id: 'ch_de_21', text: 'Fórmula 1', deck: 'deportes' },
  { id: 'ch_de_22', text: 'Escalada', deck: 'deportes' },

  // PROFESIONES
  { id: 'ch_pr_1', text: 'Bombero', deck: 'profesiones' },
  { id: 'ch_pr_2', text: 'Médico', deck: 'profesiones' },
  { id: 'ch_pr_3', text: 'Chef', deck: 'profesiones' },
  { id: 'ch_pr_4', text: 'Policía', deck: 'profesiones' },
  { id: 'ch_pr_5', text: 'Astronauta', deck: 'profesiones' },
  { id: 'ch_pr_6', text: 'Dentista', deck: 'profesiones' },
  { id: 'ch_pr_7', text: 'Profesor', deck: 'profesiones' },
  { id: 'ch_pr_8', text: 'Fotógrafo', deck: 'profesiones' },
  { id: 'ch_pr_9', text: 'Peluquero', deck: 'profesiones' },
  { id: 'ch_pr_10', text: 'Mecánico', deck: 'profesiones' },
  { id: 'ch_pr_11', text: 'Piloto de avión', deck: 'profesiones' },
  { id: 'ch_pr_12', text: 'Veterinario', deck: 'profesiones' },
  { id: 'ch_pr_13', text: 'Mago', deck: 'profesiones' },
  { id: 'ch_pr_14', text: 'Cantante', deck: 'profesiones' },
  { id: 'ch_pr_15', text: 'Pintor', deck: 'profesiones' },
  { id: 'ch_pr_16', text: 'DJ', deck: 'profesiones' },
  { id: 'ch_pr_17', text: 'Cartero', deck: 'profesiones' },
  { id: 'ch_pr_18', text: 'Científico', deck: 'profesiones' },
  { id: 'ch_pr_19', text: 'Payaso', deck: 'profesiones' },
  { id: 'ch_pr_20', text: 'Director de orquesta', deck: 'profesiones' },
  { id: 'ch_pr_21', text: 'Salvavidas', deck: 'profesiones' },
  { id: 'ch_pr_22', text: 'Detective', deck: 'profesiones' },
];
