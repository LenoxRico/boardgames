export type BigLieCategory =
  | 'mix'
  | 'mundo'
  | 'historia'
  | 'ciencia'
  | 'pop'
  | 'animales';

export interface BigLieQuestion {
  id: string;
  prompt: string; // Contiene ____ para el espacio en blanco
  answer: string;
  category: Exclude<BigLieCategory, 'mix'>;
}

export const BIG_LIE_CATEGORY_META: Record<
  BigLieCategory,
  { label: string; emoji: string }
> = {
  mix: { label: 'Mix Curioso', emoji: '🎲' },
  mundo: { label: 'Mundo y Leyes', emoji: '🌍' },
  historia: { label: 'Historia Rara', emoji: '🏛️' },
  ciencia: { label: 'Ciencia y Cuerpo', emoji: '🔬' },
  pop: { label: 'Cine y Cultura', emoji: '🎬' },
  animales: { label: 'Animales', emoji: '🦙' },
};

export const BIG_LIE_QUESTIONS: BigLieQuestion[] = [
  // MUNDO Y LEYES
  {
    id: 'bl_mu_1',
    prompt: 'En Japón existe un famoso hotel atendido casi por completo por ____.',
    answer: 'dinosaurios robot',
    category: 'mundo',
  },
  {
    id: 'bl_mu_2',
    prompt: 'En Suiza es ilegal tener solamente ____ en casa como mascota.',
    answer: 'una cobaya',
    category: 'mundo',
  },
  {
    id: 'bl_mu_3',
    prompt: 'El nombre oficial de un pueblo real en Noruega tiene solamente la letra ____.',
    answer: 'Å',
    category: 'mundo',
  },
  {
    id: 'bl_mu_4',
    prompt: 'En Dinamarca hay un impuesto histórico y una costumbre donde a los solteros de 25 años les lanzan ____.',
    answer: 'canela',
    category: 'mundo',
  },
  {
    id: 'bl_mu_5',
    prompt: 'En Finlandia existe un campeonato mundial anual de cargar a ____.',
    answer: 'tu pareja',
    category: 'mundo',
  },
  {
    id: 'bl_mu_6',
    prompt: 'La ciudad de Roma tuvo una ley curiosa que prohibía tener ____ en peceras redondas.',
    answer: 'peces dorados',
    category: 'mundo',
  },
  {
    id: 'bl_mu_7',
    prompt: 'En Alaska, un pueblo eligió como alcalde honorario durante 20 años a ____.',
    answer: 'un gato',
    category: 'mundo',
  },
  {
    id: 'bl_mu_8',
    prompt: 'En Islandia muchos ciudadanos consultan a una experta oficial antes de construir carreteras cerca de hogares de ____.',
    answer: 'elfos',
    category: 'mundo',
  },
  {
    id: 'bl_mu_9',
    prompt: 'El aeropuerto de Singapur incluye un enorme ____ en su interior.',
    answer: 'mariposario',
    category: 'mundo',
  },
  {
    id: 'bl_mu_10',
    prompt: 'En Gales existe una famosa competición anual donde la gente bucea en ____.',
    answer: 'un pantano',
    category: 'mundo',
  },
  {
    id: 'bl_mu_11',
    prompt: 'En el Reino Unido es tradicional una carrera cuesta abajo detrás de ____.',
    answer: 'un queso rodante',
    category: 'mundo',
  },

  // HISTORIA RARA
  {
    id: 'bl_hi_1',
    prompt: 'En la antigua Roma, la gente usaba ____ como enjuague bucal.',
    answer: 'orina',
    category: 'historia',
  },
  {
    id: 'bl_hi_2',
    prompt: 'En 1830, en Estados Unidos se vendía el ____ como si fuera medicina para el estómago.',
    answer: 'kétchup',
    category: 'historia',
  },
  {
    id: 'bl_hi_3',
    prompt: 'El primer despertador mecánico inventado en 1787 solo podía sonar a las ____.',
    answer: '4 de la mañana',
    category: 'historia',
  },
  {
    id: 'bl_hi_4',
    prompt: 'En 1932, Australia perdió una peculiar "guerra" contra ____.',
    answer: 'los emúes',
    category: 'historia',
  },
  {
    id: 'bl_hi_5',
    prompt: 'Los antiguos egipcios dormían apoyando la cabeza sobre almohadas hechas de ____.',
    answer: 'piedra',
    category: 'historia',
  },
  {
    id: 'bl_hi_6',
    prompt: 'En la Edad Media, las langostas eran tan comunes que se consideraban comida de ____.',
    answer: 'prisioneros',
    category: 'historia',
  },
  {
    id: 'bl_hi_7',
    prompt: 'Napoleón Bonaparte fue atacado durante una cacería organizada por cientos de ____.',
    answer: 'conejos',
    category: 'historia',
  },
  {
    id: 'bl_hi_8',
    prompt: 'En el siglo XIX existió la profesión de "despertador humano", que golpeaba ventanas con ____.',
    answer: 'un palo largo',
    category: 'historia',
  },
  {
    id: 'bl_hi_9',
    prompt: 'Abraham Lincoln, antes de ser presidente, está incluido en el Salón de la Fama de ____.',
    answer: 'la lucha libre',
    category: 'historia',
  },
  {
    id: 'bl_hi_10',
    prompt: 'En 1903, el primer premio en metálico del Tour de Francia equivalía a unos meses de salario de ____.',
    answer: 'un obrero',
    category: 'historia',
  },
  {
    id: 'bl_hi_11',
    prompt: 'Antes de inventar el papel higiénico, en Estados Unidos mucha gente usaba ____.',
    answer: 'mazorcas de maíz',
    category: 'historia',
  },

  // CIENCIA Y CUERPO
  {
    id: 'bl_ci_1',
    prompt: 'Los plátanos son ligeramente ____ de forma natural.',
    answer: 'radiactivos',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_2',
    prompt: 'La miel natural encontrada en tumbas egipcias seguía siendo ____ después de 3,000 años.',
    answer: 'comestible',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_3',
    prompt: 'Una nube cúmulo promedio puede pesar aproximadamente lo mismo que ____.',
    answer: 'cien elefantes',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_4',
    prompt: 'En el espacio, debido a la falta de gravedad, los astronautas no pueden ____.',
    answer: 'eructar',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_5',
    prompt: 'Los astronautas del programa Apolo notaron que el polvo de la Luna olía a ____.',
    answer: 'pólvora quemada',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_6',
    prompt: 'La Torre Eiffel puede crecer hasta 15 centímetros en verano debido a ____.',
    answer: 'el calor',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_7',
    prompt: 'El músculo más rápido del cuerpo humano es el que nos hace ____.',
    answer: 'parpadear',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_8',
    prompt: 'Los dientes humanos tienen la misma fuerza aproximada que los de ____.',
    answer: 'un tiburón',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_9',
    prompt: 'En Saturno y Júpiter los científicos creen que puede llover ____.',
    answer: 'diamantes',
    category: 'ciencia',
  },
  {
    id: 'bl_ci_10',
    prompt: 'El sonido de las palomitas al explotar no es el grano abriéndose, sino ____.',
    answer: 'vapor de agua escapando',
    category: 'ciencia',
  },

  // CINE Y CULTURA POP
  {
    id: 'bl_po_1',
    prompt: 'Para el rugido del T-Rex en Jurassic Park mezclaron sonidos de tigre, caimán y ____.',
    answer: 'un bebé elefante',
    category: 'pop',
  },
  {
    id: 'bl_po_2',
    prompt: 'Las famosas letras verdes que caen en "Matrix" son en realidad ____.',
    answer: 'recetas de sushi',
    category: 'pop',
  },
  {
    id: 'bl_po_3',
    prompt: 'El nombre original que se pensó para Google antes de registrarlo fue ____.',
    answer: 'BackRub',
    category: 'pop',
  },
  {
    id: 'bl_po_4',
    prompt: 'El botón de "cerrar puertas" en la mayoría de los ascensores modernos realmente ____.',
    answer: 'no hace nada',
    category: 'pop',
  },
  {
    id: 'bl_po_5',
    prompt: 'Mario Bros obtuvo su famoso nombre gracias al ____ de la oficina de Nintendo en EE. UU.',
    answer: 'casero',
    category: 'pop',
  },
  {
    id: 'bl_po_6',
    prompt: 'La banda sonora original del juego "Pac-Man" se inspiró en la forma de ____.',
    answer: 'una pizza',
    category: 'pop',
  },
  {
    id: 'bl_po_7',
    prompt: 'La primera página web del mundo, publicada en 1991, sigue en línea y explica ____.',
    answer: 'cómo funciona la web',
    category: 'pop',
  },
  {
    id: 'bl_po_8',
    prompt: 'El símbolo del numeral (#) también tiene el nombre técnico de ____.',
    answer: 'octothorpe',
    category: 'pop',
  },
  {
    id: 'bl_po_9',
    prompt: 'Walt Disney tuvo miedo durante años de ____.',
    answer: 'los ratones',
    category: 'pop',
  },
  {
    id: 'bl_po_10',
    prompt: 'La primera cámara web de la historia se inventó en Cambridge para vigilar ____.',
    answer: 'una cafetera',
    category: 'pop',
  },

  // ANIMALES
  {
    id: 'bl_an_1',
    prompt: 'Los wombats son famosos porque su caca tiene forma de ____.',
    answer: 'cubo',
    category: 'animales',
  },
  {
    id: 'bl_an_2',
    prompt: 'Las vacas producen más leche cuando escuchan ____.',
    answer: 'música lenta',
    category: 'animales',
  },
  {
    id: 'bl_an_3',
    prompt: 'Un grupo de flamencos se llama oficialmente en inglés una ____.',
    answer: 'flamboyance',
    category: 'animales',
  },
  {
    id: 'bl_an_4',
    prompt: 'Las nutrias marinas se toman de ____ mientras duermen para no separarse.',
    answer: 'las manos',
    category: 'animales',
  },
  {
    id: 'bl_an_5',
    prompt: 'Un caracol puede dormir de manera continua hasta ____.',
    answer: 'tres años',
    category: 'animales',
  },
  {
    id: 'bl_an_6',
    prompt: 'Las mariposas saborean las flores usando sus ____.',
    answer: 'patas',
    category: 'animales',
  },
  {
    id: 'bl_an_7',
    prompt: 'Los delfines se llaman entre sí usando ____ únicos.',
    answer: 'silbidos',
    category: 'animales',
  },
  {
    id: 'bl_an_8',
    prompt: 'La lengua de una jirafa es de color ____ para protegerse del sol.',
    answer: 'morado oscuro',
    category: 'animales',
  },
  {
    id: 'bl_an_9',
    prompt: 'Los pulpos tienen tres corazones y su sangre es de color ____.',
    answer: 'azul',
    category: 'animales',
  },
  {
    id: 'bl_an_10',
    prompt: 'Los pingüinos gentoo proponen pareja regalando ____.',
    answer: 'una piedrita lisa',
    category: 'animales',
  },
];
