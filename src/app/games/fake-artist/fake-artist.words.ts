export type FakeArtistPackId =
  | 'mix_familiar'
  | 'animales'
  | 'comida'
  | 'casa_objetos'
  | 'naturaleza_viajes'
  | 'fantasia_fiesta'
  | 'deportes_transporte';

export interface FakeArtistWordItem {
  id: string;
  word: string;
  category: Exclude<FakeArtistPackId, 'mix_familiar'>;
}

export const FAKE_ARTIST_PACKS: Record<
  FakeArtistPackId,
  { label: string; emoji: string; description: string }
> = {
  mix_familiar: {
    label: 'Mix Familiar',
    emoji: '🎨',
    description: 'Mezcla divertida de todos los packs apta para toda la familia',
  },
  animales: {
    label: 'Animales',
    emoji: '🐼',
    description: 'Mascotas, fauna salvaje y criaturas marinas',
  },
  comida: {
    label: 'Comida Rica',
    emoji: '🍕',
    description: 'Platos, frutas, postres y bebidas fáciles de dibujar',
  },
  casa_objetos: {
    label: 'Casa y Objetos',
    emoji: '🏠',
    description: 'Cosas cotidianas del hogar, colegio y mochila',
  },
  naturaleza_viajes: {
    label: 'Naturaleza y Viajes',
    emoji: '🌋',
    description: 'Paisajes, clima, vacaciones y lugares del mundo',
  },
  fantasia_fiesta: {
    label: 'Fantasía y Fiesta',
    emoji: '🦄',
    description: 'Cuentos, cumpleaños, superhéroes y diversión',
  },
  deportes_transporte: {
    label: 'Deportes y Vehículos',
    emoji: '🚀',
    description: 'Medios de transporte y actividades deportivas',
  },
};

export const FAKE_ARTIST_WORDS: FakeArtistWordItem[] = [
  // ANIMALES
  { id: 'fa_an_1', word: 'Gato', category: 'animales' },
  { id: 'fa_an_2', word: 'Perro', category: 'animales' },
  { id: 'fa_an_3', word: 'Elefante', category: 'animales' },
  { id: 'fa_an_4', word: 'Jirafa', category: 'animales' },
  { id: 'fa_an_5', word: 'Pulpo', category: 'animales' },
  { id: 'fa_an_6', word: 'Pingüino', category: 'animales' },
  { id: 'fa_an_7', word: 'Caracol', category: 'animales' },
  { id: 'fa_an_8', word: 'Mariposa', category: 'animales' },
  { id: 'fa_an_9', word: 'Tortuga', category: 'animales' },
  { id: 'fa_an_10', word: 'Tiburón', category: 'animales' },
  { id: 'fa_an_11', word: 'Abeja', category: 'animales' },
  { id: 'fa_an_12', word: 'Delfín', category: 'animales' },
  { id: 'fa_an_13', word: 'Conejo', category: 'animales' },
  { id: 'fa_an_14', word: 'Búho', category: 'animales' },
  { id: 'fa_an_15', word: 'Cangrejo', category: 'animales' },
  { id: 'fa_an_16', word: 'León', category: 'animales' },
  { id: 'fa_an_17', word: 'Canguro', category: 'animales' },
  { id: 'fa_an_18', word: 'Pez globo', category: 'animales' },

  // COMIDA
  { id: 'fa_co_1', word: 'Pizza', category: 'comida' },
  { id: 'fa_co_2', word: 'Hamburguesa', category: 'comida' },
  { id: 'fa_co_3', word: 'Helado', category: 'comida' },
  { id: 'fa_co_4', word: 'Sandía', category: 'comida' },
  { id: 'fa_co_5', word: 'Dona', category: 'comida' },
  { id: 'fa_co_6', word: 'Taco', category: 'comida' },
  { id: 'fa_co_7', word: 'Plátano', category: 'comida' },
  { id: 'fa_co_8', word: 'Huevo frito', category: 'comida' },
  { id: 'fa_co_9', word: 'Pastel de cumpleaños', category: 'comida' },
  { id: 'fa_co_10', word: 'Palomitas', category: 'comida' },
  { id: 'fa_co_11', word: 'Cupcake', category: 'comida' },
  { id: 'fa_co_12', word: 'Piña', category: 'comida' },
  { id: 'fa_co_13', word: 'Zanahoria', category: 'comida' },
  { id: 'fa_co_14', word: 'Sushi', category: 'comida' },
  { id: 'fa_co_15', word: 'Queso', category: 'comida' },
  { id: 'fa_co_16', word: 'Café caliente', category: 'comida' },
  { id: 'fa_co_17', word: 'Manzana', category: 'comida' },
  { id: 'fa_co_18', word: 'Espagueti', category: 'comida' },

  // CASA Y OBJETOS
  { id: 'fa_ca_1', word: 'Paraguas', category: 'casa_objetos' },
  { id: 'fa_ca_2', word: 'Gafas de sol', category: 'casa_objetos' },
  { id: 'fa_ca_3', word: 'Reloj', category: 'casa_objetos' },
  { id: 'fa_ca_4', word: 'Tijeras', category: 'casa_objetos' },
  { id: 'fa_ca_5', word: 'Lámpara', category: 'casa_objetos' },
  { id: 'fa_ca_6', word: 'Llave', category: 'casa_objetos' },
  { id: 'fa_ca_7', word: 'Cepillo de dientes', category: 'casa_objetos' },
  { id: 'fa_ca_8', word: 'Guitarra', category: 'casa_objetos' },
  { id: 'fa_ca_9', word: 'Mochila', category: 'casa_objetos' },
  { id: 'fa_ca_10', word: 'Taza', category: 'casa_objetos' },
  { id: 'fa_ca_11', word: 'Cama', category: 'casa_objetos' },
  { id: 'fa_ca_12', word: 'Cámara de fotos', category: 'casa_objetos' },
  { id: 'fa_ca_13', word: 'Silla', category: 'casa_objetos' },
  { id: 'fa_ca_14', word: 'Candado', category: 'casa_objetos' },
  { id: 'fa_ca_15', word: 'Bombilla', category: 'casa_objetos' },
  { id: 'fa_ca_16', word: 'Sombrero', category: 'casa_objetos' },
  { id: 'fa_ca_17', word: 'Libro abierto', category: 'casa_objetos' },
  { id: 'fa_ca_18', word: 'Teléfono', category: 'casa_objetos' },

  // NATURALEZA Y VIAJES
  { id: 'fa_na_1', word: 'Volcán', category: 'naturaleza_viajes' },
  { id: 'fa_na_2', word: 'Arcoíris', category: 'naturaleza_viajes' },
  { id: 'fa_na_3', word: 'Isla desierta', category: 'naturaleza_viajes' },
  { id: 'fa_na_4', word: 'Muñeco de nieve', category: 'naturaleza_viajes' },
  { id: 'fa_na_5', word: 'Palmera', category: 'naturaleza_viajes' },
  { id: 'fa_na_6', word: 'Cactus', category: 'naturaleza_viajes' },
  { id: 'fa_na_7', word: 'Faro', category: 'naturaleza_viajes' },
  { id: 'fa_na_8', word: 'Tienda de campaña', category: 'naturaleza_viajes' },
  { id: 'fa_na_9', word: 'Montaña con nieve', category: 'naturaleza_viajes' },
  { id: 'fa_na_10', word: 'Sol y nubes', category: 'naturaleza_viajes' },
  { id: 'fa_na_11', word: 'Fogata', category: 'naturaleza_viajes' },
  { id: 'fa_na_12', word: 'Playa', category: 'naturaleza_viajes' },
  { id: 'fa_na_13', word: 'Flor', category: 'naturaleza_viajes' },
  { id: 'fa_na_14', word: 'Árbol de Navidad', category: 'naturaleza_viajes' },
  { id: 'fa_na_15', word: 'Pirámide', category: 'naturaleza_viajes' },
  { id: 'fa_na_16', word: 'Tormenta eléctrica', category: 'naturaleza_viajes' },

  // FANTASÍA Y FIESTA
  { id: 'fa_ff_1', word: 'Unicornio', category: 'fantasia_fiesta' },
  { id: 'fa_ff_2', word: 'Fantasma', category: 'fantasia_fiesta' },
  { id: 'fa_ff_3', word: 'Corona', category: 'fantasia_fiesta' },
  { id: 'fa_ff_4', word: 'Castillo', category: 'fantasia_fiesta' },
  { id: 'fa_ff_5', word: 'Robot', category: 'fantasia_fiesta' },
  { id: 'fa_ff_6', word: 'Extraterrestre', category: 'fantasia_fiesta' },
  { id: 'fa_ff_7', word: 'Piñata', category: 'fantasia_fiesta' },
  { id: 'fa_ff_8', word: 'Globo', category: 'fantasia_fiesta' },
  { id: 'fa_ff_9', word: 'Dragón', category: 'fantasia_fiesta' },
  { id: 'fa_ff_10', word: 'Pirata', category: 'fantasia_fiesta' },
  { id: 'fa_ff_11', word: 'Mago', category: 'fantasia_fiesta' },
  { id: 'fa_ff_12', word: 'Regalo con moño', category: 'fantasia_fiesta' },
  { id: 'fa_ff_13', word: 'Varita mágica', category: 'fantasia_fiesta' },
  { id: 'fa_ff_14', word: 'Sirena', category: 'fantasia_fiesta' },
  { id: 'fa_ff_15', word: 'Fuegos artificiales', category: 'fantasia_fiesta' },
  { id: 'fa_ff_16', word: 'Cofre del tesoro', category: 'fantasia_fiesta' },

  // DEPORTES Y TRANSPORTE
  { id: 'fa_dt_1', word: 'Bicicleta', category: 'deportes_transporte' },
  { id: 'fa_dt_2', word: 'Avión', category: 'deportes_transporte' },
  { id: 'fa_dt_3', word: 'Cohete', category: 'deportes_transporte' },
  { id: 'fa_dt_4', word: 'Barco de vela', category: 'deportes_transporte' },
  { id: 'fa_dt_5', word: 'Submarino', category: 'deportes_transporte' },
  { id: 'fa_dt_6', word: 'Tren', category: 'deportes_transporte' },
  { id: 'fa_dt_7', word: 'Globo aerostático', category: 'deportes_transporte' },
  { id: 'fa_dt_8', word: 'Balón de fútbol', category: 'deportes_transporte' },
  { id: 'fa_dt_9', word: 'Raqueta de tenis', category: 'deportes_transporte' },
  { id: 'fa_dt_10', word: 'Helicóptero', category: 'deportes_transporte' },
  { id: 'fa_dt_11', word: 'Patineta', category: 'deportes_transporte' },
  { id: 'fa_dt_12', word: 'Ambulancia', category: 'deportes_transporte' },
  { id: 'fa_dt_13', word: 'Canasta de basket', category: 'deportes_transporte' },
  { id: 'fa_dt_14', word: 'Coche de carreras', category: 'deportes_transporte' },
  { id: 'fa_dt_15', word: 'Cometa', category: 'deportes_transporte' },
  { id: 'fa_dt_16', word: 'Trofeo', category: 'deportes_transporte' },
];
