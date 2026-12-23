export type TwentyQCategory =
  | 'mix'
  | 'objetos'
  | 'animales'
  | 'lugares'
  | 'comida'
  | 'personajes';

export interface TwentyQWord {
  id: string;
  word: string;
  category: Exclude<TwentyQCategory, 'mix'>;
}

export const TWENTY_Q_CATEGORY_META: Record<
  TwentyQCategory,
  { label: string; emoji: string }
> = {
  mix: { label: 'Mix General', emoji: '🎲' },
  objetos: { label: 'Objetos', emoji: '🔑' },
  animales: { label: 'Animales', emoji: '🦊' },
  lugares: { label: 'Lugares', emoji: '🗼' },
  comida: { label: 'Comida', emoji: '🍔' },
  personajes: { label: 'Personajes', emoji: '🧙' },
};

export const TWENTY_Q_WORDS: TwentyQWord[] = [
  // OBJETOS
  { id: 'tq_ob_1', word: 'Paraguas', category: 'objetos' },
  { id: 'tq_ob_2', word: 'Microondas', category: 'objetos' },
  { id: 'tq_ob_3', word: 'Espejo', category: 'objetos' },
  { id: 'tq_ob_4', word: 'Tijeras', category: 'objetos' },
  { id: 'tq_ob_5', word: 'Guitarra', category: 'objetos' },
  { id: 'tq_ob_6', word: 'Cepillo de dientes', category: 'objetos' },
  { id: 'tq_ob_7', word: 'Reloj de arena', category: 'objetos' },
  { id: 'tq_ob_8', word: 'Linterna', category: 'objetos' },
  { id: 'tq_ob_9', word: 'Brújula', category: 'objetos' },
  { id: 'tq_ob_10', word: 'Sartén', category: 'objetos' },
  { id: 'tq_ob_11', word: 'Bicicleta', category: 'objetos' },
  { id: 'tq_ob_12', word: 'Almohada', category: 'objetos' },
  { id: 'tq_ob_13', word: 'Candado', category: 'objetos' },
  { id: 'tq_ob_14', word: 'Cámara fotográfica', category: 'objetos' },
  { id: 'tq_ob_15', word: 'Gafas de sol', category: 'objetos' },
  { id: 'tq_ob_16', word: 'Aspiradora', category: 'objetos' },

  // ANIMALES
  { id: 'tq_an_1', word: 'Pulpo', category: 'animales' },
  { id: 'tq_an_2', word: 'Pingüino', category: 'animales' },
  { id: 'tq_an_3', word: 'Camaleón', category: 'animales' },
  { id: 'tq_an_4', word: 'Canguro', category: 'animales' },
  { id: 'tq_an_5', word: 'Jirafa', category: 'animales' },
  { id: 'tq_an_6', word: 'Delfín', category: 'animales' },
  { id: 'tq_an_7', word: 'Murciélago', category: 'animales' },
  { id: 'tq_an_8', word: 'Cocodrilo', category: 'animales' },
  { id: 'tq_an_9', word: 'Búho', category: 'animales' },
  { id: 'tq_an_10', word: 'Koala', category: 'animales' },
  { id: 'tq_an_11', word: 'Erizo', category: 'animales' },
  { id: 'tq_an_12', word: 'Caballito de mar', category: 'animales' },
  { id: 'tq_an_13', word: 'Oso polar', category: 'animales' },
  { id: 'tq_an_14', word: 'Flamenco', category: 'animales' },
  { id: 'tq_an_15', word: 'Abeja', category: 'animales' },
  { id: 'tq_an_16', word: 'Elefante', category: 'animales' },

  // LUGARES
  { id: 'tq_lu_1', word: 'Aeropuerto', category: 'lugares' },
  { id: 'tq_lu_2', word: 'Biblioteca', category: 'lugares' },
  { id: 'tq_lu_3', word: 'Torre Eiffel', category: 'lugares' },
  { id: 'tq_lu_4', word: 'Submarino', category: 'lugares' },
  { id: 'tq_lu_5', word: 'Volcán', category: 'lugares' },
  { id: 'tq_lu_6', word: 'Cine', category: 'lugares' },
  { id: 'tq_lu_7', word: 'Hospital', category: 'lugares' },
  { id: 'tq_lu_8', word: 'Faro', category: 'lugares' },
  { id: 'tq_lu_9', word: 'Playa', category: 'lugares' },
  { id: 'tq_lu_10', word: 'Estadio de fútbol', category: 'lugares' },
  { id: 'tq_lu_11', word: 'Museo', category: 'lugares' },
  { id: 'tq_lu_12', word: 'Desierto', category: 'lugares' },
  { id: 'tq_lu_13', word: 'Pirámides de Egipto', category: 'lugares' },
  { id: 'tq_lu_14', word: 'Circo', category: 'lugares' },
  { id: 'tq_lu_15', word: 'Estación Espacial', category: 'lugares' },

  // COMIDA
  { id: 'tq_co_1', word: 'Pizza', category: 'comida' },
  { id: 'tq_co_2', word: 'Sushi', category: 'comida' },
  { id: 'tq_co_3', word: 'Sandía', category: 'comida' },
  { id: 'tq_co_4', word: 'Palomitas', category: 'comida' },
  { id: 'tq_co_5', word: 'Helado', category: 'comida' },
  { id: 'tq_co_6', word: 'Chocolate', category: 'comida' },
  { id: 'tq_co_7', word: 'Aguacate', category: 'comida' },
  { id: 'tq_co_8', word: 'Taco', category: 'comida' },
  { id: 'tq_co_9', word: 'Piña', category: 'comida' },
  { id: 'tq_co_10', word: 'Miel', category: 'comida' },
  { id: 'tq_co_11', word: 'Espagueti', category: 'comida' },
  { id: 'tq_co_12', word: 'Huevo frito', category: 'comida' },
  { id: 'tq_co_13', word: 'Café', category: 'comida' },
  { id: 'tq_co_14', word: 'Queso', category: 'comida' },
  { id: 'tq_co_15', word: 'Churro', category: 'comida' },

  // PERSONAJES
  { id: 'tq_pe_1', word: 'Spider-Man', category: 'personajes' },
  { id: 'tq_pe_2', word: 'Harry Potter', category: 'personajes' },
  { id: 'tq_pe_3', word: 'Sherlock Holmes', category: 'personajes' },
  { id: 'tq_pe_4', word: 'Darth Vader', category: 'personajes' },
  { id: 'tq_pe_5', word: 'Santa Claus', category: 'personajes' },
  { id: 'tq_pe_6', word: 'Batman', category: 'personajes' },
  { id: 'tq_pe_7', word: 'Shrek', category: 'personajes' },
  { id: 'tq_pe_8', word: 'Drácula', category: 'personajes' },
  { id: 'tq_pe_9', word: 'Mario Bros', category: 'personajes' },
  { id: 'tq_pe_10', word: 'Pikachu', category: 'personajes' },
  { id: 'tq_pe_11', word: 'Bob Esponja', category: 'personajes' },
  { id: 'tq_pe_12', word: 'Cenicienta', category: 'personajes' },
  { id: 'tq_pe_13', word: 'Einstein', category: 'personajes' },
  { id: 'tq_pe_14', word: 'Cleopatra', category: 'personajes' },
  { id: 'tq_pe_15', word: 'Astronauta', category: 'personajes' },
];
