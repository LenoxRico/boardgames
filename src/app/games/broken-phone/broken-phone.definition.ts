import { GameDefinition } from '../../core/models/game.interface';
import {
  BrokenPhoneConfig,
  BrokenPhoneEngine,
  BrokenPhoneRoundInput,
  BrokenPhoneRoundResult,
} from './broken-phone.engine';
import { BROKEN_PHONE_RULES } from './broken-phone.rules';
import { BrokenPhoneScorerComponent } from './components/broken-phone-scorer.component';

export const BROKEN_PHONE_DEFINITION: GameDefinition<
  BrokenPhoneConfig,
  BrokenPhoneRoundInput,
  BrokenPhoneRoundResult
> = {
  metadata: {
    id: 'broken-phone',
    name: 'Teléfono Descompuesto',
    subtitle: 'Solo Salas Privadas • Escribe, dibuja y adivina',
    icon: 'auto_stories',
    emoji: '📞',
    minPlayers: 2,
    maxPlayers: 10,
    defaultRounds: 1,
    victoryType: 'highest_score',
    hasLoser: false,
    scoreUnit: 'cadenas',
    tagline:
      'Alterna rondas simultáneas de escribir frase → dibujar → adivinar con entrega anónima y carrusel final tipo historia.',
    theme: {
      primaryColor: '#a855f7',
      secondaryColor: '#06b6d4',
      accentColor: '#ec4899',
      gradient:
        'radial-gradient(circle at 85% 15%, rgba(168, 85, 247, 0.25) 0%, rgba(6, 182, 212, 0.16) 52%, transparent 82%)',
      bgImageUrl: '/assets/games/broken-phone-bg.svg',
    },
  },
  configOptions: [
    {
      key: 'maxSteps',
      label: 'Longitud de cada Cadena',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Clásica (igual al Nº de jugadores)', value: 0 },
        { label: '3 pasos (Escribir → Dibujar → Adivinar)', value: 3 },
        { label: '5 pasos (Larga y caótica)', value: 5 },
      ],
    },
    {
      key: 'writeTimerSeconds',
      label: 'Tiempo para Escribir / Adivinar',
      type: 'select',
      defaultValue: 45,
      options: [
        { label: '30 segundos (Rápido)', value: 30 },
        { label: '45 segundos (Clásico)', value: 45 },
        { label: '60 segundos (Tranquilo)', value: 60 },
        { label: 'Sin límite', value: 0 },
      ],
    },
    {
      key: 'drawTimerSeconds',
      label: 'Tiempo para Dibujar',
      type: 'select',
      defaultValue: 75,
      options: [
        { label: '45 segundos (Exprés)', value: 45 },
        { label: '75 segundos (Clásico)', value: 75 },
        { label: '100 segundos (Artista)', value: 100 },
        { label: 'Sin límite', value: 0 },
      ],
    },
  ],
  rules: BROKEN_PHONE_RULES,
  engine: new BrokenPhoneEngine(),
  scorerComponent: BrokenPhoneScorerComponent,
};
