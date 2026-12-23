import { Component, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteFakeArtistSecret,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import { FakeArtistCanvasComponent } from '../../games/fake-artist/components/fake-artist-canvas.component';
import {
  FakeArtistPoint,
  FakeArtistStroke,
} from '../../games/fake-artist/fake-artist.engine';

@Component({
  selector: 'app-fake-artist-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, FakeArtistCanvasComponent],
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
          <a routerLink="/match/join" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Partida Finalizada!</h2>
          <div class="standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong>{{ p.score || 0 }} pts</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a [routerLink]="['/match/join']" [queryParams]="{ room: room()?.roomId }" class="btn-primary-pill">
            Elegir Jugador
          </a>
        </div>
      } @else {
        <!-- CABECERA -->
        <div class="player-header-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-left">
            <span class="room-pill">SALA #{{ room()?.roomId }} • R{{ faState()?.roundNumber || 1 }}</span>
            <div class="p-name">
              <span class="my-color-dot" [style.background]="myColor()"></span>
              <span>{{ myPlayer()?.name }}</span>
            </div>
            <div class="p-meta">⭐ {{ myPlayer()?.score || 0 }} pts</div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!faState() || faState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">🎨</span>
            <h3>Esperando al anfitrión</h3>
            <p>Cuando empiece la ronda recibirás tu rol secreto y se abrirá el lienzo compartido.</p>
          </div>
        }

        <!-- TARJETA SECRETA DEL JUGADOR -->
        @if (faState()?.phase === 'drawing' || faState()?.phase === 'voting' || faState()?.phase === 'last_chance') {
          @if (!mySecret() || mySecret()?.roundNumber !== faState()?.roundNumber) {
            <div class="secret-loading">
              <span class="loading-spinner"></span>
              <span>Recibiendo tu rol secreto...</span>
            </div>
          } @else if (!isSecretVisible()) {
            <button type="button" class="secret-toggle" (click)="isSecretVisible.set(true)">
              <span class="material-symbols-outlined">visibility</span>
              <span>Toca para ver tu rol / palabra secreta</span>
            </button>
          } @else {
            @let sec = mySecret()!;
            <div
              class="secret-role-card"
              [class.is-fake]="sec.isImpostor"
              [class.is-artist]="!sec.isImpostor"
              (click)="isSecretVisible.set(false)"
            >
              <span class="hide-hint">Toca para ocultar</span>
              <span class="role-emoji">{{ sec.isImpostor ? '🎭' : faState()?.categoryEmoji }}</span>
              <span class="role-tag" [class.fake-tag]="sec.isImpostor">
                {{ sec.isImpostor ? 'ERES EL FALSO ARTISTA' : 'ARTISTA VERDADERO' }}
              </span>
              <div class="secret-word">{{ sec.isImpostor ? '???' : sec.word }}</div>
              <small>Categoría: {{ sec.categoryLabel }}</small>
            </div>
          }
        }

        <!-- FASE DIBUJO -->
        @if (faState()?.phase === 'drawing') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="top-row">
              <span class="phase-pill">Vuelta {{ faState()?.currentLap }} / {{ faState()?.maxLaps }}</span>
              @if (displayTimerSeconds() > 0) {
                <span class="timer-pill" [class.low]="displayTimerSeconds() <= 7">⏱ {{ displayTimerSeconds() }}s</span>
              }
            </div>

            @if (isMyDrawTurn()) {
              <div class="my-turn-alert" [style.border-color]="myColor()">
                <strong>🖌️ ¡Es tu turno!</strong> Dibuja 1 solo trazo continuo.
              </div>
            } @else {
              <p class="phase-sub">
                Turno de <strong>{{ getPlayerName(faState()?.activePlayerId) }}</strong>...
              </p>
            }

            <app-fake-artist-canvas
              #remoteCanvas
              [strokes]="faState()?.strokes || []"
              [interactive]="isMyDrawTurn() && !isSubmitting()"
              [strokeColor]="getColor(faState()?.activePlayerId)"
              [badgeText]="getPlayerName(faState()?.activePlayerId)"
              (strokeCompleted)="sendStroke($event)"
            />

            <div class="legend-row">
              @for (pid of faState()?.turnOrder || []; track pid) {
                <span class="legend-chip" [class.active]="pid === faState()?.activePlayerId">
                  <span class="dot" [style.background]="getColor(pid)"></span>
                  <span>{{ getPlayerName(pid) }}</span>
                </span>
              }
            </div>
          </div>
        }

        <!-- FASE VOTACIÓN -->
        @if (faState()?.phase === 'voting') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <div class="top-row">
              <span class="phase-pill">🗳️ Votación</span>
              <span class="timer-pill">{{ (faState()?.votedPlayerIds || []).length }}/{{ (room()?.players || []).length }}</span>
            </div>

            <app-fake-artist-canvas
              [strokes]="faState()?.strokes || []"
              [interactive]="false"
              [highlightPlayerId]="highlightedPlayerId()"
            />

            <div class="legend-row">
              @for (pid of faState()?.turnOrder || []; track pid) {
                <button
                  type="button"
                  class="legend-chip clickable"
                  [class.active]="highlightedPlayerId() === pid"
                  (click)="highlightedPlayerId.set(highlightedPlayerId() === pid ? null : pid)"
                >
                  <span class="dot" [style.background]="getColor(pid)"></span>
                  <span>{{ getPlayerName(pid) }}</span>
                </button>
              }
            </div>

            @if (myVoteTargetId()) {
              <div class="vote-done">
                ✅ Votaste por <strong>{{ getPlayerName(myVoteTargetId()) }}</strong>. Esperando al resto...
              </div>
            } @else {
              <div class="vote-grid">
                @for (p of otherPlayers(); track p.id) {
                  <button type="button" class="btn-vote" (click)="castVote(p.id)">
                    <span class="dot" [style.background]="getColor(p.id)"></span>
                    <span>{{ p.name }}</span>
                  </button>
                }
              </div>
            }
          </div>
        }

        <!-- FASE ÚLTIMA OPORTUNIDAD -->
        @if (faState()?.phase === 'last_chance') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <span class="phase-pill warn">⚡ Última Oportunidad</span>
            @if (mySecret()?.isImpostor) {
              <h3 class="phase-title">¡Te descubrieron!</h3>
              <p class="phase-sub">Adivina qué estaban dibujando para robar la ronda (+3 pts).</p>
              <app-fake-artist-canvas [strokes]="faState()?.strokes || []" [interactive]="false" />
              @if (faState()?.lastChanceSubmitted) {
                <div class="vote-done">Intento enviado: "{{ faState()?.lastChanceGuess }}"</div>
              } @else {
                <div class="clue-row">
                  <input
                    type="text"
                    class="clue-input"
                    [(ngModel)]="lastChanceText"
                    placeholder="¿Qué palabra dibujaban?"
                    (keyup.enter)="sendLastChance()"
                  />
                  <button type="button" class="btn-send" [disabled]="!lastChanceText.trim()" (click)="sendLastChance()">
                    Enviar
                  </button>
                </div>
              }
            } @else {
              <h3 class="phase-title">¡Atraparon al Falso Artista!</h3>
              <p class="phase-sub">Esperando su último intento para adivinar el dibujo...</p>
            }
          </div>
        }

        <!-- RESULTADO DE RONDA -->
        @if (faState()?.phase === 'round_result' && faState()?.revealedSummary; as sum) {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <div class="result-banner" [class.won]="sum.winnerSide === 'artists'">
              <h2>
                {{
                  sum.winnerSide === 'artists'
                    ? '¡Ganan los Artistas!'
                    : sum.winnerSide === 'fake_artist_guessed'
                      ? '¡Robo del Falso Artista!'
                      : '¡Gana el Falso Artista!'
                }}
              </h2>
              <p>{{ sum.reason }}</p>
            </div>

            <app-fake-artist-canvas
              [strokes]="faState()?.strokes || []"
              [interactive]="false"
              [highlightPlayerId]="sum.fakeArtistId"
            />

            <div class="summary-grid">
              <div class="sum-box"><small>Palabra</small><strong>{{ sum.secretWord }}</strong></div>
              <div class="sum-box fake"><small>Falso Artista</small><strong>{{ getPlayerName(sum.fakeArtistId) }}</strong></div>
            </div>

            <div class="my-pts">Tu puntaje esta ronda: <strong>+{{ sum.pointsByPlayer[myPlayer()!.id] || 0 }} pts</strong></div>
            <p class="waiting-next">Esperando que el anfitrión inicie la siguiente ronda...</p>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page {
      min-height: 100vh;
      background: var(--color-background-default);
      padding: var(--space-md);
      max-width: 640px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 60px;
    }

    .status-card, .player-header-card, .phase-card {
      position: relative;
      overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    .status-card > *:not(.card-thematic-art),
    .player-header-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art) {
      position: relative;
      z-index: 1;
    }

    .card-thematic-art {
      position: absolute;
      top: 0;
      right: 0;
      width: 220px;
      height: 220px;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: top right;
      opacity: 0.44;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-card, .phase-card.centered { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .status-emoji { font-size: 44px; }
    .player-header-card { display: flex; align-items: center; justify-content: space-between; }
    .room-pill { font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); background: rgba(168, 85, 247, 0.22); color: #d8b4fe; display: inline-block; margin-bottom: 4px; }
    .p-name { display: flex; align-items: center; gap: 8px; font-size: 18px; font-weight: 800; }
    .my-color-dot, .dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .secret-loading, .secret-toggle {
      width: 100%;
      min-height: 58px;
      border-radius: var(--radius-xl);
      border: 2px dashed rgba(168, 85, 247, 0.55);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-weight: 800;
      cursor: pointer;
    }

    .secret-role-card {
      position: relative;
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      border: 2px solid var(--color-border-default);
      cursor: pointer;
    }
    .secret-role-card.is-artist { background: rgba(16, 185, 129, 0.18); border-color: #10b981; }
    .secret-role-card.is-fake { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; }
    .hide-hint { position: absolute; top: 8px; right: 12px; font-size: 10px; color: var(--color-text-secondary); }
    .role-emoji { font-size: 36px; }
    .role-tag { font-size: 11px; font-weight: 900; padding: 3px 10px; border-radius: var(--radius-full); background: #10b981; color: #052e16; }
    .role-tag.fake-tag { background: #ef4444; color: #fff; }
    .secret-word { font-size: 28px; font-weight: 900; }

    .phase-card { display: flex; flex-direction: column; gap: 10px; }
    .top-row { display: flex; align-items: center; justify-content: space-between; }
    .phase-pill { font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: var(--radius-full); background: rgba(168, 85, 247, 0.22); color: #d8b4fe; }
    .phase-pill.warn { background: rgba(245, 158, 11, 0.24); color: #fbbf24; }
    .timer-pill { font-size: 12px; font-weight: 900; padding: 3px 10px; border-radius: var(--radius-full); background: var(--color-surface-container-high); }
    .timer-pill.low { color: #fca5a5; background: rgba(239, 68, 68, 0.25); }
    .phase-title { margin: 0; font-size: 20px; font-weight: 900; }
    .phase-sub { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .my-turn-alert {
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: rgba(168, 85, 247, 0.16);
      border-left: 5px solid #a855f7;
      font-size: 14px;
    }

    .legend-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .legend-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
    }
    .legend-chip.active { border-color: #a855f7; background: rgba(168, 85, 247, 0.24); }
    .legend-chip.clickable { cursor: pointer; }

    .vote-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
    .btn-vote {
      padding: 12px 10px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
    }
    .vote-done { text-align: center; padding: 12px; border-radius: var(--radius-md); background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(16, 185, 129, 0.45); font-size: 13px; }

    .clue-row { display: flex; gap: 8px; }
    .clue-input { flex: 1; min-height: 46px; padding: 0 12px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); }
    .btn-send { min-height: 46px; padding: 0 16px; border: none; border-radius: var(--radius-md); background: #a855f7; color: #fff; font-weight: 800; cursor: pointer; }

    .result-banner { text-align: center; padding: 10px; border-radius: var(--radius-lg); background: rgba(239, 68, 68, 0.16); border: 1px solid rgba(239, 68, 68, 0.4); }
    .result-banner.won { background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.4); }
    .result-banner h2 { margin: 0; }
    .result-banner p { margin: 4px 0 0; font-size: 13px; color: var(--color-text-secondary); }
    .summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sum-box { padding: 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); text-align: center; display: flex; flex-direction: column; }
    .sum-box.fake { border: 1px solid rgba(239, 68, 68, 0.45); }
    .my-pts { text-align: center; padding: 8px; border-radius: var(--radius-md); background: rgba(245, 158, 11, 0.18); }
    .waiting-next { margin: 0; text-align: center; font-size: 12px; color: var(--color-text-secondary); }

    .standings { width: 100%; display: flex; flex-direction: column; gap: 6px; }
    .standing-row { display: flex; justify-content: space-between; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.16); }

    .btn-primary-pill { display: inline-flex; padding: 10px 20px; border-radius: var(--radius-full); background: linear-gradient(135deg, #a855f7, #f59e0b); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner { width: 16px; height: 16px; border: 2px solid rgba(255, 255, 255, 0.25); border-top-color: #a855f7; border-radius: 50%; animation: spin 0.8s linear infinite; }
    .loading-spinner.large { width: 32px; height: 32px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class FakeArtistRemotePlayerComponent implements OnInit, OnDestroy {
  @ViewChild('remoteCanvas') remoteCanvas?: FakeArtistCanvasComponent;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('fake-artist')?.metadata?.theme);

  roomId = signal<string>('');
  room = signal<RemoteRoomDoc | null>(null);
  mySecret = signal<RemoteFakeArtistSecret | null>(null);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  isSecretVisible = signal<boolean>(false);
  highlightedPlayerId = signal<string | null>(null);
  displayTimerSeconds = signal<number>(0);

  lastChanceText = '';

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastRoundSeen = 0;
  private lastStrokeCountSeen = 0;

  readonly faState = computed(() => this.room()?.fakeArtistState || null);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.remoteRoom.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly myColor = computed(() => this.getColor(this.myPlayer()?.id));

  readonly isMyDrawTurn = computed(() => {
    const me = this.myPlayer();
    const st = this.faState();
    return !!me && st?.phase === 'drawing' && st.activePlayerId === me.id;
  });

  readonly myVoteTargetId = computed(() => {
    const me = this.myPlayer();
    if (!me) return null;
    return this.faState()?.votes?.[me.id] || null;
  });

  readonly otherPlayers = computed(() => {
    const me = this.myPlayer();
    return (this.room()?.players || []).filter((p) => p.id !== me?.id);
  });

  readonly sortedPlayersByScore = computed(() => {
    return [...(this.room()?.players || [])].sort((a, b) => (b.score || 0) - (a.score || 0));
  });

  ngOnInit(): void {
    this.route.params.subscribe(async (params) => {
      const code = (params['roomId'] || '').toUpperCase().trim();
      if (!code) return;
      this.roomId.set(code);
      try {
        const user = await this.remoteRoom.ensureAuth();
        this.subscribeToRoom(code);
        this.subscribeToSecret(code, user.uid);
      } catch {
        this.isLoading.set(false);
      }
    });

    this.timerInterval = setInterval(() => {
      const st = this.faState();
      if (!st || st.phase !== 'drawing' || !st.turnEndsAt) {
        this.displayTimerSeconds.set(0);
        return;
      }
      this.displayTimerSeconds.set(Math.max(0, Math.round((st.turnEndsAt - Date.now()) / 1000)));
    }, 300);
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
    if (this.timerInterval) clearInterval(this.timerInterval);
  }

  private subscribeToRoom(code: string): void {
    if (this.roomUnsub) this.roomUnsub();
    this.roomUnsub = this.remoteRoom.listenToRoom(code, (doc) => {
      this.room.set(doc);
      this.isLoading.set(false);
      const st = doc.fakeArtistState;
      if (st) {
        if (st.roundNumber !== this.lastRoundSeen) {
          this.lastRoundSeen = st.roundNumber;
          this.isSecretVisible.set(false);
          this.highlightedPlayerId.set(null);
        }
        const count = st.strokes?.length || 0;
        if (count !== this.lastStrokeCountSeen) {
          this.lastStrokeCountSeen = count;
          setTimeout(() => this.remoteCanvas?.resetTurnLock(), 0);
        }
      }
    });
  }

  private subscribeToSecret(code: string, uid: string): void {
    if (this.secretUnsub) this.secretUnsub();
    this.secretUnsub = this.remoteRoom.listenToMyFakeArtistSecret(code, uid, (sec) => {
      this.mySecret.set(sec);
    });
  }

  getPlayerName(id: string | null | undefined): string {
    if (!id) return '';
    return this.room()?.players?.find((p) => p.id === id)?.name || 'Jugador';
  }

  getColor(id: string | null | undefined): string {
    if (!id) return '#a855f7';
    return this.faState()?.playerColors?.[id] || '#a855f7';
  }

  async sendStroke(points: FakeArtistPoint[]): Promise<void> {
    const me = this.myPlayer();
    const st = this.faState();
    if (!me || !st || !this.isMyDrawTurn()) return;

    this.isSubmitting.set(true);
    const stroke: FakeArtistStroke = {
      id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      playerId: me.id,
      playerName: me.name,
      color: this.myColor(),
      roundLap: st.currentLap || 1,
      points,
      timestamp: Date.now(),
    };
    await this.remoteRoom.submitFakeArtistStroke(this.roomId(), stroke);
    this.isSubmitting.set(false);
  }

  async castVote(targetId: string): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;
    await this.remoteRoom.submitFakeArtistVote(this.roomId(), me.id, targetId);
  }

  async sendLastChance(): Promise<void> {
    const guess = this.lastChanceText.trim();
    if (!guess) return;
    await this.remoteRoom.submitFakeArtistLastChanceGuess(this.roomId(), guess);
    this.lastChanceText = '';
  }

  async leaveSeat(): Promise<void> {
    const me = this.myPlayer();
    if (me) await this.remoteRoom.releasePlayerSeat(this.roomId(), me.id);
    this.router.navigate(['/match/join']);
  }
}
