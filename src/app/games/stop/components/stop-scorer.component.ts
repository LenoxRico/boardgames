import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { MatchRecord } from '../../../core/models/match.interface';
import { MatchManagerService } from '../../../core/services/match-manager.service';
import { GameRegistryService } from '../../../core/services/game-registry.service';
import {
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
  RemoteStopPhase,
  RemoteStopState,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  STOP_DEFAULT_CATEGORIES,
  STOP_POINTS,
  StopCategoryDef,
  StopConfig,
  StopRoundInput,
  StopWordEvaluation,
  evaluateStopRound,
  getActiveStopCategories,
  pickRandomStopLetter,
  rankStopPlayers,
} from '../stop.engine';

@Component({
  selector: 'app-stop-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="stop-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Ronda {{ currentRoundDisplay() }}</span>
            <span class="mode-pill">🌐 Sala Privada</span>
            @if (activeLetter() && (phase() === 'playing' || phase() === 'review')) {
              <span class="letter-mini-pill">Letra {{ activeLetter() }}</span>
            }
          </div>

          <button
            type="button"
            class="btn-remote-room"
            [class.room-active]="!!remoteRoomId()"
            (click)="openRemoteRoomModal()"
          >
            <span class="material-symbols-outlined">cell_tower</span>
            @if (remoteRoomId()) {
              <span>Sala #{{ remoteRoomId() }}</span>
              <span class="live-dot"></span>
            } @else {
              <span>Crear Sala</span>
              <span class="beta-mini">BETA</span>
            }
          </button>
        </div>

        <div class="mini-scoreboard">
          @for (item of rankings(); track item.playerId; let i = $index) {
            @let p = getPlayerById(item.playerId);
            @let rInfo = getRemotePlayerInfo(item.playerId);
            <div
              class="score-chip"
              [class.is-me]="item.playerId === masterPlayerId()"
              [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
            >
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-conn" [class.ok]="item.playerId === masterPlayerId() || !!rInfo?.claimedByUid">
                {{ item.playerId === masterPlayerId() || rInfo?.claimedByUid ? '•' : '○' }}
              </span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
            </div>
          }
        </div>
      </div>

      <!-- AVISO SI AÚN NO HAY SALA CREADA -->
      @if (!remoteRoomId()) {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">🛑</div>
          <h2 class="phase-title">Stop requiere una Sala Privada</h2>
          <p class="phase-subtitle">
            Como todos juegan contrarreloj al mismo tiempo, cada jugador necesita su propio móvil unido a la sala.
          </p>
          <button
            type="button"
            class="btn-primary-hero"
            [disabled]="isCreatingRoom() || !isFirebaseConfigured()"
            (click)="openRemoteRoomModal(true)"
          >
            <span class="material-symbols-outlined">cell_tower</span>
            <span>{{ isCreatingRoom() ? 'Creando Sala...' : 'Crear Sala y Mostrar QR' }}</span>
            <span class="beta-mini white">BETA</span>
          </button>
        </div>
      } @else if (phase() === 'lobby') {
        <!-- ============================================================ -->
        <!-- FASE 1: LOBBY / PREPARAR RONDA                               -->
        <!-- ============================================================ -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Sala #{{ remoteRoomId() }} • Lista</span>
            <h2 class="phase-title">Preparar Ronda {{ currentRoundDisplay() }}</h2>
            <p class="phase-subtitle">
              Conectados: <strong>{{ connectedCount() }} / {{ match().players.length }}</strong> jugadores.
              Cuando todos estén listos, sortea la letra y empieza el contrarreloj.
            </p>
          </div>

          <div class="lobby-players-grid">
            @for (p of match().players; track p.id) {
              @let rInfo = getRemotePlayerInfo(p.id);
              @let isMaster = p.id === masterPlayerId();
              <div class="lobby-player-pill" [class.connected]="isMaster || !!rInfo?.claimedByUid">
                <span class="lp-dot"></span>
                <span class="lp-name">{{ p.name }}</span>
                <span class="lp-tag">{{ isMaster ? '👑 Tú' : rInfo?.claimedByUid ? 'Listo' : 'Esperando' }}</span>
              </div>
            }
          </div>

          <div class="categories-preview-box">
            <div class="cp-header">
              <span class="section-label">Categorías activas ({{ activeCategories().length }})</span>
              <span class="cp-hint">
                {{ config().easyLettersOnly ? '✨ Letras fáciles' : '🔤 Alfabeto completo' }} •
                {{ config().roundTimerSeconds > 0 ? config().roundTimerSeconds + 's' : 'Solo ¡STOP!' }}
              </span>
            </div>
            <div class="cat-chips-row">
              @for (cat of activeCategories(); track cat.id) {
                <span class="cat-chip">{{ cat.emoji }} {{ cat.label }}</span>
              }
            </div>
          </div>

          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Ver Código / QR</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="startNextRound()">
              <span class="material-symbols-outlined">casino</span>
              <span>Sortear Letra y ¡Empezar!</span>
            </button>
          </div>
        </div>
      } @else if (phase() === 'playing') {
        <!-- ============================================================ -->
        <!-- FASE 2: JUEGO SIMULTÁNEO (FORMULARIO + ¡STOP!)               -->
        <!-- ============================================================ -->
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
                  <span class="timer-value tabular-nums">{{ formatTimer(remainingSeconds()) }}</span>
                </div>
              } @else {
                <div class="timer-display unlimited">
                  <span class="material-symbols-outlined">all_inclusive</span>
                  <span class="timer-value">Hasta ¡STOP!</span>
                </div>
              }
              <span class="filled-counter">
                Tus categorías: <strong>{{ myFilledCount() }} / {{ activeCategories().length }}</strong>
              </span>
            </div>
          </div>

          <!-- Progreso en vivo de todos los jugadores -->
          <div class="live-progress-strip">
            @for (p of match().players; track p.id) {
              @let count = getPlayerFilledCount(p.id);
              @let total = activeCategories().length;
              <div class="prog-chip" [class.complete]="count >= total">
                <span class="prog-name">{{ p.name }}</span>
                <span class="prog-val tabular-nums">{{ count }}/{{ total }}</span>
              </div>
            }
          </div>

          <!-- Formulario de categorías del Master -->
          <div class="categories-form">
            @for (cat of activeCategories(); track cat.id) {
              @let val = answersDraft()[cat.id] || '';
              @let status = getDraftWordStatus(val);
              <label class="cat-input-card" [class.valid]="status === 'valid'" [class.invalid]="status === 'invalid'">
                <span class="cat-input-label">
                  <span>{{ cat.emoji }} {{ cat.label }}</span>
                  @if (status === 'valid') {
                    <span class="mini-status ok">✓</span>
                  } @else if (status === 'invalid') {
                    <span class="mini-status err">Empieza con {{ activeLetter() }}</span>
                  }
                </span>
                <input
                  type="text"
                  class="cat-text-input"
                  [placeholder]="'Escribe con ' + activeLetter() + '...'"
                  [ngModel]="val"
                  (ngModelChange)="onDraftChange(cat.id, $event)"
                  autocomplete="off"
                  autocapitalize="words"
                />
              </label>
            }
          </div>

          <!-- Botón Gigante STOP -->
          <div class="stop-cta-area">
            <button
              type="button"
              class="btn-stop-slam"
              [disabled]="!canPressStop() || isStopping()"
              (click)="pressStop(false)"
            >
              <span class="stop-icon">✋</span>
              <span>{{ isStopping() ? 'DETENIENDO...' : '¡STOP!' }}</span>
            </button>
            <div class="stop-helper-row">
              @if (!canPressStop()) {
                <span class="stop-hint">Completa las {{ activeCategories().length }} categorías para habilitar ¡STOP!</span>
              }
              <button
                type="button"
                class="btn-force-stop"
                [disabled]="isStopping()"
                (click)="pressStop(true)"
              >
                Cerrar reloj para todos (Anfitrión)
              </button>
            </div>
          </div>
        </div>
      } @else if (phase() === 'review') {
        <!-- ============================================================ -->
        <!-- FASE 3: REVISIÓN Y VOTACIÓN RÁPIDA                           -->
        <!-- ============================================================ -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <div class="review-banner">
            <div class="rb-left">
              <span class="rb-badge">¡STOP!</span>
              <div>
                <h2 class="phase-title">Revisión • Letra {{ activeLetter() }}</h2>
                <p class="phase-subtitle">
                  {{ stopState()?.stoppedByName || 'Tiempo agotado' }} cerró el reloj •
                  Respuestas listas: <strong>{{ readyCount() }}/{{ match().players.length }}</strong>
                </p>
              </div>
            </div>
            <div class="rb-legend">
              <span class="leg unique">100 única</span>
              <span class="leg dup">50 rep.</span>
              <span class="leg zero">0 inv.</span>
            </div>
          </div>

          <!-- Pestañas por categoría -->
          <div class="review-tabs">
            @for (cat of activeCategories(); track cat.id; let idx = $index) {
              <button
                type="button"
                class="review-tab-btn"
                [class.active]="reviewTabIndex() === idx"
                (click)="selectReviewTab(idx)"
              >
                <span>{{ cat.emoji }} {{ cat.label }}</span>
              </button>
            }
          </div>

          <!-- Respuestas de la categoría activa -->
          @if (currentReviewCategory(); as cat) {
            <div class="review-words-list">
              @for (p of match().players; track p.id) {
                @let ev = getEvaluation(cat.id, p.id);
                @let myVote = getMyVote(cat.id, p.id);
                <div class="word-eval-card" [class]="'status-' + (ev?.status || 'empty')">
                  <div class="we-main">
                    <span class="we-player">{{ p.name }}</span>
                    <span class="we-word">
                      {{ ev?.rawText || '— Sin respuesta —' }}
                    </span>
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

          <!-- Resumen en vivo de puntos de la ronda -->
          <div class="review-preview-totals">
            <span class="section-label">Vista previa de puntos esta ronda</span>
            <div class="preview-chips-row">
              @for (p of match().players; track p.id) {
                <div class="preview-pts-chip">
                  <span>{{ p.name }}</span>
                  <strong class="tabular-nums">+{{ liveEvaluation().pointsByPlayer[p.id] || 0 }}</strong>
                </div>
              }
            </div>
          </div>

          <div class="review-actions">
            <div class="review-nav-btns">
              <button
                type="button"
                class="btn-secondary-outline"
                [disabled]="reviewTabIndex() <= 0"
                (click)="selectReviewTab(reviewTabIndex() - 1)"
              >
                ← Anterior
              </button>
              <button
                type="button"
                class="btn-secondary-outline"
                [disabled]="reviewTabIndex() >= activeCategories().length - 1"
                (click)="selectReviewTab(reviewTabIndex() + 1)"
              >
                Siguiente →
              </button>
            </div>

            <button
              type="button"
              class="btn-primary-hero"
              [disabled]="isConfirmingRound()"
              (click)="confirmRoundAndScore()"
            >
              <span class="material-symbols-outlined">check_circle</span>
              <span>{{ isConfirmingRound() ? 'Sumando puntos...' : 'Confirmar Ronda y Sumar Puntos' }}</span>
            </button>
          </div>
        </div>
      } @else if (phase() === 'round_result') {
        <!-- ============================================================ -->
        <!-- FASE 4: RESULTADOS DE LA RONDA                               -->
        <!-- ============================================================ -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge gold">Ronda {{ stopState()?.lastRoundSummary?.roundNumber || currentRoundDisplay() }} Finalizada</span>
            <h2 class="phase-title">
              Letra {{ stopState()?.lastRoundSummary?.letter || activeLetter() }} • Puntuación
            </h2>
            <p class="phase-subtitle">
              {{ stopState()?.lastRoundSummary?.stoppedByName || 'Tiempo agotado' }} detuvo la ronda.
            </p>
          </div>

          <div class="results-list">
            @for (item of rankings(); track item.playerId; let i = $index) {
              @let p = getPlayerById(item.playerId);
              @let roundPts = stopState()?.lastRoundSummary?.pointsByPlayer?.[item.playerId] || 0;
              <div class="result-row" [class.top]="i === 0">
                <span class="res-rank">{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : item.rank + 'º' }}</span>
                <div class="res-info">
                  <span class="res-name">{{ p?.name }}</span>
                  <span class="res-sub">+{{ roundPts }} pts esta ronda</span>
                </div>
                <span class="res-total tabular-nums">{{ item.totalPoints }} pts</span>
              </div>
            }
          </div>

          <div class="lobby-actions">
            @if (match().status === 'completed') {
              <button type="button" class="btn-primary-hero" (click)="showFinalModal.set(true)">
                <span class="material-symbols-outlined">emoji_events</span>
                <span>Ver Podio Final</span>
              </button>
            } @else {
              <button type="button" class="btn-primary-hero" (click)="startNextRound()">
                <span class="material-symbols-outlined">play_arrow</span>
                <span>Siguiente Ronda (Letra Aleatoria)</span>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- MODAL DE RESULTADOS FINALES                                  -->
      <!-- ============================================================ -->
      @if (showFinalModal() || match().status === 'completed') {
        <div class="modal-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="final-emoji">🏆</div>
            <h2 class="final-title">¡Partida de Stop Finalizada!</h2>
            <div class="results-list">
              @for (item of rankings(); track item.playerId; let i = $index) {
                @let p = getPlayerById(item.playerId);
                <div class="result-row" [class.top]="i === 0">
                  <span class="res-rank">{{ i === 0 ? '👑' : item.rank + 'º' }}</span>
                  <div class="res-info">
                    <span class="res-name">{{ p?.name }}</span>
                    <span class="res-sub">{{ item.stopsPressed }} ¡STOP! pulsados</span>
                  </div>
                  <span class="res-total tabular-nums">{{ item.totalPoints }} pts</span>
                </div>
              }
            </div>
            <div class="final-btns">
              <a routerLink="/tabs/catalog" class="btn-secondary-outline">Catálogo</a>
              <button type="button" class="btn-primary-hero" (click)="playAgain()">Jugar Otra Vez</button>
            </div>
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- MODAL DE SALA REMOTA (CÓDIGO + QR + MASTER SEAT)             -->
      <!-- ============================================================ -->
      @if (showRemoteModal()) {
        <div class="modal-overlay" (click)="showRemoteModal.set(false)">
          <div class="remote-room-dialog" [style.background-image]="gameTheme()?.gradient" (click)="$event.stopPropagation()">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <button
              type="button"
              class="remote-room-close-btn"
              (click)="showRemoteModal.set(false)"
              aria-label="Cerrar modal"
            >
              <span class="material-symbols-outlined">close</span>
            </button>

            <div class="remote-modal-header">
              <div class="modal-icon-badge">
                <span class="material-symbols-outlined">cell_tower</span>
              </div>
              <div>
                <h3 class="modal-title">Sala Privada de Stop</h3>
                <span class="modal-subtitle">Todos juegan contrarreloj al mismo tiempo</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🔤 Letra simultánea:</strong> aparece al instante en todos los móviles.</li>
                <li><strong>✋ Botón ¡STOP!:</strong> el primero en completar congela el reloj de toda la mesa.</li>
                <li><strong>👍/👎 Votación rápida:</strong> aprueba o rechaza palabras antes de sumar puntos.</li>
              </ul>
              <button
                type="button"
                class="btn-primary-hero"
                [disabled]="isCreatingRoom()"
                (click)="createRemoteRoom()"
              >
                <span class="material-symbols-outlined">add_to_queue</span>
                <span>{{ isCreatingRoom() ? 'Creando Sala...' : 'Crear Sala Remota Ahora' }}</span>
                <span class="beta-mini white">BETA</span>
              </button>
            } @else {
              <div class="active-room-panel">
                <div class="room-code-showcase">
                  <span class="code-label">CÓDIGO DE SALA:</span>
                  <div class="code-display">
                    <span class="code-text">{{ remoteRoomId() }}</span>
                    <button type="button" class="btn-copy-code" (click)="copyRoomCode()">
                      <span class="material-symbols-outlined">content_copy</span>
                    </button>
                  </div>
                </div>

                <div class="qr-showcase-box">
                  @if (qrCodeDataUrl()) {
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Stop" class="room-qr-img" />
                  }
                  <span class="qr-hint">Escanea con tu móvil para unirte</span>
                </div>

                <div class="direct-link-row">
                  <input type="text" class="direct-link-input" readonly [value]="getJoinRoomUrl()" />
                  <button type="button" class="btn-copy-link" (click)="copyJoinLink()">
                    <span>{{ copiedLinkNotice() ? '¡Copiado!' : 'Copiar' }}</span>
                  </button>
                </div>

                <div class="master-selection-box">
                  <span class="box-title">👑 ¿Qué jugador eres tú (Anfitrión)?</span>
                  <div class="master-chips-grid">
                    @for (p of match().players; track p.id) {
                      <button
                        type="button"
                        class="master-chip-btn"
                        [class.selected]="p.id === masterPlayerId()"
                        (click)="selectMasterPlayer(p.id)"
                      >
                        {{ p.name }}
                      </button>
                    }
                  </div>
                </div>

                <div class="room-players-list">
                  @for (p of match().players; track p.id) {
                    @let rInfo = getRemotePlayerInfo(p.id);
                    @let isMaster = p.id === masterPlayerId();
                    <div class="room-player-row">
                      <span class="rp-name">{{ p.name }}</span>
                      <span class="rp-status" [class.ok]="isMaster || !!rInfo?.claimedByUid">
                        {{ isMaster ? '👑 Anfitrión' : rInfo?.claimedByUid ? '🟢 Conectado' : '⏳ Esperando...' }}
                      </span>
                    </div>
                  }
                </div>

                <button type="button" class="btn-primary-hero" (click)="startFromRoomModal()">
                  <span class="material-symbols-outlined">play_arrow</span>
                  <span>{{ phase() === 'lobby' ? 'Comenzar Ronda' : 'Volver al Juego' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .stop-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .final-results-card, .remote-room-dialog {
      position: relative;
      overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art),
    .final-results-card > *:not(.card-thematic-art),
    .remote-room-dialog > *:not(.card-thematic-art) {
      position: relative;
      z-index: 1;
    }

    .card-thematic-art {
      position: absolute;
      top: 0;
      right: 0;
      width: 240px;
      height: 240px;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: top right;
      opacity: 0.44;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-sm); }
    .status-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(239, 68, 68, 0.22); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
    .mode-pill { font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }
    .letter-mini-pill { font-size: 12px; font-weight: 900; padding: 4px 10px; border-radius: var(--radius-full); background: #f59e0b; color: #0f172a; }

    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245, 158, 11, 0.5); background: rgba(245, 158, 11, 0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16, 185, 129, 0.6); background: rgba(16, 185, 129, 0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255, 255, 255, 0.25); color: #fff; }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; white-space: nowrap; flex-shrink: 0; }
    .score-chip.is-me { border-color: rgba(239, 68, 68, 0.6); background: rgba(239, 68, 68, 0.14); }
    .score-chip.is-leader { border-color: rgba(245, 158, 11, 0.65); }
    .chip-rank { font-weight: 800; color: var(--color-text-muted); }
    .chip-name { font-weight: 700; }
    .chip-conn { font-size: 14px; color: var(--color-text-muted); }
    .chip-conn.ok { color: #10b981; }
    .chip-pts { font-weight: 800; color: #fbbf24; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .hero-emoji { font-size: 54px; }
    .phase-header { display: flex; flex-direction: column; gap: 4px; }
    .phase-badge { display: inline-flex; align-self: flex-start; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 3px 10px; border-radius: var(--radius-full); background: rgba(239, 68, 68, 0.22); color: #fca5a5; }
    .phase-badge.gold { background: rgba(245, 158, 11, 0.24); color: #fde047; }
    .phase-title { margin: 2px 0 0; font-size: 22px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .section-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: var(--color-text-secondary); }

    .lobby-players-grid { display: flex; flex-wrap: wrap; gap: 8px; }
    .lobby-player-pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 13px; }
    .lobby-player-pill.connected { border-color: rgba(16, 185, 129, 0.5); background: rgba(16, 185, 129, 0.12); }
    .lp-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--color-text-muted); }
    .lobby-player-pill.connected .lp-dot { background: #10b981; }
    .lp-name { font-weight: 700; }
    .lp-tag { font-size: 11px; color: var(--color-text-secondary); }

    .categories-preview-box { background: var(--color-surface-container-high); border-radius: var(--radius-lg); padding: var(--space-md); border: 1px solid var(--color-border-subtle); display: flex; flex-direction: column; gap: 8px; }
    .cp-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; }
    .cp-hint { font-size: 12px; color: var(--color-text-secondary); }
    .cat-chips-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .cat-chip { padding: 5px 10px; border-radius: var(--radius-full); background: var(--color-surface-container); border: 1px solid var(--color-border-subtle); font-size: 12px; font-weight: 700; }

    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; }

    /* PLAYING */
    .playing-hero-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--space-md); flex-wrap: wrap; }
    .giant-letter-box { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 84px; height: 84px; border-radius: 22px; background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; box-shadow: 0 8px 24px rgba(239, 68, 68, 0.35); flex-shrink: 0; }
    .gl-label { font-size: 9px; font-weight: 800; letter-spacing: 1px; opacity: 0.9; }
    .gl-char { font-size: 46px; font-weight: 900; line-height: 1; }

    .playing-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: 1; }
    .timer-display { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 20px; font-weight: 900; }
    .timer-display.urgent { background: rgba(239, 68, 68, 0.2); border-color: #ef4444; color: #fca5a5; animation: pulse 0.9s infinite; }
    .timer-display.unlimited { font-size: 14px; }
    .filled-counter { font-size: 13px; color: var(--color-text-secondary); }
    @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.04); } }

    .live-progress-strip { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; }
    .prog-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 11px; white-space: nowrap; }
    .prog-chip.complete { border-color: rgba(16, 185, 129, 0.65); background: rgba(16, 185, 129, 0.16); color: #34d399; }
    .prog-name { font-weight: 700; }
    .prog-val { font-weight: 800; }

    .categories-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
    .cat-input-card { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); }
    .cat-input-card.valid { border-color: rgba(16, 185, 129, 0.6); }
    .cat-input-card.invalid { border-color: rgba(239, 68, 68, 0.7); }
    .cat-input-label { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 800; }
    .mini-status.ok { color: #10b981; font-weight: 900; }
    .mini-status.err { color: #f87171; font-size: 11px; }
    .cat-text-input { width: 100%; height: 42px; padding: 0 12px; border-radius: var(--radius-md); background: var(--color-surface-container); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 15px; font-weight: 600; box-sizing: border-box; outline: none; }
    .cat-text-input:focus { border-color: #f59e0b; }

    .stop-cta-area { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 4px; }
    .btn-stop-slam { width: 100%; max-width: 340px; height: 64px; border-radius: 32px; border: none; background: linear-gradient(135deg, #ef4444, #b91c1c); color: #fff; font-size: 26px; font-weight: 900; letter-spacing: 2px; display: flex; align-items: center; justify-content: center; gap: 10px; cursor: pointer; box-shadow: 0 10px 28px rgba(239, 68, 68, 0.45); transition: transform 0.15s; }
    .btn-stop-slam:hover:not(:disabled) { transform: scale(1.02); }
    .btn-stop-slam:active:not(:disabled) { transform: scale(0.97); }
    .btn-stop-slam:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
    .stop-icon { font-size: 28px; }
    .stop-helper-row { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .stop-hint { font-size: 12px; color: var(--color-text-secondary); }
    .btn-force-stop { background: transparent; border: none; color: #fbbf24; font-size: 12px; font-weight: 700; text-decoration: underline; cursor: pointer; padding: 4px 8px; }

    /* REVIEW */
    .review-banner { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .rb-left { display: flex; align-items: center; gap: 10px; }
    .rb-badge { padding: 8px 12px; border-radius: 12px; background: #ef4444; color: #fff; font-weight: 900; font-size: 15px; letter-spacing: 0.8px; }
    .rb-legend { display: flex; gap: 6px; flex-wrap: wrap; }
    .leg { font-size: 10px; font-weight: 800; padding: 3px 7px; border-radius: 6px; }
    .leg.unique { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .leg.dup { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    .leg.zero { background: rgba(239, 68, 68, 0.2); color: #f87171; }

    .review-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
    .review-tab-btn { padding: 8px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
    .review-tab-btn.active { background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; border-color: transparent; }

    .review-words-list { display: flex; flex-direction: column; gap: 8px; }
    .word-eval-card { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); }
    .word-eval-card.status-unique { border-color: rgba(16, 185, 129, 0.55); }
    .word-eval-card.status-duplicate { border-color: rgba(245, 158, 11, 0.55); }
    .word-eval-card.status-rejected, .word-eval-card.status-wrong_letter { border-color: rgba(239, 68, 68, 0.55); opacity: 0.85; }
    .word-eval-card.status-empty { opacity: 0.65; }

    .we-main { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; }
    .we-player { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .we-word { font-size: 17px; font-weight: 800; word-break: break-word; }
    .we-meta-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .we-status-pill { font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 6px; text-transform: uppercase; }
    .pill-unique { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .pill-duplicate { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    .pill-rejected, .pill-wrong_letter { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .pill-empty { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
    .we-votes-tally { font-size: 11px; color: var(--color-text-secondary); font-weight: 700; }

    .we-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
    .we-points { font-size: 18px; font-weight: 900; min-width: 44px; text-align: right; }
    .we-vote-btns { display: flex; gap: 6px; }
    .btn-vote { width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--color-border-default); background: var(--color-surface-container); font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: transform 0.1s; }
    .btn-vote.approve.selected { background: rgba(16, 185, 129, 0.25); border-color: #10b981; transform: scale(1.06); }
    .btn-vote.reject.selected { background: rgba(239, 68, 68, 0.25); border-color: #ef4444; transform: scale(1.06); }

    .review-preview-totals { background: var(--color-surface-container-high); padding: 10px 12px; border-radius: var(--radius-md); display: flex; flex-direction: column; gap: 6px; }
    .preview-chips-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .preview-pts-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: var(--radius-full); background: var(--color-surface-container); font-size: 12px; }
    .preview-pts-chip strong { color: #fbbf24; }

    .review-actions { display: flex; flex-direction: column; gap: 10px; }
    .review-nav-btns { display: flex; justify-content: space-between; gap: 10px; }

    /* RESULTS */
    .results-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .result-row { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); }
    .result-row.top { border-color: rgba(245, 158, 11, 0.7); background: rgba(245, 158, 11, 0.14); }
    .res-rank { font-size: 20px; width: 32px; text-align: center; }
    .res-info { flex: 1; display: flex; flex-direction: column; text-align: left; }
    .res-name { font-size: 16px; font-weight: 800; }
    .res-sub { font-size: 12px; color: var(--color-text-secondary); }
    .res-total { font-size: 18px; font-weight: 900; color: #fbbf24; }

    /* BUTTONS */
    .btn-primary-hero { flex: 1; min-height: 50px; padding: 0 20px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; font-size: 15px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
    .btn-primary-hero:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary-outline { min-height: 46px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-decoration: none; }
    .btn-secondary-outline:disabled { opacity: 0.4; cursor: not-allowed; }

    /* MODALS */
    .modal-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .remote-room-dialog, .final-results-card { width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .final-results-card { align-items: center; text-align: center; }
    .final-emoji { font-size: 56px; }
    .final-title { margin: 0; font-size: 24px; font-weight: 900; }
    .final-btns { display: flex; gap: 10px; width: 100%; }

    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg, #ef4444, #f59e0b); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .modal-title { margin: 0; font-size: 18px; font-weight: 900; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; font-size: 13px; color: var(--color-text-secondary); line-height: 1.7; }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { display: flex; flex-direction: column; align-items: center; background: var(--color-surface-container-high); padding: 12px; border-radius: var(--radius-lg); }
    .code-label { font-size: 10px; font-weight: 800; letter-spacing: 1px; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; gap: 8px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #fbbf24; }
    .btn-copy-code { background: transparent; border: none; color: var(--color-text-primary); cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 170px; height: 170px; border-radius: 14px; background: #fff; padding: 8px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; height: 38px; padding: 0 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 12px; }
    .btn-copy-link { padding: 0 14px; border-radius: var(--radius-md); border: none; background: #f59e0b; color: #0f172a; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #ef4444; border-color: #ef4444; color: #fff; }
    .room-players-list { display: flex; flex-direction: column; gap: 6px; }
    .room-player-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 13px; }
    .rp-name { font-weight: 700; }
    .rp-status { font-size: 12px; color: var(--color-text-secondary); }
    .rp-status.ok { color: #34d399; font-weight: 700; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245, 158, 11, 0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class StopScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<StopConfig, StopRoundInput>>();

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('stop')?.metadata.theme);
  readonly config = computed<StopConfig>(() => ({
    totalRounds: Number(this.match().config?.totalRounds ?? 5),
    categoryCount: Number(this.match().config?.categoryCount ?? 6),
    roundTimerSeconds: Number(this.match().config?.roundTimerSeconds ?? 90),
    easyLettersOnly: this.match().config?.easyLettersOnly ?? true,
  }));

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);
  readonly showFinalModal = signal(false);

  readonly answersDraft = signal<Record<string, string>>({});
  readonly reviewTabIndex = signal(0);
  readonly remainingSeconds = signal(0);
  readonly isStopping = signal(false);
  readonly isConfirmingRound = signal(false);

  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastFlushedRound = -1;
  private lastSyncedProgressCount = -1;
  private autoCreateTriggered = false;
  private autoTimeoutTriggeredForRound = -1;

  readonly stopState = computed<RemoteStopState | null>(() => this.remoteRoomDoc()?.stopState || null);

  readonly phase = computed<RemoteStopPhase>(() => this.stopState()?.phase || 'lobby');

  readonly activeCategories = computed<StopCategoryDef[]>(() => {
    const stCats = this.stopState()?.categories;
    if (stCats && stCats.length > 0) return stCats;
    return getActiveStopCategories(this.config().categoryCount);
  });

  readonly activeLetter = computed(() => this.stopState()?.letter || '');

  readonly currentRoundDisplay = computed(() => {
    const st = this.stopState();
    if (st?.roundNumber && st.roundNumber > 0) return st.roundNumber;
    return (this.match().rounds?.length || 0) + 1;
  });

  readonly hasTimer = computed(() => {
    const st = this.stopState();
    return (st?.timerSeconds ?? this.config().roundTimerSeconds) > 0;
  });

  readonly rankings = computed(() => {
    const pids = this.match().players.map((p) => p.id);
    const roundsData = (this.match().rounds || []).map((r) => r.data || {});
    return rankStopPlayers(pids, roundsData);
  });

  readonly connectedCount = computed(() => {
    const masterId = this.masterPlayerId();
    return this.match().players.filter((p) => {
      if (p.id === masterId) return true;
      const r = this.getRemotePlayerInfo(p.id);
      return !!r?.claimedByUid;
    }).length;
  });

  readonly myFilledCount = computed(() => {
    const draft = this.answersDraft();
    return this.activeCategories().filter((c) => (draft[c.id] || '').trim().length > 0).length;
  });

  readonly canPressStop = computed(() => {
    const cats = this.activeCategories();
    return cats.length > 0 && this.myFilledCount() >= cats.length;
  });

  readonly readyCount = computed(() => (this.stopState()?.readyPlayerIds || []).length);

  readonly currentReviewCategory = computed(() => {
    const cats = this.activeCategories();
    if (cats.length === 0) return null;
    const idx = Math.max(0, Math.min(cats.length - 1, this.reviewTabIndex()));
    return cats[idx];
  });

  readonly liveEvaluation = computed(() => {
    const st = this.stopState();
    const pids = this.match().players.map((p) => p.id);
    const mergedAnswers: Record<string, Record<string, string>> = {
      ...(st?.answersByPlayer || {}),
    };
    const mId = this.masterPlayerId();
    if (mId && st?.phase === 'review' && this.lastFlushedRound !== st.roundNumber) {
      mergedAnswers[mId] = { ...this.answersDraft() };
    }
    return evaluateStopRound({
      letter: st?.letter || '',
      categories: this.activeCategories(),
      playerIds: pids,
      answersByPlayer: mergedAnswers,
      reviewVotes: st?.reviewVotes || {},
    });
  });

  constructor() {
    effect(() => {
      const m = this.match();
      if (!this.masterPlayerId() && m.players.length > 0) {
        this.masterPlayerId.set(m.players[0].id);
      }
    });

    effect(() => {
      const createFlag = this.route.snapshot.queryParamMap.get('createRoom');
      if (createFlag === 'true' && !this.autoCreateTriggered && !this.remoteRoomId()) {
        this.autoCreateTriggered = true;
        setTimeout(() => this.openRemoteRoomModal(true), 80);
      }
    });

    effect(() => {
      const doc = this.remoteRoomDoc();
      const st = doc?.stopState;
      if (!st || !this.remoteRoomId()) return;

      // Al pasar a 'playing' de una nueva ronda, limpiar borrador si cambió la ronda
      if (st.phase === 'playing') {
        this.setupCountdown(st.timerEndsAt, st.roundNumber);
      } else {
        this.clearCountdown();
      }

      // Auto-enviar respuestas del Master cuando alguien más pulsa STOP
      if (st.phase === 'review' && this.lastFlushedRound !== st.roundNumber) {
        this.lastFlushedRound = st.roundNumber;
        const mId = this.masterPlayerId();
        if (mId && this.remoteRoomId()) {
          this.remoteRoom.submitStopAnswers(this.remoteRoomId()!, mId, this.answersDraft(), true);
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.clearCountdown();
    if (this.roomUnsub) this.roomUnsub();
  }

  getPlayerById(id: string) {
    return this.match().players.find((p) => p.id === id);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  getPlayerFilledCount(playerId: string): number {
    if (playerId === this.masterPlayerId() && this.phase() === 'playing') {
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
    const count = this.myFilledCount();
    const rId = this.remoteRoomId();
    const mId = this.masterPlayerId();
    if (rId && mId && this.phase() === 'playing' && count !== this.lastSyncedProgressCount) {
      this.lastSyncedProgressCount = count;
      this.remoteRoom.updateStopProgress(rId, mId, count);
    }
  }

  async openRemoteRoomModal(autoCreate = false): Promise<void> {
    this.showRemoteModal.set(true);
    if (autoCreate && !this.remoteRoomId() && this.isFirebaseConfigured()) {
      await this.createRemoteRoom();
    }
  }

  private buildRemotePlayers(matchOverride?: MatchRecord<StopConfig, StopRoundInput>): RemotePlayerInfo[] {
    const m = matchOverride || this.match();
    const mId = this.masterPlayerId() || m.players[0]?.id;
    const scores = m.cumulativeScores || {};
    const existing = this.remoteRoomDoc()?.players || [];
    return m.players.map((p) => {
      const prev = existing.find((e) => e.id === p.id);
      const isMaster = p.id === mId;
      return {
        id: p.id,
        name: p.name,
        claimedByUid: isMaster ? this.remoteRoom.currentUserId() : prev?.claimedByUid || null,
        claimedByName: isMaster ? p.name : prev?.claimedByName || null,
        tokens: 0,
        timeline: [],
        score: scores[p.id] || 0,
        isMaster,
        isLocalOnly: false,
      };
    });
  }

  async createRemoteRoom(): Promise<void> {
    if (this.isCreatingRoom()) return;
    this.isCreatingRoom.set(true);
    try {
      const code = this.remoteRoom.generateRoomCode();
      const cats = getActiveStopCategories(this.config().categoryCount);
      const initialState: RemoteStopState = {
        roundNumber: 0,
        phase: 'lobby',
        letter: '',
        usedLetters: [],
        categories: cats,
        timerEndsAt: null,
        timerSeconds: this.config().roundTimerSeconds,
        stoppedByPlayerId: null,
        stoppedByName: null,
        answersByPlayer: {},
        readyPlayerIds: [],
        filledCountByPlayer: {},
        reviewVotes: {},
        activeReviewCategoryIndex: 0,
        pointsByPlayer: null,
        lastRoundSummary: null,
      };

      const user = await this.remoteRoom.ensureAuth();
      if (!this.masterPlayerId() && this.match().players.length > 0) {
        this.masterPlayerId.set(this.match().players[0].id);
      }

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateStopRoom(
        code,
        this.match(),
        playersData,
        initialState,
        'lobby'
      );

      this.remoteRoomId.set(code);
      if (this.masterPlayerId()) {
        this.remoteRoom.saveClaimedSession(code, this.masterPlayerId()!);
      }

      const url = this.getJoinRoomUrl();
      this.qrCodeDataUrl.set(await generateQrDataUrl(url, { width: 220 }));

      if (this.roomUnsub) this.roomUnsub();
      this.roomUnsub = this.remoteRoom.listenToRoom(code, (doc) => {
        this.remoteRoomDoc.set(doc);
      });
    } catch (err) {
      console.error('Error creating Stop room:', err);
    } finally {
      this.isCreatingRoom.set(false);
    }
  }

  async selectMasterPlayer(playerId: string): Promise<void> {
    this.masterPlayerId.set(playerId);
    const rId = this.remoteRoomId();
    if (rId) {
      await this.remoteRoom.setMasterPlayer(rId, playerId);
    }
  }

  startFromRoomModal(): void {
    this.showRemoteModal.set(false);
    if (this.phase() === 'lobby') {
      this.startNextRound();
    }
  }

  async startNextRound(): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) {
      this.openRemoteRoomModal(true);
      return;
    }

    const prevUsed = this.stopState()?.usedLetters || [];
    const letter = pickRandomStopLetter(prevUsed, this.config().easyLettersOnly);
    const nextRound = (this.match().rounds?.length || 0) + 1;
    const cats = getActiveStopCategories(this.config().categoryCount);
    const timerSec = this.config().roundTimerSeconds;
    const timerEndsAt = timerSec > 0 ? Date.now() + timerSec * 1000 : null;

    this.answersDraft.set({});
    this.reviewTabIndex.set(0);
    this.lastFlushedRound = -1;
    this.lastSyncedProgressCount = 0;
    this.autoTimeoutTriggeredForRound = -1;

    const nextState: RemoteStopState = {
      roundNumber: nextRound,
      phase: 'playing',
      letter,
      usedLetters: [...prevUsed, letter],
      categories: cats,
      timerEndsAt,
      timerSeconds: timerSec,
      stoppedByPlayerId: null,
      stoppedByName: null,
      answersByPlayer: {},
      readyPlayerIds: [],
      filledCountByPlayer: {},
      reviewVotes: {},
      activeReviewCategoryIndex: 0,
      pointsByPlayer: null,
      lastRoundSummary: this.stopState()?.lastRoundSummary || null,
    };

    await this.remoteRoom.updateStopState(rId, nextState, this.buildRemotePlayers(), 'playing');
  }

  async pressStop(isForceTimeout = false): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId || this.isStopping()) return;
    this.isStopping.set(true);
    try {
      const mId = this.masterPlayerId();
      const masterName = isForceTimeout
        ? 'Anfitrión'
        : mId
          ? this.getPlayerById(mId)?.name || 'Anfitrión'
          : 'Anfitrión';
      await this.remoteRoom.triggerStopRound(rId, mId, masterName, this.answersDraft());
      this.lastFlushedRound = this.stopState()?.roundNumber ?? this.currentRoundDisplay();
    } finally {
      this.isStopping.set(false);
    }
  }

  selectReviewTab(idx: number): void {
    const clamped = Math.max(0, Math.min(this.activeCategories().length - 1, idx));
    this.reviewTabIndex.set(clamped);
    const rId = this.remoteRoomId();
    if (rId) {
      this.remoteRoom.setStopReviewCategoryIndex(rId, clamped);
    }
  }

  getEvaluation(catId: string, playerId: string): StopWordEvaluation | undefined {
    return this.liveEvaluation().evaluations?.[catId]?.[playerId];
  }

  getMyVote(catId: string, targetPlayerId: string): boolean | null {
    const mId = this.masterPlayerId();
    if (!mId) return null;
    const v = this.stopState()?.reviewVotes?.[catId]?.[targetPlayerId]?.[mId];
    return typeof v === 'boolean' ? v : null;
  }

  async toggleVote(catId: string, targetPlayerId: string, approve: boolean): Promise<void> {
    const rId = this.remoteRoomId();
    const mId = this.masterPlayerId();
    if (!rId || !mId) return;
    const current = this.getMyVote(catId, targetPlayerId);
    const nextVote = current === approve ? null : approve;
    await this.remoteRoom.submitStopReviewVote(rId, catId, targetPlayerId, mId, nextVote);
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

  async confirmRoundAndScore(): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.stopState();
    if (!rId || !st || this.isConfirmingRound()) return;

    this.isConfirmingRound.set(true);
    try {
      const evalRes = this.liveEvaluation();
      const roundInputs: Record<string, StopRoundInput> = {};
      for (const p of this.match().players) {
        roundInputs[p.id] = {
          pointsEarned: evalRes.pointsByPlayer[p.id] || 0,
          letter: st.letter,
          answers: st.answersByPlayer?.[p.id] || {},
          stoppedBy: st.stoppedByPlayerId === p.id,
        };
      }

      await this.matchManager.commitRound(roundInputs);

      const updatedMatch = (this.matchManager.currentMatch() as MatchRecord<StopConfig, StopRoundInput>) || this.match();
      const isGameOver = updatedMatch.status === 'completed';
      const updatedPlayers = this.buildRemotePlayers(updatedMatch);

      const nextState: RemoteStopState = {
        ...st,
        phase: 'round_result',
        pointsByPlayer: evalRes.pointsByPlayer,
        lastRoundSummary: {
          roundNumber: st.roundNumber,
          letter: st.letter,
          stoppedByPlayerId: st.stoppedByPlayerId,
          stoppedByName: st.stoppedByName,
          pointsByPlayer: evalRes.pointsByPlayer,
        },
      };

      await this.remoteRoom.updateStopState(
        rId,
        nextState,
        updatedPlayers,
        isGameOver ? 'ended' : 'playing'
      );

      if (isGameOver) {
        const winnerId =
          updatedMatch.finalRankings?.find((r) => r.isWinner)?.playerId ||
          this.rankings()[0]?.playerId ||
          null;
        await this.remoteRoom.endRoom(rId, winnerId);
        this.showFinalModal.set(true);
      }
    } finally {
      this.isConfirmingRound.set(false);
    }
  }

  private setupCountdown(timerEndsAt: number | null, roundNum: number): void {
    this.clearCountdown();
    if (!timerEndsAt) {
      this.remainingSeconds.set(0);
      return;
    }

    const tick = () => {
      const secs = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      this.remainingSeconds.set(secs);
      if (secs === 0 && this.phase() === 'playing' && this.autoTimeoutTriggeredForRound !== roundNum) {
        this.autoTimeoutTriggeredForRound = roundNum;
        this.pressStop(true);
      }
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

  getJoinRoomUrl(): string {
    const code = this.remoteRoomId() || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/match/join?room=${code}&game=stop`;
  }

  copyRoomCode(): void {
    const code = this.remoteRoomId();
    if (code && navigator?.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  }

  copyJoinLink(): void {
    const url = this.getJoinRoomUrl();
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
      this.copiedLinkNotice.set(true);
      setTimeout(() => this.copiedLinkNotice.set(false), 2000);
    }
  }

  playAgain(): void {
    this.router.navigate(['/match/new/stop']);
  }
}
