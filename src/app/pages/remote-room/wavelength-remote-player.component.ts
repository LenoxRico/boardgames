import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
  RemoteWavelengthSecret,
} from '../../core/services/remote-room.service';
import { WavelengthDialComponent } from '../../games/wavelength/components/wavelength-dial.component';
import { WavelengthSideGuess, clampDialValue } from '../../games/wavelength/wavelength.engine';

@Component({
  selector: 'app-wavelength-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, WavelengthDialComponent],
  template: `
    <div class="remote-player-page">
      @if (isLoading()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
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
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="status-emoji">🏆</span>
          <h2>¡Partida Finalizada!</h2>
          @if (room()?.config?.gameMode === 'teams') {
            <div class="teams-scores-mini">
              <div class="t-box a">Equipo A <strong>{{ wState()?.teamScores?.A || 0 }}</strong></div>
              <div class="t-box b">Equipo B <strong>{{ wState()?.teamScores?.B || 0 }}</strong></div>
            </div>
          } @else {
            <div class="coop-final-mini">{{ wState()?.teamScores?.coop || 0 }} pts</div>
          }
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
            <span class="room-pill">SALA #{{ room()?.roomId }} • Turno {{ wState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              @if (room()?.config?.gameMode === 'teams') {
                Equipo {{ myTeamId() }} •
                <span class="cyan">A: {{ wState()?.teamScores?.A || 0 }}</span> vs
                <span class="orange">B: {{ wState()?.teamScores?.B || 0 }}</span>
              } @else {
                Grupo: <strong>{{ wState()?.teamScores?.coop || 0 }} pts</strong>
              }
            </div>
          </div>

          <button type="button" class="btn-exit-seat" (click)="leaveSeat()">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!wState() || wState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="status-emoji">📡</span>
            <h3>Esperando el siguiente turno</h3>
            <p>Cuando el anfitrión saque una tarjeta de espectro, el dial aparecerá aquí en vivo.</p>
          </div>
        }

        <!-- FASE 1: PSÍQUICO VE EL OBJETIVO Y DA PISTA -->
        @if (wState()?.phase === 'psychic_clue') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            @if (isMyPsychicTurn()) {
              <span class="phase-pill">🧠 ¡Eres el Líder (Psíquico)!</span>
              <h3 class="phase-title">Observa el objetivo y da una pista</h3>
              @if (mySecret() && mySecret()?.roundNumber === wState()?.roundNumber) {
                <app-wavelength-dial
                  [leftLabel]="wState()!.leftLabel"
                  [rightLabel]="wState()!.rightLabel"
                  [targetValue]="mySecret()!.targetPosition"
                  [showTarget]="true"
                  [showNeedle]="false"
                  [interactive]="false"
                />
                <div class="clue-row">
                  <input
                    type="text"
                    class="clue-input"
                    [(ngModel)]="clueText"
                    placeholder="Escribe tu pista para el equipo..."
                    maxlength="60"
                    (keyup.enter)="sendClue()"
                  />
                  <button type="button" class="btn-send" [disabled]="!clueText.trim()" (click)="sendClue()">
                    Enviar
                  </button>
                </div>
              } @else {
                <div class="waiting-box">
                  <span class="loading-spinner"></span>
                  <span>Recibiendo tu zona objetivo secreta...</span>
                </div>
              }
            } @else {
              <span class="phase-pill">⏳ Esperando al Líder</span>
              <h3 class="phase-title">{{ getPlayerName(wState()?.psychicPlayerId) }} está viendo el objetivo</h3>
              <p class="phase-sub">Pronto aparecerán los extremos y la pista para mover la aguja.</p>
            }
          </div>
        }

        <!-- FASE 2: MOVER LA AGUJA -->
        @if (wState()?.phase === 'team_guess') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="top-meta-row">
              <span class="phase-pill">
                {{ canIMoveDial() ? '🎚️ ¡Mueve la aguja!' : '👀 Observando en vivo' }}
              </span>
              @if (displayTimerSeconds() > 0) {
                <span class="timer-pill">⏱ {{ formatTime(displayTimerSeconds()) }}</span>
              }
            </div>

            @if (wState()?.clue) {
              <div class="clue-banner">
                <small>Pista de {{ getPlayerName(wState()?.psychicPlayerId) }}:</small>
                <strong>"{{ wState()?.clue }}"</strong>
              </div>
            }

            <app-wavelength-dial
              [leftLabel]="wState()!.leftLabel"
              [rightLabel]="wState()!.rightLabel"
              [value]="localDialValue()"
              [targetValue]="isMyPsychicTurn() && mySecret()?.roundNumber === wState()?.roundNumber ? mySecret()!.targetPosition : null"
              [showTarget]="isMyPsychicTurn() && mySecret()?.roundNumber === wState()?.roundNumber"
              [isRevealed]="false"
              [interactive]="canIMoveDial()"
              (valueChange)="onDialChange($event)"
              (dragEnd)="onDialDragEnd($event)"
            />
          </div>
        }

        <!-- FASE 3: CONTRA-PREDICCIÓN RIVAL -->
        @if (wState()?.phase === 'counter_guess') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="phase-pill orange">⚔️ Contra-predicción (+1 pt)</span>
            <h3 class="phase-title">
              {{ isRivalTeam() ? '¿El objetivo está a la Izquierda o Derecha?' : 'Esperando predicción del equipo rival...' }}
            </h3>
            <app-wavelength-dial
              [leftLabel]="wState()!.leftLabel"
              [rightLabel]="wState()!.rightLabel"
              [value]="wState()!.dialValue"
              [showTarget]="false"
              [isRevealed]="false"
              [interactive]="false"
              [showLeftRightHint]="true"
            />
            @if (isRivalTeam()) {
              <div class="counter-grid">
                <button type="button" class="btn-counter left" (click)="sendCounterGuess('left')">
                  ⬅️ Izquierda
                </button>
                <button type="button" class="btn-counter right" (click)="sendCounterGuess('right')">
                  Derecha ➡️
                </button>
              </div>
            }
          </div>
        }

        <!-- FASE 4: PRE-REVELACIÓN -->
        @if (wState()?.phase === 'pre_reveal') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="phase-pill">Aguja bloqueada</span>
            <h3 class="phase-title">¡El anfitrión está por revelar!</h3>
            <app-wavelength-dial
              [leftLabel]="wState()!.leftLabel"
              [rightLabel]="wState()!.rightLabel"
              [value]="wState()!.dialValue"
              [showTarget]="false"
              [isRevealed]="false"
              [interactive]="false"
            />
          </div>
        }

        <!-- FASE 5: REVELACIÓN ANIMADA -->
        @if (wState()?.phase === 'reveal' && wState()?.revealedSummary; as rev) {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="reveal-banner" [class.bullseye]="rev.points === 4">
              <h2>{{ rev.label }}</h2>
              <p>
                @if (room()?.config?.gameMode === 'teams') {
                  Equipo {{ rev.activeTeamId }}: <strong>+{{ rev.points }} pts</strong>
                  @if (rev.rivalCorrect) {
                    <span> • Rival: <strong>+1 pt</strong></span>
                  }
                } @else {
                  Grupo: <strong>+{{ rev.points }} pts</strong>
                }
              </p>
            </div>

            <app-wavelength-dial
              [leftLabel]="wState()!.leftLabel"
              [rightLabel]="wState()!.rightLabel"
              [value]="rev.guessPosition"
              [targetValue]="rev.targetPosition"
              [showTarget]="true"
              [isRevealed]="true"
              [interactive]="false"
              [lastPoints]="rev.points"
            />

            <p class="waiting-next">Esperando que el anfitrión inicie el siguiente turno...</p>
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

    .status-card,
    .player-header-card,
    .phase-card {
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
      opacity: 0.48;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-card,
    .phase-card.centered {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-sm);
    }

    .status-emoji { font-size: 44px; }

    .player-header-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .room-pill {
      font-size: 10px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      background: rgba(6, 182, 212, 0.2);
      color: #67e8f9;
      display: inline-block;
      margin-bottom: 4px;
    }

    .p-name { font-size: 18px; font-weight: 800; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .cyan { color: #22d3ee; font-weight: 800; }
    .orange { color: #fb923c; font-weight: 800; }

    .btn-exit-seat {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .phase-card { display: flex; flex-direction: column; gap: 12px; }
    .top-meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

    .phase-pill {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(6, 182, 212, 0.2);
      color: #67e8f9;
    }
    .phase-pill.orange { background: rgba(249, 115, 22, 0.22); color: #fdba74; }

    .timer-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
    }

    .phase-title { margin: 0; font-size: 20px; font-weight: 900; }
    .phase-sub { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .clue-banner {
      text-align: center;
      padding: 10px;
      border-radius: var(--radius-lg);
      background: rgba(6, 182, 212, 0.16);
      border: 1px solid rgba(6, 182, 212, 0.4);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .clue-banner small { font-size: 11px; color: var(--color-text-secondary); }
    .clue-banner strong { font-size: 20px; }

    .clue-row { display: flex; gap: 8px; }
    .clue-input {
      flex: 1;
      min-height: 46px;
      padding: 0 12px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 15px;
    }
    .btn-send {
      min-height: 46px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-md);
      background: #06b6d4;
      color: #082f49;
      font-weight: 800;
      cursor: pointer;
    }
    .btn-send:disabled { opacity: 0.5; }

    .counter-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .btn-counter {
      min-height: 52px;
      border-radius: var(--radius-lg);
      border: 2px solid transparent;
      font-size: 16px;
      font-weight: 900;
      color: var(--color-text-primary);
      cursor: pointer;
    }
    .btn-counter.left { background: rgba(6, 182, 212, 0.22); border-color: #06b6d4; }
    .btn-counter.right { background: rgba(249, 115, 22, 0.22); border-color: #f97316; }

    .reveal-banner {
      text-align: center;
      padding: 12px;
      border-radius: var(--radius-lg);
      background: rgba(249, 115, 22, 0.16);
      border: 1px solid rgba(249, 115, 22, 0.45);
    }
    .reveal-banner.bullseye { background: rgba(6, 182, 212, 0.2); border-color: #06b6d4; }
    .reveal-banner h2 { margin: 0; }
    .reveal-banner p { margin: 4px 0 0; font-size: 13px; color: var(--color-text-secondary); }

    .teams-scores-mini { display: flex; gap: 10px; width: 100%; }
    .t-box {
      flex: 1;
      padding: 12px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: 13px;
    }
    .t-box strong { font-size: 28px; }
    .coop-final-mini { font-size: 36px; font-weight: 900; color: #38bdf8; }

    .btn-primary-pill {
      display: inline-flex;
      padding: 10px 20px;
      border-radius: var(--radius-full);
      background: linear-gradient(135deg, #06b6d4, #3b82f6);
      color: #ffffff;
      text-decoration: none;
      font-weight: 800;
    }

    .waiting-box { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 14px; }
    .waiting-next { margin: 0; text-align: center; font-size: 12px; color: var(--color-text-secondary); }

    .loading-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.25);
      border-top-color: #06b6d4;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    .loading-spinner.large { width: 32px; height: 32px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class WavelengthRemotePlayerComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('wavelength')?.metadata?.theme);

  roomId = signal<string>('');
  room = signal<RemoteRoomDoc | null>(null);
  mySecret = signal<RemoteWavelengthSecret | null>(null);
  isLoading = signal<boolean>(true);
  localDialValue = signal<number>(50);
  displayTimerSeconds = signal<number>(0);

  clueText = '';

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastDialSyncAt = 0;

  readonly wState = computed(() => this.room()?.wavelengthState || null);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.remoteRoom.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly myTeamId = computed(() => {
    const me = this.myPlayer();
    if (!me) return 'A';
    return this.wState()?.teamAssignments?.[me.id] || 'A';
  });

  readonly isMyPsychicTurn = computed(() => {
    const me = this.myPlayer();
    return !!me && this.wState()?.psychicPlayerId === me.id;
  });

  readonly isActiveTeam = computed(() => {
    if (this.room()?.config?.gameMode === 'coop') return true;
    return this.myTeamId() === this.wState()?.activeTeamId;
  });

  readonly isRivalTeam = computed(() => {
    if (this.room()?.config?.gameMode === 'coop') return false;
    return !this.isActiveTeam();
  });

  readonly canIMoveDial = computed(() => {
    return this.wState()?.phase === 'team_guess' && this.isActiveTeam() && !this.isMyPsychicTurn();
  });

  ngOnInit(): void {
    this.route.params.subscribe(async (params) => {
      const code = (params['roomId'] || '').toUpperCase().trim();
      if (!code) return;
      this.roomId.set(code);
      try {
        const user = await this.remoteRoom.ensureAuth();
        this.subscribeToRoom(code);
        this.subscribeToMySecret(code, user.uid);
      } catch {
        this.isLoading.set(false);
      }
    });

    this.timerInterval = setInterval(() => {
      const st = this.wState();
      if (!st) return;
      if (st.debateEndsAt) {
        this.displayTimerSeconds.set(Math.max(0, Math.round((st.debateEndsAt - Date.now()) / 1000)));
      } else {
        this.displayTimerSeconds.set(st.debateSecondsRemaining || 0);
      }
    }, 500);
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
      const st = doc.wavelengthState;
      if (st && typeof st.dialValue === 'number') {
        this.localDialValue.set(st.dialValue);
      }
    });
  }

  private subscribeToMySecret(code: string, uid: string): void {
    if (this.secretUnsub) this.secretUnsub();
    this.secretUnsub = this.remoteRoom.listenToMyWavelengthSecret(code, uid, (secret) => {
      this.mySecret.set(secret);
    });
  }

  getPlayerName(id: string | null | undefined): string {
    if (!id) return '';
    return this.room()?.players?.find((p) => p.id === id)?.name || 'Jugador';
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async sendClue(): Promise<void> {
    const clue = this.clueText.trim();
    if (!clue) return;
    await this.remoteRoom.submitWavelengthClue(this.roomId(), clue);
    this.clueText = '';
  }

  onDialChange(value: number): void {
    const v = clampDialValue(value);
    this.localDialValue.set(v);
    const now = Date.now();
    if (now - this.lastDialSyncAt > 120) {
      this.lastDialSyncAt = now;
      this.remoteRoom.updateWavelengthDial(this.roomId(), v);
    }
  }

  onDialDragEnd(value: number): void {
    const v = clampDialValue(value);
    this.localDialValue.set(v);
    this.remoteRoom.updateWavelengthDial(this.roomId(), v);
  }

  async sendCounterGuess(side: WavelengthSideGuess): Promise<void> {
    await this.remoteRoom.submitWavelengthCounterGuess(this.roomId(), side);
  }

  async leaveSeat(): Promise<void> {
    const me = this.myPlayer();
    if (me) await this.remoteRoom.releasePlayerSeat(this.roomId(), me.id);
    this.router.navigate(['/match/join']);
  }
}
