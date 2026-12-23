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
  RemoteQuickTriviaAnswer,
  RemoteQuickTriviaState,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  TRIVIA_MODE_META,
  TRIVIA_PACK_META,
  TRIVIA_VISUAL_BADGES,
  TriviaConfigMode,
  TriviaPack,
  TriviaQuestion,
  TriviaVisualBadge,
  buildTriviaQuestionPool,
} from '../quick-trivia.questions';
import {
  TriviaConfig,
  TriviaLifelinesUsage,
  TriviaPlayFormat,
  TriviaRoundInput,
  TriviaTeamId,
  buildTeamAssignments,
  calculateTriviaPoints,
  getEliminatedIndicesForFiftyFifty,
  pickNextTriviaQuestion,
  rankTriviaPlayers,
} from '../quick-trivia.engine';

type LocalPhase = 'ready' | 'question' | 'reveal';

@Component({
  selector: 'app-quick-trivia-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="trivia-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">
              Pregunta {{ questionNumberDisplay() }}{{ config().totalQuestions > 0 ? '/' + config().totalQuestions : '' }}
            </span>
            <span class="mode-pill">
              {{ modeMeta().emoji }} {{ modeMeta().label }}
            </span>
            <span class="format-pill">
              {{ config().playFormat === 'teams' ? '👥 Equipos' : '⚔️ Duelo' }}
            </span>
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
              <span>Sala Remota</span>
              <span class="beta-mini">BETA</span>
            }
          </button>
        </div>

        <!-- Marcador por Equipos o Individual -->
        @if (config().playFormat === 'teams') {
          <div class="teams-scoreboard">
            <div class="team-score-box team-a" [class.active]="!isRemoteActive() && activeTeamId() === 'A'">
              <span class="ts-label">EQUIPO A</span>
              <strong class="ts-pts tabular-nums">{{ teamScores().A }} pts</strong>
              <span class="ts-members">{{ teamMemberNames('A') }}</span>
            </div>
            <div class="vs-badge">VS</div>
            <div class="team-score-box team-b" [class.active]="!isRemoteActive() && activeTeamId() === 'B'">
              <span class="ts-label">EQUIPO B</span>
              <strong class="ts-pts tabular-nums">{{ teamScores().B }} pts</strong>
              <span class="ts-members">{{ teamMemberNames('B') }}</span>
            </div>
          </div>
        } @else {
          <div class="mini-scoreboard">
            @for (item of rankings(); track item.playerId; let i = $index) {
              @let p = getPlayerById(item.playerId);
              <div
                class="score-chip"
                [class.is-turn]="!isRemoteActive() && item.playerId === activeLocalPlayerId()"
                [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
              >
                <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
                <span class="chip-name">{{ p?.name }}</span>
                <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
              </div>
            }
          </div>
        }
      </div>

      <!-- ============================================================ -->
      <!-- MODO SALA REMOTA: LOBBY                                      -->
      <!-- ============================================================ -->
      @if (isRemoteActive() && remotePhase() === 'lobby') {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">⚡</div>
          <h2 class="phase-title">Sala #{{ remoteRoomId() }} Lista</h2>
          <p class="phase-subtitle">
            Pack: <strong>{{ packMeta().emoji }} {{ packMeta().label }}</strong> •
            Conectados: <strong>{{ connectedCount() }}/{{ match().players.length }}</strong>
          </p>
          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Ver QR / Código</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="startNextQuestion()">
              <span class="material-symbols-outlined">play_arrow</span>
              <span>¡Lanzar Primera Pregunta!</span>
            </button>
          </div>
        </div>
      } @else if (!isRemoteActive() && localPhase() === 'ready') {
        <!-- ============================================================ -->
        <!-- MODO LOCAL: PREPARAR TURNO                                   -->
        <!-- ============================================================ -->
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge">Pass & Play en Sofá</span>
          <h2 class="phase-title">
            Turno de {{ config().playFormat === 'teams' ? 'Equipo ' + activeTeamId() : activeLocalPlayer()?.name }}
          </h2>
          <p class="phase-subtitle">
            Pack: <strong>{{ packMeta().emoji }} {{ packMeta().label }}</strong> •
            Modo: <strong>{{ modeMeta().emoji }} {{ modeMeta().label }}</strong>
          </p>
          <div class="lifelines-preview">
            <span class="ll-badge">½ 50/50 restantes: <strong>{{ currentSideLifelines().fiftyFiftyLeft }}</strong></span>
            <span class="ll-badge gold">×2 Doblar restantes: <strong>{{ currentSideLifelines().doubleLeft }}</strong></span>
          </div>
          <button type="button" class="btn-primary-hero" (click)="startNextQuestion()">
            <span class="material-symbols-outlined">bolt</span>
            <span>Mostrar Pregunta</span>
          </button>
        </div>
      } @else if (currentQuestion(); as q) {
        <!-- ============================================================ -->
        <!-- PREGUNTA ACTIVA / REVELACIÓN (LOCAL Y REMOTO)                -->
        <!-- ============================================================ -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <div class="q-top-bar">
            <div class="q-badges">
              <span class="q-mode-chip" [class]="'qmode-' + q.mode">
                {{ q.mode === 'year' ? '💿 MODO AÑO' : q.mode === 'visual' ? '🖼️ LOGO / FOTO' : '⚡ CLÁSICA' }}
              </span>
              <span class="q-pack-chip">{{ getPackEmoji(q.pack) }} {{ getPackLabel(q.pack) }}</span>
              @if (!isRemoteActive()) {
                <span class="q-turn-chip">
                  {{ config().playFormat === 'teams' ? 'Equipo ' + activeTeamId() : activeLocalPlayer()?.name }}
                </span>
              }
            </div>

            @if (isQuestionActive() && config().timerSeconds > 0) {
              <div class="timer-pill" [class.urgent]="remainingSeconds() <= 5">
                <span class="material-symbols-outlined">timer</span>
                <span class="tabular-nums">{{ remainingSeconds() }}s</span>
              </div>
            }
          </div>

          <!-- Tarjeta especial Hitster para modo "Año" -->
          @if (q.mode === 'year') {
            <div class="hitster-vinyl-banner">
              <div class="vinyl-disc" [class.spinning]="isQuestionActive()">
                <div class="vinyl-center">
                  <span>{{ isRevealPhase() ? q.hitsterYear : '????' }}</span>
                </div>
              </div>
              <div class="vinyl-meta">
                <span class="vinyl-tag">EDICIÓN HITSTER • AÑO</span>
                <strong class="vinyl-title">{{ q.hitsterLabel }}</strong>
                <span class="vinyl-artist">{{ q.hitsterSublabel }}</span>
              </div>
            </div>
          }

          <!-- Tarjeta visual para modo "Logo/Foto" -->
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

          <!-- Comodines (50/50 y x2) -->
          @if (isQuestionActive()) {
            <div class="lifelines-bar">
              <button
                type="button"
                class="btn-lifeline fifty"
                [class.active]="myActiveFiftyFifty().length > 0"
                [disabled]="myActiveFiftyFifty().length > 0 || currentSideLifelines().fiftyFiftyLeft <= 0 || hasMyAnswer()"
                (click)="activateFiftyFifty()"
              >
                <span class="ll-icon">½</span>
                <span>50/50 ({{ currentSideLifelines().fiftyFiftyLeft }})</span>
              </button>

              <button
                type="button"
                class="btn-lifeline double"
                [class.active]="myActiveDouble()"
                [disabled]="myActiveDouble() || currentSideLifelines().doubleLeft <= 0 || hasMyAnswer()"
                (click)="activateDoublePoints()"
              >
                <span class="ll-icon">×2</span>
                <span>{{ myActiveDouble() ? '¡x2 Activado!' : 'Doblar (' + currentSideLifelines().doubleLeft + ')' }}</span>
              </button>
            </div>
          }

          <!-- Opciones A/B/C/D -->
          <div class="options-grid">
            @for (opt of q.options; track $index; let idx = $index) {
              @let eliminated = myActiveFiftyFifty().includes(idx);
              @let picked = myPickedOptionIndex() === idx;
              @let isCorrect = idx === q.correctIndex;
              <button
                type="button"
                class="option-btn"
                [class.eliminated]="eliminated && !isRevealPhase()"
                [class.picked]="picked && !isRevealPhase()"
                [class.reveal-correct]="isRevealPhase() && isCorrect"
                [class.reveal-wrong]="isRevealPhase() && picked && !isCorrect"
                [disabled]="(eliminated && !isRevealPhase()) || isRevealPhase() || hasMyAnswer()"
                (click)="selectOption(idx)"
              >
                <span class="opt-letter">{{ ['A', 'B', 'C', 'D'][idx] }}</span>
                <span class="opt-text">{{ opt }}</span>
                @if (isRevealPhase() && isCorrect) {
                  <span class="opt-check">✓</span>
                } @else if (isRevealPhase() && picked && !isCorrect) {
                  <span class="opt-check err">✕</span>
                }
              </button>
            }
          </div>

          <!-- Estado de respuestas en Sala Remota -->
          @if (isRemoteActive() && isQuestionActive()) {
            <div class="remote-answer-status">
              <span class="ras-label">
                Respuestas recibidas: <strong>{{ remoteAnsweredCount() }} / {{ match().players.length }}</strong>
              </span>
              <div class="ras-chips">
                @for (p of match().players; track p.id) {
                  @let ans = remoteState()?.answersByPlayer?.[p.id];
                  <span class="ras-chip" [class.done]="!!ans">
                    {{ ans ? '✅' : '⏳' }} {{ p.name }}
                    @if (remoteState()?.activeDoubleByPlayer?.[p.id]) {
                      <strong>×2</strong>
                    }
                  </span>
                }
              </div>
              <button type="button" class="btn-secondary-outline" (click)="revealRemoteQuestion()">
                <span class="material-symbols-outlined">visibility</span>
                <span>Revelar Respuesta y Puntuar</span>
              </button>
            </div>
          }

          <!-- Panel de Revelación -->
          @if (isRevealPhase()) {
            <div class="reveal-box">
              @if (q.explanation) {
                <p class="reveal-explanation">💡 {{ q.explanation }}</p>
              }

              @if (!isRemoteActive()) {
                <div class="local-delta-banner" [class.correct]="lastLocalPoints() > 0">
                  {{ lastLocalPoints() > 0 ? '🎉 ¡Correcto! +' + lastLocalPoints() + ' pts' : '😅 ¡Ups! 0 pts' }}
                </div>
              } @else {
                <div class="remote-round-summary">
                  @for (p of match().players; track p.id) {
                    @let pts = remoteState()?.lastPointsByPlayer?.[p.id] || 0;
                    <div class="rrs-chip" [class.ok]="pts > 0">
                      <span>{{ p.name }}</span>
                      <strong class="tabular-nums">+{{ pts }}</strong>
                    </div>
                  }
                </div>
              }

              <button type="button" class="btn-primary-hero" (click)="continueAfterReveal()">
                <span class="material-symbols-outlined">
                  {{ match().status === 'completed' ? 'emoji_events' : 'arrow_forward' }}
                </span>
                <span>{{ match().status === 'completed' ? 'Ver Podio Final' : 'Siguiente Pregunta' }}</span>
              </button>
            </div>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- MODAL FINAL                                                  -->
      <!-- ============================================================ -->
      @if (showFinalModal() || match().status === 'completed') {
        <div class="modal-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="final-emoji">🏆</div>
            <h2 class="final-title">¡Trivia Rápida Finalizada!</h2>

            @if (config().playFormat === 'teams') {
              <div class="final-teams-banner">
                <strong>
                  {{
                    teamScores().A > teamScores().B
                      ? '¡Gana Equipo A!'
                      : teamScores().B > teamScores().A
                        ? '¡Gana Equipo B!'
                        : '¡Empate épico!'
                  }}
                </strong>
                <span>Equipo A: {{ teamScores().A }} pts • Equipo B: {{ teamScores().B }} pts</span>
              </div>
            }

            <div class="results-list">
              @for (item of rankings(); track item.playerId; let i = $index) {
                @let p = getPlayerById(item.playerId);
                <div class="result-row" [class.top]="i === 0">
                  <span class="res-rank">{{ i === 0 ? '👑' : item.rank + 'º' }}</span>
                  <div class="res-info">
                    <span class="res-name">{{ p?.name }}</span>
                    <span class="res-sub">{{ item.correctCount }} aciertos</span>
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
      <!-- MODAL SALA REMOTA                                            -->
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
                <h3 class="modal-title">Sala Remota Trivia Rápida</h3>
                <span class="modal-subtitle">Preguntas sincronizadas y comodines en vivo</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>⚡ Sincronización total:</strong> misma pregunta y reloj en todos los móviles.</li>
                <li><strong>½ / ×2 Comodines:</strong> cada jugador o equipo gestiona sus comodines.</li>
                <li><strong>💿 Hitster & Logo/Foto:</strong> tarjetas visuales con revelación animada.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Trivia" class="room-qr-img" />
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
                      <span class="rp-name">
                        {{ p.name }}
                        @if (config().playFormat === 'teams') {
                          <span class="mini-team-tag">Eq. {{ teamAssignments()[p.id] || 'A' }}</span>
                        }
                      </span>
                      <span class="rp-status" [class.ok]="isMaster || !!rInfo?.claimedByUid">
                        {{ isMaster ? '👑 Anfitrión' : rInfo?.claimedByUid ? '🟢 Conectado' : '⏳ Esperando...' }}
                      </span>
                    </div>
                  }
                </div>

                <button type="button" class="btn-primary-hero" (click)="startFromRoomModal()">
                  <span class="material-symbols-outlined">play_arrow</span>
                  <span>{{ remotePhase() === 'lobby' ? 'Comenzar Trivia' : 'Volver al Juego' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .trivia-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .final-results-card, .remote-room-dialog {
      position: relative;
      overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art),
    .final-results-card > *:not(.card-thematic-art),
    .remote-room-dialog > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 240px; height: 240px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.44; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-sm); }
    .status-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(236,72,153,0.22); color: #f9a8d4; border: 1px solid rgba(236,72,153,0.45); }
    .mode-pill, .format-pill { font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }

    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245,158,11,0.5); background: rgba(245,158,11,0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16,185,129,0.6); background: rgba(16,185,129,0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255,255,255,0.25); color: #fff; }

    .teams-scoreboard { display: flex; align-items: center; gap: 8px; }
    .team-score-box { flex: 1; padding: 10px 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 2px solid transparent; display: flex; flex-direction: column; align-items: center; text-align: center; }
    .team-score-box.team-a.active { border-color: #ec4899; background: rgba(236,72,153,0.14); }
    .team-score-box.team-b.active { border-color: #06b6d4; background: rgba(6,182,212,0.14); }
    .ts-label { font-size: 10px; font-weight: 900; letter-spacing: 0.8px; color: var(--color-text-secondary); }
    .ts-pts { font-size: 20px; font-weight: 900; }
    .ts-members { font-size: 11px; color: var(--color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .vs-badge { font-size: 11px; font-weight: 900; color: var(--color-text-muted); }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; white-space: nowrap; flex-shrink: 0; }
    .score-chip.is-turn { border-color: #ec4899; background: rgba(236,72,153,0.18); }
    .score-chip.is-leader { border-color: rgba(245,158,11,0.65); }
    .chip-rank { font-weight: 800; color: var(--color-text-muted); }
    .chip-name { font-weight: 700; }
    .chip-pts { font-weight: 800; color: #f472b6; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .hero-emoji { font-size: 54px; }
    .phase-badge { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(139,92,246,0.22); color: #c4b5fd; }
    .phase-title { margin: 0; font-size: 23px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .lifelines-preview { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .ll-badge { padding: 6px 12px; border-radius: var(--radius-full); background: rgba(6,182,212,0.18); border: 1px solid rgba(6,182,212,0.45); color: #67e8f9; font-size: 12px; font-weight: 700; }
    .ll-badge.gold { background: rgba(245,158,11,0.18); border-color: rgba(245,158,11,0.45); color: #fde047; }
    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

    .q-top-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .q-badges { display: flex; gap: 6px; flex-wrap: wrap; }
    .q-mode-chip { font-size: 11px; font-weight: 900; padding: 4px 10px; border-radius: var(--radius-full); color: #fff; background: #8b5cf6; }
    .q-mode-chip.qmode-year { background: linear-gradient(135deg,#ec4899,#8b5cf6); }
    .q-mode-chip.qmode-visual { background: linear-gradient(135deg,#06b6d4,#3b82f6); }
    .q-pack-chip, .q-turn-chip { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }
    .q-turn-chip { color: #f9a8d4; border: 1px solid rgba(236,72,153,0.45); }
    .timer-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 16px; font-weight: 900; }
    .timer-pill.urgent { background: rgba(239,68,68,0.22); border-color: #ef4444; color: #fca5a5; animation: pulse 0.8s infinite; }
    @keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }

    /* Hitster Vinyl Card */
    .hitster-vinyl-banner { display: flex; align-items: center; gap: 16px; padding: 14px; border-radius: var(--radius-xl); background: linear-gradient(135deg, rgba(17,24,39,0.9), rgba(76,29,149,0.75)); border: 1px solid rgba(236,72,153,0.5); }
    .vinyl-disc { width: 78px; height: 78px; border-radius: 50%; background: repeating-radial-gradient(circle, #111827 0 4px, #1f2937 4px 7px); border: 3px solid rgba(236,72,153,0.65); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .vinyl-disc.spinning { animation: spinSlow 6s linear infinite; }
    @keyframes spinSlow { to { transform: rotate(360deg); } }
    .vinyl-center { width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg,#ec4899,#8b5cf6); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 12px; font-weight: 900; }
    .vinyl-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .vinyl-tag { font-size: 10px; font-weight: 800; letter-spacing: 0.8px; color: #f472b6; }
    .vinyl-title { font-size: 18px; font-weight: 900; color: #fff; }
    .vinyl-artist { font-size: 13px; color: #e2e8f0; }

    /* Logo/Foto Visual Card */
    .visual-card-showcase { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px; border-radius: var(--radius-xl); background: var(--color-surface-container-high); border: 1px solid rgba(6,182,212,0.45); }
    .visual-emblem { width: 144px; height: 104px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #fff; box-shadow: 0 10px 24px rgba(0,0,0,0.35); border: 2px solid rgba(255,255,255,0.2); }
    .visual-emblem.shape-circle { width: 108px; height: 108px; border-radius: 50%; }
    .visual-emblem.shape-rounded { border-radius: 22px; }
    .visual-emblem.shape-flag { border-radius: 10px; }
    .visual-emblem.shape-diamond { width: 106px; height: 106px; border-radius: 24px; transform: rotate(3deg); }
    .ve-symbol { font-size: 36px; font-weight: 900; text-shadow: 0 2px 6px rgba(0,0,0,0.35); line-height: 1; text-align: center; }
    .ve-sub { font-size: 9px; font-weight: 900; letter-spacing: 1px; background: rgba(0,0,0,0.45); padding: 2px 7px; border-radius: 99px; }
    .visual-caption { font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #67e8f9; }

    .question-text { margin: 0; font-size: 21px; font-weight: 900; line-height: 1.3; }

    .lifelines-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn-lifeline { flex: 1; min-width: 130px; height: 42px; border-radius: var(--radius-full); border: 1px solid; font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; background: var(--color-surface-container-high); }
    .btn-lifeline.fifty { border-color: rgba(6,182,212,0.6); color: #67e8f9; }
    .btn-lifeline.fifty.active { background: rgba(6,182,212,0.28); }
    .btn-lifeline.double { border-color: rgba(245,158,11,0.6); color: #fde047; }
    .btn-lifeline.double.active { background: rgba(245,158,11,0.32); }
    .btn-lifeline:disabled { opacity: 0.4; cursor: not-allowed; }
    .ll-icon { font-weight: 900; font-size: 15px; }

    .options-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
    .option-btn { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 2px solid var(--color-border-default); color: var(--color-text-primary); font-size: 15px; font-weight: 700; text-align: left; cursor: pointer; transition: transform 0.12s, border-color 0.15s; }
    .option-btn:hover:not(:disabled) { border-color: #ec4899; transform: translateY(-1px); }
    .option-btn.eliminated { opacity: 0.25; text-decoration: line-through; cursor: not-allowed; }
    .option-btn.picked { border-color: #8b5cf6; background: rgba(139,92,246,0.25); }
    .option-btn.reveal-correct { border-color: #10b981; background: rgba(16,185,129,0.24); }
    .option-btn.reveal-wrong { border-color: #ef4444; background: rgba(239,68,68,0.22); }
    .opt-letter { width: 30px; height: 30px; border-radius: 10px; background: var(--color-surface-container); display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 13px; flex-shrink: 0; }
    .opt-text { flex: 1; }
    .opt-check { font-size: 18px; font-weight: 900; color: #34d399; }
    .opt-check.err { color: #f87171; }

    .remote-answer-status { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .ras-label { font-size: 13px; }
    .ras-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .ras-chip { padding: 4px 10px; border-radius: var(--radius-full); background: var(--color-surface-container); font-size: 12px; }
    .ras-chip.done { background: rgba(16,185,129,0.2); color: #34d399; }

    .reveal-box { display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid rgba(139,92,246,0.45); }
    .reveal-explanation { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .local-delta-banner { padding: 10px; border-radius: var(--radius-md); background: rgba(239,68,68,0.2); color: #fca5a5; font-size: 16px; font-weight: 900; text-align: center; }
    .local-delta-banner.correct { background: rgba(16,185,129,0.22); color: #34d399; }
    .remote-round-summary { display: flex; flex-wrap: wrap; gap: 6px; }
    .rrs-chip { display: inline-flex; gap: 6px; padding: 5px 10px; border-radius: var(--radius-full); background: var(--color-surface-container); font-size: 12px; }
    .rrs-chip.ok { background: rgba(16,185,129,0.2); color: #34d399; }

    .btn-primary-hero { min-height: 50px; padding: 0 22px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#ec4899,#8b5cf6); color: #fff; font-size: 15px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
    .btn-secondary-outline { min-height: 44px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-decoration: none; }

    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.82); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .remote-room-dialog, .final-results-card { width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .final-results-card { align-items: center; text-align: center; }
    .final-emoji { font-size: 54px; }
    .final-title { margin: 0; font-size: 24px; font-weight: 900; }
    .final-teams-banner { display: flex; flex-direction: column; gap: 2px; padding: 10px 16px; border-radius: var(--radius-lg); background: rgba(236,72,153,0.18); border: 1px solid rgba(236,72,153,0.5); width: 100%; }
    .results-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .result-row { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); }
    .result-row.top { border-color: rgba(245,158,11,0.7); background: rgba(245,158,11,0.14); }
    .res-rank { font-size: 20px; width: 32px; text-align: center; }
    .res-info { flex: 1; display: flex; flex-direction: column; text-align: left; }
    .res-name { font-size: 16px; font-weight: 800; }
    .res-sub { font-size: 12px; color: var(--color-text-secondary); }
    .res-total { font-size: 18px; font-weight: 900; color: #f472b6; }
    .final-btns { display: flex; gap: 10px; width: 100%; }

    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg,#ec4899,#8b5cf6); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .modal-title { margin: 0; font-size: 18px; font-weight: 900; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; font-size: 13px; color: var(--color-text-secondary); line-height: 1.7; }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { display: flex; flex-direction: column; align-items: center; background: var(--color-surface-container-high); padding: 12px; border-radius: var(--radius-lg); }
    .code-label { font-size: 10px; font-weight: 800; letter-spacing: 1px; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; gap: 8px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #f472b6; }
    .btn-copy-code { background: transparent; border: none; color: var(--color-text-primary); cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 170px; height: 170px; border-radius: 14px; background: #fff; padding: 8px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; height: 38px; padding: 0 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 12px; }
    .btn-copy-link { padding: 0 14px; border-radius: var(--radius-md); border: none; background: #ec4899; color: #fff; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #ec4899; border-color: #ec4899; color: #fff; }
    .room-players-list { display: flex; flex-direction: column; gap: 6px; }
    .room-player-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 13px; }
    .rp-name { font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
    .mini-team-tag { font-size: 10px; padding: 1px 6px; border-radius: 6px; background: rgba(139,92,246,0.28); color: #c4b5fd; }
    .rp-status { font-size: 12px; color: var(--color-text-secondary); }
    .rp-status.ok { color: #34d399; font-weight: 700; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245,158,11,0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class QuickTriviaScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<TriviaConfig, TriviaRoundInput>>();

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('quick-trivia')?.metadata.theme);
  readonly config = computed<TriviaConfig>(() => ({
    mode: (this.match().config?.mode || 'mix') as TriviaConfigMode,
    pack: (this.match().config?.pack || 'all') as TriviaPack,
    playFormat: (this.match().config?.playFormat || 'duel') as TriviaPlayFormat,
    totalQuestions: Number(this.match().config?.totalQuestions ?? 10),
    timerSeconds: Number(this.match().config?.timerSeconds ?? 20),
    lifelinesPerSide: Number(this.match().config?.lifelinesPerSide ?? 1),
  }));

  readonly modeMeta = computed(() => TRIVIA_MODE_META[this.config().mode] || TRIVIA_MODE_META.mix);
  readonly packMeta = computed(() => TRIVIA_PACK_META[this.config().pack] || TRIVIA_PACK_META.all);

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);
  readonly showFinalModal = signal(false);

  // Estado local Pass & Play
  readonly localPhase = signal<LocalPhase>('ready');
  readonly localQuestion = signal<TriviaQuestion | null>(null);
  readonly localUsedIds = signal<string[]>([]);
  readonly localPickedIndex = signal<number | null>(null);
  readonly localEliminated = signal<number[]>([]);
  readonly localDoubled = signal(false);
  readonly localLifelinesBySide = signal<Record<string, TriviaLifelinesUsage>>({});
  readonly lastLocalPoints = signal(0);
  readonly remainingSeconds = signal(0);

  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private autoCreateTriggered = false;
  private autoRevealDoneForQ = -1;

  readonly isRemoteActive = computed(() => !!this.remoteRoomId());
  readonly remoteState = computed<RemoteQuickTriviaState | null>(
    () => this.remoteRoomDoc()?.quickTriviaState || null
  );
  readonly remotePhase = computed(() => this.remoteState()?.phase || 'lobby');

  readonly questionPool = computed(() =>
    buildTriviaQuestionPool(this.config().mode, this.config().pack)
  );

  readonly teamAssignments = computed<Record<string, TriviaTeamId>>(() => {
    const rAssign = this.remoteState()?.teamAssignments;
    if (rAssign && Object.keys(rAssign).length > 0) return rAssign;
    return buildTeamAssignments(this.match().players.map((p) => p.id));
  });

  readonly activeTurnIndex = computed(() => {
    const roundsCount = this.match().rounds?.length || 0;
    const len = this.match().players.length || 1;
    return roundsCount % len;
  });

  readonly activeLocalPlayer = computed(() => this.match().players[this.activeTurnIndex()] || null);
  readonly activeLocalPlayerId = computed(() => this.activeLocalPlayer()?.id || '');
  readonly activeTeamId = computed<TriviaTeamId>(() => {
    const roundsCount = this.match().rounds?.length || 0;
    return roundsCount % 2 === 0 ? 'A' : 'B';
  });

  readonly currentSideKey = computed(() => {
    if (this.isRemoteActive()) {
      const mId = this.masterPlayerId() || this.match().players[0]?.id || '';
      return this.config().playFormat === 'teams'
        ? this.teamAssignments()[mId] || 'A'
        : mId;
    }
    return this.config().playFormat === 'teams'
      ? this.activeTeamId()
      : this.activeLocalPlayerId();
  });

  readonly currentQuestion = computed<TriviaQuestion | null>(() =>
    this.isRemoteActive() ? this.remoteState()?.currentQuestion || null : this.localQuestion()
  );

  readonly isQuestionActive = computed(() =>
    this.isRemoteActive() ? this.remotePhase() === 'question' : this.localPhase() === 'question'
  );

  readonly isRevealPhase = computed(() =>
    this.isRemoteActive() ? this.remotePhase() === 'reveal' : this.localPhase() === 'reveal'
  );

  readonly questionNumberDisplay = computed(() => {
    if (this.isRemoteActive() && this.remoteState()?.questionNumber) {
      return this.remoteState()!.questionNumber;
    }
    return Math.min(
      this.config().totalQuestions > 0 ? this.config().totalQuestions : 999,
      (this.match().rounds?.length || 0) + (this.localPhase() === 'reveal' ? 0 : 1)
    );
  });

  readonly rankings = computed(() =>
    rankTriviaPlayers(
      this.match().players.map((p) => p.id),
      (this.match().rounds || []).map((r) => r.data || {})
    )
  );

  readonly teamScores = computed(() => {
    const assign = this.teamAssignments();
    const totals = this.match().cumulativeScores || {};
    let A = 0;
    let B = 0;
    for (const p of this.match().players) {
      if ((assign[p.id] || 'A') === 'A') A += totals[p.id] || 0;
      else B += totals[p.id] || 0;
    }
    return { A, B };
  });

  readonly connectedCount = computed(() => {
    const mId = this.masterPlayerId();
    return this.match().players.filter(
      (p) => p.id === mId || !!this.getRemotePlayerInfo(p.id)?.claimedByUid
    ).length;
  });

  readonly currentSideLifelines = computed<TriviaLifelinesUsage>(() => {
    const side = this.currentSideKey();
    const def = this.config().lifelinesPerSide;
    if (this.isRemoteActive()) {
      return (
        this.remoteState()?.lifelinesBySide?.[side] || {
          fiftyFiftyLeft: def,
          doubleLeft: def,
        }
      );
    }
    return (
      this.localLifelinesBySide()[side] || {
        fiftyFiftyLeft: def,
        doubleLeft: def,
      }
    );
  });

  readonly myActiveFiftyFifty = computed<number[]>(() => {
    if (!this.isRemoteActive()) return this.localEliminated();
    const mId = this.masterPlayerId() || '';
    return this.remoteState()?.activeFiftyFiftyByPlayer?.[mId] || [];
  });

  readonly myActiveDouble = computed<boolean>(() => {
    if (!this.isRemoteActive()) return this.localDoubled();
    const mId = this.masterPlayerId() || '';
    return !!this.remoteState()?.activeDoubleByPlayer?.[mId];
  });

  readonly myPickedOptionIndex = computed<number | null>(() => {
    if (!this.isRemoteActive()) return this.localPickedIndex();
    const mId = this.masterPlayerId() || '';
    const ans = this.remoteState()?.answersByPlayer?.[mId];
    return ans ? ans.optionIndex : null;
  });

  readonly hasMyAnswer = computed(() => this.myPickedOptionIndex() !== null);

  readonly remoteAnsweredCount = computed(
    () => Object.keys(this.remoteState()?.answersByPlayer || {}).length
  );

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
      const st = this.remoteState();
      if (!st || !this.isRemoteActive()) return;
      if (st.phase === 'question' && st.timerEndsAt) {
        this.setupCountdown(st.timerEndsAt, () => {
          if (this.autoRevealDoneForQ !== st.questionNumber) {
            this.autoRevealDoneForQ = st.questionNumber;
            this.revealRemoteQuestion();
          }
        });
      } else if (st.phase !== 'question') {
        this.clearCountdown();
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

  teamMemberNames(team: TriviaTeamId): string {
    const assign = this.teamAssignments();
    return this.match()
      .players.filter((p) => (assign[p.id] || 'A') === team)
      .map((p) => p.name)
      .join(', ');
  }

  getPackLabel(pack: string): string {
    return TRIVIA_PACK_META[pack as TriviaPack]?.label || pack;
  }

  getPackEmoji(pack: string): string {
    return TRIVIA_PACK_META[pack as TriviaPack]?.emoji || '🎲';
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

  private initLifelinesMap(): Record<string, TriviaLifelinesUsage> {
    const count = this.config().lifelinesPerSide;
    const map: Record<string, TriviaLifelinesUsage> = {};
    if (this.config().playFormat === 'teams') {
      map['A'] = { fiftyFiftyLeft: count, doubleLeft: count };
      map['B'] = { fiftyFiftyLeft: count, doubleLeft: count };
    } else {
      for (const p of this.match().players) {
        map[p.id] = { fiftyFiftyLeft: count, doubleLeft: count };
      }
    }
    return map;
  }

  private buildRemotePlayers(matchOverride?: MatchRecord<TriviaConfig, TriviaRoundInput>): RemotePlayerInfo[] {
    const m = matchOverride || this.match();
    const mId = this.masterPlayerId() || m.players[0]?.id;
    const totals = m.cumulativeScores || {};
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
        score: totals[p.id] || 0,
        isMaster,
        isLocalOnly: false,
      };
    });
  }

  async openRemoteRoomModal(autoCreate = false): Promise<void> {
    this.showRemoteModal.set(true);
    if (autoCreate && !this.remoteRoomId() && this.isFirebaseConfigured()) {
      await this.createRemoteRoom();
    }
  }

  async createRemoteRoom(): Promise<void> {
    if (this.isCreatingRoom()) return;
    this.isCreatingRoom.set(true);
    try {
      const code = this.remoteRoom.generateRoomCode();
      const user = await this.remoteRoom.ensureAuth();
      if (!this.masterPlayerId() && this.match().players.length > 0) {
        this.masterPlayerId.set(this.match().players[0].id);
      }

      const initialState: RemoteQuickTriviaState = {
        questionNumber: 0,
        totalQuestions: this.config().totalQuestions,
        phase: 'lobby',
        playFormat: this.config().playFormat,
        teamAssignments: buildTeamAssignments(this.match().players.map((p) => p.id)),
        teamScores: this.teamScores(),
        currentQuestion: null,
        usedQuestionIds: [],
        timerEndsAt: null,
        timerSeconds: this.config().timerSeconds,
        answersByPlayer: {},
        lifelinesBySide: this.initLifelinesMap(),
        activeFiftyFiftyByPlayer: {},
        activeDoubleByPlayer: {},
        lastPointsByPlayer: null,
      };

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateQuickTriviaRoom(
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
      this.qrCodeDataUrl.set(await generateQrDataUrl(this.getJoinRoomUrl(), { width: 220 }));

      if (this.roomUnsub) this.roomUnsub();
      this.roomUnsub = this.remoteRoom.listenToRoom(code, (doc) => {
        this.remoteRoomDoc.set(doc);
      });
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
    if (this.remotePhase() === 'lobby') {
      this.startNextQuestion();
    }
  }

  async startNextQuestion(): Promise<void> {
    const pool = this.questionPool();
    const timerSec = this.config().timerSeconds;

    if (this.isRemoteActive()) {
      const rId = this.remoteRoomId()!;
      const prev = this.remoteState();
      const used = prev?.usedQuestionIds || [];
      const nextQ = pickNextTriviaQuestion(pool, used);
      const nextNum = (prev?.questionNumber || 0) + 1;
      const timerEndsAt = timerSec > 0 ? Date.now() + timerSec * 1000 : null;
      this.autoRevealDoneForQ = -1;

      const nextState: RemoteQuickTriviaState = {
        questionNumber: nextNum,
        totalQuestions: this.config().totalQuestions,
        phase: 'question',
        playFormat: this.config().playFormat,
        teamAssignments: this.teamAssignments(),
        teamScores: this.teamScores(),
        currentQuestion: nextQ,
        usedQuestionIds: [...used, nextQ.id],
        timerEndsAt,
        timerSeconds: timerSec,
        answersByPlayer: {},
        lifelinesBySide: prev?.lifelinesBySide || this.initLifelinesMap(),
        activeFiftyFiftyByPlayer: {},
        activeDoubleByPlayer: {},
        lastPointsByPlayer: null,
      };
      await this.remoteRoom.updateQuickTriviaState(
        rId,
        nextState,
        this.buildRemotePlayers(),
        'playing'
      );
      return;
    }

    // Modo Pass & Play local
    const nextQ = pickNextTriviaQuestion(pool, this.localUsedIds());
    this.localQuestion.set(nextQ);
    this.localUsedIds.update((u) => [...u, nextQ.id]);
    this.localPickedIndex.set(null);
    this.localEliminated.set([]);
    this.localDoubled.set(false);
    this.lastLocalPoints.set(0);
    this.localPhase.set('question');

    if (timerSec > 0) {
      this.setupCountdown(Date.now() + timerSec * 1000, () => {
        if (this.localPhase() === 'question') {
          this.resolveLocalAnswer(-1);
        }
      });
    } else {
      this.clearCountdown();
    }
  }

  async activateFiftyFifty(): Promise<void> {
    const q = this.currentQuestion();
    if (!q || this.myActiveFiftyFifty().length > 0 || this.currentSideLifelines().fiftyFiftyLeft <= 0) {
      return;
    }
    const eliminated = getEliminatedIndicesForFiftyFifty(q);

    if (this.isRemoteActive()) {
      const mId = this.masterPlayerId();
      if (!mId) return;
      await this.remoteRoom.useQuickTriviaLifeline(
        this.remoteRoomId()!,
        mId,
        this.currentSideKey(),
        'fiftyFifty',
        eliminated
      );
      return;
    }

    const side = this.currentSideKey();
    const cur = this.currentSideLifelines();
    this.localLifelinesBySide.update((m) => ({
      ...m,
      [side]: { ...cur, fiftyFiftyLeft: Math.max(0, cur.fiftyFiftyLeft - 1) },
    }));
    this.localEliminated.set(eliminated);
  }

  async activateDoublePoints(): Promise<void> {
    if (this.myActiveDouble() || this.currentSideLifelines().doubleLeft <= 0) return;

    if (this.isRemoteActive()) {
      const mId = this.masterPlayerId();
      if (!mId) return;
      await this.remoteRoom.useQuickTriviaLifeline(
        this.remoteRoomId()!,
        mId,
        this.currentSideKey(),
        'doublePoints'
      );
      return;
    }

    const side = this.currentSideKey();
    const cur = this.currentSideLifelines();
    this.localLifelinesBySide.update((m) => ({
      ...m,
      [side]: { ...cur, doubleLeft: Math.max(0, cur.doubleLeft - 1) },
    }));
    this.localDoubled.set(true);
  }

  async selectOption(idx: number): Promise<void> {
    if (!this.isQuestionActive() || this.hasMyAnswer()) return;

    if (this.isRemoteActive()) {
      const mId = this.masterPlayerId();
      if (!mId) return;
      await this.remoteRoom.submitQuickTriviaAnswer(
        this.remoteRoomId()!,
        mId,
        idx,
        this.remainingSeconds()
      );
      return;
    }

    await this.resolveLocalAnswer(idx);
  }

  private async resolveLocalAnswer(selectedIdx: number): Promise<void> {
    const q = this.localQuestion();
    if (!q) return;
    this.clearCountdown();
    this.localPickedIndex.set(selectedIdx);
    const isCorrect = selectedIdx === q.correctIndex;
    const pts = calculateTriviaPoints({
      isCorrect,
      doubled: this.localDoubled(),
      remainingSeconds: this.remainingSeconds(),
      totalTimerSeconds: this.config().timerSeconds,
    });
    this.lastLocalPoints.set(pts);

    const roundInputs: Record<string, TriviaRoundInput> = {};
    const activeId = this.activeLocalPlayerId();
    for (const p of this.match().players) {
      if (p.id === activeId) {
        roundInputs[p.id] = {
          pointsEarned: pts,
          correct: isCorrect,
          doubled: this.localDoubled(),
          usedFiftyFifty: this.localEliminated().length > 0,
          questionId: q.id,
        };
      } else {
        roundInputs[p.id] = { pointsEarned: 0, correct: false, questionId: q.id };
      }
    }

    await this.matchManager.commitRound(roundInputs);
    this.localPhase.set('reveal');
  }

  async revealRemoteQuestion(): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.remoteState();
    const q = st?.currentQuestion;
    if (!rId || !st || !q || st.phase !== 'question') return;

    this.clearCountdown();
    const roundInputs: Record<string, TriviaRoundInput> = {};
    const lastPointsByPlayer: Record<string, number> = {};

    for (const p of this.match().players) {
      const ans: RemoteQuickTriviaAnswer | undefined = st.answersByPlayer?.[p.id];
      const isCorrect = !!ans && ans.optionIndex === q.correctIndex;
      const pts = calculateTriviaPoints({
        isCorrect,
        doubled: !!ans?.doubled,
        remainingSeconds: ans?.remainingSeconds || 0,
        totalTimerSeconds: st.timerSeconds,
      });
      roundInputs[p.id] = {
        pointsEarned: pts,
        correct: isCorrect,
        doubled: !!ans?.doubled,
        usedFiftyFifty: !!ans?.usedFiftyFifty,
        questionId: q.id,
      };
      lastPointsByPlayer[p.id] = pts;
    }

    await this.matchManager.commitRound(roundInputs);
    const updatedMatch =
      (this.matchManager.currentMatch() as MatchRecord<TriviaConfig, TriviaRoundInput>) ||
      this.match();
    const isGameOver = updatedMatch.status === 'completed';

    const nextState: RemoteQuickTriviaState = {
      ...st,
      phase: 'reveal',
      timerEndsAt: null,
      teamScores: this.computeTeamScoresFromMatch(updatedMatch),
      lastPointsByPlayer,
    };

    await this.remoteRoom.updateQuickTriviaState(
      rId,
      nextState,
      this.buildRemotePlayers(updatedMatch),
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
  }

  private computeTeamScoresFromMatch(m: MatchRecord<TriviaConfig, TriviaRoundInput>) {
    const assign = this.teamAssignments();
    const totals = m.cumulativeScores || {};
    let A = 0;
    let B = 0;
    for (const p of m.players) {
      if ((assign[p.id] || 'A') === 'A') A += totals[p.id] || 0;
      else B += totals[p.id] || 0;
    }
    return { A, B };
  }

  continueAfterReveal(): void {
    if (this.match().status === 'completed') {
      this.showFinalModal.set(true);
      return;
    }
    if (this.isRemoteActive()) {
      this.startNextQuestion();
    } else {
      this.localPhase.set('ready');
    }
  }

  private setupCountdown(timerEndsAt: number, onExpire: () => void): void {
    this.clearCountdown();
    const tick = () => {
      const secs = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      this.remainingSeconds.set(secs);
      if (secs === 0) {
        this.clearCountdown();
        onExpire();
      }
    };
    tick();
    this.timerInterval = setInterval(tick, 300);
  }

  private clearCountdown(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  getJoinRoomUrl(): string {
    const code = this.remoteRoomId() || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/match/join?room=${code}&game=quick-trivia`;
  }

  copyRoomCode(): void {
    const code = this.remoteRoomId();
    if (code && navigator?.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  }

  copyJoinLink(): void {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(this.getJoinRoomUrl()).catch(() => {});
      this.copiedLinkNotice.set(true);
      setTimeout(() => this.copiedLinkNotice.set(false), 2000);
    }
  }

  playAgain(): void {
    this.router.navigate(['/match/new/quick-trivia']);
  }
}
