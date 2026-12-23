import { Component, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteBrokenPhoneState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import {
  BrokenPhoneChainEvolution,
  BrokenPhoneEntry,
  buildBrokenPhoneEvolutions,
  getAssignedChainIndex,
  makeBrokenPhoneEntryKey,
  pickRandomPromptIdea,
} from '../../games/broken-phone/broken-phone.engine';
import { BrokenPhoneCanvasComponent } from '../../games/broken-phone/components/broken-phone-canvas.component';

@Component({
  selector: 'app-broken-phone-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, BrokenPhoneCanvasComponent],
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
          <a routerLink="/match/join" [queryParams]="{ game: 'broken-phone' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'broken-phone' }"
            class="btn-primary-pill"
          >
            Elegir Jugador
          </a>
        </div>
      } @else {
        <!-- CABECERA Y BARRA DE PROGRESO -->
        <div class="player-header-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-row">
            <div class="header-left">
              <span class="room-pill">
                SALA #{{ room()?.roomId }} •
                {{
                  bpState()?.phase === 'reveal'
                    ? 'CARRUSEL'
                    : 'PASO ' + ((bpState()?.currentStep ?? 0) + 1) + '/' + (bpState()?.totalSteps || 1)
                }}
              </span>
              <div class="p-name">{{ myPlayer()?.name }}</div>
            </div>
            <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir">
              <span class="material-symbols-outlined">logout</span>
            </button>
          </div>

          @if (bpState()?.phase === 'playing') {
            <div class="progress-wrapper">
              <div class="progress-header">
                <span>Progreso de la sala</span>
                <strong class="tabular-nums">{{ submittedCount() }} / {{ totalPlayers() }}</strong>
              </div>
              <div class="progress-track">
                <div class="progress-fill" [style.width.%]="progressPercent()"></div>
              </div>
            </div>
          }
        </div>

        <!-- LOBBY -->
        @if (!bpState() || bpState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">📞</span>
            <h3>¡Listo para el Teléfono!</h3>
            <p class="subtitle">Esperando a que el anfitrión inicie la primera ronda.</p>
          </div>
        } @else if (bpState()?.phase === 'playing') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="step-header">
              <span class="phase-badge">
                {{
                  stepKind() === 'write'
                    ? '✍️ Escribe frase'
                    : stepKind() === 'draw'
                      ? '🎨 Dibuja'
                      : '🔎 Adivina'
                }}
              </span>
              @if ((bpState()?.timerSeconds || 0) > 0) {
                <div class="timer-pill" [class.urgent]="remainingSeconds() <= 10">
                  <span class="material-symbols-outlined">timer</span>
                  <span class="tabular-nums">{{ remainingSeconds() }}s</span>
                </div>
              }
            </div>

            @if (mySubmitted()) {
              <div class="waiting-panel">
                <span class="status-emoji">✅</span>
                <h3>¡Enviado de forma anónima!</h3>
                <p class="subtitle">
                  Esperando al resto ({{ submittedCount() }}/{{ totalPlayers() }})...
                </p>
              </div>
            } @else {
              @if (stepKind() === 'draw' && incomingEntry(); as inc) {
                <div class="incoming-anon-box">
                  <span class="anon-label">📩 Mensaje anónimo:</span>
                  <strong class="anon-phrase">"{{ inc.value }}"</strong>
                </div>
              } @else if (stepKind() === 'guess' && incomingEntry(); as inc) {
                <div class="incoming-anon-box">
                  <span class="anon-label">🎨 Dibujo anónimo:</span>
                  <img [src]="inc.value" alt="Dibujo recibido" class="anon-drawing-img" />
                </div>
              }

              @if (stepKind() === 'write' || stepKind() === 'guess') {
                <textarea
                  class="phrase-textarea"
                  rows="3"
                  maxlength="120"
                  [(ngModel)]="textDraft"
                  [placeholder]="
                    stepKind() === 'write'
                      ? 'Ej. Un gato ninja cocinando pizza'
                      : 'Describe lo que ves en el dibujo...'
                  "
                ></textarea>
                <div class="text-actions">
                  @if (stepKind() === 'write') {
                    <button type="button" class="btn-idea" (click)="fillRandomIdea()">
                      💡 Idea
                    </button>
                  }
                  <button
                    type="button"
                    class="btn-primary-hero"
                    [disabled]="!textDraft().trim() || isSubmitting()"
                    (click)="submitText()"
                  >
                    {{ isSubmitting() ? 'Enviando...' : 'Entregar' }}
                  </button>
                </div>
              } @else {
                <app-broken-phone-canvas #bpCanvas (drawingChanged)="hasCanvasInk.set($event)"></app-broken-phone-canvas>
                <button
                  type="button"
                  class="btn-primary-hero"
                  [disabled]="!hasCanvasInk() || isSubmitting()"
                  (click)="submitDrawing()"
                >
                  {{ isSubmitting() ? 'Enviando...' : 'Entregar Dibujo' }}
                </button>
              }
            }
          </div>
        } @else if (bpState()?.phase === 'reveal') {
          <!-- CARRUSEL FINAL TIPO HISTORIA -->
          <div class="phase-card story-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="chain-tabs">
              @for (ch of evolutions(); track ch.chainIndex) {
                <button
                  type="button"
                  class="chain-tab"
                  [class.active]="activeChainIdx() === ch.chainIndex"
                  (click)="localChainIdx.set(ch.chainIndex); localStepIdx.set(0)"
                >
                  📖 {{ ch.ownerName }}
                </button>
              }
            </div>

            @if (activeEvolution(); as evo) {
              <div class="story-segments">
                @for (e of evo.entries; track e.step; let idx = $index) {
                  <button
                    type="button"
                    class="segment-bar"
                    [class.done]="idx < activeStepIdx()"
                    [class.active]="idx === activeStepIdx()"
                    (click)="localStepIdx.set(idx)"
                  ></button>
                }
              </div>

              @if (activeSlide(); as slide) {
                <div class="story-slide">
                  <div class="slide-meta">
                    <span class="slide-badge">
                      {{
                        slide.kind === 'write'
                          ? '1. Frase Inicial'
                          : slide.kind === 'draw'
                            ? (slide.step + 1) + '. Dibujo'
                            : (slide.step + 1) + '. Adivinanza'
                      }}
                    </span>
                    <span class="slide-author">Por <strong>{{ slide.authorName }}</strong></span>
                  </div>

                  @if (slide.kind === 'draw') {
                    <img [src]="slide.value" alt="Dibujo" class="story-drawing-img" />
                  } @else {
                    <div class="story-phrase-box">"{{ slide.value }}"</div>
                  }
                </div>
              }

              <div class="story-nav">
                <button
                  type="button"
                  class="btn-secondary-outline"
                  [disabled]="activeStepIdx() <= 0"
                  (click)="localStepIdx.set(activeStepIdx() - 1)"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  class="btn-primary-hero"
                  (click)="nextSlide()"
                >
                  {{
                    activeStepIdx() < evo.entries.length - 1
                      ? 'Siguiente →'
                      : activeChainIdx() < evolutions().length - 1
                        ? 'Otra Cadena →'
                        : 'Salir'
                  }}
                </button>
              </div>
            }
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
    .status-emoji { font-size: 46px; }
    .subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .player-header-card { display: flex; flex-direction: column; gap: 10px; }
    .header-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #d8b4fe; }
    .p-name { font-size: 19px; font-weight: 900; }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 11px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .progress-wrapper { display: flex; flex-direction: column; gap: 5px; }
    .progress-header { display: flex; justify-content: space-between; font-size: 11px; color: var(--color-text-secondary); }
    .progress-track { width: 100%; height: 8px; border-radius: 99px; background: var(--color-surface-container-high); overflow: hidden; }
    .progress-fill { height: 100%; background: linear-gradient(90deg,#a855f7,#06b6d4); transition: width 0.35s ease; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .step-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .phase-badge { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(168,85,247,0.22); color: #d8b4fe; }
    .timer-pill { display: inline-flex; align-items: center; gap: 4px; padding: 5px 11px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 16px; font-weight: 900; }
    .timer-pill.urgent { background: rgba(239,68,68,0.24); border-color: #ef4444; color: #fca5a5; }

    .waiting-panel { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 14px 0; }
    .incoming-anon-box { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 12px; border-radius: 14px; background: var(--color-surface-container-high); border: 1px dashed rgba(6,182,212,0.55); text-align: center; }
    .anon-label { font-size: 10px; font-weight: 800; color: #67e8f9; text-transform: uppercase; }
    .anon-phrase { font-size: 19px; font-weight: 900; }
    .anon-drawing-img { width: 100%; border-radius: 12px; background: #fff; }

    .phrase-textarea { width: 100%; padding: 12px; border-radius: 14px; background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 16px; font-weight: 600; font-family: inherit; resize: none; box-sizing: border-box; }
    .text-actions { display: flex; gap: 8px; justify-content: flex-end; }
    .btn-idea { padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(168,85,247,0.5); background: rgba(168,85,247,0.16); color: #d8b4fe; font-size: 13px; font-weight: 800; cursor: pointer; }

    .story-card { gap: 12px; }
    .chain-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
    .chain-tab { padding: 7px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
    .chain-tab.active { background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; border-color: transparent; }
    .story-segments { display: flex; gap: 4px; width: 100%; }
    .segment-bar { flex: 1; height: 6px; border-radius: 99px; border: none; background: rgba(148,163,184,0.3); cursor: pointer; padding: 0; }
    .segment-bar.done { background: #a855f7; }
    .segment-bar.active { background: #22d3ee; }
    .story-slide { min-height: 200px; padding: 16px; border-radius: 18px; background: var(--color-surface-container-high); border: 1px solid rgba(168,85,247,0.4); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; }
    .slide-meta { width: 100%; display: flex; justify-content: space-between; font-size: 12px; gap: 6px; flex-wrap: wrap; }
    .slide-badge { padding: 3px 9px; border-radius: 99px; background: rgba(168,85,247,0.25); color: #d8b4fe; font-size: 11px; font-weight: 800; }
    .story-drawing-img { width: 100%; border-radius: 12px; background: #fff; }
    .story-phrase-box { font-size: 22px; font-weight: 900; line-height: 1.3; }
    .story-nav { display: flex; justify-content: space-between; gap: 8px; }

    .btn-primary-hero { min-height: 46px; padding: 0 18px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; font-size: 14px; font-weight: 800; cursor: pointer; }
    .btn-primary-hero:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-secondary-outline { min-height: 44px; padding: 0 14px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; cursor: pointer; }
    .btn-secondary-outline:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-primary-pill { display: inline-flex; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner.large { width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #a855f7; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class BrokenPhoneRemotePlayerComponent implements OnInit, OnDestroy {
  @ViewChild('bpCanvas') bpCanvas?: BrokenPhoneCanvasComponent;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('broken-phone')?.metadata.theme);
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly myUid = this.remoteRoom.currentUserId;

  readonly textDraft = signal('');
  readonly hasCanvasInk = signal(false);
  readonly isSubmitting = signal(false);
  readonly remainingSeconds = signal(0);

  // En fase 'reveal' sigue el cursor del host hasta que el usuario navega manualmente
  readonly localChainIdx = signal<number | null>(null);
  readonly localStepIdx = signal<number | null>(null);

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastResetStep = -1;

  readonly bpState = computed<RemoteBrokenPhoneState | null>(
    () => this.room()?.brokenPhoneState || null
  );
  readonly stepKind = computed(() => this.bpState()?.stepKind || 'write');
  readonly totalPlayers = computed(() => this.room()?.players?.length || 1);
  readonly submittedCount = computed(() => (this.bpState()?.submittedPlayerIds || []).length);
  readonly progressPercent = computed(() =>
    Math.min(100, Math.round((this.submittedCount() / this.totalPlayers()) * 100))
  );

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly myIndex = computed(() => {
    const me = this.myPlayer();
    const idx = (this.room()?.players || []).findIndex((p) => p.id === me?.id);
    return idx >= 0 ? idx : 0;
  });

  readonly myAssignedChainIndex = computed(() =>
    getAssignedChainIndex(
      this.myIndex(),
      this.bpState()?.currentStep ?? 0,
      this.totalPlayers()
    )
  );

  readonly mySubmitted = computed(() => {
    const me = this.myPlayer();
    return !!me && (this.bpState()?.submittedPlayerIds || []).includes(me.id);
  });

  readonly incomingEntry = computed<BrokenPhoneEntry | null>(() => {
    const st = this.bpState();
    if (!st || st.currentStep <= 0) return null;
    const key = makeBrokenPhoneEntryKey(st.currentStep - 1, this.myAssignedChainIndex());
    return st.entries?.[key] || null;
  });

  readonly evolutions = computed<BrokenPhoneChainEvolution[]>(() => {
    const st = this.bpState();
    if (!st) return [];
    return buildBrokenPhoneEvolutions(
      this.room()?.players || [],
      st.entries || {},
      st.totalSteps
    );
  });

  readonly activeChainIdx = computed(
    () => this.localChainIdx() ?? this.bpState()?.revealChainIndex ?? 0
  );
  readonly activeStepIdx = computed(
    () => this.localStepIdx() ?? this.bpState()?.revealStepIndex ?? 0
  );

  readonly activeEvolution = computed<BrokenPhoneChainEvolution | null>(() => {
    const list = this.evolutions();
    if (list.length === 0) return null;
    const idx = Math.max(0, Math.min(list.length - 1, this.activeChainIdx()));
    return list[idx];
  });

  readonly activeSlide = computed<BrokenPhoneEntry | null>(() => {
    const evo = this.activeEvolution();
    if (!evo || evo.entries.length === 0) return null;
    const idx = Math.max(0, Math.min(evo.entries.length - 1, this.activeStepIdx()));
    return evo.entries[idx];
  });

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
        this.handleStateUpdate(initial.brokenPhoneState || null);
      }
      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
        this.handleStateUpdate(doc.brokenPhoneState || null);
      });
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.clearTimer();
    if (this.roomUnsub) this.roomUnsub();
  }

  private handleStateUpdate(st: RemoteBrokenPhoneState | null): void {
    if (!st) {
      this.clearTimer();
      return;
    }
    if (st.phase === 'playing') {
      if (this.lastResetStep !== st.currentStep) {
        this.lastResetStep = st.currentStep;
        this.textDraft.set('');
        this.hasCanvasInk.set(false);
      }
      this.syncTimer(st.timerEndsAt);
    } else {
      this.clearTimer();
    }
  }

  fillRandomIdea(): void {
    this.textDraft.set(pickRandomPromptIdea());
  }

  async submitText(): Promise<void> {
    const me = this.myPlayer();
    const st = this.bpState();
    const val = this.textDraft().trim();
    if (!me || !st || !val || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    try {
      await this.remoteRoom.submitBrokenPhoneEntry(this.roomId, {
        step: st.currentStep,
        chainIndex: this.myAssignedChainIndex(),
        kind: st.stepKind,
        value: val,
        authorId: me.id,
        authorName: me.name,
        submittedAt: Date.now(),
      });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async submitDrawing(): Promise<void> {
    const me = this.myPlayer();
    const st = this.bpState();
    if (!me || !st || !this.bpCanvas || !this.bpCanvas.hasDrawing() || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);
    try {
      await this.remoteRoom.submitBrokenPhoneEntry(this.roomId, {
        step: st.currentStep,
        chainIndex: this.myAssignedChainIndex(),
        kind: 'draw',
        value: this.bpCanvas.exportDataUrl(),
        authorId: me.id,
        authorName: me.name,
        submittedAt: Date.now(),
      });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  nextSlide(): void {
    const evo = this.activeEvolution();
    if (!evo) return;
    if (this.activeStepIdx() < evo.entries.length - 1) {
      this.localStepIdx.set(this.activeStepIdx() + 1);
    } else if (this.activeChainIdx() < this.evolutions().length - 1) {
      this.localChainIdx.set(this.activeChainIdx() + 1);
      this.localStepIdx.set(0);
    } else {
      this.leaveSeat();
    }
  }

  private syncTimer(timerEndsAt: number | null): void {
    this.clearTimer();
    if (!timerEndsAt) {
      this.remainingSeconds.set(0);
      return;
    }
    const tick = () => {
      this.remainingSeconds.set(Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)));
    };
    tick();
    this.timerInterval = setInterval(tick, 400);
  }

  private clearTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  leaveSeat(): void {
    this.remoteRoom.clearClaimedSession(this.roomId);
    this.router.navigate(['/match/join'], { queryParams: { game: 'broken-phone' } });
  }
}
