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
  RemoteTwentyQSecret,
} from '../../core/services/remote-room.service';
import {
  TwentyQAnswerType,
  getTwentyQAnswerMeta,
} from '../../games/twenty-questions/twenty-questions.engine';

@Component({
  selector: 'app-twenty-questions-remote-player',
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
            <span class="room-pill">SALA #{{ room()?.roomId }} • R{{ tqState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              ⭐ {{ myPlayer()?.score || 0 }} pts •
              {{ isGuardian() ? '🛡️ Guardián' : '🔍 Investigador' }}
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- LOBBY -->
        @if (!tqState() || tqState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">❓</span>
            <h3>Esperando inicio de ronda</h3>
            <p>
              Guardián actual: <strong>{{ getPlayerName(tqState()?.guardianPlayerId) || 'Por asignar' }}</strong>
            </p>
          </div>
        }

        <!-- FASE JUEGO -->
        @if (tqState()?.phase === 'playing') {
          <!-- Tarjeta secreta exclusiva del Guardián -->
          @if (isGuardian()) {
            @if (!mySecret() || mySecret()?.roundNumber !== tqState()?.roundNumber) {
              <div class="secret-loading">
                <span class="loading-spinner"></span>
                <span>Recibiendo tu palabra secreta...</span>
              </div>
            } @else if (!isSecretVisible()) {
              <button type="button" class="secret-toggle" (click)="isSecretVisible.set(true)">
                <span class="material-symbols-outlined">visibility</span>
                <span>Toca para ver tu palabra secreta (Guardián)</span>
              </button>
            } @else {
              <div class="secret-word-card" (click)="isSecretVisible.set(false)">
                <span class="hide-hint">Toca para ocultar</span>
                <small>{{ tqState()?.categoryEmoji }} {{ mySecret()?.categoryLabel }}</small>
                <strong>{{ mySecret()?.word }}</strong>
              </div>
            }
          }

          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <!-- Contador 20 -> 0 -->
            <div class="counter-box" [class.low]="(tqState()?.remainingQuestions ?? 20) <= 5">
              <div class="c-row">
                <strong class="c-num tabular-nums">{{ tqState()?.remainingQuestions ?? 20 }}</strong>
                <span>de {{ tqState()?.maxQuestions ?? 20 }} preguntas</span>
              </div>
              <div class="c-bar">
                <div
                  class="c-fill"
                  [style.width.%]="((tqState()?.remainingQuestions ?? 20) / (tqState()?.maxQuestions || 20)) * 100"
                ></div>
              </div>
            </div>

            @if (tqState()?.pendingQuestionText) {
              <div class="pending-q">
                <small>Pregunta de <strong>{{ tqState()?.pendingQuestionBy || 'Investigador' }}</strong>:</small>
                <strong>"{{ tqState()?.pendingQuestionText }}"</strong>
              </div>
            }

            @if (isGuardian()) {
              <!-- Controles de respuesta del Guardián -->
              <div class="answer-grid">
                <button
                  type="button"
                  class="btn-ans yes"
                  [disabled]="(tqState()?.remainingQuestions ?? 0) === 0"
                  (click)="answerQuestion('yes')"
                >
                  ✅ Sí
                </button>
                <button
                  type="button"
                  class="btn-ans no"
                  [disabled]="(tqState()?.remainingQuestions ?? 0) === 0"
                  (click)="answerQuestion('no')"
                >
                  ❌ No
                </button>
                <button
                  type="button"
                  class="btn-ans maybe"
                  [disabled]="(tqState()?.remainingQuestions ?? 0) === 0"
                  (click)="answerQuestion('maybe')"
                >
                  🟡 A veces
                </button>
                <button
                  type="button"
                  class="btn-ans guessed"
                  (click)="answerQuestion('guessed')"
                >
                  🎉 ¡Adivinó!
                </button>
              </div>
            } @else {
              <!-- Input para enviar pregunta al Guardián -->
              <div class="ask-row">
                <input
                  type="text"
                  class="ask-input"
                  [(ngModel)]="questionDraft"
                  placeholder="Escribe una pregunta de Sí/No..."
                  maxlength="70"
                  (keyup.enter)="sendQuestion()"
                />
                <button
                  type="button"
                  class="btn-ask"
                  [disabled]="!questionDraft.trim()"
                  (click)="sendQuestion()"
                >
                  Enviar
                </button>
              </div>
            }

            <!-- Historial compartido -->
            <div class="history-box">
              <h4>📜 Pistas reveladas ({{ (tqState()?.history || []).length }})</h4>
              @if ((tqState()?.history || []).length === 0) {
                <p class="empty">Aún no hay preguntas registradas.</p>
              } @else {
                <div class="history-list">
                  @for (entry of reversedHistory(); track entry.id) {
                    @let meta = getAnswerMeta(entry.answer);
                    <div class="h-item" [class]="entry.answer">
                      <span class="h-num">#{{ entry.number }}</span>
                      <span class="h-q">{{ entry.question }}</span>
                      <span class="h-tag">{{ meta.emoji }} {{ meta.label }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- FASE RESULTADO -->
        @if (tqState()?.phase === 'round_result') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            <div class="result-banner" [class.guessed]="tqState()?.guessed">
              <h2>{{ tqState()?.guessed ? '🎉 ¡Descubrieron la palabra!' : '🛡️ ¡Gana el Guardián!' }}</h2>
              <p>Palabra secreta: <strong>{{ tqState()?.revealedWord }}</strong></p>
            </div>
            <div class="my-pts">
              Esta ronda sumaste: <strong>+{{ tqState()?.pointsByPlayer?.[myPlayer()!.id] || 0 }} pts</strong>
            </div>
            <p class="waiting-next">Esperando la siguiente ronda...</p>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; background: var(--color-background-default); padding: var(--space-md); max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 60px; }
    .status-card, .player-header-card, .phase-card { position: relative; overflow: hidden; background: var(--color-surface-container); border: 1px solid var(--color-border-default); border-radius: var(--radius-xl); padding: var(--space-md); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2); }
    .status-card > *:not(.card-thematic-art), .player-header-card > *:not(.card-thematic-art), .phase-card > *:not(.card-thematic-art) { position: relative; z-index: 1; }
    .card-thematic-art { position: absolute; top: 0; right: 0; width: 220px; height: 220px; background-size: contain; background-repeat: no-repeat; background-position: top right; opacity: 0.44; pointer-events: none; z-index: 0; mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%); -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%); }
    .status-card, .phase-card.centered { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .status-emoji { font-size: 44px; }
    .player-header-card { display: flex; align-items: center; justify-content: space-between; }
    .room-pill { font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); background: rgba(59, 130, 246, 0.22); color: #93c5fd; display: inline-block; margin-bottom: 4px; }
    .p-name { font-size: 18px; font-weight: 800; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .secret-loading, .secret-toggle { width: 100%; min-height: 58px; border-radius: var(--radius-xl); border: 2px dashed rgba(59, 130, 246, 0.55); background: var(--color-surface-container); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 800; cursor: pointer; }
    .secret-word-card { position: relative; padding: var(--space-md); border-radius: var(--radius-xl); background: linear-gradient(135deg, rgba(59, 130, 246, 0.26), rgba(16, 185, 129, 0.2)); border: 2px solid #3b82f6; text-align: center; display: flex; flex-direction: column; gap: 4px; cursor: pointer; }
    .secret-word-card strong { font-size: 30px; font-weight: 900; }
    .hide-hint { position: absolute; top: 8px; right: 12px; font-size: 10px; color: var(--color-text-secondary); }

    .phase-card { display: flex; flex-direction: column; gap: 12px; }
    .counter-box { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 2px solid rgba(59, 130, 246, 0.45); }
    .counter-box.low { border-color: #ef4444; background: rgba(239, 68, 68, 0.14); }
    .c-row { display: flex; align-items: baseline; gap: 8px; }
    .c-num { font-size: 46px; font-weight: 900; line-height: 1; color: #60a5fa; }
    .counter-box.low .c-num { color: #f87171; }
    .c-bar { width: 100%; height: 8px; border-radius: 99px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .c-fill { height: 100%; background: linear-gradient(90deg, #10b981, #3b82f6); border-radius: 99px; transition: width 0.25s ease; }

    .pending-q { padding: 10px; border-radius: var(--radius-md); background: rgba(59, 130, 246, 0.16); border: 1px dashed #3b82f6; text-align: center; display: flex; flex-direction: column; gap: 2px; }

    .answer-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .btn-ans { min-height: 54px; border-radius: var(--radius-lg); border: 2px solid transparent; font-size: 15px; font-weight: 900; cursor: pointer; }
    .btn-ans:disabled { opacity: 0.4; }
    .btn-ans.yes { background: rgba(16, 185, 129, 0.22); border-color: #10b981; color: #6ee7b7; }
    .btn-ans.no { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; color: #fca5a5; }
    .btn-ans.maybe { background: rgba(245, 158, 11, 0.22); border-color: #f59e0b; color: #fde047; }
    .btn-ans.guessed { background: linear-gradient(135deg, #facc15, #10b981); color: #052e16; }

    .ask-row { display: flex; gap: 8px; }
    .ask-input { flex: 1; min-height: 46px; padding: 0 12px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); }
    .btn-ask { min-height: 46px; padding: 0 16px; border: none; border-radius: var(--radius-md); background: #3b82f6; color: #fff; font-weight: 800; cursor: pointer; }
    .btn-ask:disabled { opacity: 0.5; }

    .history-box h4 { margin: 0 0 8px; font-size: 14px; }
    .empty { margin: 0; font-size: 12px; color: var(--color-text-secondary); text-align: center; }
    .history-list { display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; }
    .h-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border-left: 4px solid #64748b; font-size: 13px; }
    .h-item.yes { border-left-color: #10b981; }
    .h-item.no { border-left-color: #ef4444; }
    .h-item.maybe { border-left-color: #f59e0b; }
    .h-item.guessed { border-left-color: #facc15; }
    .h-num { font-size: 11px; font-weight: 900; color: var(--color-text-muted); }
    .h-q { flex: 1; font-weight: 700; }
    .h-tag { font-size: 11px; font-weight: 800; white-space: nowrap; }

    .result-banner { text-align: center; padding: 12px; border-radius: var(--radius-lg); background: rgba(59, 130, 246, 0.18); border: 1px solid rgba(59, 130, 246, 0.45); }
    .result-banner.guessed { background: rgba(16, 185, 129, 0.18); border-color: #10b981; }
    .result-banner h2 { margin: 0 0 4px; }
    .my-pts { text-align: center; padding: 10px; border-radius: var(--radius-md); background: rgba(245, 158, 11, 0.18); }
    .waiting-next { margin: 0; text-align: center; font-size: 12px; color: var(--color-text-secondary); }

    .standings { width: 100%; display: flex; flex-direction: column; gap: 6px; }
    .standing-row { display: flex; justify-content: space-between; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.16); }
    .btn-primary-pill { display: inline-flex; padding: 10px 20px; border-radius: var(--radius-full); background: linear-gradient(135deg, #3b82f6, #10b981); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner { width: 16px; height: 16px; border: 2px solid rgba(255, 255, 255, 0.25); border-top-color: #3b82f6; border-radius: 50%; animation: spin 0.8s linear infinite; }
    .loading-spinner.large { width: 32px; height: 32px; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class TwentyQuestionsRemotePlayerComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('twenty-questions')?.metadata?.theme);

  roomId = signal<string>('');
  room = signal<RemoteRoomDoc | null>(null);
  mySecret = signal<RemoteTwentyQSecret | null>(null);
  isLoading = signal<boolean>(true);
  isSecretVisible = signal<boolean>(false);

  questionDraft = '';

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private lastRoundSeen = 0;

  readonly tqState = computed(() => this.room()?.twentyQState || null);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.remoteRoom.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly isGuardian = computed(() => {
    const me = this.myPlayer();
    return !!me && this.tqState()?.guardianPlayerId === me.id;
  });

  readonly reversedHistory = computed(() => [...(this.tqState()?.history || [])].reverse());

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
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
  }

  private subscribeToRoom(code: string): void {
    if (this.roomUnsub) this.roomUnsub();
    this.roomUnsub = this.remoteRoom.listenToRoom(code, (doc) => {
      this.room.set(doc);
      this.isLoading.set(false);
      const rNum = doc.twentyQState?.roundNumber || 0;
      if (rNum !== this.lastRoundSeen) {
        this.lastRoundSeen = rNum;
        this.isSecretVisible.set(false);
      }
    });
  }

  private subscribeToSecret(code: string, uid: string): void {
    if (this.secretUnsub) this.secretUnsub();
    this.secretUnsub = this.remoteRoom.listenToMyTwentyQSecret(code, uid, (sec) => {
      this.mySecret.set(sec);
    });
  }

  getPlayerName(id: string | null | undefined): string {
    if (!id) return '';
    return this.room()?.players?.find((p) => p.id === id)?.name || '';
  }

  getAnswerMeta(answer: TwentyQAnswerType) {
    return getTwentyQAnswerMeta(answer);
  }

  async sendQuestion(): Promise<void> {
    const me = this.myPlayer();
    const q = this.questionDraft.trim();
    if (!me || !q) return;
    await this.remoteRoom.submitTwentyQPendingQuestion(this.roomId(), q, me.name);
    this.questionDraft = '';
  }

  async answerQuestion(answer: TwentyQAnswerType): Promise<void> {
    await this.remoteRoom.recordTwentyQAnswer(this.roomId(), answer);
  }

  async leaveSeat(): Promise<void> {
    const me = this.myPlayer();
    if (me) await this.remoteRoom.releasePlayerSeat(this.roomId(), me.id);
    this.router.navigate(['/match/join']);
  }
}
