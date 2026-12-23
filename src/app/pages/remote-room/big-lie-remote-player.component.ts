import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteBigLieSecret,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';

@Component({
  selector: 'app-big-lie-remote-player',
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
            <span class="room-pill">SALA #{{ room()?.roomId }} • R{{ blState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">⭐ {{ myPlayer()?.score || 0 }} pts</div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!blState() || blState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">🤥</span>
            <h3>Esperando la pregunta</h3>
            <p>Cuando el anfitrión inicie la ronda, aparecerá el dato curioso para inventar tu mentira.</p>
          </div>
        }

        <!-- FASE 1: ESCRIBIR MENTIRA -->
        @if (blState()?.phase === 'writing') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="top-row">
              <span class="phase-pill">{{ blState()?.categoryEmoji }} {{ blState()?.categoryLabel }}</span>
              @if (displayTimerSeconds() > 0) {
                <span class="timer-pill" [class.low]="displayTimerSeconds() <= 10">⏱ {{ formatTime(displayTimerSeconds()) }}</span>
              }
            </div>

            <div class="question-box">
              <span>{{ promptParts().before }}</span>
              <span class="blank">________</span>
              <span>{{ promptParts().after }}</span>
            </div>

            @if (hasSubmittedLie()) {
              <div class="done-box">
                <strong>✅ ¡Mentira enviada!</strong>
                <p>Esperando al resto ({{ (blState()?.writtenPlayerIds || []).length }}/{{ (room()?.players || []).length }})...</p>
              </div>
            } @else {
              <div class="lie-form">
                <input
                  type="text"
                  class="lie-input"
                  [(ngModel)]="lieDraft"
                  placeholder="Inventa una mentira creíble..."
                  maxlength="55"
                  (keyup.enter)="sendLie()"
                />
                <button
                  type="button"
                  class="btn-primary"
                  [disabled]="!lieDraft.trim() || isSubmitting()"
                  (click)="sendLie()"
                >
                  Enviar Mentira
                </button>
              </div>
            }
          </div>
        }

        <!-- FASE 2: VOTACIÓN -->
        @if (blState()?.phase === 'voting') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <div class="top-row">
              <span class="phase-pill">🗳️ ¿Cuál es la verdad?</span>
              <span class="timer-pill">{{ (blState()?.votedPlayerIds || []).length }}/{{ (room()?.players || []).length }}</span>
            </div>

            <div class="question-box compact">
              <span>{{ promptParts().before }}</span>
              <span class="blank">________</span>
              <span>{{ promptParts().after }}</span>
            </div>

            @if (myVoteOptionId()) {
              <div class="done-box">
                <strong>✅ ¡Voto registrado!</strong>
                <p>Esperando que el anfitrión revele la verdad...</p>
              </div>
            } @else {
              <div class="options-grid">
                @for (opt of blState()?.publicOptions || []; track opt.id) {
                  @let isOwn = mySecret()?.roundNumber === blState()?.roundNumber && mySecret()?.ownOptionId === opt.id;
                  <button
                    type="button"
                    class="btn-opt"
                    [disabled]="isOwn || isSubmitting()"
                    (click)="castVote(opt.id)"
                  >
                    <span>{{ opt.text }}</span>
                    @if (isOwn) {
                      <small>(Tu mentira)</small>
                    }
                  </button>
                }
              </div>
            }
          </div>
        }

        <!-- FASE 3: REVELACIÓN -->
        @if (blState()?.phase === 'reveal' && blState()?.revealedSummary; as sum) {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <div class="reveal-banner">
              <span class="phase-pill gold">✨ Verdad Revelada</span>
              <p>
                {{ promptParts().before }}
                <strong>{{ sum.realAnswer }}</strong>
                {{ promptParts().after }}
              </p>
            </div>

            <div class="my-round-score">
              Esta ronda sumaste:
              <strong>+{{ sum.pointsByPlayer[myPlayer()!.id] || 0 }} pts</strong>
              <small>
                ({{ sum.correctGuessByPlayer[myPlayer()!.id] ? '✓ Acertaste la verdad' : '✗ No acertaste' }}
                @if ((sum.fooledCountByPlayer[myPlayer()!.id] || 0) > 0) {
                  • Engañaste a {{ sum.fooledCountByPlayer[myPlayer()!.id] }}
                })
              </small>
            </div>

            <div class="options-revealed">
              @for (opt of sum.revealedOptions; track opt.id) {
                <div class="opt-res" [class.real]="opt.isReal">
                  <div class="opt-top">
                    <strong>{{ opt.text }}</strong>
                    @if (opt.isReal) {
                      <span class="tag real">✅ VERDAD</span>
                    } @else {
                      <span class="tag lie">🎭 {{ getNames(opt.authorIds) }}</span>
                    }
                  </div>
                  <small>
                    {{ opt.voterIds.length === 0 ? 'Sin votos' : 'Votaron: ' + getNames(opt.voterIds) }}
                  </small>
                </div>
              }
            </div>

            <p class="waiting-next">Esperando la siguiente ronda...</p>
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
    .room-pill { font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); background: rgba(234, 179, 8, 0.22); color: #fef08a; display: inline-block; margin-bottom: 4px; }
    .p-name { font-size: 18px; font-weight: 800; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .phase-card { display: flex; flex-direction: column; gap: 12px; }
    .top-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .phase-pill { font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: var(--radius-full); background: rgba(139, 92, 246, 0.26); color: #ddd6fe; }
    .phase-pill.gold { background: rgba(234, 179, 8, 0.26); color: #fef08a; }
    .timer-pill { font-size: 12px; font-weight: 900; padding: 3px 10px; border-radius: var(--radius-full); background: var(--color-surface-container-high); }
    .timer-pill.low { color: #fca5a5; background: rgba(239, 68, 68, 0.25); }

    .question-box {
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(234, 179, 8, 0.14));
      border: 2px solid rgba(250, 204, 21, 0.4);
      font-size: 19px;
      font-weight: 800;
      text-align: center;
      line-height: 1.4;
    }
    .question-box.compact { font-size: 16px; }
    .blank { display: inline-block; padding: 0 8px; margin: 0 3px; border-bottom: 3px solid #facc15; color: #fde047; }

    .lie-form { display: flex; flex-direction: column; gap: 10px; }
    .lie-input { min-height: 48px; padding: 0 14px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 16px; }
    .btn-primary { min-height: 48px; border: none; border-radius: var(--radius-lg); background: linear-gradient(135deg, #eab308, #8b5cf6); color: #fff; font-size: 15px; font-weight: 900; cursor: pointer; }
    .btn-primary:disabled { opacity: 0.5; }

    .done-box { text-align: center; padding: 14px; border-radius: var(--radius-lg); background: rgba(16, 185, 129, 0.16); border: 1px solid rgba(16, 185, 129, 0.45); }
    .done-box p { margin: 4px 0 0; font-size: 13px; color: var(--color-text-secondary); }

    .options-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
    .btn-opt {
      padding: 14px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 15px;
      font-weight: 800;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      cursor: pointer;
    }
    .btn-opt:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-opt small { font-size: 11px; color: var(--color-text-muted); }

    .reveal-banner { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .reveal-banner p { margin: 0; font-size: 16px; font-weight: 700; }
    .reveal-banner strong { color: #34d399; }

    .my-round-score { text-align: center; padding: 12px; border-radius: var(--radius-lg); background: rgba(250, 204, 21, 0.18); display: flex; flex-direction: column; gap: 2px; }
    .my-round-score strong { font-size: 22px; color: #facc15; }
    .my-round-score small { font-size: 12px; color: var(--color-text-secondary); }

    .options-revealed { display: flex; flex-direction: column; gap: 6px; }
    .opt-res { padding: 10px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); display: flex; flex-direction: column; gap: 2px; }
    .opt-res.real { border-color: #10b981; background: rgba(16, 185, 129, 0.18); }
    .opt-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tag { font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); }
    .tag.real { background: #10b981; color: #052e16; }
    .tag.lie { background: rgba(139, 92, 246, 0.3); color: #ddd6fe; }

    .standings { width: 100%; display: flex; flex-direction: column; gap: 6px; }
    .standing-row { display: flex; justify-content: space-between; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(250, 204, 21, 0.55); background: rgba(250, 204, 21, 0.16); }
    .waiting-next { margin: 0; text-align: center; font-size: 12px; color: var(--color-text-secondary); }
    .btn-primary-pill { display: inline-flex; padding: 10px 20px; border-radius: var(--radius-full); background: linear-gradient(135deg, #eab308, #8b5cf6); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner { width: 16px; height: 16px; border: 2px solid rgba(255, 255, 255, 0.25); border-top-color: #eab308; border-radius: 50%; animation: spin 0.8s linear infinite; }
    .loading-spinner.large { width: 32px; height: 32px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class BigLieRemotePlayerComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('big-lie')?.metadata?.theme);

  roomId = signal<string>('');
  room = signal<RemoteRoomDoc | null>(null);
  mySecret = signal<RemoteBigLieSecret | null>(null);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  displayTimerSeconds = signal<number>(0);

  lieDraft = '';

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private timerInterval?: any;

  readonly blState = computed(() => this.room()?.bigLieState || null);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.remoteRoom.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly promptParts = computed(() => {
    const p = this.blState()?.prompt || '';
    const idx = p.indexOf('____');
    if (idx === -1) return { before: p, after: '' };
    return { before: p.slice(0, idx), after: p.slice(idx + 4) };
  });

  readonly hasSubmittedLie = computed(() => {
    const me = this.myPlayer();
    if (!me) return false;
    return (this.blState()?.writtenPlayerIds || []).includes(me.id);
  });

  readonly myVoteOptionId = computed(() => {
    const me = this.myPlayer();
    if (!me) return null;
    return this.blState()?.votes?.[me.id] || null;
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
      const st = this.blState();
      if (!st || !st.timerEndsAt) {
        this.displayTimerSeconds.set(0);
        return;
      }
      this.displayTimerSeconds.set(Math.max(0, Math.ceil((st.timerEndsAt - Date.now()) / 1000)));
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
    });
  }

  private subscribeToSecret(code: string, uid: string): void {
    if (this.secretUnsub) this.secretUnsub();
    this.secretUnsub = this.remoteRoom.listenToMyBigLieSecret(code, uid, (sec) => {
      this.mySecret.set(sec);
    });
  }

  getNames(ids: string[]): string {
    const players = this.room()?.players || [];
    return ids.map((id) => players.find((p) => p.id === id)?.name || 'Jugador').join(', ');
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async sendLie(): Promise<void> {
    const me = this.myPlayer();
    const text = this.lieDraft.trim();
    if (!me || !text) return;
    this.isSubmitting.set(true);
    const res = await this.remoteRoom.submitBigLieText(this.roomId(), me.id, text);
    this.isSubmitting.set(false);
    if (res.success) {
      this.lieDraft = '';
    }
  }

  async castVote(optionId: string): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;
    this.isSubmitting.set(true);
    await this.remoteRoom.submitBigLieVote(this.roomId(), me.id, optionId);
    this.isSubmitting.set(false);
  }

  async leaveSeat(): Promise<void> {
    const me = this.myPlayer();
    if (me) await this.remoteRoom.releasePlayerSeat(this.roomId(), me.id);
    this.router.navigate(['/match/join']);
  }
}
