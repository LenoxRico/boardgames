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
  RemoteStopState,
} from '../../core/services/remote-room.service';
import {
  StopCategoryDef,
  StopWordEvaluation,
  evaluateStopRound,
} from '../../games/stop/stop.engine';

@Component({
  selector: 'app-stop-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="remote-player-page">
      @if (isLoading()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="loading-spinner large"></span>
          <h3>Conectando a la sala de Stop...</h3>
        </div>
      } @else if (!room()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🔍</span>
          <h3>Sala no encontrada</h3>
          <a routerLink="/match/join" [queryParams]="{ game: 'stop' }" class="btn-primary-pill">Volver</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🏆</span>
          <h2>¡Partida de Stop Finalizada!</h2>
          <div class="standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong class="tabular-nums">{{ p.score || 0 }} pts</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" [queryParams]="{ game: 'stop' }" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <a
            [routerLink]="['/match/join']"
            [queryParams]="{ room: room()?.roomId, game: 'stop' }"
            class="btn-primary-pill"
          >
            Elegir Jugador
          </a>
        </div>
      } @else {
        <!-- CABECERA DEL JUGADOR -->
        <div class="player-header-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-left">
            <span class="room-pill">
              SALA #{{ room()?.roomId }} • R{{ stopState()?.roundNumber || 1 }}
            </span>
            <div class="p-name">{{ myPlayer()?.name }}</div>
            <div class="p-meta">
              ⭐ <span class="tabular-nums">{{ myPlayer()?.score || 0 }}</span> pts
              @if (activeLetter() && (stopState()?.phase === 'playing' || stopState()?.phase === 'review')) {
                • Letra <strong>{{ activeLetter() }}</strong>
              }
            </div>
          </div>
          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" aria-label="Salir de la sala">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- FASE: LOBBY -->
        @if (!stopState() || stopState()?.phase === 'lobby') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="status-emoji">🛑</span>
            <h3>¡Listo para jugar Stop!</h3>
            <p class="subtitle">
              Esperando a que el anfitrión sortee la letra e inicie la ronda simultánea.
            </p>
            <div class="cat-chips-row">
              @for (cat of activeCategories(); track cat.id) {
                <span class="cat-chip">{{ cat.emoji }} {{ cat.label }}</span>
              }
            </div>
          </div>
        }

        <!-- FASE: PLAYING (FORMULARIO SIMULTÁNEO + ¡STOP!) -->
        @if (stopState()?.phase === 'playing') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="playing-hero-bar">
              <div class="giant-letter-box">
                <span class="gl-label">LETRA</span>
                <span class="gl-char">{{ activeLetter() }}</span>
              </div>

              <div class="playing-meta">
                @if (hasTimer()) {
                  <div class="timer-display" [class.urgent]="remainingSeconds() <= 15">
                    <span class="material-symbols-outlined">timer</span>
                    <span class="tabular-nums">{{ formatTimer(remainingSeconds()) }}</span>
                  </div>
                } @else {
                  <div class="timer-display unlimited">
                    <span class="material-symbols-outlined">all_inclusive</span>
                    <span>Hasta ¡STOP!</span>
                  </div>
                }
                <span class="filled-counter">
                  Completadas: <strong>{{ myFilledCount() }} / {{ activeCategories().length }}</strong>
                </span>
              </div>
            </div>

            <!-- Progreso en vivo -->
            <div class="live-progress-strip">
              @for (p of room()?.players || []; track p.id) {
                @let cnt = getPlayerFilledCount(p.id);
                @let tot = activeCategories().length;
                <div class="prog-chip" [class.complete]="cnt >= tot">
                  <span>{{ p.name }}</span>
                  <strong class="tabular-nums">{{ cnt }}/{{ tot }}</strong>
                </div>
              }
            </div>

            <!-- Formulario -->
            <div class="categories-form">
              @for (cat of activeCategories(); track cat.id) {
                @let val = answersDraft()[cat.id] || '';
                @let status = getDraftWordStatus(val);
                <label class="cat-input-card" [class.valid]="status === 'valid'" [class.invalid]="status === 'invalid'">
                  <span class="cat-input-label">
                    <span>{{ cat.emoji }} {{ cat.label }}</span>
                    @if (status === 'valid') {
                      <span class="mini-ok">✓</span>
                    } @else if (status === 'invalid') {
                      <span class="mini-err">Empieza con {{ activeLetter() }}</span>
                    }
                  </span>
                  <input
                    type="text"
                    class="cat-text-input"
                    [placeholder]="'Con ' + activeLetter() + '...'"
                    [ngModel]="val"
                    (ngModelChange)="onDraftChange(cat.id, $event)"
                    autocomplete="off"
                    autocapitalize="words"
                  />
                </label>
              }
            </div>

            <div class="stop-cta-area">
              <button
                type="button"
                class="btn-stop-slam"
                [disabled]="!canPressStop() || isStopping()"
                (click)="pressStop()"
              >
                <span class="stop-icon">✋</span>
                <span>{{ isStopping() ? 'ENVIANDO...' : '¡STOP!' }}</span>
              </button>
              @if (!canPressStop()) {
                <span class="stop-hint">
                  Llena las {{ activeCategories().length }} categorías para activar ¡STOP!
                </span>
              }
            </div>
          </div>
        }

        <!-- FASE: REVIEW (VOTACIÓN RÁPIDA) -->
        @if (stopState()?.phase === 'review') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }

            <div class="review-banner">
              <span class="rb-badge">¡STOP!</span>
              <div>
                <h3 class="rb-title">Revisión • Letra {{ activeLetter() }}</h3>
                <p class="subtitle">
                  {{ stopState()?.stoppedByName || 'Tiempo agotado' }} paró el reloj. Vota 👍 o 👎 las palabras.
                </p>
              </div>
            </div>

            @if (isFlushingAnswers()) {
              <div class="sync-notice">Sincronizando tus respuestas...</div>
            }

            <div class="review-tabs">
              @for (cat of activeCategories(); track cat.id; let idx = $index) {
                <button
                  type="button"
                  class="review-tab-btn"
                  [class.active]="reviewTabIndex() === idx"
                  (click)="reviewTabIndex.set(idx)"
                >
                  {{ cat.emoji }} {{ cat.label }}
                </button>
              }
            </div>

            @if (currentReviewCategory(); as cat) {
              <div class="review-words-list">
                @for (p of room()?.players || []; track p.id) {
                  @let ev = getEvaluation(cat.id, p.id);
                  @let myVote = getMyVote(cat.id, p.id);
                  <div class="word-eval-card" [class]="'status-' + (ev?.status || 'empty')">
                    <div class="we-main">
                      <span class="we-player">{{ p.name }}</span>
                      <span class="we-word">{{ ev?.rawText || '— Sin respuesta —' }}</span>
                      <div class="we-meta-row">
                        <span class="we-status-pill" [class]="'pill-' + (ev?.status || 'empty')">
                          {{ formatEvalStatus(ev) }}
                        </span>
                        @if ((ev?.approveVotes || 0) > 0 || (ev?.rejectVotes || 0) > 0) {
                          <span class="we-votes-tally">
                            👍 {{ ev?.approveVotes || 0 }} • 👎 {{ ev?.rejectVotes || 0 }}
                          </span>
                        }
                      </div>
                    </div>

                    <div class="we-right">
                      <span class="we-points tabular-nums">+{{ ev?.points ?? 0 }}</span>
                      @if (ev?.rawText && ev?.startsWithLetter) {
                        <div class="we-vote-btns">
                          <button
                            type="button"
                            class="btn-vote approve"
                            [class.selected]="myVote === true"
                            (click)="toggleVote(cat.id, p.id, true)"
                            aria-label="Aprobar palabra"
                          >
                            👍
                          </button>
                          <button
                            type="button"
                            class="btn-vote reject"
                            [class.selected]="myVote === false"
                            (click)="toggleVote(cat.id, p.id, false)"
                            aria-label="Rechazar palabra"
                          >
                            👎
                          </button>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            <div class="waiting-host-note">
              Esperando a que el anfitrión confirme la ronda para sumar puntos.
            </div>
          </div>
        }

        <!-- FASE: RESULTADO DE RONDA -->
        @if (stopState()?.phase === 'round_result') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="review-banner">
              <span class="rb-badge gold">R{{ stopState()?.lastRoundSummary?.roundNumber || stopState()?.roundNumber }}</span>
              <div>
                <h3 class="rb-title">Letra {{ stopState()?.lastRoundSummary?.letter || activeLetter() }} • Puntos</h3>
                <p class="subtitle">
                  {{ stopState()?.lastRoundSummary?.stoppedByName || 'Tiempo agotado' }} cerró la ronda.
                </p>
              </div>
            </div>

            <div class="standings">
              @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
                @let rPts = stopState()?.lastRoundSummary?.pointsByPlayer?.[p.id] || 0;
                <div class="standing-row" [class.top]="i === 0" [class.is-me]="p.id === myPlayer()?.id">
                  <div class="sr-left">
                    <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} <strong>{{ p.name }}</strong></span>
                    <span class="sr-delta">+{{ rPts }} pts esta ronda</span>
                  </div>
                  <strong class="tabular-nums sr-total">{{ p.score || 0 }} pts</strong>
                </div>
              }
            </div>

            <div class="waiting-host-note">
              El anfitrión iniciará la siguiente ronda en breve...
            </div>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page { min-height: 100vh; padding: var(--space-md); max-width: 640px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 60px; }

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
      opacity: 0.42;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-card { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: var(--space-xl); margin-top: 10vh; }
    .status-emoji { font-size: 48px; }
    .subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .player-header-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .header-left { display: flex; flex-direction: column; gap: 2px; }
    .room-pill { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #fca5a5; text-transform: uppercase; }
    .p-name { font-size: 20px; font-weight: 900; }
    .p-meta { font-size: 13px; color: var(--color-text-secondary); }
    .btn-exit-seat { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .cat-chips-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 4px; }
    .cat-chip { padding: 5px 10px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; font-weight: 700; }

    .playing-hero-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .giant-letter-box { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 78px; height: 78px; border-radius: 20px; background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; box-shadow: 0 8px 20px rgba(239, 68, 68, 0.35); flex-shrink: 0; }
    .gl-label { font-size: 9px; font-weight: 800; letter-spacing: 1px; opacity: 0.9; }
    .gl-char { font-size: 42px; font-weight: 900; line-height: 1; }
    .playing-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
    .timer-display { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 19px; font-weight: 900; }
    .timer-display.urgent { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; color: #fca5a5; animation: pulse 0.9s infinite; }
    .timer-display.unlimited { font-size: 13px; }
    .filled-counter { font-size: 12px; color: var(--color-text-secondary); }
    @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }

    .live-progress-strip { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
    .prog-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 11px; white-space: nowrap; }
    .prog-chip.complete { border-color: rgba(16, 185, 129, 0.65); background: rgba(16, 185, 129, 0.16); color: #34d399; }

    .categories-form { display: flex; flex-direction: column; gap: 10px; }
    .cat-input-card { display: flex; flex-direction: column; gap: 5px; padding: 10px 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); }
    .cat-input-card.valid { border-color: rgba(16, 185, 129, 0.6); }
    .cat-input-card.invalid { border-color: rgba(239, 68, 68, 0.7); }
    .cat-input-label { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 800; }
    .mini-ok { color: #10b981; font-weight: 900; }
    .mini-err { color: #f87171; font-size: 11px; }
    .cat-text-input { width: 100%; height: 44px; padding: 0 12px; border-radius: var(--radius-md); background: var(--color-surface-container); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 16px; font-weight: 600; box-sizing: border-box; outline: none; }
    .cat-text-input:focus { border-color: #f59e0b; }

    .stop-cta-area { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 4px; }
    .btn-stop-slam { width: 100%; height: 64px; border-radius: 32px; border: none; background: linear-gradient(135deg, #ef4444, #b91c1c); color: #fff; font-size: 26px; font-weight: 900; letter-spacing: 2px; display: flex; align-items: center; justify-content: center; gap: 10px; cursor: pointer; box-shadow: 0 10px 26px rgba(239, 68, 68, 0.45); }
    .btn-stop-slam:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
    .stop-icon { font-size: 28px; }
    .stop-hint { font-size: 12px; color: var(--color-text-secondary); text-align: center; }

    .review-banner { display: flex; align-items: center; gap: 10px; }
    .rb-badge { padding: 7px 11px; border-radius: 12px; background: #ef4444; color: #fff; font-weight: 900; font-size: 14px; flex-shrink: 0; }
    .rb-badge.gold { background: #f59e0b; color: #0f172a; }
    .rb-title { margin: 0; font-size: 19px; font-weight: 900; }
    .sync-notice { padding: 6px 10px; border-radius: 8px; background: rgba(245, 158, 11, 0.16); color: #fbbf24; font-size: 12px; font-weight: 700; text-align: center; }

    .review-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
    .review-tab-btn { padding: 8px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
    .review-tab-btn.active { background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; border-color: transparent; }

    .review-words-list { display: flex; flex-direction: column; gap: 8px; }
    .word-eval-card { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 11px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); }
    .word-eval-card.status-unique { border-color: rgba(16, 185, 129, 0.55); }
    .word-eval-card.status-duplicate { border-color: rgba(245, 158, 11, 0.55); }
    .word-eval-card.status-rejected, .word-eval-card.status-wrong_letter { border-color: rgba(239, 68, 68, 0.55); opacity: 0.85; }
    .we-main { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
    .we-player { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .we-word { font-size: 16px; font-weight: 800; word-break: break-word; }
    .we-meta-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .we-status-pill { font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 6px; text-transform: uppercase; }
    .pill-unique { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .pill-duplicate { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    .pill-rejected, .pill-wrong_letter { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .pill-empty { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
    .we-votes-tally { font-size: 11px; color: var(--color-text-secondary); }
    .we-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .we-points { font-size: 16px; font-weight: 900; min-width: 38px; text-align: right; }
    .we-vote-btns { display: flex; gap: 5px; }
    .btn-vote { width: 38px; height: 38px; border-radius: 10px; border: 1px solid var(--color-border-default); background: var(--color-surface-container); font-size: 17px; cursor: pointer; }
    .btn-vote.approve.selected { background: rgba(16, 185, 129, 0.25); border-color: #10b981; }
    .btn-vote.reject.selected { background: rgba(239, 68, 68, 0.25); border-color: #ef4444; }

    .standings { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .standing-row { display: flex; justify-content: space-between; align-items: center; padding: 11px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); }
    .standing-row.top { border-color: rgba(245, 158, 11, 0.65); background: rgba(245, 158, 11, 0.14); }
    .standing-row.is-me { border-color: rgba(239, 68, 68, 0.65); }
    .sr-left { display: flex; flex-direction: column; gap: 2px; }
    .sr-delta { font-size: 11px; color: var(--color-text-secondary); }
    .sr-total { font-size: 17px; color: #fbbf24; }
    .waiting-host-note { text-align: center; font-size: 12px; color: var(--color-text-secondary); padding: 8px; border-radius: 10px; background: var(--color-surface-container-high); }

    .btn-primary-pill { display: inline-flex; align-items: center; justify-content: center; padding: 10px 22px; border-radius: var(--radius-full); background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; text-decoration: none; font-weight: 800; }
    .loading-spinner.large { width: 32px; height: 32px; border: 3px solid rgba(255, 255, 255, 0.2); border-top-color: #f59e0b; border-radius: 50%; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class StopRemotePlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('stop')?.metadata.theme);
  readonly isLoading = signal(true);
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly myUid = this.remoteRoom.currentUserId;

  readonly answersDraft = signal<Record<string, string>>({});
  readonly reviewTabIndex = signal(0);
  readonly remainingSeconds = signal(0);
  readonly isStopping = signal(false);
  readonly isFlushingAnswers = signal(false);

  private roomId = '';
  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastPlayingRound = -1;
  private lastFlushedRound = -1;
  private lastSyncedProgressCount = -1;

  readonly stopState = computed<RemoteStopState | null>(() => this.room()?.stopState || null);
  readonly activeLetter = computed(() => this.stopState()?.letter || '');
  readonly activeCategories = computed<StopCategoryDef[]>(() => this.stopState()?.categories || []);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.myUid();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly hasTimer = computed(() => (this.stopState()?.timerSeconds || 0) > 0);

  readonly myFilledCount = computed(() => {
    const draft = this.answersDraft();
    return this.activeCategories().filter((c) => (draft[c.id] || '').trim().length > 0).length;
  });

  readonly canPressStop = computed(() => {
    const cats = this.activeCategories();
    return cats.length > 0 && this.myFilledCount() >= cats.length;
  });

  readonly sortedPlayersByScore = computed(() =>
    [...(this.room()?.players || [])].sort((a, b) => (b.score || 0) - (a.score || 0))
  );

  readonly currentReviewCategory = computed(() => {
    const cats = this.activeCategories();
    if (cats.length === 0) return null;
    const idx = Math.max(0, Math.min(cats.length - 1, this.reviewTabIndex()));
    return cats[idx];
  });

  readonly liveEvaluation = computed(() => {
    const st = this.stopState();
    const players = this.room()?.players || [];
    const pids = players.map((p) => p.id);
    const mergedAnswers: Record<string, Record<string, string>> = {
      ...(st?.answersByPlayer || {}),
    };
    const me = this.myPlayer();
    if (me && st?.phase === 'review' && !mergedAnswers[me.id]) {
      mergedAnswers[me.id] = { ...this.answersDraft() };
    }
    return evaluateStopRound({
      letter: st?.letter || '',
      categories: this.activeCategories(),
      playerIds: pids,
      answersByPlayer: mergedAnswers,
      reviewVotes: st?.reviewVotes || {},
    });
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
        this.handleStateTransition(initial.stopState || null);
      }
      this.roomUnsub = this.remoteRoom.listenToRoom(this.roomId, (doc) => {
        this.room.set(doc);
        this.handleStateTransition(doc.stopState || null);
      });
    } catch (err) {
      console.error('Error loading Stop room:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.clearCountdown();
    if (this.roomUnsub) this.roomUnsub();
  }

  private async handleStateTransition(st: RemoteStopState | null): Promise<void> {
    if (!st) {
      this.clearCountdown();
      return;
    }

    if (st.phase === 'playing') {
      if (this.lastPlayingRound !== st.roundNumber) {
        this.lastPlayingRound = st.roundNumber;
        this.answersDraft.set({});
        this.reviewTabIndex.set(0);
        this.lastSyncedProgressCount = 0;
      }
      this.setupCountdown(st.timerEndsAt);
    } else {
      this.clearCountdown();
    }

    // Auto-flush answers immediately when someone presses STOP!
    if (st.phase === 'review' && this.lastFlushedRound !== st.roundNumber) {
      this.lastFlushedRound = st.roundNumber;
      const me = this.myPlayer();
      if (me) {
        this.isFlushingAnswers.set(true);
        try {
          await this.remoteRoom.submitStopAnswers(this.roomId, me.id, this.answersDraft(), true);
        } finally {
          this.isFlushingAnswers.set(false);
        }
      }
    }
  }

  getPlayerFilledCount(playerId: string): number {
    if (playerId === this.myPlayer()?.id && this.stopState()?.phase === 'playing') {
      return this.myFilledCount();
    }
    return this.stopState()?.filledCountByPlayer?.[playerId] || 0;
  }

  getDraftWordStatus(word: string): 'empty' | 'valid' | 'invalid' {
    const clean = (word || '').trim();
    if (!clean) return 'empty';
    const normWord = clean.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const normLetter = (this.activeLetter() || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return normWord.startsWith(normLetter) ? 'valid' : 'invalid';
  }

  onDraftChange(catId: string, value: string): void {
    this.answersDraft.update((d) => ({ ...d, [catId]: value }));
    const me = this.myPlayer();
    const count = this.myFilledCount();
    if (me && this.stopState()?.phase === 'playing' && count !== this.lastSyncedProgressCount) {
      this.lastSyncedProgressCount = count;
      this.remoteRoom.updateStopProgress(this.roomId, me.id, count);
    }
  }

  async pressStop(): Promise<void> {
    const me = this.myPlayer();
    if (!me || !this.canPressStop() || this.isStopping()) return;
    this.isStopping.set(true);
    try {
      this.lastFlushedRound = this.stopState()?.roundNumber ?? -1;
      await this.remoteRoom.triggerStopRound(this.roomId, me.id, me.name, this.answersDraft());
    } finally {
      this.isStopping.set(false);
    }
  }

  getEvaluation(catId: string, playerId: string): StopWordEvaluation | undefined {
    return this.liveEvaluation().evaluations?.[catId]?.[playerId];
  }

  getMyVote(catId: string, targetPlayerId: string): boolean | null {
    const me = this.myPlayer();
    if (!me) return null;
    const v = this.stopState()?.reviewVotes?.[catId]?.[targetPlayerId]?.[me.id];
    return typeof v === 'boolean' ? v : null;
  }

  async toggleVote(catId: string, targetPlayerId: string, approve: boolean): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;
    const cur = this.getMyVote(catId, targetPlayerId);
    const next = cur === approve ? null : approve;
    await this.remoteRoom.submitStopReviewVote(this.roomId, catId, targetPlayerId, me.id, next);
  }

  formatEvalStatus(ev: StopWordEvaluation | undefined): string {
    if (!ev) return 'Vacía';
    switch (ev.status) {
      case 'unique':
        return 'Única (100)';
      case 'duplicate':
        return 'Repetida (50)';
      case 'rejected':
        return 'Rechazada (0)';
      case 'wrong_letter':
        return 'Letra incorrecta';
      default:
        return 'Vacía';
    }
  }

  private setupCountdown(timerEndsAt: number | null): void {
    this.clearCountdown();
    if (!timerEndsAt) {
      this.remainingSeconds.set(0);
      return;
    }
    const tick = () => {
      const secs = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      this.remainingSeconds.set(secs);
    };
    tick();
    this.timerInterval = setInterval(tick, 400);
  }

  private clearCountdown(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  formatTimer(totalSeconds: number): string {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  leaveSeat(): void {
    this.remoteRoom.clearClaimedSession(this.roomId);
    this.router.navigate(['/match/join'], { queryParams: { game: 'stop' } });
  }
}
