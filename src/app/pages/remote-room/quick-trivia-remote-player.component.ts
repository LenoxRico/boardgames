import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemotePlayerInfo,
  RemoteQuickTriviaState,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import {
  TRIVIA_PACK_META,
  TRIVIA_VISUAL_BADGES,
  TriviaPack,
  TriviaQuestion,
  TriviaVisualBadge,
} from '../../games/quick-trivia/quick-trivia.questions';
import {
  TriviaLifelinesUsage,
  getEliminatedIndicesForFiftyFifty,
} from '../../games/quick-trivia/quick-trivia.engine';

@Component({
  selector: 'app-quick-trivia-remote-player',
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
          <a routerLink="/match/join" [queryParams]="{ game: 'quick-trivia' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Trivia Rápida Finalizada!</h2>
          @if (qtState()?.playFormat === 'teams') {
            <div class="team-final-box">
              <strong>Equipo A: {{ qtState()?.teamScores?.A || 0 }} • Equipo B: {{ qtState()?.teamScores?.B || 0 }}</strong>
            </div>
          }
          <div class="standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong class="tabular-nums">{{ p.score || 0 }} pts</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" [queryParams]="{ game: 'quick-trivia' }" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'quick-trivia' }"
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
            <span class="room-pill">
              SALA #{{ room()?.roomId }} • P{{ qtState()?.questionNumber || 0 }}{{ (qtState()?.totalQuestions || 0) > 0 ? '/' + qtState()?.totalQuestions : '' }}
            </span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              ⭐ <span class="tabular-nums">{{ myPlayer()?.score || 0 }}</span> pts
              @if (qtState()?.playFormat === 'teams') {
                • <strong>Equipo {{ myTeamId() }}</strong>
              }
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!qtState() || qtState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="status-emoji">⚡</span>
            <h3>¡Preparado para la Trivia!</h3>
            <p class="subtitle">Esperando a que el anfitrión lance la primera pregunta.</p>
          </div>
        } @else if (currentQuestion(); as q) {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="q-top-bar">
              <span class="q-mode-chip" [class]="'qmode-' + q.mode">
                {{ q.mode === 'year' ? '💿 AÑO (HITSTER)' : q.mode === 'visual' ? '🖼️ LOGO / FOTO' : '⚡ CLÁSICA' }}
              </span>
              @if (isQuestionActive() && (qtState()?.timerSeconds || 0) > 0) {
                <div class="timer-pill" [class.urgent]="remainingSeconds() <= 5">
                  <span class="material-symbols-outlined">timer</span>
                  <span class="tabular-nums">{{ remainingSeconds() }}s</span>
                </div>
              }
            </div>

            @if (q.mode === 'year') {
              <div class="hitster-vinyl-banner">
                <div class="vinyl-disc" [class.spinning]="isQuestionActive()">
                  <div class="vinyl-center">
                    <span>{{ isReveal() ? q.hitsterYear : '????' }}</span>
                  </div>
                </div>
                <div class="vinyl-meta">
                  <span class="vinyl-tag">HITSTER • AÑO</span>
                  <strong class="vinyl-title">{{ q.hitsterLabel }}</strong>
                  <span class="vinyl-artist">{{ q.hitsterSublabel }}</span>
                </div>
              </div>
            }

            @if (q.mode === 'visual') {
              @let badge = getVisualBadge(q.visualKey);
              <div class="visual-card-showcase">
                <div
                  class="visual-emblem"
                  [class]="'shape-' + badge.shape"
                  [style.background]="badge.bg"
                >
                  <span class="ve-symbol">{{ badge.symbol }}</span>
                  @if (badge.sub) {
                    <span class="ve-sub">{{ badge.sub }}</span>
                  }
                </div>
                <span class="visual-caption">{{ q.visualCaption || 'LOGO / FOTO' }}</span>
              </div>
            }

            <h2 class="question-text">{{ q.prompt }}</h2>

            @if (isQuestionActive()) {
              <div class="lifelines-bar">
                <button
                  type="button"
                  class="btn-lifeline fifty"
                  [class.active]="myEliminated().length > 0"
                  [disabled]="myEliminated().length > 0 || myLifelines().fiftyFiftyLeft <= 0 || hasMyAnswer()"
                  (click)="useFiftyFifty()"
                >
                  ½ 50/50 ({{ myLifelines().fiftyFiftyLeft }})
                </button>
                <button
                  type="button"
                  class="btn-lifeline double"
                  [class.active]="myDouble()"
                  [disabled]="myDouble() || myLifelines().doubleLeft <= 0 || hasMyAnswer()"
                  (click)="useDouble()"
                >
                  ×2 {{ myDouble() ? 'Activado' : 'Doblar (' + myLifelines().doubleLeft + ')' }}
                </button>
              </div>
            }

            <div class="options-grid">
              @for (opt of q.options; track $index; let idx = $index) {
                @let eliminated = myEliminated().includes(idx);
                @let picked = myPickedIndex() === idx;
                @let isCorrect = idx === q.correctIndex;
                <button
                  type="button"
                  class="option-btn"
                  [class.eliminated]="eliminated && !isReveal()"
                  [class.picked]="picked && !isReveal()"
                  [class.reveal-correct]="isReveal() && isCorrect"
                  [class.reveal-wrong]="isReveal() && picked && !isCorrect"
                  [disabled]="(eliminated && !isReveal()) || isReveal() || hasMyAnswer()"
                  (click)="submitAnswer(idx)"
                >
                  <span class="opt-letter">{{ ['A', 'B', 'C', 'D'][idx] }}</span>
                  <span class="opt-text">{{ opt }}</span>
                  @if (isReveal() && isCorrect) {
                    <span class="opt-check">✓</span>
                  } @else if (isReveal() && picked && !isCorrect) {
                    <span class="opt-check err">✕</span>
                  }
                </button>
              }
            </div>

            @if (isQuestionActive() && hasMyAnswer()) {
              <div class="locked-note">
                ✅ Respuesta enviada. Esperando al resto y revelación del anfitrión...
              </div>
            }

            @if (isReveal()) {
              <div class="reveal-box">
                <div class="my-delta-banner" [class.ok]="myLastPoints() > 0">
                  {{ myLastPoints() > 0 ? '🎉 +' + myLastPoints() + ' puntos' : '0 puntos esta pregunta' }}
                </div>
                @if (q.explanation) {
                  <p class="reveal-explanation">💡 {{ q.explanation }}</p>
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; padding: var(--space-md); max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 60px; }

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
      position: absolute; top: 0; right: 0; width: 220px; height: 220px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.42; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-card { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: var(--space-xl); margin-top: 10vh; }
    .status-emoji { font-size: 48px; }
    .subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .team-final-box { padding: 8px 14px; border-radius: var(--radius-md); background: rgba(236,72,153,0.2); }

    .player-header-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .header-left { display: flex; flex-direction: column; gap: 2px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #f9a8d4; }
    .p-name { font-size: 20px; font-weight: 900; }
    .p-meta { font-size: 13px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }

    .q-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .q-mode-chip { font-size: 11px; font-weight: 900; padding: 4px 10px; border-radius: var(--radius-full); color: #fff; background: #8b5cf6; }
    .q-mode-chip.qmode-year { background: linear-gradient(135deg,#ec4899,#8b5cf6); }
    .q-mode-chip.qmode-visual { background: linear-gradient(135deg,#06b6d4,#3b82f6); }
    .timer-pill { display: inline-flex; align-items: center; gap: 4px; padding: 5px 11px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 15px; font-weight: 900; }
    .timer-pill.urgent { background: rgba(239,68,68,0.24); border-color: #ef4444; color: #fca5a5; }

    .hitster-vinyl-banner { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: var(--radius-xl); background: linear-gradient(135deg, rgba(17,24,39,0.9), rgba(76,29,149,0.75)); border: 1px solid rgba(236,72,153,0.5); }
    .vinyl-disc { width: 68px; height: 68px; border-radius: 50%; background: repeating-radial-gradient(circle, #111827 0 4px, #1f2937 4px 7px); border: 3px solid rgba(236,72,153,0.65); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .vinyl-disc.spinning { animation: spinSlow 6s linear infinite; }
    @keyframes spinSlow { to { transform: rotate(360deg); } }
    .vinyl-center { width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg,#ec4899,#8b5cf6); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 10px; font-weight: 900; }
    .vinyl-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .vinyl-tag { font-size: 9px; font-weight: 800; color: #f472b6; }
    .vinyl-title { font-size: 16px; font-weight: 900; color: #fff; }
    .vinyl-artist { font-size: 12px; color: #e2e8f0; }

    .visual-card-showcase { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px; border-radius: var(--radius-xl); background: var(--color-surface-container-high); border: 1px solid rgba(6,182,212,0.45); }
    .visual-emblem { width: 132px; height: 96px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #fff; border: 2px solid rgba(255,255,255,0.2); }
    .visual-emblem.shape-circle { width: 96px; height: 96px; border-radius: 50%; }
    .visual-emblem.shape-rounded { border-radius: 20px; }
    .visual-emblem.shape-flag { border-radius: 10px; }
    .visual-emblem.shape-diamond { width: 96px; height: 96px; border-radius: 22px; }
    .ve-symbol { font-size: 32px; font-weight: 900; }
    .ve-sub { font-size: 9px; font-weight: 900; background: rgba(0,0,0,0.45); padding: 2px 6px; border-radius: 99px; }
    .visual-caption { font-size: 10px; font-weight: 800; color: #67e8f9; }

    .question-text { margin: 0; font-size: 19px; font-weight: 900; line-height: 1.3; }

    .lifelines-bar { display: flex; gap: 8px; }
    .btn-lifeline { flex: 1; height: 42px; border-radius: var(--radius-full); border: 1px solid; font-size: 12px; font-weight: 800; cursor: pointer; background: var(--color-surface-container-high); }
    .btn-lifeline.fifty { border-color: rgba(6,182,212,0.6); color: #67e8f9; }
    .btn-lifeline.fifty.active { background: rgba(6,182,212,0.28); }
    .btn-lifeline.double { border-color: rgba(245,158,11,0.6); color: #fde047; }
    .btn-lifeline.double.active { background: rgba(245,158,11,0.32); }
    .btn-lifeline:disabled { opacity: 0.4; cursor: not-allowed; }

    .options-grid { display: flex; flex-direction: column; gap: 9px; }
    .option-btn { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 2px solid var(--color-border-default); color: var(--color-text-primary); font-size: 15px; font-weight: 700; text-align: left; cursor: pointer; }
    .option-btn.eliminated { opacity: 0.25; text-decoration: line-through; cursor: not-allowed; }
    .option-btn.picked { border-color: #8b5cf6; background: rgba(139,92,246,0.26); }
    .option-btn.reveal-correct { border-color: #10b981; background: rgba(16,185,129,0.24); }
    .option-btn.reveal-wrong { border-color: #ef4444; background: rgba(239,68,68,0.22); }
    .opt-letter { width: 28px; height: 28px; border-radius: 9px; background: var(--color-surface-container); display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 12px; flex-shrink: 0; }
    .opt-text { flex: 1; }
    .opt-check { font-size: 18px; font-weight: 900; color: #34d399; }
    .opt-check.err { color: #f87171; }

    .locked-note { padding: 10px; border-radius: var(--radius-md); background: rgba(139,92,246,0.2); text-align: center; font-size: 13px; font-weight: 700; }
    .reveal-box { display: flex; flex-direction: column; gap: 8px; }
    .my-delta-banner { padding: 12px; border-radius: var(--radius-md); background: rgba(239,68,68,0.22); color: #fca5a5; font-weight: 900; font-size: 16px; text-align: center; }
    .my-delta-banner.ok { background: rgba(16,185,129,0.22); color: #34d399; }
    .reveal-explanation { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .standings { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .standing-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(245,158,11,0.65); background: rgba(245,158,11,0.14); }
    .btn-primary-pill { display: inline-flex; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg,#ec4899,#8b5cf6); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner.large { width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #ec4899; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class QuickTriviaRemotePlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('quick-trivia')?.metadata.theme);
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly myUid = this.remoteRoom.currentUserId;
  readonly remainingSeconds = signal(0);

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;

  readonly qtState = computed<RemoteQuickTriviaState | null>(
    () => this.room()?.quickTriviaState || null
  );
  readonly currentQuestion = computed<TriviaQuestion | null>(
    () => this.qtState()?.currentQuestion || null
  );
  readonly isQuestionActive = computed(() => this.qtState()?.phase === 'question');
  readonly isReveal = computed(() => this.qtState()?.phase === 'reveal');

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly myTeamId = computed(() => {
    const me = this.myPlayer();
    if (!me) return 'A';
    return this.qtState()?.teamAssignments?.[me.id] || 'A';
  });

  readonly mySideKey = computed(() => {
    const me = this.myPlayer();
    if (!me) return '';
    return this.qtState()?.playFormat === 'teams' ? this.myTeamId() : me.id;
  });

  readonly myLifelines = computed<TriviaLifelinesUsage>(() => {
    const key = this.mySideKey();
    return (
      this.qtState()?.lifelinesBySide?.[key] || {
        fiftyFiftyLeft: 0,
        doubleLeft: 0,
      }
    );
  });

  readonly myEliminated = computed<number[]>(() => {
    const me = this.myPlayer();
    return (me && this.qtState()?.activeFiftyFiftyByPlayer?.[me.id]) || [];
  });

  readonly myDouble = computed<boolean>(() => {
    const me = this.myPlayer();
    return !!(me && this.qtState()?.activeDoubleByPlayer?.[me.id]);
  });

  readonly myPickedIndex = computed<number | null>(() => {
    const me = this.myPlayer();
    if (!me) return null;
    const ans = this.qtState()?.answersByPlayer?.[me.id];
    return ans ? ans.optionIndex : null;
  });

  readonly hasMyAnswer = computed(() => this.myPickedIndex() !== null);

  readonly myLastPoints = computed(() => {
    const me = this.myPlayer();
    if (!me) return 0;
    return this.qtState()?.lastPointsByPlayer?.[me.id] || 0;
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
      await this.remoteRoom.ensureAuth();
      const initial = await this.remoteRoom.getRoomData(this.roomId);
      if (initial) {
        this.room.set(initial);
        this.syncTimer(initial.quickTriviaState || null);
      }
      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
        this.syncTimer(doc.quickTriviaState || null);
      });
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.clearTimer();
    if (this.roomUnsub) this.roomUnsub();
  }

  getVisualBadge(key?: string): TriviaVisualBadge {
    return (
      (key && TRIVIA_VISUAL_BADGES[key]) || {
        bg: 'linear-gradient(135deg,#8b5cf6,#ec4899)',
        symbol: '?',
        shape: 'circle',
      }
    );
  }

  async useFiftyFifty(): Promise<void> {
    const me = this.myPlayer();
    const q = this.currentQuestion();
    if (!me || !q) return;
    await this.remoteRoom.useQuickTriviaLifeline(
      this.roomId,
      me.id,
      this.mySideKey(),
      'fiftyFifty',
      getEliminatedIndicesForFiftyFifty(q)
    );
  }

  async useDouble(): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;
    await this.remoteRoom.useQuickTriviaLifeline(
      this.roomId,
      me.id,
      this.mySideKey(),
      'doublePoints'
    );
  }

  async submitAnswer(idx: number): Promise<void> {
    const me = this.myPlayer();
    if (!me || this.hasMyAnswer() || !this.isQuestionActive()) return;
    await this.remoteRoom.submitQuickTriviaAnswer(
      this.roomId,
      me.id,
      idx,
      this.remainingSeconds()
    );
  }

  private syncTimer(st: RemoteQuickTriviaState | null): void {
    this.clearTimer();
    if (!st || st.phase !== 'question' || !st.timerEndsAt) {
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
    this.router.navigate(['/match/join'], { queryParams: { game: 'quick-trivia' } });
  }
}
