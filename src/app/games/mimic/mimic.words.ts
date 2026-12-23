export type MimicCategoryId = 'mix' | 'acciones' | 'personajes' | 'oficios_escenas';

export interface MimicCardItem {
  id: string;
  text: string;
  type: 'accion' | 'personaje';
  category: Exclude<MimicCategoryId, 'mix'>;
}

export const MIMIC_CATEGORY_META: Record<
  MimicCategoryId,
  { label: string; emoji: string; description: string }
> = {
  mix: {
    label: 'Mix Total',
    emoji: '🎭',
    description: 'Acciones, personajes y escenas variadas',
  },
  acciones: {
    label: 'Acciones',
    emoji: '🤸',
    description: 'Gestos dinámicos, verbos y situaciones divertidas',
  },
  personajes: {
    label: 'Personajes',
    emoji: '🦸',
    description: 'Superhéroes, íconos pop, cuentos y figuras famosas',
  },
  oficios_escenas: {
    label: 'Oficios y Escenas',
    emoji: '🎬',
    description: 'Trabajos, momentos cotidianos y mini-escenas',
  },
};

export const MIMIC_CARDS: MimicCardItem[] = [
  // ACCIONES
  { id: 'mm_ac_1', text: 'Caminar en la luna', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_2', text: 'Cambiar un pañal', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_3', text: 'Comer espagueti hirviendo', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_4', text: 'Tomarse una selfie con el sol', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_5', text: 'Huir de una abeja', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_6', text: 'Pisar un Lego descalzo', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_7', text: 'Abrir un frasco muy apretado', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_8', text: 'Subir una montaña con viento', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_9', text: 'Pescar un tiburón gigante', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_10', text: 'Hacer malabares con huevos', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_11', text: 'Caminar sobre hielo resbaloso', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_12', text: 'Intentar no estornudar en cine', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_13', text: 'Bañar a un perro inquieto', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_14', text: 'Llevar diez bolsas del súper', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_15', text: 'Apagar velas de cumpleaños', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_16', text: 'Buscar las llaves en la oscuridad', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_17', text: 'Remar en un kayak rápido', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_18', text: 'Poner música como DJ', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_19', text: 'Pintar el techo alto', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_20', text: 'Saltar en paracaídas', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_21', text: 'Comer un limón súper ácido', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_22', text: 'Surfear una ola gigante', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_23', text: 'Levantar pesas olímpicas', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_24', text: 'Colgar un cuadro chueco', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_25', text: 'Dormirse en clase', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_26', text: 'Bailar salsa con alguien alto', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_27', text: 'Correr para alcanzar el bus', type: 'accion', category: 'acciones' },
  { id: 'mm_ac_28', text: 'Sacar un conejo del sombrero', type: 'accion', category: 'acciones' },

  // PERSONAJES
  { id: 'mm_pe_1', text: 'Spider-Man', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_2', text: 'Darth Vader', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_3', text: 'Pirata con pata de palo', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_4', text: 'Tarzán', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_5', text: 'Harry Potter', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_6', text: 'Charlie Chaplin', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_7', text: 'Robot sin batería', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_8', text: 'Zombi hambriento', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_9', text: 'Vampiro frente al sol', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_10', text: 'Hulk enfurecido', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_11', text: 'Caperucita Roja', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_12', text: 'Santa Claus', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_13', text: 'Sherlock Holmes', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_14', text: 'Michael Jackson', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_15', text: 'Ninja sigiloso', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_16', text: 'Sirenita', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_17', text: 'Shrek', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_18', text: 'Gollum', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_19', text: 'Jack Sparrow', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_20', text: 'Superman volando', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_21', text: 'King Kong', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_22', text: 'Vaquero en un duelo', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_23', text: 'Elsa de Frozen', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_24', text: 'Mario Bros', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_25', text: 'Pikachu', type: 'personaje', category: 'personajes' },
  { id: 'mm_pe_26', text: 'Payaso haciendo globos', type: 'personaje', category: 'personajes' },

  // OFICIOS Y ESCENAS
  { id: 'mm_of_1', text: 'Director de orquesta', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_2', text: 'Bombero apagando fuego', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_3', text: 'Dentista sacando una muela', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_4', text: 'Chef amasando pizza en el aire', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_5', text: 'Árbitro sacando tarjeta roja', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_6', text: 'Cirujano operando', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_7', text: 'Peluquero cortando flequillo', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_8', text: 'Torero en la plaza', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_9', text: 'Salvavidas en la playa', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_10', text: 'Policía dirigiendo tráfico', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_11', text: 'Mecánico bajo un coche', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_12', text: 'Fotógrafo de bodas', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_13', text: 'Portero atajando un penal', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_14', text: 'Científico loco con pociones', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_15', text: 'Mesero cargando bandejas llenas', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_16', text: 'Cantante de ópera', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_17', text: 'Astronauta flotando en la nave', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_18', text: 'Boxeador en el ring', type: 'personaje', category: 'oficios_escenas' },
  { id: 'mm_of_19', text: 'Modelo en pasarela', type: 'accion', category: 'oficios_escenas' },
  { id: 'mm_of_20', text: 'Domador de leones', type: 'personaje', category: 'oficios_escenas' },
];
