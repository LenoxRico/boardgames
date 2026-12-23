import { Injectable, signal } from '@angular/core';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, User, Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  Firestore,
  Unsubscribe,
  serverTimestamp,
} from 'firebase/firestore';
import { firebaseConfig, isFirebaseConfigured } from '../../../environments/firebase.config';
import { MatchRecord } from '../models/match.interface';
import { HitsterConfig, HitsterTimelineCard } from '../../games/hitster/hitster.engine';
import {
  ImpostorClueEntry,
  ImpostorConfig,
  ImpostorWinnerSide,
} from '../../games/impostor/impostor.engine';
import {
  WavelengthConfig,
  WavelengthSideGuess,
  WavelengthTeamId,
} from '../../games/wavelength/wavelength.engine';
import {
  FakeArtistConfig,
  FakeArtistStroke,
  FakeArtistWinnerSide,
} from '../../games/fake-artist/fake-artist.engine';
import {
  BigLieConfig,
  BigLiePublicOption,
  BigLieRevealedOption,
} from '../../games/big-lie/big-lie.engine';
import {
  TwentyQAnswerType,
  TwentyQConfig,
  TwentyQLogEntry,
} from '../../games/twenty-questions/twenty-questions.engine';
import { StopCategoryDef, StopConfig } from '../../games/stop/stop.engine';
import {
  TriviaConfig,
  TriviaLifelinesUsage,
  TriviaPlayFormat,
  TriviaTeamId,
} from '../../games/quick-trivia/quick-trivia.engine';
import { TriviaQuestion } from '../../games/quick-trivia/quick-trivia.questions';
import {
  CodenamesBoardCard,
  CodenamesBoardSize,
  CodenamesClue,
  CodenamesConfig,
  CodenamesTeam,
} from '../../games/codenames/codenames.engine';
import {
  TabooActionKind,
  TabooActionLog,
  TabooConfig,
  TabooTurnSummary,
  applyAtomicTabooAction,
} from '../../games/taboo/taboo.engine';
import {
  BrokenPhoneConfig,
  BrokenPhoneEntry,
  BrokenPhoneStepKind,
  makeBrokenPhoneEntryKey,
} from '../../games/broken-phone/broken-phone.engine';
import {
  GuessWhoAnswer,
  GuessWhoConfig,
  GuessWhoProposal,
  GuessWhoQuestionEntry,
} from '../../games/guess-who/guess-who.engine';
import { GuessWhoCharacter, GuessWhoDeckId } from '../../games/guess-who/guess-who.decks';

export type RemoteGuessWhoPhase = 'lobby' | 'playing' | 'confirm_guess' | 'round_over';

export interface RemoteGuessWhoSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'guess_who_duelist';
  word: string; // character.name
  category: string; // character.id
  updatedAt: number;
}

export interface RemoteGuessWhoState {
  roundNumber: number;
  phase: RemoteGuessWhoPhase;
  deck: GuessWhoDeckId;
  board: GuessWhoCharacter[];
  duelistAId: string;
  duelistBId: string;
  activeTurnPlayerId: string;
  questions: GuessWhoQuestionEntry[];
  /** Cantidad de caras sin descartar reportada por cada duelista (para tensión en vivo) */
  remainingCountByPlayer: Record<string, number>;
  proposal: GuessWhoProposal | null;
  winnerPlayerId: string | null;
  revealedSecrets?: Record<string, { characterId: string; characterName: string }> | null;
}

export type RemoteBrokenPhonePhase = 'lobby' | 'playing' | 'reveal';

export interface RemoteBrokenPhoneState {
  phase: RemoteBrokenPhonePhase;
  currentStep: number;
  totalSteps: number;
  stepKind: BrokenPhoneStepKind;
  timerEndsAt: number | null;
  timerSeconds: number;
  /** IDs de jugadores que ya enviaron su aporte en el paso actual (para barra de progreso) */
  submittedPlayerIds: string[];
  /** Mapa de aportes indexado por `${step}_${chainIndex}` (el autor se oculta en UI hasta 'reveal') */
  entries: Record<string, BrokenPhoneEntry>;
  /** Cursor sincronizado del carrusel tipo historia */
  revealChainIndex: number;
  revealStepIndex: number;
}

export type RemoteTabooPhase = 'lobby' | 'handoff' | 'playing' | 'turn_result';

export interface RemoteTabooSpeakerSecret {
  roundNumber: number;
  /** Secuencia de la tarjeta activa (`activeCardSeq`) para evitar mostrar tarjetas antiguas */
  round: number;
  playerId: string;
  uid: string;
  role: 'taboo_speaker';
  word: string;
  /** Lista de palabras prohibidas codificada con `encodeForbiddenList` */
  hint: string;
  categoryLabel: string;
  updatedAt: number;
}

export interface RemoteTabooState {
  roundNumber: number;
  phase: RemoteTabooPhase;
  speakerPlayerId: string;
  /** Identificador incremental de tarjeta para control de estado atómico (evita doble puntuación) */
  activeCardSeq: number;
  usedCardIds: string[];
  timerEndsAt: number | null;
  timerSeconds: number;
  hits: number;
  skips: number;
  taboos: number;
  maxSkipsPerTurn: number;
  tabooPenalty: boolean;
  lastAction: TabooActionLog | null;
  actionHistory: TabooActionLog[];
  lastTurnSummary: TabooTurnSummary | null;
}

export type RemoteCodenamesPhase = 'lobby' | 'clue' | 'guessing' | 'round_over';

export interface RemoteCodenamesLeaderSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'codenames_leader';
  /** Cadena compacta de roles ('R'|'B'|'N'|'A') guardada en el campo permitido `hint`. */
  hint: string;
  category: string; // 'red' | 'blue'
  updatedAt: number;
}

export interface RemoteCodenamesState {
  roundNumber: number;
  phase: RemoteCodenamesPhase;
  boardSize: CodenamesBoardSize;
  startingTeam: CodenamesTeam;
  activeTeam: CodenamesTeam;
  teamAssignments: Record<string, CodenamesTeam>;
  redLeaderId: string | null;
  blueLeaderId: string | null;
  teamWins: { red: number; blue: number };
  remainingRed: number;
  remainingBlue: number;
  cards: CodenamesBoardCard[];
  currentClue: CodenamesClue | null;
  clueHistory: CodenamesClue[];
  guessesRemaining: number;
  pendingGuessIndex: number | null;
  pendingGuessBy: string | null;
  winnerTeam: CodenamesTeam | null;
  winReason: 'all_found' | 'assassin' | null;
  /** Solo se rellena al finalizar la ronda para revelar el mapa completo */
  revealedKey?: string | null;
}

export type RemoteQuickTriviaPhase = 'lobby' | 'question' | 'reveal';

export interface RemoteQuickTriviaAnswer {
  optionIndex: number;
  remainingSeconds: number;
  doubled: boolean;
  usedFiftyFifty: boolean;
  submittedAt: number;
}

export interface RemoteQuickTriviaState {
  questionNumber: number;
  totalQuestions: number;
  phase: RemoteQuickTriviaPhase;
  playFormat: TriviaPlayFormat;
  teamAssignments: Record<string, TriviaTeamId>;
  teamScores: { A: number; B: number };
  currentQuestion: TriviaQuestion | null;
  usedQuestionIds: string[];
  timerEndsAt: number | null;
  timerSeconds: number;
  answersByPlayer: Record<string, RemoteQuickTriviaAnswer>;
  lifelinesBySide: Record<string, TriviaLifelinesUsage>;
  activeFiftyFiftyByPlayer: Record<string, number[]>;
  activeDoubleByPlayer: Record<string, boolean>;
  lastPointsByPlayer?: Record<string, number> | null;
}

export type RemoteStopPhase = 'lobby' | 'playing' | 'review' | 'round_result';

export interface RemoteStopRoundSummary {
  roundNumber: number;
  letter: string;
  stoppedByPlayerId: string | null;
  stoppedByName: string | null;
  pointsByPlayer: Record<string, number>;
}

export interface RemoteStopState {
  roundNumber: number;
  phase: RemoteStopPhase;
  letter: string;
  usedLetters: string[];
  categories: StopCategoryDef[];
  timerEndsAt: number | null;
  timerSeconds: number;
  stoppedByPlayerId: string | null;
  stoppedByName: string | null;
  answersByPlayer: Record<string, Record<string, string>>;
  readyPlayerIds: string[];
  filledCountByPlayer: Record<string, number>;
  reviewVotes: Record<string, Record<string, Record<string, boolean>>>;
  activeReviewCategoryIndex: number;
  pointsByPlayer?: Record<string, number> | null;
  lastRoundSummary?: RemoteStopRoundSummary | null;
}

export type RemoteTwentyQPhase = 'lobby' | 'playing' | 'round_result';

export interface RemoteTwentyQSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'guardian';
  word: string;
  categoryLabel: string;
  updatedAt: number;
}

export interface RemoteTwentyQState {
  roundNumber: number;
  phase: RemoteTwentyQPhase;
  guardianPlayerId: string;
  category: string;
  categoryLabel: string;
  categoryEmoji: string;
  maxQuestions: number;
  remainingQuestions: number;
  pendingQuestionText: string;
  pendingQuestionBy: string;
  history: TwentyQLogEntry[];
  guessed: boolean;
  winnerGuesserId: string | null;
  revealedWord?: string | null;
  pointsByPlayer?: Record<string, number> | null;
}

export type RemoteBigLiePhase = 'lobby' | 'writing' | 'voting' | 'reveal';

export interface RemoteBigLieSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'big_lie';
  ownOptionId: string | null;
  updatedAt: number;
}

export interface RemoteBigLieRevealedSummary {
  realAnswer: string;
  revealedOptions: BigLieRevealedOption[];
  pointsByPlayer: Record<string, number>;
  correctGuessByPlayer: Record<string, boolean>;
  fooledCountByPlayer: Record<string, number>;
}

export interface RemoteBigLieState {
  roundNumber: number;
  phase: RemoteBigLiePhase;
  category: string;
  categoryLabel: string;
  categoryEmoji: string;
  prompt: string;
  writtenPlayerIds: string[];
  submittedLies: Record<string, string>;
  publicOptions: BigLiePublicOption[];
  votes: Record<string, string>;
  votedPlayerIds: string[];
  timerEndsAt: number | null;
  timerSeconds: number;
  revealedSummary?: RemoteBigLieRevealedSummary | null;
}

export type RemoteFakeArtistPhase = 'lobby' | 'drawing' | 'voting' | 'last_chance' | 'round_result';

export interface RemoteFakeArtistSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'artist' | 'fake_artist';
  isImpostor: boolean;
  word: string | null;
  category: string;
  categoryLabel: string;
  updatedAt: number;
}

export interface RemoteFakeArtistRevealedSummary {
  winnerSide: FakeArtistWinnerSide;
  reason: string;
  secretWord: string;
  fakeArtistId: string;
  accusedPlayerId: string | null;
  isTie: boolean;
  lastChanceGuess?: string | null;
  lastChanceSuccess?: boolean;
  voteCounts: Record<string, number>;
  votes: Record<string, string>;
  pointsByPlayer: Record<string, number>;
}

export interface RemoteFakeArtistState {
  roundNumber: number;
  phase: RemoteFakeArtistPhase;
  category: string;
  categoryLabel: string;
  categoryEmoji: string;
  turnOrder: string[];
  playerColors: Record<string, string>;
  currentLap: number;
  maxLaps: number;
  activePlayerId: string | null;
  turnEndsAt: number | null;
  turnTimerSeconds: number;
  strokes: FakeArtistStroke[];
  votes: Record<string, string>;
  votedPlayerIds: string[];
  accusedPlayerId: string | null;
  lastChanceGuess?: string | null;
  lastChanceSubmitted?: boolean;
  revealedSummary?: RemoteFakeArtistRevealedSummary | null;
}

export type RemoteWavelengthPhase =
  | 'lobby'
  | 'psychic_clue'
  | 'team_guess'
  | 'counter_guess'
  | 'pre_reveal'
  | 'reveal';

export interface RemoteWavelengthSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  role: 'psychic';
  targetPosition: number;
  leftLabel: string;
  rightLabel: string;
  updatedAt: number;
}

export interface RemoteWavelengthRevealedSummary {
  targetPosition: number;
  guessPosition: number;
  points: 0 | 2 | 3 | 4;
  label: string;
  actualSideFromGuess: 'left' | 'right' | 'exact';
  rivalGuess: WavelengthSideGuess | null;
  rivalCorrect: boolean;
  rivalBonus: 0 | 1;
  activeTeamId: WavelengthTeamId;
}

export interface RemoteWavelengthState {
  roundNumber: number;
  phase: RemoteWavelengthPhase;
  activeTeamId: WavelengthTeamId;
  psychicPlayerId: string;
  leftLabel: string;
  rightLabel: string;
  category: string;
  categoryLabel: string;
  categoryEmoji: string;
  clue: string;
  dialValue: number;
  rivalGuess: WavelengthSideGuess | null;
  teamScores: { A: number; B: number; coop: number };
  teamAssignments: Record<string, WavelengthTeamId>;
  debateEndsAt: number | null;
  debateSecondsRemaining: number;
  revealedSummary?: RemoteWavelengthRevealedSummary | null;
}

export interface RemotePlayerInfo {
  id: string;
  name: string;
  claimedByUid: string | null;
  claimedByName?: string | null;
  tokens: number;
  timeline: HitsterTimelineCard[];
  score?: number;
  isMaster?: boolean;
  isLocalOnly?: boolean;
}

export type RemoteImpostorPhase = 'lobby' | 'clues' | 'voting' | 'last_chance' | 'round_result';

export interface RemoteImpostorPlayerSecret {
  roundNumber: number;
  playerId: string;
  uid: string;
  visibleRole: 'civilian' | 'impostor' | 'unknown';
  displayWord: string | null;
  categoryLabel: string;
  categoryEmoji: string;
  hintCategory?: string | null;
  hintLetter?: string | null;
  isDifferentWordMode: boolean;
  updatedAt: number;
}

export interface RemoteImpostorRevealedSummary {
  winnerSide: ImpostorWinnerSide;
  reason: string;
  secretWord: string;
  infiltrateWord?: string | null;
  impostorIds: string[];
  accusedPlayerId: string | null;
  isTie: boolean;
  lastChanceGuess?: string | null;
  lastChanceSuccess?: boolean;
  voteCounts: Record<string, number>;
  votes: Record<string, string>;
  pointsByPlayer: Record<string, number>;
}

export interface RemoteImpostorState {
  roundNumber: number;
  phase: RemoteImpostorPhase;
  category: string;
  categoryLabel: string;
  categoryEmoji: string;
  turnOrder: string[];
  currentClueRound: number;
  maxClueRounds: number;
  activeCluePlayerId: string | null;
  clues: ImpostorClueEntry[];
  votes: Record<string, string>;
  votedPlayerIds: string[];
  debateEndsAt: number | null;
  debateSecondsRemaining: number;
  accusedPlayerId: string | null;
  lastChanceGuess?: string | null;
  lastChanceSubmitted?: boolean;
  revealedSummary?: RemoteImpostorRevealedSummary | null;
}

export interface RemoteTurnPublicTrack {
  hasAudio: boolean;
  durationSeconds: number;
  title?: string;
  artist?: string;
  year?: number | string;
  albumArt?: string;
}

export interface RemoteTurnResolution {
  actualYear: number;
  activePlayerSuccess: boolean;
  winnerRivalId: string | null;
  loserRivalIds: string[];
}

export interface RemoteTurnState {
  roundNumber: number;
  activePlayerId: string;
  status: 'idle' | 'playing_song' | 'slot_chosen' | 'revealed';
  publicTrackInfo: RemoteTurnPublicTrack | null;
  activeGuesserSlot: number | null;
  slotChallenges: Record<number, string>; // { [slotIndex]: rivalPlayerId }
  resolutionSummary?: RemoteTurnResolution | null;
}

export interface RemoteRoomDoc {
  roomId: string;
  matchId: string;
  gameId: string;
  masterUid: string;
  masterPlayerId?: string | null;
  winnerPlayerId?: string | null;
  status: 'lobby' | 'playing' | 'ended';
  createdAt: number;
  updatedAt: number;
  config: HitsterConfig | ImpostorConfig | WavelengthConfig | FakeArtistConfig | BigLieConfig | TwentyQConfig | StopConfig | TriviaConfig | CodenamesConfig | TabooConfig | BrokenPhoneConfig | GuessWhoConfig | any;
  players: RemotePlayerInfo[];
  turn: RemoteTurnState;
  impostorState?: RemoteImpostorState | null;
  wavelengthState?: RemoteWavelengthState | null;
  fakeArtistState?: RemoteFakeArtistState | null;
  bigLieState?: RemoteBigLieState | null;
  twentyQState?: RemoteTwentyQState | null;
  stopState?: RemoteStopState | null;
  quickTriviaState?: RemoteQuickTriviaState | null;
  codenamesState?: RemoteCodenamesState | null;
  tabooState?: RemoteTabooState | null;
  brokenPhoneState?: RemoteBrokenPhoneState | null;
  guessWhoState?: RemoteGuessWhoState | null;
}

export interface SecretTurnData {
  allowedUid: string;
  previewUrl: string;
  title: string;
  artist: string;
  year: number;
}

const SESSION_STORAGE_KEY_PREFIX = 'hitster_remote_session_';

/** Tiempo máximo de inactividad antes de considerar la sala expirada (30 minutos) */
export const ROOM_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Limpia recursivamente cualquier campo con valor `undefined` para que Firestore no rechace la operación.
 * Firestore arroja un error crítico si encuentra algún valor `undefined` en documentos o colecciones.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as any;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as any;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as any)) {
      if (value !== undefined) {
        cleaned[key] = sanitizeForFirestore(value);
      }
    }
    return cleaned as T;
  }
  return data;
}

@Injectable({
  providedIn: 'root',
})
export class RemoteRoomService {
  private app?: FirebaseApp;
  private auth?: Auth;
  private firestore?: Firestore;

  readonly isConfigured = signal<boolean>(isFirebaseConfigured());
  readonly currentUserId = signal<string | null>(null);

  constructor() {
    if (this.isConfigured()) {
      this.initFirebase();
    }
  }

  /**
   * Inicializa Firebase si las credenciales están presentes.
   */
  private initFirebase(): void {
    try {
      this.app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
      this.auth = getAuth(this.app);
      this.firestore = getFirestore(this.app);

      onAuthStateChanged(this.auth, (user) => {
        this.currentUserId.set(user?.uid || null);
      });
    } catch (err) {
      console.warn('Firebase initialization error:', err);
    }
  }

  /**
   * Asegura que el cliente disponga de una sesión anónima con Firebase Auth.
   */
  async ensureAuth(): Promise<User> {
    if (!this.isConfigured()) {
      throw new Error(
        'Firebase no está configurado. Por favor ingresa tus credenciales en src/environments/firebase.config.ts'
      );
    }
    if (!this.auth) {
      this.initFirebase();
    }
    if (!this.auth) {
      throw new Error('No se pudo inicializar Firebase Auth');
    }

    if (this.auth.currentUser) {
      this.currentUserId.set(this.auth.currentUser.uid);
      return this.auth.currentUser;
    }

    const cred = await signInAnonymously(this.auth);
    this.currentUserId.set(cred.user.uid);
    return cred.user;
  }

  /**
   * Genera un código de sala corto (6 caracteres alfanuméricos legibles).
   */
  generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excluye 0, O, 1, I para evitar confusiones
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Guarda localmente en el dispositivo la sesión de jugador tomada.
   */
  saveClaimedSession(roomId: string, playerId: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(
          `${SESSION_STORAGE_KEY_PREFIX}${roomId.toUpperCase()}`,
          JSON.stringify({ playerId, timestamp: Date.now() })
        );
      } catch (e) {
        console.warn('Could not save local player session:', e);
      }
    }
  }

  /**
   * Recupera la sesión de jugador tomada previamente para esta sala.
   */
  getClaimedSession(roomId: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(
          `${SESSION_STORAGE_KEY_PREFIX}${roomId.toUpperCase()}`
        );
        if (!raw) return null;
        const data = JSON.parse(raw);
        return data?.playerId || null;
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Limpia la sesión de jugador guardada en este dispositivo.
   */
  clearClaimedSession(roomId: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(`${SESSION_STORAGE_KEY_PREFIX}${roomId.toUpperCase()}`);
      } catch {}
    }
  }

  /**
   * MASTER: Crea o sincroniza el documento de sala en Firestore.
   */
  async createOrUpdateRoom(
    roomId: string,
    match: MatchRecord<HitsterConfig, any>,
    playersData: RemotePlayerInfo[],
    turnState: RemoteTurnState,
    secretAudio?: SecretTurnData
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: match.gameId,
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : 'playing',
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: turnState,
    };

    // Verificar si existe para no sobreescribir createdAt
    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId = existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });

    // Si hay audio secreto para el turno, guardarlo en la subcolección privada
    if (secretAudio) {
      const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'secret_turn', 'current');
      await setDoc(secretRef, sanitizeForFirestore(secretAudio));
    }
  }

  /**
   * MASTER: Actualiza el estado del turno y opcionalmente el audio privado.
   */
  async updateMasterTurnState(
    roomId: string,
    turnState: RemoteTurnState,
    secretAudio?: SecretTurnData | null
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        turn: turnState,
        updatedAt: Date.now(),
      })
    );

    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'secret_turn', 'current');
    if (secretAudio) {
      await setDoc(secretRef, sanitizeForFirestore(secretAudio));
    } else if (secretAudio === null) {
      await setDoc(secretRef, {
        allowedUid: '',
        previewUrl: '',
        title: '',
        artist: '',
        year: 0,
      });
    }
  }

  /**
   * Verifica si una sala ha expirado por superar el tiempo límite de inactividad (30 min).
   */
  isRoomExpired(room: RemoteRoomDoc | null | undefined): boolean {
    if (!room) return false;
    const lastActive = room.updatedAt || room.createdAt || 0;
    return Date.now() - lastActive > ROOM_INACTIVITY_TIMEOUT_MS;
  }

  /**
   * MASTER: Finaliza la sala remota (por victoria o abandono de partida).
   */
  async endRoom(roomId: string, winnerPlayerId?: string | null): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          status: 'ended',
          winnerPlayerId: winnerPlayerId || null,
          updatedAt: Date.now(),
        })
      );
    } catch (err) {
      console.warn('Error al finalizar sala remota en Firestore:', err);
    }
  }

  /**
   * MASTER: Actualiza la lista completa de jugadores (puntajes, fichas, timelines).
   */
  async updateRoomPlayers(roomId: string, players: RemotePlayerInfo[]): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        players,
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * MASTER: Asigna qué jugador de la partida es el Master (Anfitrión).
   */
  async setMasterPlayer(roomId: string, playerId: string): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;

    const data = snap.data() as RemoteRoomDoc;
    const players = [...(data.players || [])];

    players.forEach((p) => {
      if (p.id === playerId) {
        p.isMaster = true;
        p.claimedByUid = user.uid;
        p.claimedByName = p.name;
        p.isLocalOnly = false;
      } else if (p.isMaster || p.claimedByUid === user.uid) {
        p.isMaster = false;
        p.claimedByUid = null;
        p.claimedByName = null;
      }
    });

    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        masterPlayerId: playerId,
        players,
        updatedAt: Date.now(),
      })
    );

    this.saveClaimedSession(cleanRoomId, playerId);
  }

  /**
   * MASTER: Alterna si un jugador que no pudo conectarse juega en modo Local (en el dispositivo del Master).
   */
  async togglePlayerLocalOnly(roomId: string, playerId: string, isLocalOnly: boolean): Promise<void> {
    await this.ensureAuth();
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;

    const data = snap.data() as RemoteRoomDoc;
    const players = [...(data.players || [])];

    const target = players.find((p) => p.id === playerId);
    if (target) {
      target.isLocalOnly = isLocalOnly;
      if (isLocalOnly) {
        if (!target.isMaster) {
          target.claimedByUid = null;
          target.claimedByName = null;
        }
      }
    }

    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        players,
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * CLIENTE: Obtiene los datos de una sala una sola vez.
   */
  async getRoomData(roomId: string): Promise<RemoteRoomDoc | null> {
    await this.ensureAuth();
    if (!this.firestore) return null;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return null;
    return snap.data() as RemoteRoomDoc;
  }

  /**
   * CLIENTE: Escucha reactiva en tiempo real al documento de la sala.
   */
  listenToRoom(roomId: string, onUpdate: (room: RemoteRoomDoc) => void): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    return onSnapshot(
      roomRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(snapshot.data() as RemoteRoomDoc);
        }
      },
      (err) => {
        console.error('Error listening to room snapshot:', err);
      }
    );
  }

  /**
   * CLIENTE / MASTER: Escucha reactiva a los metadatos y audio secreto del turno actual.
   */
  listenToSecretTurn(roomId: string, onUpdate: (secret: SecretTurnData | null) => void): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'secret_turn', 'current');

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(snapshot.data() as SecretTurnData);
        } else {
          onUpdate(null);
        }
      },
      (err) => {
        // Si no tiene permiso de lectura (porque no es el jugador activo), Firestore lanzará error aquí
        onUpdate(null);
      }
    );
  }

  /**
   * CLIENTE: Reclama un asiento de jugador mediante una transacción atómica.
   */
  async claimPlayerSeat(
    roomId: string,
    playerId: string,
    playerName: string
  ): Promise<{ success: boolean; message?: string }> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const roomSnap = await transaction.get(roomRef);
        if (!roomSnap.exists()) {
          throw new Error('La sala ya no existe.');
        }

        const data = roomSnap.data() as RemoteRoomDoc;
        const players = [...(data.players || [])];
        const targetPlayer = players.find((p) => p.id === playerId);

        if (!targetPlayer) {
          throw new Error('El jugador no pertenece a esta partida.');
        }

        if (targetPlayer.isMaster && user.uid !== data.masterUid) {
          throw new Error(`"${targetPlayer.name}" es el Anfitrión (Master) y juega en la mesa principal.`);
        }

        if (targetPlayer.isLocalOnly) {
          throw new Error(`"${targetPlayer.name}" está configurado para jugar localmente en la mesa principal.`);
        }

        // Si ya está reclamado por otro UID diferente
        if (targetPlayer.claimedByUid && targetPlayer.claimedByUid !== user.uid) {
          throw new Error(
            `El jugador "${targetPlayer.name}" ya fue seleccionado por otro dispositivo.`
          );
        }

        // Liberar cualquier otro jugador que este mismo usuario tuviera reclamado en la sala
        players.forEach((p) => {
          if (p.claimedByUid === user.uid && p.id !== playerId) {
            p.claimedByUid = null;
            p.claimedByName = null;
          }
        });

        // Asignar el asiento
        targetPlayer.claimedByUid = user.uid;
        targetPlayer.claimedByName = playerName;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            players,
            updatedAt: Date.now(),
          })
        );
      });

      this.saveClaimedSession(cleanRoomId, playerId);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Error al seleccionar jugador.',
      };
    }
  }

  /**
   * CLIENTE: Libera el asiento de jugador para que otro dispositivo pueda tomarlo.
   */
  async releasePlayerSeat(roomId: string, playerId: string): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) return;

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const roomSnap = await transaction.get(roomRef);
        if (!roomSnap.exists()) return;

        const data = roomSnap.data() as RemoteRoomDoc;
        const players = [...(data.players || [])];
        const targetPlayer = players.find((p) => p.id === playerId);

        if (targetPlayer && targetPlayer.claimedByUid === user.uid) {
          targetPlayer.claimedByUid = null;
          targetPlayer.claimedByName = null;
          transaction.update(
            roomRef,
            sanitizeForFirestore({
              players,
              updatedAt: Date.now(),
            })
          );
        }
      });
    } catch (err) {
      console.warn('Error releasing player seat:', err);
    } finally {
      this.clearClaimedSession(cleanRoomId);
    }
  }

  /**
   * JUGADOR ACTIVO: Envía la selección de ranura en su línea de tiempo.
   */
  async submitActiveGuesserSlot(roomId: string, slotIdx: number | null): Promise<void> {
    await this.ensureAuth();
    if (!this.firestore) return;

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const roomSnap = await getDoc(roomRef);
    if (!roomSnap.exists()) return;

    const room = roomSnap.data() as RemoteRoomDoc;
    const currentTurn = room.turn;

    // Si se deselecciona o selecciona nueva ranura, limpiamos cualquier desafío en la misma ranura
    const challenges = { ...(currentTurn.slotChallenges || {}) };
    if (slotIdx !== null && challenges[slotIdx]) {
      delete challenges[slotIdx];
    }

    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'turn.activeGuesserSlot': slotIdx,
        'turn.status': slotIdx !== null ? 'slot_chosen' : 'playing_song',
        'turn.slotChallenges': challenges,
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * RIVAL: Envía o actualiza un desafío con ficha Hitster en una ranura del timeline del activo.
   */
  async submitSlotChallenge(
    roomId: string,
    slotIdx: number,
    rivalPlayerId: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const roomSnap = await transaction.get(roomRef);
        if (!roomSnap.exists()) throw new Error('Sala no encontrada');

        const room = roomSnap.data() as RemoteRoomDoc;
        const turn = room.turn;

        if (turn.activeGuesserSlot === null) {
          throw new Error('El jugador en turno aún no ha colocado su canción.');
        }

        if (turn.activeGuesserSlot === slotIdx) {
          throw new Error('No puedes desafiar en la misma ranura que el jugador activo.');
        }

        const challenges = { ...(turn.slotChallenges || {}) };

        // Un rival solo puede desafiar una vez por turno: removerlo de otra ranura si ya desafió
        for (const [s, pId] of Object.entries(challenges)) {
          if (pId === rivalPlayerId) {
            delete challenges[Number(s)];
          }
        }

        challenges[slotIdx] = rivalPlayerId;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'turn.slotChallenges': challenges,
            updatedAt: Date.now(),
          })
        );
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al desafiar' };
    }
  }

  /**
   * RIVAL: Cancela su desafío en una ranura.
   */
  async removeSlotChallenge(roomId: string, slotIdx: number): Promise<void> {
    await this.ensureAuth();
    if (!this.firestore) return;

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const roomSnap = await getDoc(roomRef);
    if (!roomSnap.exists()) return;

    const room = roomSnap.data() as RemoteRoomDoc;
    const challenges = { ...(room.turn.slotChallenges || {}) };
    delete challenges[slotIdx];

    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'turn.slotChallenges': challenges,
        updatedAt: Date.now(),
      })
    );
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "EL IMPOSTOR"
  // ==============================================================

  /**
   * MASTER: Crea o actualiza una sala privada para El Impostor.
   */
  async createOrUpdateImpostorRoom(
    roomId: string,
    match: MatchRecord<ImpostorConfig, any>,
    playersData: RemotePlayerInfo[],
    impostorState: RemoteImpostorState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: impostorState.roundNumber,
      activePlayerId: impostorState.activeCluePlayerId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'impostor',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      impostorState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  /**
   * MASTER: Cambia el estado de la sala (ej. de 'lobby' a 'playing').
   */
  async setRoomStatus(roomId: string, status: 'lobby' | 'playing' | 'ended'): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        status,
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * MASTER: Actualiza el estado de la ronda de El Impostor.
   */
  async updateImpostorState(
    roomId: string,
    impostorState: RemoteImpostorState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      impostorState,
      updatedAt: Date.now(),
    };
    if (players) {
      payload['players'] = players;
    }
    if (status) {
      payload['status'] = status;
    }

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  /**
   * MASTER: Escribe el rol/palabra privada de un jugador en su subdocumento seguro.
   */
  async writeImpostorPlayerSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteImpostorPlayerSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  /**
   * CLIENTE: Escucha únicamente su propio rol/palabra secreta en El Impostor.
   */
  listenToMyImpostorSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteImpostorPlayerSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(snapshot.data() as RemoteImpostorPlayerSecret);
        } else {
          onUpdate(null);
        }
      },
      () => {
        onUpdate(null);
      }
    );
  }

  /**
   * CLIENTE / MASTER: Envía una pista escrita en el turno correspondiente (avanzando el turno).
   */
  async submitImpostorClue(
    roomId: string,
    entry: ImpostorClueEntry
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const state = room.impostorState;
        if (!state || state.phase !== 'clues') {
          throw new Error('La fase de pistas no está activa.');
        }

        const nextClues = [...(state.clues || []), entry];
        const turnOrder = state.turnOrder || [];
        const currentIdx = turnOrder.indexOf(entry.playerId);
        let nextClueRound = state.currentClueRound || 1;
        let nextActiveId: string | null = state.activeCluePlayerId;

        if (currentIdx >= 0 && turnOrder.length > 0) {
          if (currentIdx + 1 < turnOrder.length) {
            nextActiveId = turnOrder[currentIdx + 1];
          } else if (nextClueRound < (state.maxClueRounds || 1)) {
            nextClueRound += 1;
            nextActiveId = turnOrder[0];
          } else {
            // Se completaron todas las vueltas de pistas
            nextActiveId = null;
          }
        }

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'impostorState.clues': nextClues,
            'impostorState.currentClueRound': nextClueRound,
            'impostorState.activeCluePlayerId': nextActiveId,
            updatedAt: Date.now(),
          })
        );
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar la pista' };
    }
  }

  /**
   * CLIENTE / MASTER: Registra un voto secreto durante la fase de votación.
   */
  async submitImpostorVote(
    roomId: string,
    voterPlayerId: string,
    targetPlayerId: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const state = room.impostorState;
        if (!state || state.phase !== 'voting') {
          throw new Error('La votación no está abierta en este momento.');
        }

        const votes = { ...(state.votes || {}) };
        votes[voterPlayerId] = targetPlayerId;
        const votedPlayerIds = Object.keys(votes);

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'impostorState.votes': votes,
            'impostorState.votedPlayerIds': votedPlayerIds,
            updatedAt: Date.now(),
          })
        );
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al registrar el voto' };
    }
  }

  /**
   * CLIENTE (Impostor atrapado): Envía su intento de Última Oportunidad para adivinar la palabra secreta.
   */
  async submitImpostorLastChanceGuess(
    roomId: string,
    guess: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          'impostorState.lastChanceGuess': guess.trim(),
          'impostorState.lastChanceSubmitted': true,
          updatedAt: Date.now(),
        })
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar el intento' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "LONGITUD DE ONDA" (WAVELENGTH)
  // ==============================================================

  /**
   * MASTER: Crea o actualiza una sala privada para Longitud de Onda.
   */
  async createOrUpdateWavelengthRoom(
    roomId: string,
    match: MatchRecord<WavelengthConfig, any>,
    playersData: RemotePlayerInfo[],
    wavelengthState: RemoteWavelengthState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: wavelengthState.roundNumber,
      activePlayerId: wavelengthState.psychicPlayerId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'wavelength',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      wavelengthState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  /**
   * MASTER: Actualiza el estado general de la ronda de Longitud de Onda.
   */
  async updateWavelengthState(
    roomId: string,
    wavelengthState: RemoteWavelengthState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      wavelengthState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  /**
   * MASTER: Escribe la posición objetivo secreta para el Psíquico de la ronda.
   */
  async writeWavelengthPsychicSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteWavelengthSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  /**
   * CLIENTE: Escucha su propio secreto de Psíquico en Longitud de Onda.
   */
  listenToMyWavelengthSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteWavelengthSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteWavelengthSecret;
          onUpdate(data?.role === 'psychic' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  /**
   * PSÍQUICO: Envía la pista y avanza la sala a la fase de mover la aguja.
   */
  async submitWavelengthClue(roomId: string, clue: string): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'wavelengthState.clue': clue.trim(),
        'wavelengthState.phase': 'team_guess',
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * EQUIPO ACTIVO / MASTER: Sincroniza la posición de la aguja del dial en tiempo real.
   */
  async updateWavelengthDial(roomId: string, dialValue: number): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'wavelengthState.dialValue': dialValue,
        updatedAt: Date.now(),
      })
    );
  }

  /**
   * EQUIPO RIVAL: Envía la contra-predicción de Izquierda o Derecha.
   */
  async submitWavelengthCounterGuess(
    roomId: string,
    side: WavelengthSideGuess
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'wavelengthState.rivalGuess': side,
        'wavelengthState.phase': 'pre_reveal',
        updatedAt: Date.now(),
      })
    );
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "FALSO ARTISTA" (FAKE ARTIST)
  // ==============================================================

  async createOrUpdateFakeArtistRoom(
    roomId: string,
    match: MatchRecord<FakeArtistConfig, any>,
    playersData: RemotePlayerInfo[],
    fakeArtistState: RemoteFakeArtistState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: fakeArtistState.roundNumber,
      activePlayerId: fakeArtistState.activePlayerId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'fake-artist',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      fakeArtistState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateFakeArtistState(
    roomId: string,
    fakeArtistState: RemoteFakeArtistState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      fakeArtistState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeFakeArtistPlayerSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteFakeArtistSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyFakeArtistSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteFakeArtistSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteFakeArtistSecret;
          onUpdate(data?.role === 'artist' || data?.role === 'fake_artist' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  /**
   * Añade de forma atómica el trazo continuo del jugador en turno y avanza automáticamente
   * al siguiente artista (o pasa a votación al terminar las vueltas).
   */
  async submitFakeArtistStroke(
    roomId: string,
    stroke: FakeArtistStroke
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.fakeArtistState;
        if (!st || st.phase !== 'drawing') {
          throw new Error('La fase de dibujo no está activa.');
        }

        const nextStrokes = [...(st.strokes || []), stroke];
        const order = st.turnOrder || [];
        const idx = order.indexOf(stroke.playerId);
        let nextLap = st.currentLap || 1;
        let nextActiveId: string | null = st.activePlayerId;
        let nextPhase: RemoteFakeArtistPhase = 'drawing';
        let nextTurnEndsAt: number | null = st.turnTimerSeconds > 0
          ? Date.now() + st.turnTimerSeconds * 1000
          : null;

        if (idx >= 0 && order.length > 0) {
          if (idx + 1 < order.length) {
            nextActiveId = order[idx + 1];
          } else if (nextLap < (st.maxLaps || 2)) {
            nextLap += 1;
            nextActiveId = order[0];
          } else {
            nextActiveId = null;
            nextPhase = 'voting';
            nextTurnEndsAt = null;
          }
        }

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'fakeArtistState.strokes': nextStrokes,
            'fakeArtistState.currentLap': nextLap,
            'fakeArtistState.activePlayerId': nextActiveId,
            'fakeArtistState.phase': nextPhase,
            'fakeArtistState.turnEndsAt': nextTurnEndsAt,
            updatedAt: Date.now(),
          })
        );
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar trazo' };
    }
  }

  async submitFakeArtistVote(
    roomId: string,
    voterPlayerId: string,
    targetPlayerId: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.fakeArtistState;
        if (!st || st.phase !== 'voting') {
          throw new Error('La votación no está abierta.');
        }

        const votes = { ...(st.votes || {}) };
        votes[voterPlayerId] = targetPlayerId;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'fakeArtistState.votes': votes,
            'fakeArtistState.votedPlayerIds': Object.keys(votes),
            updatedAt: Date.now(),
          })
        );
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al registrar voto' };
    }
  }

  async submitFakeArtistLastChanceGuess(
    roomId: string,
    guess: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          'fakeArtistState.lastChanceGuess': guess.trim(),
          'fakeArtistState.lastChanceSubmitted': true,
          updatedAt: Date.now(),
        })
      );
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar intento' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "LA GRAN MENTIRA" (BIG LIE)
  // ==============================================================

  async createOrUpdateBigLieRoom(
    roomId: string,
    match: MatchRecord<BigLieConfig, any>,
    playersData: RemotePlayerInfo[],
    bigLieState: RemoteBigLieState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: bigLieState.roundNumber,
      activePlayerId: playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'big-lie',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      bigLieState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateBigLieState(
    roomId: string,
    bigLieState: RemoteBigLieState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      bigLieState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeBigLiePlayerSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteBigLieSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyBigLieSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteBigLieSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteBigLieSecret;
          onUpdate(data?.role === 'big_lie' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  async submitBigLieText(
    roomId: string,
    playerId: string,
    text: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.bigLieState;
        if (!st || st.phase !== 'writing') {
          throw new Error('La fase de escribir mentiras no está activa.');
        }

        const submittedLies = { ...(st.submittedLies || {}) };
        submittedLies[playerId] = text.trim();
        const writtenPlayerIds = Object.keys(submittedLies);

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'bigLieState.submittedLies': submittedLies,
            'bigLieState.writtenPlayerIds': writtenPlayerIds,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar la mentira' };
    }
  }

  async submitBigLieVote(
    roomId: string,
    voterPlayerId: string,
    optionId: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.bigLieState;
        if (!st || st.phase !== 'voting') {
          throw new Error('La votación no está abierta.');
        }

        const votes = { ...(st.votes || {}) };
        votes[voterPlayerId] = optionId;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'bigLieState.votes': votes,
            'bigLieState.votedPlayerIds': Object.keys(votes),
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al votar' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "20 PREGUNTAS"
  // ==============================================================

  async createOrUpdateTwentyQRoom(
    roomId: string,
    match: MatchRecord<TwentyQConfig, any>,
    playersData: RemotePlayerInfo[],
    twentyQState: RemoteTwentyQState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: twentyQState.roundNumber,
      activePlayerId: twentyQState.guardianPlayerId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'twenty-questions',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      twentyQState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateTwentyQState(
    roomId: string,
    twentyQState: RemoteTwentyQState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      twentyQState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeTwentyQGuardianSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteTwentyQSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyTwentyQSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteTwentyQSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteTwentyQSecret;
          onUpdate(data?.role === 'guardian' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  async submitTwentyQPendingQuestion(
    roomId: string,
    questionText: string,
    askedByName: string
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    await updateDoc(
      roomRef,
      sanitizeForFirestore({
        'twentyQState.pendingQuestionText': questionText.trim(),
        'twentyQState.pendingQuestionBy': askedByName,
        updatedAt: Date.now(),
      })
    );
  }

  async recordTwentyQAnswer(
    roomId: string,
    answer: TwentyQAnswerType,
    questionText?: string,
    askedByName?: string
  ): Promise<{ success: boolean; remaining?: number; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      let finalRemaining = 0;
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.twentyQState;
        if (!st || st.phase !== 'playing') {
          throw new Error('La ronda no está activa.');
        }

        const history = [...(st.history || [])];
        const nextNum = history.filter((h) => h.answer !== 'guessed').length + 1;
        const qText = (questionText ?? st.pendingQuestionText ?? '').trim();

        const entry: TwentyQLogEntry = {
          id: 'tq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
          number: answer === 'guessed' ? nextNum : nextNum,
          question: qText || (answer === 'guessed' ? 'Palabra adivinada' : `Pregunta #${nextNum}`),
          answer,
          askedByName: askedByName || st.pendingQuestionBy || undefined,
          timestamp: Date.now(),
        };
        history.push(entry);

        const used = history.filter((h) => h.answer !== 'guessed').length;
        finalRemaining = Math.max(0, (st.maxQuestions || 20) - used);

        const updates: Record<string, any> = {
          'twentyQState.history': history,
          'twentyQState.remainingQuestions': finalRemaining,
          'twentyQState.pendingQuestionText': '',
          'twentyQState.pendingQuestionBy': '',
          updatedAt: Date.now(),
        };
        if (answer === 'guessed') {
          updates['twentyQState.guessed'] = true;
        }

        transaction.update(roomRef, sanitizeForFirestore(updates));
      });
      return { success: true, remaining: finalRemaining };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al registrar respuesta' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "STOP" (BASTA / TUTTI FRUTTI)
  // ==============================================================

  async createOrUpdateStopRoom(
    roomId: string,
    match: MatchRecord<StopConfig, any>,
    playersData: RemotePlayerInfo[],
    stopState: RemoteStopState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: stopState.roundNumber,
      activePlayerId: playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'stop',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      stopState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateStopState(
    roomId: string,
    stopState: RemoteStopState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      stopState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async updateStopProgress(
    roomId: string,
    playerId: string,
    filledCount: number
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          [`stopState.filledCountByPlayer.${playerId}`]: filledCount,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // No bloquear la escritura si el snapshot está cambiando
    }
  }

  async submitStopAnswers(
    roomId: string,
    playerId: string,
    answers: Record<string, string>,
    markReady = true
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.stopState;
        if (!st || (st.phase !== 'playing' && st.phase !== 'review')) {
          return;
        }

        const answersByPlayer = { ...(st.answersByPlayer || {}) };
        answersByPlayer[playerId] = { ...answers };

        const filledCount = Object.values(answers).filter((v) => (v || '').trim().length > 0).length;
        const filledCountByPlayer = { ...(st.filledCountByPlayer || {}) };
        filledCountByPlayer[playerId] = filledCount;

        const readySet = new Set(st.readyPlayerIds || []);
        if (markReady) readySet.add(playerId);

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'stopState.answersByPlayer': answersByPlayer,
            'stopState.filledCountByPlayer': filledCountByPlayer,
            'stopState.readyPlayerIds': Array.from(readySet),
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al guardar respuestas' };
    }
  }

  async triggerStopRound(
    roomId: string,
    playerId: string | null,
    playerName: string,
    answers?: Record<string, string>
  ): Promise<{ success: boolean; alreadyStopped?: boolean; stoppedByName?: string; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      let alreadyStopped = false;
      let stoppedByName = playerName;

      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.stopState;
        if (!st) throw new Error('Estado de Stop no disponible.');

        const answersByPlayer = { ...(st.answersByPlayer || {}) };
        const filledCountByPlayer = { ...(st.filledCountByPlayer || {}) };
        const readySet = new Set(st.readyPlayerIds || []);

        if (playerId && answers) {
          answersByPlayer[playerId] = { ...answers };
          filledCountByPlayer[playerId] = Object.values(answers).filter(
            (v) => (v || '').trim().length > 0
          ).length;
          readySet.add(playerId);
        }

        const updates: Record<string, any> = {
          'stopState.answersByPlayer': answersByPlayer,
          'stopState.filledCountByPlayer': filledCountByPlayer,
          'stopState.readyPlayerIds': Array.from(readySet),
          updatedAt: Date.now(),
        };

        if (st.phase === 'playing') {
          updates['stopState.phase'] = 'review';
          updates['stopState.stoppedByPlayerId'] = playerId || null;
          updates['stopState.stoppedByName'] = playerName;
          updates['stopState.timerEndsAt'] = null;
          updates['stopState.activeReviewCategoryIndex'] = 0;
        } else {
          alreadyStopped = true;
          stoppedByName = st.stoppedByName || playerName;
        }

        transaction.update(roomRef, sanitizeForFirestore(updates));
      });

      return { success: true, alreadyStopped, stoppedByName };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al pulsar STOP' };
    }
  }

  async submitStopReviewVote(
    roomId: string,
    categoryId: string,
    targetPlayerId: string,
    voterPlayerId: string,
    approve: boolean | null
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.stopState;
        if (!st || st.phase !== 'review') {
          throw new Error('La fase de revisión no está activa.');
        }

        const reviewVotes = { ...(st.reviewVotes || {}) };
        const catVotes = { ...(reviewVotes[categoryId] || {}) };
        const targetVotes = { ...(catVotes[targetPlayerId] || {}) };

        if (approve === null) {
          delete targetVotes[voterPlayerId];
        } else {
          targetVotes[voterPlayerId] = approve;
        }

        catVotes[targetPlayerId] = targetVotes;
        reviewVotes[categoryId] = catVotes;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'stopState.reviewVotes': reviewVotes,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al registrar voto' };
    }
  }

  async setStopReviewCategoryIndex(roomId: string, index: number): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          'stopState.activeReviewCategoryIndex': index,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // ignore non-critical sync error
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "TRIVIA RÁPIDA"
  // ==============================================================

  async createOrUpdateQuickTriviaRoom(
    roomId: string,
    match: MatchRecord<TriviaConfig, any>,
    playersData: RemotePlayerInfo[],
    quickTriviaState: RemoteQuickTriviaState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: quickTriviaState.questionNumber,
      activePlayerId: playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'quick-trivia',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      quickTriviaState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateQuickTriviaState(
    roomId: string,
    quickTriviaState: RemoteQuickTriviaState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      quickTriviaState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async useQuickTriviaLifeline(
    roomId: string,
    playerId: string,
    sideKey: string,
    kind: 'fiftyFifty' | 'doublePoints',
    eliminatedIndices: number[] = []
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.quickTriviaState;
        if (!st || st.phase !== 'question') {
          throw new Error('No hay pregunta activa.');
        }

        const lifelinesBySide = { ...(st.lifelinesBySide || {}) };
        const current = lifelinesBySide[sideKey] || { fiftyFiftyLeft: 0, doubleLeft: 0 };

        if (kind === 'fiftyFifty') {
          if (st.activeFiftyFiftyByPlayer?.[playerId]?.length) return;
          if (current.fiftyFiftyLeft <= 0) {
            throw new Error('Sin comodín 50/50 disponible.');
          }
          lifelinesBySide[sideKey] = {
            ...current,
            fiftyFiftyLeft: current.fiftyFiftyLeft - 1,
          };
          const activeFifty = { ...(st.activeFiftyFiftyByPlayer || {}) };
          activeFifty[playerId] = eliminatedIndices;
          transaction.update(
            roomRef,
            sanitizeForFirestore({
              'quickTriviaState.lifelinesBySide': lifelinesBySide,
              'quickTriviaState.activeFiftyFiftyByPlayer': activeFifty,
              updatedAt: Date.now(),
            })
          );
        } else {
          if (st.activeDoubleByPlayer?.[playerId]) return;
          if (current.doubleLeft <= 0) {
            throw new Error('Sin comodín x2 disponible.');
          }
          lifelinesBySide[sideKey] = {
            ...current,
            doubleLeft: current.doubleLeft - 1,
          };
          const activeDouble = { ...(st.activeDoubleByPlayer || {}) };
          activeDouble[playerId] = true;
          transaction.update(
            roomRef,
            sanitizeForFirestore({
              'quickTriviaState.lifelinesBySide': lifelinesBySide,
              'quickTriviaState.activeDoubleByPlayer': activeDouble,
              updatedAt: Date.now(),
            })
          );
        }
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al usar comodín' };
    }
  }

  async submitQuickTriviaAnswer(
    roomId: string,
    playerId: string,
    optionIndex: number,
    remainingSeconds: number
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.quickTriviaState;
        if (!st || st.phase !== 'question') {
          throw new Error('La pregunta ya cerró.');
        }

        const answersByPlayer = { ...(st.answersByPlayer || {}) };
        if (answersByPlayer[playerId]) return;

        answersByPlayer[playerId] = {
          optionIndex,
          remainingSeconds: Math.max(0, Math.round(remainingSeconds)),
          doubled: !!st.activeDoubleByPlayer?.[playerId],
          usedFiftyFifty: !!(st.activeFiftyFiftyByPlayer?.[playerId]?.length),
          submittedAt: Date.now(),
        };

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'quickTriviaState.answersByPlayer': answersByPlayer,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar respuesta' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "CÓDIGO SECRETO"
  // ==============================================================

  async createOrUpdateCodenamesRoom(
    roomId: string,
    match: MatchRecord<CodenamesConfig, any>,
    playersData: RemotePlayerInfo[],
    codenamesState: RemoteCodenamesState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: codenamesState.roundNumber,
      activePlayerId: codenamesState.redLeaderId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'codenames',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      codenamesState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateCodenamesState(
    roomId: string,
    codenamesState: RemoteCodenamesState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      codenamesState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeCodenamesLeaderSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteCodenamesLeaderSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyCodenamesSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteCodenamesLeaderSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteCodenamesLeaderSecret;
          onUpdate(data?.role === 'codenames_leader' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  async submitCodenamesClue(
    roomId: string,
    clue: CodenamesClue,
    guessesAllowed: number
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.codenamesState;
        if (!st || st.phase !== 'clue') throw new Error('No es momento de dar pista.');

        const history = [...(st.clueHistory || []), clue];
        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'codenamesState.phase': 'guessing',
            'codenamesState.currentClue': clue,
            'codenamesState.clueHistory': history,
            'codenamesState.guessesRemaining': guessesAllowed,
            'codenamesState.pendingGuessIndex': null,
            'codenamesState.pendingGuessBy': null,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar pista' };
    }
  }

  async submitCodenamesPendingGuess(
    roomId: string,
    cardIndex: number,
    playerName: string
  ): Promise<{ success: boolean; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.codenamesState;
        if (!st || st.phase !== 'guessing') return;
        const card = st.cards?.[cardIndex];
        if (!card || card.revealed) return;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'codenamesState.pendingGuessIndex': cardIndex,
            'codenamesState.pendingGuessBy': playerName,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al seleccionar carta' };
    }
  }

  async passCodenamesTurn(roomId: string): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as RemoteRoomDoc;
        const st = room.codenamesState;
        if (!st || st.phase !== 'guessing') return;
        const nextTeam: CodenamesTeam = st.activeTeam === 'red' ? 'blue' : 'red';
        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'codenamesState.phase': 'clue',
            'codenamesState.activeTeam': nextTeam,
            'codenamesState.guessesRemaining': 0,
            'codenamesState.pendingGuessIndex': null,
            'codenamesState.pendingGuessBy': null,
            updatedAt: Date.now(),
          })
        );
      });
    } catch {
      // non-fatal
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "PALABRAS PROHIBIDAS" (TABÚ)
  // ==============================================================

  async createOrUpdateTabooRoom(
    roomId: string,
    match: MatchRecord<TabooConfig, any>,
    playersData: RemotePlayerInfo[],
    tabooState: RemoteTabooState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: tabooState.roundNumber,
      activePlayerId: tabooState.speakerPlayerId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'taboo',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      tabooState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateTabooState(
    roomId: string,
    tabooState: RemoteTabooState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      tabooState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeTabooSpeakerSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteTabooSpeakerSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyTabooSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteTabooSpeakerSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteTabooSpeakerSecret;
          onUpdate(data?.role === 'taboo_speaker' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  /**
   * Acción atómica (runTransaction) para registrar Acierto, Omitir o Infracción.
   * Valida `activeCardSeq === expectedCardSeq` para garantizar que jamás ocurra doble puntuación.
   */
  async performTabooAction(
    roomId: string,
    expectedCardSeq: number,
    action: TabooActionKind,
    actorName: string,
    resolvedWord = ''
  ): Promise<{ applied: boolean; reason?: string; nextCardSeq?: number }> {
    await this.ensureAuth();
    if (!this.firestore) return { applied: false, reason: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      let resultInfo: { applied: boolean; reason?: string; nextCardSeq?: number } = {
        applied: false,
      };

      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.tabooState;
        if (!st || st.phase !== 'playing') {
          resultInfo = { applied: false, reason: 'El turno no está activo.' };
          return;
        }

        const outcome = applyAtomicTabooAction({
          activeCardSeq: st.activeCardSeq,
          expectedCardSeq,
          action,
          hits: st.hits || 0,
          skips: st.skips || 0,
          taboos: st.taboos || 0,
          maxSkipsPerTurn: st.maxSkipsPerTurn ?? 0,
          tabooPenalty: st.tabooPenalty ?? true,
        });

        if (!outcome.applied) {
          resultInfo = { applied: false, reason: outcome.reason };
          return;
        }

        const logEntry: TabooActionLog = {
          seq: expectedCardSeq,
          word: resolvedWord || '',
          action,
          byName: actorName,
        };
        const actionHistory = [...(st.actionHistory || []), logEntry];

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'tabooState.activeCardSeq': outcome.nextCardSeq,
            'tabooState.hits': outcome.hits,
            'tabooState.skips': outcome.skips,
            'tabooState.taboos': outcome.taboos,
            'tabooState.lastAction': logEntry,
            'tabooState.actionHistory': actionHistory,
            updatedAt: Date.now(),
          })
        );

        resultInfo = { applied: true, nextCardSeq: outcome.nextCardSeq };
      });

      return resultInfo;
    } catch (err: any) {
      return { applied: false, reason: err?.message || 'Error al registrar acción' };
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "TELÉFONO DESCOMPUESTO"
  // ==============================================================

  async createOrUpdateBrokenPhoneRoom(
    roomId: string,
    match: MatchRecord<BrokenPhoneConfig, any>,
    playersData: RemotePlayerInfo[],
    brokenPhoneState: RemoteBrokenPhoneState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: brokenPhoneState.currentStep + 1,
      activePlayerId: playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'broken-phone',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      brokenPhoneState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateBrokenPhoneState(
    roomId: string,
    brokenPhoneState: RemoteBrokenPhoneState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      brokenPhoneState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async submitBrokenPhoneEntry(
    roomId: string,
    entry: BrokenPhoneEntry
  ): Promise<{ success: boolean; submittedCount?: number; message?: string }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false, message: 'Firestore no disponible' };

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      let submittedCount = 0;
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Sala no encontrada');

        const room = snap.data() as RemoteRoomDoc;
        const st = room.brokenPhoneState;
        if (!st || st.phase !== 'playing') return;
        if (entry.step !== st.currentStep) return;

        const key = makeBrokenPhoneEntryKey(entry.step, entry.chainIndex);
        const entries = { ...(st.entries || {}) };
        entries[key] = entry;

        const submittedSet = new Set(st.submittedPlayerIds || []);
        submittedSet.add(entry.authorId);
        const submittedPlayerIds = Array.from(submittedSet);
        submittedCount = submittedPlayerIds.length;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'brokenPhoneState.entries': entries,
            'brokenPhoneState.submittedPlayerIds': submittedPlayerIds,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true, submittedCount };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al enviar entrega' };
    }
  }

  async setBrokenPhoneRevealCursor(
    roomId: string,
    chainIndex: number,
    stepIndex: number
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          'brokenPhoneState.revealChainIndex': chainIndex,
          'brokenPhoneState.revealStepIndex': stepIndex,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // non-fatal
    }
  }

  // ==============================================================
  // MÉTODOS REMOTOS PARA "ADIVINA EL PERSONAJE" (QUIÉN ES QUIÉN)
  // ==============================================================

  async createOrUpdateGuessWhoRoom(
    roomId: string,
    match: MatchRecord<GuessWhoConfig, any>,
    playersData: RemotePlayerInfo[],
    guessWhoState: RemoteGuessWhoState,
    status: 'lobby' | 'playing' | 'ended' = 'lobby'
  ): Promise<void> {
    const user = await this.ensureAuth();
    if (!this.firestore) throw new Error('Firestore no está disponible');

    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const placeholderTurn: RemoteTurnState = {
      roundNumber: guessWhoState.roundNumber,
      activePlayerId: guessWhoState.duelistAId || playersData[0]?.id || '',
      status: 'idle',
      publicTrackInfo: null,
      activeGuesserSlot: null,
      slotChallenges: {},
    };

    const roomPayload: any = {
      roomId: cleanRoomId,
      matchId: match.id,
      gameId: 'guess-who',
      masterUid: user.uid,
      status: match.status === 'completed' ? 'ended' : status,
      updatedAt: Date.now(),
      config: match.config,
      players: playersData,
      turn: placeholderTurn,
      guessWhoState,
    };

    const existing = await getDoc(roomRef);
    if (!existing.exists()) {
      roomPayload.createdAt = Date.now();
      roomPayload.masterPlayerId = playersData.find((p) => p.isMaster)?.id || null;
    } else {
      const existingData = existing.data() as RemoteRoomDoc;
      roomPayload.masterPlayerId =
        existingData.masterPlayerId || playersData.find((p) => p.isMaster)?.id || null;
    }

    await setDoc(roomRef, sanitizeForFirestore(roomPayload), { merge: true });
  }

  async updateGuessWhoState(
    roomId: string,
    guessWhoState: RemoteGuessWhoState,
    players?: RemotePlayerInfo[],
    status?: 'lobby' | 'playing' | 'ended'
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    const payload: Record<string, any> = {
      guessWhoState,
      updatedAt: Date.now(),
    };
    if (players) payload['players'] = players;
    if (status) payload['status'] = status;

    await updateDoc(roomRef, sanitizeForFirestore(payload));
  }

  async writeGuessWhoSecret(
    roomId: string,
    targetUid: string,
    secret: RemoteGuessWhoSecret
  ): Promise<void> {
    if (!this.firestore || !targetUid) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', targetUid);
    await setDoc(secretRef, sanitizeForFirestore(secret));
  }

  listenToMyGuessWhoSecret(
    roomId: string,
    myUid: string,
    onUpdate: (secret: RemoteGuessWhoSecret | null) => void
  ): Unsubscribe {
    if (!this.firestore) {
      this.initFirebase();
    }
    if (!this.firestore) {
      throw new Error('Firestore no está disponible');
    }
    const cleanRoomId = roomId.toUpperCase().trim();
    const secretRef = doc(this.firestore, 'rooms', cleanRoomId, 'player_secrets', myUid);

    return onSnapshot(
      secretRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as RemoteGuessWhoSecret;
          onUpdate(data?.role === 'guess_who_duelist' ? data : null);
        } else {
          onUpdate(null);
        }
      },
      () => onUpdate(null)
    );
  }

  async askGuessWhoQuestion(
    roomId: string,
    askedById: string,
    askedByName: string,
    questionText: string
  ): Promise<{ success: boolean }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false };
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as RemoteRoomDoc;
        const st = room.guessWhoState;
        if (!st || st.phase !== 'playing') return;

        const questions = [...(st.questions || [])];
        if (questions.some((q) => q.answer === null)) return;

        const entry: GuessWhoQuestionEntry = {
          id: 'gw_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
          number: questions.length + 1,
          askedById,
          askedByName,
          question: questionText.trim(),
          answer: null,
          timestamp: Date.now(),
        };
        questions.push(entry);

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'guessWhoState.questions': questions,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch {
      return { success: false };
    }
  }

  async answerGuessWhoQuestion(
    roomId: string,
    questionId: string,
    answer: GuessWhoAnswer
  ): Promise<{ success: boolean }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false };
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as RemoteRoomDoc;
        const st = room.guessWhoState;
        if (!st || st.phase !== 'playing') return;

        const questions = (st.questions || []).map((q) =>
          q.id === questionId && q.answer === null ? { ...q, answer } : q
        );
        const nextTurn =
          st.activeTurnPlayerId === st.duelistAId ? st.duelistBId : st.duelistAId;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'guessWhoState.questions': questions,
            'guessWhoState.activeTurnPlayerId': nextTurn,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch {
      return { success: false };
    }
  }

  async updateGuessWhoRemainingCount(
    roomId: string,
    playerId: string,
    remainingCount: number
  ): Promise<void> {
    if (!this.firestore) return;
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);
    try {
      await updateDoc(
        roomRef,
        sanitizeForFirestore({
          [`guessWhoState.remainingCountByPlayer.${playerId}`]: remainingCount,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // ignore non-fatal
    }
  }

  async proposeGuessWhoGuess(
    roomId: string,
    proposal: GuessWhoProposal
  ): Promise<{ success: boolean }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false };
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as RemoteRoomDoc;
        const st = room.guessWhoState;
        if (!st || st.phase !== 'playing') return;

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'guessWhoState.phase': 'confirm_guess',
            'guessWhoState.proposal': proposal,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true };
    } catch {
      return { success: false };
    }
  }

  async confirmGuessWhoProposal(
    roomId: string,
    isCorrect: boolean
  ): Promise<{ success: boolean; proposal?: GuessWhoProposal }> {
    await this.ensureAuth();
    if (!this.firestore) return { success: false };
    const cleanRoomId = roomId.toUpperCase().trim();
    const roomRef = doc(this.firestore, 'rooms', cleanRoomId);

    try {
      let updated: GuessWhoProposal | undefined;
      await runTransaction(this.firestore, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const room = snap.data() as RemoteRoomDoc;
        const st = room.guessWhoState;
        if (!st || st.phase !== 'confirm_guess' || !st.proposal) return;
        if (st.proposal.confirmedByOpponent) return;

        updated = {
          ...st.proposal,
          status: isCorrect ? 'confirmed_correct' : 'confirmed_wrong',
          confirmedByOpponent: true,
        };

        transaction.update(
          roomRef,
          sanitizeForFirestore({
            'guessWhoState.proposal': updated,
            updatedAt: Date.now(),
          })
        );
      });
      return { success: true, proposal: updated };
    } catch {
      return { success: false };
    }
  }
}
