import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteCodenamesLeaderSecret,
  RemoteCodenamesState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import {
  CodenamesBoardCard,
  CodenamesCardRole,
  CodenamesClue,
  CodenamesTeam,
  computeGuessesAllowed,
  decodeCodenamesKey,
} from '../../games/codenames/codenames.engine';

@Component({
  selector: 'app-codenames-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="remote-player-page">
      @if (isLoading()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="loading-spinner large"></span>
          <h3>Conectando a la sala...</h3>
        </div>
      } @else if (!room()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🔍</span>
          <h3>Sala no encontrada</h3>
          <a routerLink="/match/join" [queryParams]="{ game: 'codenames' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Partida Finalizada!</h2>
          <p class="subtitle">
            Marcador: 🔴 {{ cnState()?.teamWins?.red || 0 }} – {{ cnState()?.teamWins?.blue || 0 }} 🔵
          </p>
          <a routerLink="/match/join" [queryParams]="{ game: 'codenames' }" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'codenames' }"
            class="btn-primary-pill"
          >
            Elegir Jugador
          </a>
        </div>
      } @else {
        <!-- CABECERA -->
        <div class="player-header-card" [class]="'team-' + myTeam()" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-left">
            <span class="room-pill">SALA #{{ room()?.roomId }} • R{{ cnState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              {{ myTeam() === 'red' ? '🔴 Equipo ROJO' : '🔵 Equipo AZUL' }} •
              <strong>{{ isLeader() ? '🕵️ Líder (con Clave)' : '🔎 Agente' }}</strong>
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!cnState() || cnState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">🕵️</span>
            <h3>Esperando inicio de ronda</h3>
            <p class="subtitle">
              El anfitrión asignará a los líderes y repartirá el tablero secreto.
            </p>
          </div>
        } @else {
          <!-- CONTADOR -->
          <div class="teams-bar">
            <div class="team-pill red" [class.active]="cnState()?.activeTeam === 'red'">
              <span>🔴</span>
              <strong class="tabular-nums">{{ cnState()?.remainingRed || 0 }}</strong>
            </div>
            <div class="series-pill tabular-nums">
              {{ cnState()?.teamWins?.red || 0 }} – {{ cnState()?.teamWins?.blue || 0 }}
            </div>
            <div class="team-pill blue" [class.active]="cnState()?.activeTeam === 'blue'">
              <span>🔵</span>
              <strong class="tabular-nums">{{ cnState()?.remainingBlue || 0 }}</strong>
            </div>
          </div>

          <!-- BANNER DE ESTADO -->
          <div class="turn-card" [class]="'turn-' + cnState()?.activeTeam">
            @if (cnState()?.phase === 'round_over') {
              <div class="over-banner">
                <strong>
                  {{ cnState()?.winReason === 'assassin' ? '☠️ ¡Asesino revelado!' : '🏆 ¡Todos los agentes encontrados!' }}
                </strong>
                <span>Gana Equipo {{ cnState()?.winnerTeam === 'red' ? 'ROJO' : 'AZUL' }}</span>
              </div>
            } @else if (cnState()?.phase === 'clue') {
              <div class="clue-row">
                <div>
                  <span class="turn-tag">TURNO {{ cnState()?.activeTeam === 'red' ? 'ROJO' : 'AZUL' }}</span>
                  <div class="turn-heading">
                    {{ isMyTurnAsLeader() ? 'Escribe tu pista (1 palabra + Nº)' : 'Esperando pista del Líder...' }}
                  </div>
                </div>
                @if (isLeader()) {
                  <button type="button" class="btn-toggle-key" (click)="showKey.set(!showKey())">
                    {{ showKey() ? '🙈 Ocultar' : '👁️ Ver clave' }}
                  </button>
                }
              </div>

              @if (isMyTurnAsLeader()) {
                <div class="clue-form">
                  <input
                    type="text"
                    class="clue-input"
                    [(ngModel)]="clueWordDraft"
                    placeholder="Ej. LUNA"
                    maxlength="24"
                  />
                  <select class="clue-num" [(ngModel)]="clueCountDraft">
                    <option [ngValue]="1">1</option>
                    <option [ngValue]="2">2</option>
                    <option [ngValue]="3">3</option>
                    <option [ngValue]="4">4</option>
                    <option [ngValue]="5">5</option>
                    <option [ngValue]="0">∞</option>
                  </select>
                  <button
                    type="button"
                    class="btn-send-clue"
                    [disabled]="!clueWordDraft().trim()"
                    (click)="submitClue()"
                  >
                    Enviar
                  </button>
                </div>
              }
            } @else if (cnState()?.phase === 'guessing') {
              <div class="guess-bar">
                <div>
                  <span class="turn-tag">PISTA {{ cnState()?.activeTeam === 'red' ? 'ROJA' : 'AZUL' }}</span>
                  <div class="clue-big">
                    <strong>{{ cnState()?.currentClue?.word }}</strong>
                    <span class="clue-num-badge">
                      {{ cnState()?.currentClue?.count === 0 ? '∞' : cnState()?.currentClue?.count }}
                    </span>
                  </div>
                </div>
                <div class="guess-right">
                  <span class="attempts">
                    Intentos: <strong class="tabular-nums">{{ (cnState()?.guessesRemaining || 0) >= 90 ? '∞' : cnState()?.guessesRemaining }}</strong>
                  </span>
                  @if (isMyTeamGuessing() && !isLeader()) {
                    <button type="button" class="btn-pass" (click)="passTurn()">Pasar</button>
                  }
                </div>
              </div>
              @if (isLeader()) {
                <button type="button" class="btn-mini-key" (click)="showKey.set(!showKey())">
                  {{ showKey() ? '🙈 Ocultar mi clave secreta' : '👁️ Ver mi clave secreta' }}
                </button>
              }
            }
          </div>

          <!-- TABLERO -->
          <div
            class="board-grid"
            [class.grid-4]="cnState()?.boardSize === 16"
            [class.grid-5]="cnState()?.boardSize !== 16"
          >
            @for (card of cnState()?.cards || []; track card.index) {
              @let role = getCardDisplayRole(card);
              <button
                type="button"
                class="word-card"
                [class.revealed]="card.revealed"
                [class.role-red]="role === 'red'"
                [class.role-blue]="role === 'blue'"
                [class.role-neutral]="role === 'neutral'"
                [class.role-assassin]="role === 'assassin'"
                [class.peek-only]="!card.revealed && role !== null"
                [disabled]="card.revealed || !canTapCard()"
                (click)="tapCard(card.index)"
              >
                @if (role === 'assassin') {
                  <span class="card-icon">☠</span>
                }
                <span class="card-word">{{ card.word }}</span>
              </button>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; padding: var(--space-md); max-width: 600px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-sm); padding-bottom: 60px; }

    .status-card, .player-header-card, .phase-card, .turn-card {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .status-card > *:not(.card-thematic-art),
    .player-header-card > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 200px; height: 200px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.4; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-card { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: var(--space-xl); margin-top: 10vh; }
    .status-emoji { font-size: 46px; }
    .subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .player-header-card { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-width: 2px; }
    .player-header-card.team-red { border-color: rgba(239,68,68,0.65); }
    .player-header-card.team-blue { border-color: rgba(59,130,246,0.65); }
    .header-left { display: flex; flex-direction: column; gap: 2px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #fde047; }
    .p-name { font-size: 19px; font-weight: 900; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 11px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .phase-card.centered { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: var(--space-lg); }

    .teams-bar { display: flex; align-items: center; gap: 8px; }
    .team-pill { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px; border-radius: var(--radius-lg); background: var(--color-surface-container); border: 2px solid transparent; font-size: 18px; }
    .team-pill.red.active { border-color: #ef4444; background: rgba(239,68,68,0.18); }
    .team-pill.blue.active { border-color: #3b82f6; background: rgba(59,130,246,0.18); }
    .series-pill { font-weight: 900; font-size: 13px; color: var(--color-text-secondary); }

    .turn-card { display: flex; flex-direction: column; gap: 8px; border-width: 2px; }
    .turn-card.turn-red { border-color: rgba(239,68,68,0.6); }
    .turn-card.turn-blue { border-color: rgba(59,130,246,0.6); }
    .turn-tag { font-size: 10px; font-weight: 900; color: var(--color-text-secondary); }
    .turn-heading { font-size: 15px; font-weight: 800; }
    .clue-row, .guess-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .clue-form { display: flex; gap: 6px; }
    .clue-input { flex: 1; height: 40px; padding: 0 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-weight: 800; text-transform: uppercase; }
    .clue-num { width: 54px; height: 40px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-weight: 900; text-align: center; }
    .btn-send-clue { height: 40px; padding: 0 14px; border-radius: var(--radius-md); border: none; background: linear-gradient(135deg,#ef4444,#3b82f6); color: #fff; font-weight: 900; cursor: pointer; }
    .btn-toggle-key { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid #f59e0b; background: rgba(245,158,11,0.2); color: #fde047; font-size: 11px; font-weight: 800; cursor: pointer; }
    .btn-mini-key { align-self: flex-end; background: transparent; border: none; color: #fbbf24; font-size: 12px; font-weight: 700; text-decoration: underline; cursor: pointer; }
    .clue-big { display: flex; align-items: center; gap: 6px; font-size: 20px; text-transform: uppercase; }
    .clue-num-badge { padding: 2px 9px; border-radius: var(--radius-full); background: #f59e0b; color: #0f172a; font-size: 14px; font-weight: 900; }
    .guess-right { display: flex; align-items: center; gap: 8px; }
    .attempts { font-size: 12px; }
    .btn-pass { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; }
    .over-banner { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 4px; }

    .board-grid { display: grid; gap: 6px; }
    .board-grid.grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .board-grid.grid-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }

    .word-card {
      min-height: 58px; padding: 5px 3px; border-radius: 10px;
      background: var(--color-surface-container-high);
      border: 2px solid var(--color-border-default);
      color: var(--color-text-primary);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      cursor: pointer; text-align: center;
    }
    .word-card:disabled { cursor: default; }
    .card-word { font-size: 10px; font-weight: 900; line-height: 1.15; word-break: break-word; text-transform: uppercase; }
    .card-icon { font-size: 13px; line-height: 1; }
    .word-card.role-red { background: #dc2626; border-color: #fca5a5; color: #fff; }
    .word-card.role-blue { background: #2563eb; border-color: #93c5fd; color: #fff; }
    .word-card.role-neutral { background: #78716c; border-color: #d6d3d1; color: #f5f5f4; }
    .word-card.role-assassin { background: #0f172a; border-color: #f59e0b; color: #fde047; }
    .word-card.peek-only { opacity: 0.78; border-style: dashed; }

    .btn-primary-pill { display: inline-flex; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg,#ef4444,#3b82f6); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner.large { width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #3b82f6; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class CodenamesRemotePlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('codenames')?.metadata.theme);
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly leaderSecret = signal<RemoteCodenamesLeaderSecret | null>(null);
  readonly showKey = signal(true);
  readonly myUid = this.remoteRoom.currentUserId;

  readonly clueWordDraft = signal('');
  readonly clueCountDraft = signal<number>(2);

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;

  readonly cnState = computed<RemoteCodenamesState | null>(
    () => this.room()?.codenamesState || null
  );

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly myTeam = computed<CodenamesTeam>(() => {
    const me = this.myPlayer();
    if (!me) return 'red';
    return this.cnState()?.teamAssignments?.[me.id] || 'red';
  });

  readonly isLeader = computed(() => {
    const me = this.myPlayer();
    const st = this.cnState();
    if (!me || !st) return false;
    return me.id === st.redLeaderId || me.id === st.blueLeaderId;
  });

  readonly isMyTurnAsLeader = computed(() => {
    const st = this.cnState();
    if (!st || !this.isLeader()) return false;
    return st.activeTeam === this.myTeam();
  });

  readonly isMyTeamGuessing = computed(() => {
    const st = this.cnState();
    return !!st && st.phase === 'guessing' && st.activeTeam === this.myTeam();
  });

  readonly canTapCard = computed(() => this.isMyTeamGuessing() && !this.isLeader());

  readonly decodedLeaderKey = computed<CodenamesCardRole[]>(() => {
    const sec = this.leaderSecret();
    if (!sec || sec.roundNumber !== this.cnState()?.roundNumber) return [];
    return decodeCodenamesKey(sec.hint);
  });

  readonly decodedRevealedKey = computed<CodenamesCardRole[]>(() =>
    decodeCodenamesKey(this.cnState()?.revealedKey)
  );

  async ngOnInit(): Promise<void> {
    this.roomId = (this.route.snapshot.paramMap.get('roomId') || '').toUpperCase().trim();
    if (!this.roomId) {
      this.isLoading.set(false);
      return;
    }

    try {
      const user = await this.remoteRoom.ensureAuth();
      const initial = await this.remoteRoom.getRoomData(this.roomId);
      if (initial) this.room.set(initial);

      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
      });

      this.secretUnsub = this.remoteRoom.listenToMyCodenamesSecret(
        this.roomId,
        user.uid,
        (secret) => this.leaderSecret.set(secret)
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
  }

  getCardDisplayRole(card: CodenamesBoardCard): CodenamesCardRole | null {
    if (card.revealed) return card.revealedRole;
    if (this.cnState()?.phase === 'round_over') {
      return this.decodedRevealedKey()[card.index] || null;
    }
    if (this.isLeader() && this.showKey()) {
      return this.decodedLeaderKey()[card.index] || null;
    }
    return null;
  }

  async submitClue(): Promise<void> {
    const word = this.clueWordDraft().trim().toUpperCase();
    const st = this.cnState();
    if (!word || !st) return;
    const count = Number(this.clueCountDraft()) || 0;
    const clue: CodenamesClue = {
      word,
      count,
      team: st.activeTeam,
      timestamp: Date.now(),
    };
    this.clueWordDraft.set('');
    await this.remoteRoom.submitCodenamesClue(this.roomId, clue, computeGuessesAllowed(count));
  }

  async tapCard(cardIndex: number): Promise<void> {
    const me = this.myPlayer();
    if (!me || !this.canTapCard()) return;
    await this.remoteRoom.submitCodenamesPendingGuess(this.roomId, cardIndex, me.name);
  }

  async passTurn(): Promise<void> {
    await this.remoteRoom.passCodenamesTurn(this.roomId);
  }

  leaveSeat(): void {
    this.remoteRoom.clearClaimedSession(this.roomId);
    this.router.navigate(['/match/join'], { queryParams: { game: 'codenames' } });
  }
}
