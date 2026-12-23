import { Injectable, signal, computed } from '@angular/core';
import { GameDefinition } from '../models/game.interface';
import { SKULL_KING_DEFINITION } from '../../games/skull-king/skull-king.definition';
import { TAKE_6_DEFINITION } from '../../games/take-6/take-6.definition';
import { MINO_DICE_DEFINITION } from '../../games/mino-dice/mino-dice.definition';
import { PELUSAS_DEFINITION } from '../../games/pelusas/pelusas.definition';
import { SAMOA_DEFINITION } from '../../games/samoa/samoa.definition';
import { HITSTER_DEFINITION } from '../../games/hitster/hitster.definition';
import { IMPOSTOR_DEFINITION } from '../../games/impostor/impostor.definition';
import { WAVELENGTH_DEFINITION } from '../../games/wavelength/wavelength.definition';
import { FAKE_ARTIST_DEFINITION } from '../../games/fake-artist/fake-artist.definition';
import { CHARADES_DEFINITION } from '../../games/charades/charades.definition';
import { MIMIC_DEFINITION } from '../../games/mimic/mimic.definition';
import { BIG_LIE_DEFINITION } from '../../games/big-lie/big-lie.definition';
import { TWENTY_QUESTIONS_DEFINITION } from '../../games/twenty-questions/twenty-questions.definition';
import { STOP_DEFINITION } from '../../games/stop/stop.definition';
import { QUICK_TRIVIA_DEFINITION } from '../../games/quick-trivia/quick-trivia.definition';
import { CODENAMES_DEFINITION } from '../../games/codenames/codenames.definition';
import { TABOO_DEFINITION } from '../../games/taboo/taboo.definition';
import { BROKEN_PHONE_DEFINITION } from '../../games/broken-phone/broken-phone.definition';
import { GUESS_WHO_DEFINITION } from '../../games/guess-who/guess-who.definition';

@Injectable({
  providedIn: 'root',
})
export class GameRegistryService {
  private gamesMap = signal<Map<string, GameDefinition>>(new Map());

  readonly games = computed(() => Array.from(this.gamesMap().values()));

  constructor() {
    // Register initial core games
    this.register(SKULL_KING_DEFINITION);
    this.register(TAKE_6_DEFINITION);
    this.register(MINO_DICE_DEFINITION);
    this.register(PELUSAS_DEFINITION);
    this.register(SAMOA_DEFINITION);
    this.register(HITSTER_DEFINITION);
    this.register(IMPOSTOR_DEFINITION);
    this.register(WAVELENGTH_DEFINITION);
    this.register(FAKE_ARTIST_DEFINITION);
    this.register(CHARADES_DEFINITION);
    this.register(MIMIC_DEFINITION);
    this.register(BIG_LIE_DEFINITION);
    this.register(TWENTY_QUESTIONS_DEFINITION);
    this.register(STOP_DEFINITION);
    this.register(QUICK_TRIVIA_DEFINITION);
    this.register(CODENAMES_DEFINITION);
    this.register(TABOO_DEFINITION);
    this.register(BROKEN_PHONE_DEFINITION);
    this.register(GUESS_WHO_DEFINITION);
  }

  register(definition: GameDefinition): void {
    this.gamesMap.update((map) => {
      const newMap = new Map(map);
      newMap.set(definition.metadata.id, definition);
      return newMap;
    });
  }

  getGame(id: string): GameDefinition | undefined {
    return this.gamesMap().get(id);
  }

  hasGame(id: string): boolean {
    return this.gamesMap().has(id);
  }
}
