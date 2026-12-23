export type TabooCategory =
  | 'mix'
  | 'comida'
  | 'animales'
  | 'lugares'
  | 'objetos'
  | 'cine_tv';

export interface TabooCard {
  id: string;
  word: string;
  forbidden: string[];
  category: Exclude<TabooCategory, 'mix'>;
}

export const TABOO_CATEGORY_META: Record<TabooCategory, { label: string; emoji: string }> = {
  mix: { label: 'Mix Familiar', emoji: '🎲' },
  comida: { label: 'Comida y Cocina', emoji: '🍕' },
  animales: { label: 'Animales', emoji: '🦁' },
  lugares: { label: 'Lugares', emoji: '🏖️' },
  objetos: { label: 'Objetos', emoji: '🔑' },
  cine_tv: { label: 'Cine y Cultura', emoji: '🎬' },
};

export const TABOO_DECK: TabooCard[] = [
  // COMIDA
  { id: 'tb_co_1', word: 'Pizza', forbidden: ['Queso', 'Italia', 'Tomate', 'Horno', 'Masa'], category: 'comida' },
  { id: 'tb_co_2', word: 'Hamburguesa', forbidden: ['Pan', 'Carne', 'Papas', 'Kétchup', 'McDonald’s'], category: 'comida' },
  { id: 'tb_co_3', word: 'Sushi', forbidden: ['Arroz', 'Pescado', 'Japón', 'Alga', 'Palillos'], category: 'comida' },
  { id: 'tb_co_4', word: 'Helado', forbidden: ['Frío', 'Cono', 'Verano', 'Vainilla', 'Derretir'], category: 'comida' },
  { id: 'tb_co_5', word: 'Chocolate', forbidden: ['Cacao', 'Dulce', 'Tableta', 'Leche', 'Postre'], category: 'comida' },
  { id: 'tb_co_6', word: 'Palomitas', forbidden: ['Cine', 'Maíz', 'Sal', 'Película', 'Microondas'], category: 'comida' },
  { id: 'tb_co_7', word: 'Taco', forbidden: ['México', 'Tortilla', 'Picante', 'Salsa', 'Carne'], category: 'comida' },
  { id: 'tb_co_8', word: 'Café', forbidden: ['Taza', 'Mañana', 'Despertar', 'Cafeína', 'Caliente'], category: 'comida' },
  { id: 'tb_co_9', word: 'Sandía', forbidden: ['Rojo', 'Verde', 'Semillas', 'Fruta', 'Verano'], category: 'comida' },

  // ANIMALES
  { id: 'tb_an_1', word: 'Pingüino', forbidden: ['Frío', 'Hielo', 'Ave', 'Blanco', 'Negro'], category: 'animales' },
  { id: 'tb_an_2', word: 'Jirafa', forbidden: ['Cuello', 'Largo', 'Alto', 'Manchas', 'África'], category: 'animales' },
  { id: 'tb_an_3', word: 'Elefante', forbidden: ['Trompa', 'Grande', 'Orejas', 'Marfil', 'Gris'], category: 'animales' },
  { id: 'tb_an_4', word: 'Delfín', forbidden: ['Mar', 'Agua', 'Inteligente', 'Saltar', 'Ballena'], category: 'animales' },
  { id: 'tb_an_5', word: 'Pulpo', forbidden: ['Tentáculos', 'Ocho', 'Mar', 'Tinta', 'Calamar'], category: 'animales' },
  { id: 'tb_an_6', word: 'Abeja', forbidden: ['Miel', 'Picar', 'Amarillo', 'Volar', 'Colmena'], category: 'animales' },
  { id: 'tb_an_7', word: 'León', forbidden: ['Rey', 'Selva', 'Melena', 'Rugir', 'Felino'], category: 'animales' },
  { id: 'tb_an_8', word: 'Canguro', forbidden: ['Saltar', 'Australia', 'Bolsa', 'Cría', 'Marsupial'], category: 'animales' },

  // LUGARES
  { id: 'tb_lu_1', word: 'Playa', forbidden: ['Arena', 'Mar', 'Sol', 'Verano', 'Olas'], category: 'lugares' },
  { id: 'tb_lu_2', word: 'Aeropuerto', forbidden: ['Avión', 'Vuelo', 'Maleta', 'Viajar', 'Pasaporte'], category: 'lugares' },
  { id: 'tb_lu_3', word: 'Biblioteca', forbidden: ['Libros', 'Silencio', 'Leer', 'Estudiar', 'Prestar'], category: 'lugares' },
  { id: 'tb_lu_4', word: 'Hospital', forbidden: ['Médico', 'Enfermo', 'Ambulancia', 'Cama', 'Operación'], category: 'lugares' },
  { id: 'tb_lu_5', word: 'Cine', forbidden: ['Película', 'Pantalla', 'Palomitas', 'Butaca', 'Oscuro'], category: 'lugares' },
  { id: 'tb_lu_6', word: 'Gimnasio', forbidden: ['Pesas', 'Ejercicio', 'Músculos', 'Correr', 'Sudar'], category: 'lugares' },
  { id: 'tb_lu_7', word: 'Volcán', forbidden: ['Lava', 'Fuego', 'Montaña', 'Erupción', 'Ceniza'], category: 'lugares' },
  { id: 'tb_lu_8', word: 'Museo', forbidden: ['Arte', 'Cuadros', 'Historia', 'Estatua', 'Visitar'], category: 'lugares' },

  // OBJETOS
  { id: 'tb_ob_1', word: 'Paraguas', forbidden: ['Lluvia', 'Mojar', 'Abrir', 'Agua', 'Mango'], category: 'objetos' },
  { id: 'tb_ob_2', word: 'Espejo', forbidden: ['Reflejo', 'Ver', 'Cristal', 'Cara', 'Baño'], category: 'objetos' },
  { id: 'tb_ob_3', word: 'Tijeras', forbidden: ['Cortar', 'Papel', 'Hojas', 'Dedos', 'Afilado'], category: 'objetos' },
  { id: 'tb_ob_4', word: 'Almohada', forbidden: ['Dormir', 'Cama', 'Cabeza', 'Suave', 'Funda'], category: 'objetos' },
  { id: 'tb_ob_5', word: 'Reloj', forbidden: ['Hora', 'Tiempo', 'Muñeca', 'Minuto', 'Alarma'], category: 'objetos' },
  { id: 'tb_ob_6', word: 'Guitarra', forbidden: ['Cuerdas', 'Música', 'Tocar', 'Instrumento', 'Madera'], category: 'objetos' },
  { id: 'tb_ob_7', word: 'Linterna', forbidden: ['Luz', 'Oscuro', 'Pilas', 'Noche', 'Iluminar'], category: 'objetos' },
  { id: 'tb_ob_8', word: 'Bicicleta', forbidden: ['Ruedas', 'Pedales', 'Casco', 'Cadena', 'Andar'], category: 'objetos' },

  // CINE Y CULTURA
  { id: 'tb_ci_1', word: 'Titanic', forbidden: ['Barco', 'Iceberg', 'Hundir', 'Jack', 'Rose'], category: 'cine_tv' },
  { id: 'tb_ci_2', word: 'Harry Potter', forbidden: ['Magia', 'Varita', 'Hogwarts', 'Gafas', 'Cicatriz'], category: 'cine_tv' },
  { id: 'tb_ci_3', word: 'Spider-Man', forbidden: ['Araña', 'Telaraña', 'Peter', 'Nueva York', 'Héroe'], category: 'cine_tv' },
  { id: 'tb_ci_4', word: 'Fútbol', forbidden: ['Balón', 'Gol', 'Portería', 'Árbitro', 'Once'], category: 'cine_tv' },
  { id: 'tb_ci_5', word: 'Cumpleaños', forbidden: ['Pastel', 'Velas', 'Regalo', 'Edad', 'Fiesta'], category: 'cine_tv' },
  { id: 'tb_ci_6', word: 'Astronauta', forbidden: ['Espacio', 'Luna', 'Cohete', 'Traje', 'NASA'], category: 'cine_tv' },
  { id: 'tb_ci_7', word: 'Pirata', forbidden: ['Barco', 'Tesoro', 'Parche', 'Loro', 'Espada'], category: 'cine_tv' },
  { id: 'tb_ci_8', word: 'Karaoke', forbidden: ['Cantar', 'Micrófono', 'Letra', 'Música', 'Canción'], category: 'cine_tv' },
];

export function getTabooDeck(category: TabooCategory = 'mix'): TabooCard[] {
  if (category === 'mix') return [...TABOO_DECK];
  const filtered = TABOO_DECK.filter((c) => c.category === category);
  return filtered.length >= 6 ? filtered : [...TABOO_DECK];
}

export function pickNextTabooCard(deck: TabooCard[], usedIds: string[] = []): TabooCard {
  const unused = deck.filter((c) => !usedIds.includes(c.id));
  const target = unused.length > 0 ? unused : deck;
  return target[Math.floor(Math.random() * target.length)];
}

export function encodeForbiddenList(words: string[]): string {
  return (words || []).join('|');
}

export function decodeForbiddenList(encoded: string | null | undefined): string[] {
  if (!encoded) return [];
  return encoded
    .split('|')
    .map((w) => w.trim())
    .filter(Boolean);
}
