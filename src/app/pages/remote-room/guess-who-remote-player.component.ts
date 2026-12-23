import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteGuessWhoSecret,
  RemoteGuessWhoState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import {
  GUESS_WHO_QUICK_QUESTIONS,
  GuessWhoCharacter,
} from '../../games/guess-who/guess-who.decks';
import { GuessWhoAnswer } from '../../games/guess-who/guess-who.engine';

@Component({
  selector: 'app-guess-who-remote-player',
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
          <a routerLink="/match/join" [queryParams]="{ game: 'guess-who' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Torneo Finalizado!</h2>
          <div class="standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong class="tabular-nums">{{ p.score || 0 }} vic.</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" [queryParams]="{ game: 'guess-who' }" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'guess-who' }"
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
            <span class="room-pill">SALA #{{ room()?.roomId }} • DUELO {{ gwState()?.roundNumber || 1 }}</span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              🏆 <span class="tabular-nums">{{ myPlayer()?.score || 0 }}</span> vic. •
              <strong>{{ amIDuelist() ? '⚔️ En Duelo' : '👀 Espectador' }}</strong>
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        @if (!gwState() || gwState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <span class="status-emoji">🕵️‍♀️</span>
            <h3>¡Listo para deducir!</h3>
            <p class="subtitle">Esperando a que el anfitrión inicie el duelo.</p>
          </div>
        } @else if (gwState(); as st) {
          <!-- DUELISTAS -->
          <div class="duel-card">
            <div class="duelist-box" [class.active]="st.activeTurnPlayerId === st.duelistAId && st.phase === 'playing'">
              <strong>{{ getPlayerName(st.duelistAId) }}</strong>
              <span class="db-rem tabular-nums">{{ st.remainingCountByPlayer[st.duelistAId] ?? st.board.length }} caras</span>
            </div>
            <span class="vs-badge">VS</span>
            <div class="duelist-box" [class.active]="st.activeTurnPlayerId === st.duelistBId && st.phase === 'playing'">
              <strong>{{ getPlayerName(st.duelistBId) }}</strong>
              <span class="db-rem tabular-nums">{{ st.remainingCountByPlayer[st.duelistBId] ?? st.board.length }} caras</span>
            </div>
          </div>

          <!-- PERSONAJE SECRETO PRIVADO -->
          @if (amIDuelist() && mySecretCharacter(); as sec) {
            <div class="my-secret-banner" [style.background]="sec.accent">
              <span class="ms-emoji">{{ sec.emoji }}</span>
              <div class="ms-info">
                <span class="ms-label">TU PERSONAJE SECRETO</span>
                <strong class="ms-name">{{ sec.name }}</strong>
                <span class="ms-tag">{{ sec.tag }}</span>
              </div>
            </div>
          }

          <!-- CONFIRMACIÓN MUTUA -->
          @if (st.phase === 'confirm_guess' && st.proposal; as prop) {
            <div class="confirm-box">
              <span class="phase-badge gold">Confirmación Mutua</span>
              <h3>
                <strong>{{ prop.guesserName }}</strong> apuesta por:
                <span class="prop-name">{{ prop.characterName }}</span>
              </h3>
              @if (isMyTurnToConfirm()) {
                <div class="confirm-btns">
                  <button type="button" class="btn-confirm wrong" (click)="confirmProposal(false)">
                    ✕ No es ese
                  </button>
                  <button type="button" class="btn-confirm ok" (click)="confirmProposal(true)">
                    ✓ ¡Sí, acertó!
                  </button>
                </div>
              } @else {
                <p class="subtitle">Esperando confirmación del rival...</p>
              }
            </div>
          }

          <!-- FIN DE RONDA -->
          @if (st.phase === 'round_over') {
            <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
              <span class="status-emoji">🏆</span>
              <h3>¡Gana {{ getPlayerName(st.winnerPlayerId || '') }}!</h3>
              @if (st.revealedSecrets) {
                <div class="revealed-pair">
                  <div class="rev-item">
                    <span>{{ getPlayerName(st.duelistAId) }}</span>
                    <strong>{{ st.revealedSecrets[st.duelistAId]?.characterName }}</strong>
                  </div>
                  <div class="rev-item">
                    <span>{{ getPlayerName(st.duelistBId) }}</span>
                    <strong>{{ st.revealedSecrets[st.duelistBId]?.characterName }}</strong>
                  </div>
                </div>
              }
              <p class="subtitle">Esperando el siguiente duelo...</p>
            </div>
          }

          <!-- PREGUNTA / RESPUESTA SÍ-NO -->
          @if (st.phase === 'playing') {
            <div class="qa-card">
              @if (pendingQuestion(); as pq) {
                <div class="pending-q-box">
                  <span class="pq-label">{{ pq.askedByName }} pregunta:</span>
                  <strong class="pq-text">"{{ pq.question }}"</strong>
                  @if (amIDuelist() && pq.askedById !== myPlayer()?.id) {
                    <div class="answer-btns">
                      <button type="button" class="btn-ans yes" (click)="answerQuestion(pq.id, 'yes')">✅ Sí</button>
                      <button type="button" class="btn-ans no" (click)="answerQuestion(pq.id, 'no')">❌ No</button>
                      <button type="button" class="btn-ans unsure" (click)="answerQuestion(pq.id, 'unsure')">🤔</button>
                    </div>
                  } @else {
                    <span class="pq-wait">Esperando respuesta...</span>
                  }
                </div>
              } @else if (amIDuelist() && st.activeTurnPlayerId === myPlayer()?.id) {
                <span class="section-label">Tu turno: pregunta Sí/No</span>
                <div class="quick-q-row">
                  @for (qq of quickQuestions; track qq) {
                    <button type="button" class="qq-chip" (click)="questionDraft.set(qq)">{{ qq }}</button>
                  }
                </div>
                <div class="ask-row">
                  <input
                    type="text"
                    class="ask-input"
                    [(ngModel)]="questionDraft"
                    placeholder="Ej. ¿Es real?"
                    maxlength="120"
                  />
                  <button
                    type="button"
                    class="btn-send-q"
                    [disabled]="!questionDraft().trim()"
                    (click)="sendQuestion()"
                  >
                    Enviar
                  </button>
                </div>
              } @else {
                <div class="pq-wait">
                  Turno de <strong>{{ getPlayerName(st.activeTurnPlayerId) }}</strong>.
                </div>
              }
            </div>
          }

          <!-- GRILLA INTERACTIVA DE DESCARTES -->
          @if (amIDuelist() && st.phase === 'playing') {
            <div class="grid-header-bar">
              <span class="section-label">Quedan <strong>{{ remainingLocalCount() }}</strong>/{{ st.board.length }}</span>
              <div class="grid-tools">
                <button type="button" class="btn-mini" (click)="resetEliminated()">Restaurar</button>
                <button
                  type="button"
                  class="btn-mini guess-mode"
                  [class.active]="guessMode()"
                  (click)="guessMode.set(!guessMode())"
                >
                  {{ guessMode() ? 'Cancelar' : '🎯 Adivinar' }}
                </button>
              </div>
            </div>
            @if (guessMode()) {
              <div class="guess-hint">Toca tu apuesta final para pedir confirmación mutua.</div>
            }
            <div class="faces-grid">
              @for (ch of st.board; track ch.id) {
                @let out = isEliminated(ch.id);
                <button
                  type="button"
                  class="face-card"
                  [class.eliminated]="out && !guessMode()"
                  [class.guess-pick]="guessMode()"
                  (click)="onFaceTap(ch)"
                >
                  <div class="fc-avatar" [style.background]="ch.accent">
                    <span>{{ ch.emoji }}</span>
                    @if (out && !guessMode()) {
                      <div class="fc-cross">✕</div>
                    }
                  </div>
                  <span class="fc-name">{{ ch.name }}</span>
                  <span class="fc-tag">{{ ch.tag }}</span>
                </button>
              }
            </div>
          }

          <!-- HISTORIAL -->
          <div class="history-card">
            <span class="section-label">Historial Sí/No ({{ st.questions.length }})</span>
            @if (st.questions.length === 0) {
              <span class="empty-hist">Sin preguntas aún.</span>
            } @else {
              <div class="hist-list">
                @for (q of reversedQuestions(); track q.id) {
                  <div class="hist-row">
                    <span class="hr-num">#{{ q.number }}</span>
                    <div class="hr-body">
                      <span class="hr-who">{{ q.askedByName }}</span>
                      <span class="hr-q">{{ q.question }}</span>
                    </div>
                    <span class="hr-ans" [class]="'ans-' + (q.answer || 'pending')">
                      {{ q.answer === 'yes' ? 'SÍ' : q.answer === 'no' ? 'NO' : q.answer === 'unsure' ? '?' : '...' }}
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; padding: var(--space-md); max-width: 600px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-sm); padding-bottom: 60px; }

    .status-card, .player-header-card, .phase-card, .duel-card, .qa-card, .history-card, .confirm-box {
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

    .player-header-card { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .header-left { display: flex; flex-direction: column; gap: 2px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #5eead4; }
    .p-name { font-size: 19px; font-weight: 900; }
    .p-meta { font-size: 12px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 38px; height: 38px; border-radius: 11px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; }

    .phase-card.centered { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: var(--space-lg); }
    .duel-card { display: flex; align-items: center; gap: 8px; padding: 10px; }
    .duelist-box { flex: 1; padding: 8px; border-radius: 12px; background: var(--color-surface-container-high); border: 2px solid transparent; display: flex; flex-direction: column; align-items: center; font-size: 13px; }
    .duelist-box.active { border-color: #14b8a6; background: rgba(20,184,166,0.16); }
    .db-rem { font-size: 11px; color: #5eead4; }
    .vs-badge { font-weight: 900; font-size: 11px; color: var(--color-text-muted); }

    .my-secret-banner { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-radius: 16px; color: #fff; }
    .ms-emoji { font-size: 34px; }
    .ms-info { display: flex; flex-direction: column; }
    .ms-label { font-size: 9px; font-weight: 800; opacity: 0.9; }
    .ms-name { font-size: 18px; font-weight: 900; }
    .ms-tag { font-size: 10px; opacity: 0.9; }

    .confirm-box { border: 2px solid #f59e0b; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
    .phase-badge.gold { padding: 3px 9px; border-radius: 99px; background: rgba(245,158,11,0.22); color: #fde047; font-size: 10px; font-weight: 800; text-transform: uppercase; }
    .prop-name { color: #fde047; }
    .confirm-btns { display: flex; gap: 8px; width: 100%; }
    .btn-confirm { flex: 1; min-height: 44px; border-radius: 12px; border: none; color: #fff; font-weight: 800; cursor: pointer; }
    .btn-confirm.ok { background: #10b981; }
    .btn-confirm.wrong { background: #ef4444; }
    .revealed-pair { display: flex; gap: 8px; width: 100%; }
    .rev-item { flex: 1; padding: 9px; border-radius: 11px; background: var(--color-surface-container-high); display: flex; flex-direction: column; font-size: 12px; }

    .qa-card { display: flex; flex-direction: column; gap: 8px; }
    .section-label { font-size: 11px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }
    .quick-q-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 3px; }
    .qq-chip { padding: 5px 9px; border-radius: 99px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 11px; font-weight: 700; white-space: nowrap; flex-shrink: 0; cursor: pointer; }
    .ask-row { display: flex; gap: 6px; }
    .ask-input { flex: 1; height: 40px; padding: 0 10px; border-radius: 11px; background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 14px; }
    .btn-send-q { height: 40px; padding: 0 14px; border-radius: 11px; border: none; background: #14b8a6; color: #0f172a; font-weight: 900; cursor: pointer; }
    .pending-q-box { display: flex; flex-direction: column; gap: 7px; align-items: center; text-align: center; }
    .pq-label { font-size: 11px; color: var(--color-text-secondary); }
    .pq-text { font-size: 16px; }
    .answer-btns { display: flex; gap: 7px; width: 100%; }
    .btn-ans { flex: 1; height: 42px; border-radius: 11px; border: none; font-weight: 900; color: #fff; cursor: pointer; }
    .btn-ans.yes { background: #10b981; }
    .btn-ans.no { background: #ef4444; }
    .btn-ans.unsure { background: #f59e0b; color: #0f172a; }
    .pq-wait { text-align: center; font-size: 12px; color: var(--color-text-secondary); }

    .grid-header-bar { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .grid-tools { display: flex; gap: 6px; }
    .btn-mini { padding: 5px 9px; border-radius: 9px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 11px; font-weight: 800; cursor: pointer; }
    .btn-mini.guess-mode.active { background: #f59e0b; border-color: #f59e0b; color: #0f172a; }
    .guess-hint { padding: 7px 10px; border-radius: 9px; background: rgba(245,158,11,0.18); border: 1px solid #f59e0b; color: #fde047; font-size: 11px; font-weight: 700; text-align: center; }

    .faces-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
    .face-card { padding: 7px 5px; border-radius: 13px; background: var(--color-surface-container); border: 2px solid var(--color-border-default); color: var(--color-text-primary); display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer; }
    .face-card.eliminated { opacity: 0.34; filter: grayscale(0.9); }
    .face-card.guess-pick { border-color: #f59e0b; }
    .fc-avatar { position: relative; width: 48px; height: 48px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 24px; }
    .fc-cross { position: absolute; inset: 0; background: rgba(15,23,42,0.65); border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #ef4444; font-size: 26px; font-weight: 900; }
    .fc-name { font-size: 10.5px; font-weight: 800; text-align: center; line-height: 1.15; }
    .fc-tag { font-size: 9px; color: var(--color-text-secondary); }

    .history-card { display: flex; flex-direction: column; gap: 7px; }
    .empty-hist { font-size: 12px; color: var(--color-text-secondary); }
    .hist-list { display: flex; flex-direction: column; gap: 5px; max-height: 200px; overflow-y: auto; }
    .hist-row { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border-radius: 10px; background: var(--color-surface-container-high); font-size: 12px; }
    .hr-num { font-weight: 900; color: var(--color-text-muted); }
    .hr-body { flex: 1; display: flex; flex-direction: column; }
    .hr-who { font-size: 10px; color: var(--color-text-secondary); }
    .hr-q { font-weight: 700; }
    .hr-ans { padding: 2px 7px; border-radius: 7px; font-size: 10px; font-weight: 900; }
    .hr-ans.ans-yes { background: rgba(16,185,129,0.22); color: #34d399; }
    .hr-ans.ans-no { background: rgba(239,68,68,0.22); color: #fca5a5; }
    .hr-ans.ans-unsure { background: rgba(245,158,11,0.22); color: #fde047; }
    .hr-ans.ans-pending { background: rgba(148,163,184,0.22); color: #cbd5e1; }

    .standings { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .standing-row { display: flex; justify-content: space-between; padding: 10px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .standing-row.top { border: 1px solid rgba(245,158,11,0.65); background: rgba(245,158,11,0.14); }
    .btn-primary-pill { display: inline-flex; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg,#14b8a6,#3b82f6); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner.large { width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.2); border-top-color: #14b8a6; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class GuessWhoRemotePlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('guess-who')?.metadata.theme);
  readonly quickQuestions = GUESS_WHO_QUICK_QUESTIONS;
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly mySecret = signal<RemoteGuessWhoSecret | null>(null);
  readonly myUid = this.remoteRoom.currentUserId;

  readonly questionDraft = signal('');
  readonly eliminatedIds = signal<string[]>([]);
  readonly guessMode = signal(false);

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private lastRoundNum = -1;

  readonly gwState = computed<RemoteGuessWhoState | null>(
    () => this.room()?.guessWhoState || null
  );

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly amIDuelist = computed(() => {
    const st = this.gwState();
    const me = this.myPlayer();
    return !!st && !!me && (me.id === st.duelistAId || me.id === st.duelistBId);
  });

  readonly mySecretCharacter = computed<GuessWhoCharacter | null>(() => {
    const sec = this.mySecret();
    const st = this.gwState();
    if (!sec || !st || sec.roundNumber !== st.roundNumber) return null;
    return st.board.find((c) => c.id === sec.category) || null;
  });

  readonly pendingQuestion = computed(() =>
    (this.gwState()?.questions || []).find((q) => q.answer === null) || null
  );
  readonly reversedQuestions = computed(() => [...(this.gwState()?.questions || [])].reverse());

  readonly remainingLocalCount = computed(() => {
    const total = this.gwState()?.board.length || 0;
    return Math.max(0, total - this.eliminatedIds().length);
  });

  readonly isMyTurnToConfirm = computed(() => {
    const st = this.gwState();
    const me = this.myPlayer();
    if (!st || !st.proposal || !me) return false;
    return this.amIDuelist() && st.proposal.guesserId !== me.id && !st.proposal.confirmedByOpponent;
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
        this.checkResetRound(initial.guessWhoState || null);
      }

      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
        this.checkResetRound(doc.guessWhoState || null);
      });

      this.secretUnsub = this.remoteRoom.listenToMyGuessWhoSecret(
        this.roomId,
        user.uid,
        (secret) => this.mySecret.set(secret)
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
  }

  private checkResetRound(st: RemoteGuessWhoState | null): void {
    if (!st) return;
    if (st.roundNumber !== this.lastRoundNum) {
      this.lastRoundNum = st.roundNumber;
      this.eliminatedIds.set([]);
      this.guessMode.set(false);
    }
  }

  getPlayerName(id: string): string {
    return this.room()?.players.find((p) => p.id === id)?.name || 'Jugador';
  }

  isEliminated(id: string): boolean {
    return this.eliminatedIds().includes(id);
  }

  async sendQuestion(): Promise<void> {
    const me = this.myPlayer();
    const text = this.questionDraft().trim();
    if (!me || !text) return;
    this.questionDraft.set('');
    await this.remoteRoom.askGuessWhoQuestion(this.roomId, me.id, me.name, text);
  }

  async answerQuestion(qId: string, answer: GuessWhoAnswer): Promise<void> {
    await this.remoteRoom.answerGuessWhoQuestion(this.roomId, qId, answer);
  }

  async onFaceTap(ch: GuessWhoCharacter): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;

    if (this.guessMode()) {
      this.guessMode.set(false);
      await this.remoteRoom.proposeGuessWhoGuess(this.roomId, {
        guesserId: me.id,
        guesserName: me.name,
        characterId: ch.id,
        characterName: ch.name,
        status: 'pending',
        confirmedByOpponent: false,
      });
      return;
    }

    this.eliminatedIds.update((list) =>
      list.includes(ch.id) ? list.filter((id) => id !== ch.id) : [...list, ch.id]
    );
    await this.remoteRoom.updateGuessWhoRemainingCount(this.roomId, me.id, this.remainingLocalCount());
  }

  async resetEliminated(): Promise<void> {
    this.eliminatedIds.set([]);
    const me = this.myPlayer();
    if (me) {
      await this.remoteRoom.updateGuessWhoRemainingCount(this.roomId, me.id, this.remainingLocalCount());
    }
  }

  async confirmProposal(isCorrect: boolean): Promise<void> {
    await this.remoteRoom.confirmGuessWhoProposal(this.roomId, isCorrect);
  }

  leaveSeat(): void {
    this.remoteRoom.clearClaimedSession(this.roomId);
    this.router.navigate(['/match/join'], { queryParams: { game: 'guess-who' } });
  }
}
