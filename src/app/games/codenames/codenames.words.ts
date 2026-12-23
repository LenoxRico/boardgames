import { IMPOSTOR_WORD_BANK } from '../impostor/impostor.words';
import { TWENTY_Q_WORDS } from '../twenty-questions/twenty-questions.words';

export type CodenamesPack = 'all' | 'clasico' | 'cotidiano' | 'pop';

export const CODENAMES_PACK_META: Record<CodenamesPack, { label: string; emoji: string }> = {
  all: { label: 'Mix Espía (Todas)', emoji: '🎲' },
  clasico: { label: 'Clásico / Espionaje', emoji: '🕵️' },
  cotidiano: { label: 'Objetos y Lugares', emoji: '🔑' },
  pop: { label: 'Cultura y Animales', emoji: '🎬' },
};

const CLASSIC_SPY_WORDS = [
  'AGENTE', 'ANCLA', 'ÁNGEL', 'ARCO', 'ARENA', 'ARMADURA', 'ASTRONAUTA', 'AVIÓN',
  'BALLENA', 'BANCO', 'BANDERA', 'BARCO', 'BATERÍA', 'BERLÍN', 'BOSQUE', 'BOTA',
  'BRUJA', 'CABALLO', 'CADENA', 'CAMPAÑA', 'CAMPO', 'CANAL', 'CANGURO', 'CAPA',
  'CARTA', 'CASTILLO', 'CENTRO', 'CÍRCULO', 'CIUDAD', 'CLAVE', 'COCHE', 'CÓDIGO',
  'CORONA', 'CRUZ', 'CUCHILLO', 'DADO', 'DIAMANTE', 'DRAGÓN', 'DUENDE', 'EGIPTO',
  'EMBAJADA', 'ESCALA', 'ESCUELA', 'ESPADA', 'ESTADIO', 'ESTRELLA', 'FARO', 'FLOTA',
  'FUEGO', 'GATO', 'GIGANTE', 'GLACIAL', 'GOLPE', 'GUERRA', 'HELADO', 'HIELO',
  'HOSPITAL', 'HOTEL', 'ISLA', 'JARDÍN', 'JUPITER', 'LABERINTO', 'LÁSER', 'LEÓN',
  'LIBRO', 'LINTERNA', 'LLAVE', 'LUNA', 'MAGIA', 'MANZANA', 'MAPA', 'MARTE',
  'MÁSCARA', 'METRO', 'MINA', 'MISIÓN', 'MONTAÑA', 'MUELLE', 'MUSEO', 'NAVE',
  'NIEVE', 'NOCHE', 'NUBE', 'OCÉANO', 'OJO', 'ORO', 'OSO', 'PANTANO',
  'PARÍS', 'PASAPORTE', 'PERLA', 'PIANO', 'PILOTO', 'PIRÁMIDE', 'PIRATA', 'PLANETA',
  'PLATA', 'PLAYA', 'PLUMA', 'PODER', 'POLICÍA', 'PUENTE', 'PUERTA', 'PULPO',
  'RADIO', 'REINA', 'RELOJ', 'REY', 'RÍO', 'ROBOT', 'ROCA', 'ROMA',
  'ROSA', 'SATÉLITE', 'SELVA', 'SEÑAL', 'SIRENA', 'SOL', 'SOMBRA', 'SUBMARINO',
  'TEATRO', 'TESORO', 'TIGRE', 'TOKIO', 'TORRE', 'TREN', 'TRONO', 'TÚNEL',
  'VENENO', 'VIENTO', 'VIKINGO', 'VOLCÁN', 'ZORRO',
];

function cleanSingleOrShortWord(raw: string): string {
  return (raw || '').trim().toUpperCase();
}

export function getCodenamesWordPool(pack: CodenamesPack = 'all'): string[] {
  const set = new Set<string>();

  if (pack === 'all' || pack === 'clasico') {
    for (const w of CLASSIC_SPY_WORDS) set.add(cleanSingleOrShortWord(w));
  }

  if (pack === 'all' || pack === 'cotidiano') {
    for (const item of TWENTY_Q_WORDS) {
      if (item.category === 'objetos' || item.category === 'lugares' || item.category === 'comida') {
        set.add(cleanSingleOrShortWord(item.word));
      }
    }
  }

  if (pack === 'all' || pack === 'pop') {
    for (const item of IMPOSTOR_WORD_BANK) {
      if (item.category === 'animales' || item.category === 'cine_tv' || item.category === 'deportes' || item.category === 'tecnologia') {
        set.add(cleanSingleOrShortWord(item.word));
      }
    }
  }

  const list = Array.from(set).filter((w) => w.length >= 2 && w.length <= 18);
  // Fallback safety: if pack somehow yields < 25, append classic words
  if (list.length < 25) {
    for (const w of CLASSIC_SPY_WORDS) {
      if (!set.has(w)) list.push(w);
    }
  }
  return list;
}
