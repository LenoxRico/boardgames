import { describe, it, expect } from 'vitest';
import {
  FAKE_ARTIST_POINTS,
  FakeArtistConfig,
  FakeArtistEngine,
  calculateFakeArtistOutcome,
  compactStrokePoints,
  getFakeArtistColor,
  isFakeArtistGuessCorrect,
  pickRandomFakeArtistWord,
  rankFakeArtistPlayers,
  tallyFakeArtistVotes,
} from './fake-artist.engine';
import { FAKE_ARTIST_WORDS } from './fake-artist.words';

describe('FakeArtistEngine & helpers', () => {
  const engine = new FakeArtistEngine();
  const baseConfig: FakeArtistConfig = {
    packId: 'mix_familiar',
    strokeRounds: 2,
    turnTimerSeconds: 20,
    allowLastChanceGuess: true,
    totalRounds: 5,
  };

  it('provides family-friendly words across all themed packs', () => {
    expect(FAKE_ARTIST_WORDS.length).toBeGreaterThanOrEqual(90);
    const categories = new Set(FAKE_ARTIST_WORDS.map((w) => w.category));
    expect(categories.size).toBe(6);
  });

  it('picks words respecting packId and avoiding repeats', () => {
    const animals = FAKE_ARTIST_WORDS.filter((w) => w.category === 'animales');
    const used = animals.slice(0, -1).map((w) => w.id);
    const picked = pickRandomFakeArtistWord('animales', used);
    expect(picked.category).toBe('animales');
    expect(picked.id).toBe(animals[animals.length - 1].id);
  });

  it('compacts dense strokes safely within 0..1000 coordinates', () => {
    const dense = Array.from({ length: 300 }, (_, i) => ({
      x: i * 4 - 20,
      y: i * 3.5,
    }));
    const compacted = compactStrokePoints(dense, 60);
    expect(compacted.length).toBe(60);
    for (const pt of compacted) {
      expect(pt.x).toBeGreaterThanOrEqual(0);
      expect(pt.x).toBeLessThanOrEqual(1000);
      expect(pt.y).toBeGreaterThanOrEqual(0);
      expect(pt.y).toBeLessThanOrEqual(1000);
    }
  });

  it('assigns distinct colors cycling cleanly for many players', () => {
    expect(getFakeArtistColor(0)).not.toBe(getFakeArtistColor(1));
    expect(getFakeArtistColor(12)).toBe(getFakeArtistColor(0));
  });

  it('matches last chance guesses ignoring case and accents', () => {
    expect(isFakeArtistGuessCorrect('pinguino', 'Pingüino')).toBe(true);
    expect(isFakeArtistGuessCorrect('  ARBOL de navidad ', 'Árbol de Navidad')).toBe(true);
    expect(isFakeArtistGuessCorrect('Gato', 'Perro')).toBe(false);
  });

  it('tallies votes and detects ties accurately', () => {
    const clear = tallyFakeArtistVotes({ p1: 'p3', p2: 'p3', p3: 'p1' });
    expect(clear.isTie).toBe(false);
    expect(clear.accusedPlayerId).toBe('p3');

    const tie = tallyFakeArtistVotes({ p1: 'p2', p2: 'p1', p3: 'p2', p4: 'p1' });
    expect(tie.isTie).toBe(true);
    expect(tie.accusedPlayerId).toBeNull();
  });

  it('scores artists win, fake escape, and fake last-chance steal properly', () => {
    const artistsWin = calculateFakeArtistOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      fakeArtistId: 'p2',
      accusedPlayerId: 'p2',
      isTie: false,
      lastChanceSuccess: false,
    });
    expect(artistsWin.winnerSide).toBe('artists');
    expect(artistsWin.pointsByPlayer['p1']).toBe(FAKE_ARTIST_POINTS.ARTIST_WIN);
    expect(artistsWin.pointsByPlayer['p2']).toBe(0);

    const fakeSteal = calculateFakeArtistOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      fakeArtistId: 'p2',
      accusedPlayerId: 'p2',
      isTie: false,
      lastChanceSuccess: true,
    });
    expect(fakeSteal.winnerSide).toBe('fake_artist_guessed');
    expect(fakeSteal.pointsByPlayer['p2']).toBe(FAKE_ARTIST_POINTS.FAKE_WIN_GUESS);
    expect(fakeSteal.pointsByPlayer['p1']).toBe(FAKE_ARTIST_POINTS.ARTIST_PARTIAL_WHEN_GUESSED);

    const fakeEscape = calculateFakeArtistOutcome({
      playerIds: ['p1', 'p2', 'p3'],
      fakeArtistId: 'p2',
      accusedPlayerId: null,
      isTie: true,
    });
    expect(fakeEscape.winnerSide).toBe('fake_artist');
    expect(fakeEscape.pointsByPlayer['p2']).toBe(FAKE_ARTIST_POINTS.FAKE_WIN_SURVIVE);
    expect(fakeEscape.pointsByPlayer['p1']).toBe(0);
  });

  it('calculates cumulative rankings and match completion', () => {
    const ranking = rankFakeArtistPlayers(
      ['p1', 'p2', 'p3'],
      [
        {
          p1: { pointsEarned: 0, role: 'artist', wonRound: false },
          p2: { pointsEarned: 3, role: 'fake_artist', wonRound: true },
          p3: { pointsEarned: 0, role: 'artist', wonRound: false },
        },
      ]
    );
    expect(ranking[0].playerId).toBe('p2');
    expect(ranking[0].winsAsFake).toBe(1);

    expect(engine.evaluateMatchStatus({ p1: 4, p2: 3 }, 4, baseConfig).isGameOver).toBe(false);
    const done = engine.evaluateMatchStatus({ p1: 4, p2: 7 }, 5, baseConfig);
    expect(done.isGameOver).toBe(true);
    expect(done.winnerIds).toEqual(['p2']);
  });
});
