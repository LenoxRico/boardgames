export type WavelengthCategory =
  | 'all'
  | 'clasico'
  | 'pop'
  | 'debate'
  | 'comida'
  | 'fantasia';

export interface WavelengthSpectrumCard {
  id: string;
  left: string;
  right: string;
  category: Exclude<WavelengthCategory, 'all'>;
}

export const WAVELENGTH_CATEGORY_LABELS: Record<
  WavelengthCategory,
  { label: string; emoji: string }
> = {
  all: { label: 'Todas mezcladas', emoji: '🎲' },
  clasico: { label: 'Clásico / Cotidiano', emoji: '⚖️' },
  pop: { label: 'Cine, Música y Pop', emoji: '🎬' },
  debate: { label: 'Opiniones y Debate', emoji: '💬' },
  comida: { label: 'Comida y Bebidas', emoji: '🍕' },
  fantasia: { label: 'Ciencia y Fantasía', emoji: '🚀' },
};

export const WAVELENGTH_CARDS: WavelengthSpectrumCard[] = [
  // CLÁSICO / COTIDIANO
  { id: 'cl_1', left: 'Frío', right: 'Caliente', category: 'clasico' },
  { id: 'cl_2', left: 'Barato', right: 'Caro', category: 'clasico' },
  { id: 'cl_3', left: 'Normal', right: 'Raro', category: 'clasico' },
  { id: 'cl_4', left: 'Inútil', right: 'Indispensable', category: 'clasico' },
  { id: 'cl_5', left: 'Lento', right: 'Rápido', category: 'clasico' },
  { id: 'cl_6', left: 'Pequeño', right: 'Gigante', category: 'clasico' },
  { id: 'cl_7', left: 'Aburrido', right: 'Emocionante', category: 'clasico' },
  { id: 'cl_8', left: 'Fácil de hacer', right: 'Difícil de hacer', category: 'clasico' },
  { id: 'cl_9', left: 'Huele mal', right: 'Huele increíble', category: 'clasico' },
  { id: 'cl_10', left: 'Tranquilo', right: 'Caótico', category: 'clasico' },
  { id: 'cl_11', left: 'Moda pasajera', right: 'Clásico eterno', category: 'clasico' },
  { id: 'cl_12', left: 'Inseguro', right: 'Seguro', category: 'clasico' },
  { id: 'cl_13', left: 'Pesado', right: 'Ligero', category: 'clasico' },
  { id: 'cl_14', left: 'Temporal', right: 'Permanente', category: 'clasico' },
  { id: 'cl_15', left: 'Pobremente diseñado', right: 'Obra de ingeniería', category: 'clasico' },
  { id: 'cl_16', left: 'Malo para la salud', right: 'Súper saludable', category: 'clasico' },
  { id: 'cl_17', left: 'Desordenado', right: 'Impecable', category: 'clasico' },
  { id: 'cl_18', left: 'Trabajo', right: 'Diversión', category: 'clasico' },
  { id: 'cl_19', left: 'Necesidad', right: 'Lujo', category: 'clasico' },
  { id: 'cl_20', left: 'Animal dócil', right: 'Animal peligroso', category: 'clasico' },
  { id: 'cl_21', left: 'Regalo malo', right: 'Regalo perfecto', category: 'clasico' },
  { id: 'cl_22', left: 'Silencioso', right: 'Ruidoso', category: 'clasico' },

  // CINE, MÚSICA Y POP
  { id: 'po_1', left: 'Película mala', right: 'Obra maestra', category: 'pop' },
  { id: 'po_2', left: 'Canción triste', right: 'Canción de fiesta', category: 'pop' },
  { id: 'po_3', left: 'Villano', right: 'Héroe', category: 'pop' },
  { id: 'po_4', left: 'Infravalorado', right: 'Sobrevalorado', category: 'pop' },
  { id: 'po_5', left: 'De culto', right: 'Mainstream', category: 'pop' },
  { id: 'po_6', left: 'Mejor el libro', right: 'Mejor la película', category: 'pop' },
  { id: 'po_7', left: 'Actor olvidable', right: 'Leyenda del cine', category: 'pop' },
  { id: 'po_8', left: 'Juego fácil', right: 'Juego imposible', category: 'pop' },
  { id: 'po_9', left: 'Para niños', right: 'Solo para adultos', category: 'pop' },
  { id: 'po_10', left: 'Envejeció mal', right: 'Envejeció como el vino', category: 'pop' },
  { id: 'po_11', left: 'Final decepcionante', right: 'Final épico', category: 'pop' },
  { id: 'po_12', left: 'Serie corta', right: 'Serie interminable', category: 'pop' },
  { id: 'po_13', left: 'Mala secuela', right: 'Mejor que la original', category: 'pop' },
  { id: 'po_14', left: 'Personaje odioso', right: 'Personaje entrañable', category: 'pop' },
  { id: 'po_15', left: 'Canción de ducha', right: 'Himno de estadio', category: 'pop' },
  { id: 'po_16', left: 'Broma mala', right: 'Chiste brillante', category: 'pop' },
  { id: 'po_17', left: 'Famoso sin talento', right: 'Genio absoluto', category: 'pop' },
  { id: 'po_18', left: 'Nostálgico', right: 'Futurista', category: 'pop' },

  // OPINIONES Y DEBATE
  { id: 'de_1', left: 'Aceptable', right: 'Imperdonable', category: 'debate' },
  { id: 'de_2', left: 'Mala idea', right: 'Idea brillante', category: 'debate' },
  { id: 'de_3', left: 'Sin importancia', right: 'Cuestión de vida o muerte', category: 'debate' },
  { id: 'de_4', left: 'Mala educación', right: 'Gran gesto', category: 'debate' },
  { id: 'de_5', left: 'Culpa mía', right: 'Culpa de la sociedad', category: 'debate' },
  { id: 'de_6', left: 'Lo haría gratis', right: 'Ni por un millón', category: 'debate' },
  { id: 'de_7', left: 'Verdad incómoda', right: 'Mentira piadosa', category: 'debate' },
  { id: 'de_8', left: 'Excusa mala', right: 'Excusa perfecta', category: 'debate' },
  { id: 'de_9', left: 'Hablando en broma', right: 'Completamente serio', category: 'debate' },
  { id: 'de_10', left: 'Red flag', right: 'Green flag', category: 'debate' },
  { id: 'de_11', left: 'Pérdida de tiempo', right: 'Inversión perfecta', category: 'debate' },
  { id: 'de_12', left: 'Cuestión de suerte', right: 'Pura habilidad', category: 'debate' },
  { id: 'de_13', left: 'No se debe decir', right: 'Hay que decirlo siempre', category: 'debate' },
  { id: 'de_14', left: 'Sensato', right: 'Locura total', category: 'debate' },
  { id: 'de_15', left: 'Vergonzoso', right: 'Motivo de orgullo', category: 'debate' },
  { id: 'de_16', left: 'De mal gusto', right: 'Muy elegante', category: 'debate' },

  // COMIDA Y BEBIDAS
  { id: 'co_1', left: 'Sabroso', right: 'Asqueroso', category: 'comida' },
  { id: 'co_2', left: 'Desayuno', right: 'Cena', category: 'comida' },
  { id: 'co_3', left: 'Comida callejera', right: 'Alta cocina', category: 'comida' },
  { id: 'co_4', left: 'Seco', right: 'Jugoso', category: 'comida' },
  { id: 'co_5', left: 'Dulce', right: 'Salado', category: 'comida' },
  { id: 'co_6', left: 'Comida de emergencia', right: 'Banquete de fiesta', category: 'comida' },
  { id: 'co_7', left: 'Suave', right: 'Muy picante', category: 'comida' },
  { id: 'co_8', left: 'Fácil de compartir', right: 'Imposible de compartir', category: 'comida' },
  { id: 'co_9', left: 'Snack ligero', right: 'Coma alimenticio', category: 'comida' },
  { id: 'co_10', left: 'Crujiente', right: 'Blandito', category: 'comida' },
  { id: 'co_11', left: 'Sabe mejor frío', right: 'Sabe mejor caliente', category: 'comida' },
  { id: 'co_12', left: 'Infantil', right: 'Sofisticado', category: 'comida' },
  { id: 'co_13', left: 'Básico', right: 'Exótico', category: 'comida' },
  { id: 'co_14', left: 'Adicción inofensiva', right: 'Peligroso de empezar', category: 'comida' },

  // CIENCIA Y FANTASÍA
  { id: 'fa_1', left: 'Inútil en un apocalipsis', right: 'Esencial en un apocalipsis', category: 'fantasia' },
  { id: 'fa_2', left: 'Superpoder malo', right: 'Superpoder increíble', category: 'fantasia' },
  { id: 'fa_3', left: 'Ficción total', right: 'Casi real', category: 'fantasia' },
  { id: 'fa_4', left: 'Antiguo', right: 'Futurista', category: 'fantasia' },
  { id: 'fa_5', left: 'Fácil de explicar a un alien', right: 'Imposible de explicar a un alien', category: 'fantasia' },
  { id: 'fa_6', left: 'Tecnología', right: 'Magia', category: 'fantasia' },
  { id: 'fa_7', left: 'Criatura inofensiva', right: 'Monstruo final', category: 'fantasia' },
  { id: 'fa_8', left: 'Viaje seguro', right: 'Expedición suicida', category: 'fantasia' },
  { id: 'fa_9', left: 'Ciencia exacta', right: 'Misterio absoluto', category: 'fantasia' },
  { id: 'fa_10', left: 'Terrícola', right: 'Extraterrestre', category: 'fantasia' },
  { id: 'fa_11', left: 'Poco probable', right: 'Certeza absoluta', category: 'fantasia' },
  { id: 'fa_12', left: 'Mundo real', right: 'Mundo de ensueño', category: 'fantasia' },
];
