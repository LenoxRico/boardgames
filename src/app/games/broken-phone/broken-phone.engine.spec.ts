import { describe, it, expect } from 'vitest';
import {
  BrokenPhoneEngine,
  BrokenPhoneEntry,
  buildBrokenPhoneEvolutions,
  computeTotalBrokenPhoneSteps,
  getAssignedChainIndex,
  getBrokenPhoneStepKind,
  makeBrokenPhoneEntryKey,
  pickRandomPromptIdea,
} from './broken-phone.engine';

describe('Broken Phone (Teléfono Descompuesto) Engine & Helpers', () => {
  it('alternates steps write -> draw -> guess -> draw -> guess', () => {
    expect(getBrokenPhoneStepKind(0)).toBe('write');
    expect(getBrokenPhoneStepKind(1)).toBe('draw');
    expect(getBrokenPhoneStepKind(2)).toBe('guess');
    expect(getBrokenPhoneStepKind(3)).toBe('draw');
    expect(getBrokenPhoneStepKind(4)).toBe('guess');
  });

  it('computeTotalBrokenPhoneSteps honors maxSteps and playerCount', () => {
    expect(computeTotalBrokenPhoneSteps(5, 0)).toBe(5);
    expect(computeTotalBrokenPhoneSteps(5, 3)).toBe(3);
    expect(computeTotalBrokenPhoneSteps(3, 5)).toBe(3);
    expect(computeTotalBrokenPhoneSteps(2, 0)).toBe(2);
  });

  it('getAssignedChainIndex rotates every player onto a distinct chain per step (anonymous handoff)', () => {
    const n = 4;
    for (let step = 0; step < n; step++) {
      const assigned = [0, 1, 2, 3].map((pIdx) => getAssignedChainIndex(pIdx, step, n));
      expect(new Set(assigned).size).toBe(n);
    }
    // Ningún jugador recibe la misma cadena en dos pasos seguidos
    for (let pIdx = 0; pIdx < n; pIdx++) {
      const chainAcrossSteps = [0, 1, 2, 3].map((s) => getAssignedChainIndex(pIdx, s, n));
      expect(new Set(chainAcrossSteps).size).toBe(n);
    }
  });

  it('buildBrokenPhoneEvolutions reconstructs full chain histories in order', () => {
    const players = [
      { id: 'p1', name: 'Ana' },
      { id: 'p2', name: 'Luis' },
      { id: 'p3', name: 'Eva' },
    ];
    const entries: Record<string, BrokenPhoneEntry> = {
      [makeBrokenPhoneEntryKey(0, 0)]: {
        step: 0,
        chainIndex: 0,
        kind: 'write',
        value: 'Gato volador',
        authorId: 'p1',
        authorName: 'Ana',
        submittedAt: 1,
      },
      [makeBrokenPhoneEntryKey(1, 0)]: {
        step: 1,
        chainIndex: 0,
        kind: 'draw',
        value: 'data:image/jpeg;base64,abc',
        authorId: 'p2',
        authorName: 'Luis',
        submittedAt: 2,
      },
      [makeBrokenPhoneEntryKey(2, 0)]: {
        step: 2,
        chainIndex: 0,
        kind: 'guess',
        value: 'Perro con alas',
        authorId: 'p3',
        authorName: 'Eva',
        submittedAt: 3,
      },
    };

    const evos = buildBrokenPhoneEvolutions(players, entries, 3);
    expect(evos.length).toBe(3);
    expect(evos[0].ownerName).toBe('Ana');
    expect(evos[0].entries.map((e) => e.kind)).toEqual(['write', 'draw', 'guess']);
    expect(evos[0].entries[2].value).toBe('Perro con alas');
  });

  it('pickRandomPromptIdea returns a non-empty string', () => {
    expect(pickRandomPromptIdea().length).toBeGreaterThan(5);
  });

  it('BrokenPhoneEngine completes match after story carousel round', () => {
    const engine = new BrokenPhoneEngine();
    const cfg = { maxSteps: 3, writeTimerSeconds: 45, drawTimerSeconds: 75 };
    expect(engine.evaluateMatchStatus({ p1: 0, p2: 0 }, 0, cfg).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 1, p2: 1 }, 1, cfg);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p1', 'p2']);
  });
});
