import { describe, it, expect, beforeEach } from 'vitest';
import { RemoteRoomService } from './remote-room.service';

describe('RemoteRoomService', () => {
  let service: RemoteRoomService;

  beforeEach(() => {
    service = new RemoteRoomService();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('generates a 6-character clean room code without ambiguous characters', () => {
    const code = service.generateRoomCode();

    expect(code).toBeDefined();
    expect(code.length).toBe(6);
    expect(/^[A-Z2-9]{6}$/.test(code)).toBe(true);
    // Verificar que no contenga 0, O, 1, I
    expect(code.includes('0')).toBe(false);
    expect(code.includes('O')).toBe(false);
    expect(code.includes('1')).toBe(false);
    expect(code.includes('I')).toBe(false);
  });

  it('generates distinct codes on multiple calls', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      codes.add(service.generateRoomCode());
    }
    expect(codes.size).toBeGreaterThan(15);
  });

  it('saves, retrieves, and clears local claimed player sessions', () => {
    const roomId = 'H7K9X2';
    const playerId = 'p_123456';

    expect(service.getClaimedSession(roomId)).toBeNull();

    service.saveClaimedSession(roomId, playerId);
    expect(service.getClaimedSession(roomId)).toBe(playerId);

    service.clearClaimedSession(roomId);
    expect(service.getClaimedSession(roomId)).toBeNull();
  });
});
