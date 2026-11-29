import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MatchManagerService } from './match-manager.service';
import { StorageService } from './storage.service';
import { GameRegistryService } from './game-registry.service';
import { HITSTER_DEFINITION } from '../../games/hitster/hitster.definition';
import { SKULL_KING_DEFINITION } from '../../games/skull-king/skull-king.definition';
import { PELUSAS_DEFINITION } from '../../games/pelusas/pelusas.definition';

describe('MatchManagerService - Hitster Match Lifecycle', () => {
  let service: MatchManagerService;
  let registry: GameRegistryService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MatchManagerService, StorageService, GameRegistryService],
    });
    service = TestBed.inject(MatchManagerService);
    registry = TestBed.inject(GameRegistryService);
    registry.register(HITSTER_DEFINITION);
    registry.register(SKULL_KING_DEFINITION);
    registry.register(PELUSAS_DEFINITION);
  });

  it('inicia partida de Hitster con el jugador del año más bajo como primer jugador y Ronda 0', async () => {
    const playerNames = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
    const config = {
      targetCards: 10,
      startingTokens: 2,
      gameMode: 'original',
      timerSeconds: 30,
      isDigitalMode: true,
    };

    const match = await service.startNewMatch('hitster', playerNames, config);

    expect(match).toBeDefined();
    expect(match.players.length).toBe(4);
    // Verifica que todos los nombres estén presentes
    const resultingNames = match.players.map((p) => p.name);
    expect(resultingNames.sort()).toEqual([...playerNames].sort());

    // Debe contener la Ronda 0
    expect(match.rounds.length).toBe(1);
    const round0 = match.rounds[0];
    expect(round0.roundNumber).toBe(0);

    // Ronda actual para jugar debe ser la Ronda 1
    expect(match.currentRound).toBe(1);

    // El primer jugador (match.players[0]) DEBE tener el año más bajo de toda la partida
    const firstPlayerId = match.players[0].id;
    const firstPlayerYear = round0.data[firstPlayerId].wonCardsDetails[0].year;

    match.players.forEach((p, idx) => {
      expect(match.cumulativeScores[p.id]).toBe(1);
      expect(round0.roundPoints[p.id]).toBe(1);

      const pData = round0.data[p.id];
      expect(pData).toBeDefined();
      expect(pData.cardsWon).toBe(1);
      expect(pData.tokensDelta).toBe(0);
      expect(pData.wonCardsDetails).toHaveLength(1);

      const card = pData.wonCardsDetails[0];
      expect(card.title).toBe('');
      expect(card.artist).toBe('');
      expect(card.year).toBeGreaterThanOrEqual(1960);
      expect(card.year).toBeLessThanOrEqual(2025);

      if (idx > 0) {
        // Ningún otro jugador debe tener un año menor que el primer jugador
        expect(card.year).toBeGreaterThanOrEqual(firstPlayerYear);
      }
    });

    // dealerPlayerId inicial debe coincidir con el primer jugador
    expect(match.dealerPlayerId).toBe(firstPlayerId);
  });

  it('asigna correctamente roundNumber = 1 a la primera ronda confirmada tras la Ronda 0', async () => {
    const playerNames = ['Ana', 'Beto'];
    const match = await service.startNewMatch('hitster', playerNames, {
      targetCards: 10,
      startingTokens: 2,
    });

    const p1 = match.players[0];
    const p2 = match.players[1];

    // Ronda 1: p1 gana 1 carta (+1) y p2 no gana cartas
    const round1Data = {
      [p1.id]: {
        cardsWon: 1,
        tokensDelta: 0,
        wonCardsDetails: [{ id: 'card_1', title: 'Song 1', artist: 'Artist 1', year: 1980 }],
      },
      [p2.id]: {
        cardsWon: 0,
        tokensDelta: 0,
      },
    };

    await service.commitRound(round1Data);

    const updatedMatch = service.currentMatch()!;
    expect(updatedMatch.rounds.length).toBe(2);

    const committedRound1 = updatedMatch.rounds[1];
    expect(committedRound1.roundNumber).toBe(1);
    expect(updatedMatch.currentRound).toBe(2);

    // p1 tenía 1 (ronda 0) + 1 (ronda 1) = 2
    expect(updatedMatch.cumulativeScores[p1.id]).toBe(2);
    // p2 tenía 1 (ronda 0) + 0 (ronda 1) = 1
    expect(updatedMatch.cumulativeScores[p2.id]).toBe(1);

    // Confirmar Ronda 2
    const round2Data = {
      [p1.id]: { cardsWon: 0, tokensDelta: 0 },
      [p2.id]: {
        cardsWon: 1,
        tokensDelta: 0,
        wonCardsDetails: [{ id: 'card_2', title: 'Song 2', artist: 'Artist 2', year: 1995 }],
      },
    };
    await service.commitRound(round2Data);

    const finalMatch = service.currentMatch()!;
    expect(finalMatch.rounds.length).toBe(3);
    expect(finalMatch.rounds[2].roundNumber).toBe(2);
    expect(finalMatch.currentRound).toBe(3);
    expect(finalMatch.cumulativeScores[p2.id]).toBe(2);
  });

  it('permite revertir (rollback) a la Ronda 1 conservando la Ronda 0', async () => {
    const match = await service.startNewMatch('hitster', ['Ana', 'Beto'], {});
    const p1 = match.players[0];
    const p2 = match.players[1];

    await service.commitRound({
      [p1.id]: { cardsWon: 1, tokensDelta: 0 },
      [p2.id]: { cardsWon: 0, tokensDelta: 0 },
    });

    expect(service.currentMatch()!.currentRound).toBe(2);

    // Rollback a la Ronda 1
    await service.rollbackToRound(1);

    const rolledBackMatch = service.currentMatch()!;
    expect(rolledBackMatch.currentRound).toBe(1);
    expect(rolledBackMatch.rounds.length).toBe(1);
    expect(rolledBackMatch.rounds[0].roundNumber).toBe(0);
    expect(rolledBackMatch.cumulativeScores[p1.id]).toBe(1);
    expect(rolledBackMatch.cumulativeScores[p2.id]).toBe(1);
  });

  it('baraja aleatoriamente el orden de los jugadores para cualquier juego (ej. Skull King, Pelusas)', async () => {
    const originalNames = ['Jugador A', 'Jugador B', 'Jugador C', 'Jugador D', 'Jugador E', 'Jugador F'];

    // Iniciar partida de Skull King
    const matchSkullKing = await service.startNewMatch('skull-king', originalNames, { rounds: 10 });
    const skullKingNames = matchSkullKing.players.map((p) => p.name);

    // Todos los jugadores deben estar presentes
    expect(skullKingNames.length).toBe(6);
    expect([...skullKingNames].sort()).toEqual([...originalNames].sort());

    // Iniciar partida de Pelusas
    const matchPelusas = await service.startNewMatch('pelusas', originalNames, {});
    const pelusasNames = matchPelusas.players.map((p) => p.name);

    expect(pelusasNames.length).toBe(6);
    expect([...pelusasNames].sort()).toEqual([...originalNames].sort());

    // Con 6 jugadores (720 permutaciones posibles), la probabilidad de que 10 partidas consecutivas
    // mantengan idéntico el orden original es (1/720)^10 ~= 0. Al menos una debe diferir del orden original.
    let sawPermutation = false;
    for (let i = 0; i < 10; i++) {
      const m = await service.startNewMatch('skull-king', originalNames, { rounds: 10 });
      const names = m.players.map((p) => p.name);
      if (names.some((name, idx) => name !== originalNames[idx])) {
        sawPermutation = true;
        break;
      }
    }
    expect(sawPermutation).toBe(true);
  });
});
