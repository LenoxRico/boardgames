import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
  RemoteTabooSpeakerSecret,
  RemoteTabooState,
} from '../../core/services/remote-room.service';
import { decodeForbiddenList } from '../../games/taboo/taboo.words';
import {
  TabooActionKind,
  computeTabooTurnScore,
} from '../../games/taboo/taboo.engine';

@Component({
  selector: 'app-taboo-remote-player',
  standalone: true,
  imports: [CommonModule, RouterModule],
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
          <a routerLink="/match/join" [queryParams]="{ game: 'taboo' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Partida Finalizada!</h2>
          <div class="standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong class="tabular-nums">{{ p.score || 0 }} pts</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" [queryParams]="{ game: 'taboo' }" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'taboo' }"
            class="btn-primary-pill"
          >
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
            <span class="room-pill">SALA #{{ room()?.roomId }} • T{{ tbState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              ⭐ <span class="tabular-nums">{{ myPlayer()?.score || 0 }}</span> pts •
              <strong>{{ isSpeaker() ? '🎙️ Emisor' : '👂 Adivinador / Árbitro' }}</strong>
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY / HANDOFF -->
        @if (!tbState() || tbState()?.phase === 'lobby' || tbState()?.phase === 'handoff') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="status-emoji">{{ tbState()?.phase === 'handoff' && isSpeaker() ? '🎙️' : '🚫' }}</span>
            <h3>
              {{
                tbState()?.phase === 'handoff'
                  ? isSpeaker()
                    ? '¡Es tu turno de describir!'
                    : 'Turno de ' + speakerName()
                  : 'Esperando inicio de partida'
              }}
            </h3>
            <p class="subtitle">
              {{
                tbState()?.phase === 'handoff'
                  ? 'El anfitrión iniciará el reloj en un instante.'
                  : 'El anfitrión comenzará el primer turno desde la mesa.'
              }}
            </p>
          </div>
        } @else if (tbState()?.phase === 'playing') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="playing-top">
              <span class="speaker-pill">🎙️ {{ speakerName() }}</span>
              <div class="timer-pill" [class.urgent]="remainingSeconds() <= 10">
                <span class="material-symbols-outlined">timer</span>
                <span class="tabular-nums">{{ remainingSeconds() }}s</span>
              </div>
            </div>

            <div class="counters-strip">
              <div class="counter-box hit"><strong class="tabular-nums">{{ tbState()?.hits || 0 }}</strong><span>Aciertos</span></div>
              <div class="counter-box skip">
                <strong class="tabular-nums">
                  {{ tbState()?.skips || 0 }}{{ (tbState()?.maxSkipsPerTurn || 0) > 0 ? '/' + tbState()?.maxSkipsPerTurn : '' }}
                </strong>
                <span>Omisiones</span>
              </div>
              <div class="counter-box taboo"><strong class="tabular-nums">{{ tbState()?.taboos || 0 }}</strong><span>Infracciones</span></div>
              <div class="counter-box score"><strong class="tabular-nums">{{ liveScore() }}</strong><span>Pts</span></div>
            </div>

            @if (isSpeaker()) {
              @if (currentSpeakerSecret(); as sec) {
                <div class="taboo-card-box">
                  <div class="tc-header">
                    <span class="tc-chip">TARJETA #{{ (tbState()?.activeCardSeq ?? 0) + 1 }}</span>
                    <span class="tc-word">{{ sec.word }}</span>
                  </div>
                  <div class="tc-forbidden-list">
                    @for (fw of decodedForbidden(); track fw) {
                      <div class="tc-forbidden-item">
                        <span class="fw-x">✕</span>
                        <span>{{ fw }}</span>
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <div class="loading-card-box">
                  <span class="loading-spinner"></span>
                  <span>Cargando siguiente tarjeta secreta...</span>
                </div>
              }
            } @else {
              <div class="referee-box">
                <span class="ref-emoji">👂</span>
                <h3>Adivina la palabra de {{ speakerName() }}</h3>
                <p class="subtitle">
                  Pulsa <strong>¡Acierto!</strong> si la adivinaron o <strong>¡Infracción!</strong> si dijo una palabra prohibida.
                </p>
              </div>
            }

            @if (feedbackMsg()) {
              <div class="feedback-toast">{{ feedbackMsg() }}</div>
            }

            <div class="action-buttons-grid">
              <button
                type="button"
                class="btn-act taboo"
                [disabled]="isActing()"
                (click)="sendAction('taboo')"
              >
                <span class="act-icon">🚨</span>
                <span>Infracción {{ tbState()?.tabooPenalty ? '(-1)' : '(0)' }}</span>
              </button>

              <button
                type="button"
                class="btn-act skip"
                [disabled]="isActing() || !canSkip()"
                (click)="sendAction('skip')"
              >
                <span class="act-icon">⏭️</span>
                <span>{{ canSkip() ? 'Omitir' : 'Límite' }}</span>
              </button>

              <button
                type="button"
                class="btn-act hit"
                [disabled]="isActing()"
                (click)="sendAction('hit')"
              >
                <span class="act-icon">✅</span>
                <span>¡Acierto!</span>
              </button>
            </div>
          </div>
        } @else if (tbState()?.phase === 'turn_result') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">⏱️</span>
            <h3>Turno finalizado • {{ speakerName() }}</h3>
            @if (tbState()?.lastTurnSummary; as sum) {
              <div class="summary-big-score tabular-nums">
                {{ sum.score >= 0 ? '+' + sum.score : sum.score }} pts
              </div>
              <div class="counters-strip wide">
                <div class="counter-box hit"><strong>{{ sum.hits }}</strong><span>Aciertos</span></div>
                <div class="counter-box skip"><strong>{{ sum.skips }}</strong><span>Omisiones</span></div>
                <div class="counter-box taboo"><strong>{{ sum.taboos }}</strong><span>Infracciones</span></div>
              </div>
            }
            <p class="subtitle">Esperando al siguiente jugador...</p>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; padding: var(--space-md); max-width: 600px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 60px; }

    .status-card, .player-header-card, .phase-card {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .status-card > *:not(.card-thematic-art),
    .player-header-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 200px; height: 200px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.4; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-card { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: var(--space-xl); margin-top: 10vh; }
    .status-emoji { font-size: 48px; }
    .subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .player-header-card { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .header-left { display: flex; flex-direction: column; gap: 2px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #fda4af; }
    .p-name { font-size: 19px; font-weight: 900; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 11px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }

    .playing-top { display: flex; justify-content: space-between; align-items: center; }
    .speaker-pill { font-size: 13px; font-weight: 800; }
    .timer-pill { display: inline-flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 18px; font-weight: 900; }
    .timer-pill.urgent { background: rgba(244,63,94,0.24); border-color: #f43f5e; color: #fda4af; }

    .counters-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; width: 100%; }
    .counters-strip.wide { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .counter-box { padding: 8px 4px; border-radius: var(--radius-md); background: var(--color-surface-container-high); display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 10px; color: var(--color-text-secondary); }
    .counter-box strong { font-size: 19px; font-weight: 900; }
    .counter-box.hit strong { color: #34d399; }
    .counter-box.skip strong { color: #fbbf24; }
    .counter-box.taboo strong { color: #fb7185; }
    .counter-box.score strong { color: #f8fafc; }

    .taboo-card-box { border-radius: 20px; overflow: hidden; border: 2px solid #f43f5e; background: var(--color-surface-container-high); }
    .tc-header { background: linear-gradient(135deg,#f43f5e,#e11d48); padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 4px; color: #fff; text-align: center; }
    .tc-chip { font-size: 10px; font-weight: 800; letter-spacing: 1px; opacity: 0.9; }
    .tc-word { font-size: 28px; font-weight: 900; text-transform: uppercase; }
    .tc-forbidden-list { padding: 12px; display: flex; flex-direction: column; gap: 7px; }
    .tc-forbidden-item { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 12px; border-radius: 12px; background: rgba(244,63,94,0.14); border: 1px solid rgba(244,63,94,0.4); font-size: 16px; font-weight: 800; color: var(--color-text-primary); }
    :host-context([data-theme='light']) .tc-forbidden-item { color: #881337; background: rgba(244,63,94,0.12); border-color: rgba(225,29,72,0.45); }
    .fw-x { color: #e11d48; font-weight: 900; }

    .loading-card-box, .referee-box { padding: 20px 14px; border-radius: 16px; background: var(--color-surface-container-high); display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
    .ref-emoji { font-size: 38px; }
    .referee-box h3 { margin: 0; font-size: 17px; }

    .feedback-toast { padding: 8px 12px; border-radius: 10px; background: rgba(245,158,11,0.2); border: 1px solid #f59e0b; color: #fde047; font-size: 12px; font-weight: 800; text-align: center; }

    .action-buttons-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .btn-act { min-height: 68px; border-radius: 15px; border: none; color: #fff; font-size: 12px; font-weight: 900; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; padding: 6px 4px; text-align: center; }
    .btn-act:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-act.taboo { background: linear-gradient(135deg,#e11d48,#9f1239); }
    .btn-act.skip { background: linear-gradient(135deg,#f59e0b,#d97706); color: #0f172a; }
    .btn-act.hit { background: linear-gradient(135deg,#10b981,#047857); }
    .act-icon { font-size: 21px; }

    .summary-big-score { font-size: 40px; font-weight: 900; color: #34d399; }
    .standings { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .standing-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(245,158,11,0.65); background: rgba(245,158,11,0.14); }
    .btn-primary-pill { display: inline-flex; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg,#f43f5e,#fb923c); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner { width: 20px; height: 20px; border: 2px solid rgba(255,255,255,0.2); border-top-color: #f43f5e; border-radius: 50%; animation: spin 0.8s linear infinite; }
    .loading-spinner.large { width: 32px; height: 32px; border-width: 3px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class TabooRemotePlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('taboo')?.metadata.theme);
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly speakerSecret = signal<RemoteTabooSpeakerSecret | null>(null);
  readonly myUid = this.remoteRoom.currentUserId;
  readonly remainingSeconds = signal(0);
  readonly isActing = signal(false);
  readonly feedbackMsg = signal('');

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private timerInterval?: any;

  readonly tbState = computed<RemoteTabooState | null>(
    () => this.room()?.tabooState || null
  );

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly isSpeaker = computed(
    () => !!this.myPlayer() && this.myPlayer()!.id === this.tbState()?.speakerPlayerId
  );

  readonly speakerName = computed(() => {
    const spId = this.tbState()?.speakerPlayerId;
    return this.room()?.players.find((p) => p.id === spId)?.name || 'Jugador';
  });

  readonly currentSpeakerSecret = computed(() => {
    const sec = this.speakerSecret();
    const st = this.tbState();
    if (!sec || !st) return null;
    if (sec.roundNumber !== st.roundNumber || sec.round !== st.activeCardSeq) return null;
    return sec;
  });

  readonly decodedForbidden = computed(() =>
    decodeForbiddenList(this.currentSpeakerSecret()?.hint)
  );

  readonly liveScore = computed(() => {
    const st = this.tbState();
    return computeTabooTurnScore(st?.hits || 0, st?.taboos || 0, st?.tabooPenalty ?? true);
  });

  readonly canSkip = computed(() => {
    const st = this.tbState();
    const max = st?.maxSkipsPerTurn ?? 0;
    return max <= 0 || (st?.skips || 0) < max;
  });

  readonly sortedPlayersByScore = computed(() =>
    [...(this.room()?.players || [])].sort((a, b) => (b.score || 0) - (a.score || 0))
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
      if (initial) {
        this.room.set(initial);
        this.syncTimer(initial.tabooState || null);
      }

      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
        this.syncTimer(doc.tabooState || null);
      });

      this.secretUnsub = this.remoteRoom.listenToMyTabooSecret(
        this.roomId,
        user.uid,
        (secret) => this.speakerSecret.set(secret)
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.clearTimer();
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
  }

  async sendAction(action: TabooActionKind): Promise<void> {
    const me = this.myPlayer();
    const st = this.tbState();
    if (!me || !st || st.phase !== 'playing' || this.isActing()) return;

    this.isActing.set(true);
    try {
      const resolvedWord = this.isSpeaker() ? this.currentSpeakerSecret()?.word || '' : '';
      const res = await this.remoteRoom.performTabooAction(
        this.roomId,
        st.activeCardSeq,
        action,
        me.name,
        resolvedWord
      );
      if (!res.applied && res.reason === 'stale_card') {
        this.flash('⚠️ Tarjeta ya registrada por otro jugador.');
      } else if (!res.applied && res.reason === 'skip_limit') {
        this.flash('⛔ Sin omisiones restantes.');
      }
    } finally {
      this.isActing.set(false);
    }
  }

  private flash(msg: string): void {
    this.feedbackMsg.set(msg);
    setTimeout(() => {
      if (this.feedbackMsg() === msg) this.feedbackMsg.set('');
    }, 2200);
  }

  private syncTimer(st: RemoteTabooState | null): void {
    this.clearTimer();
    if (!st || st.phase !== 'playing' || !st.timerEndsAt) {
      this.remainingSeconds.set(0);
      return;
    }
    const tick = () => {
      this.remainingSeconds.set(Math.max(0, Math.ceil((st.timerEndsAt! - Date.now()) / 1000)));
    };
    tick();
    this.timerInterval = setInterval(tick, 300);
  }

  private clearTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  leaveSeat(): void {
    this.remoteRoom.clearClaimedSession(this.roomId);
    this.router.navigate(['/match/join'], { queryParams: { game: 'taboo' } });
  }
}
