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
  RemoteTwentyQSecret,
  RemoteTwentyQState,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  TWENTY_Q_CATEGORY_META,
  TwentyQCategory,
} from '../twenty-questions.words';
import {
  TwentyQAnswerType,
  TwentyQConfig,
  TwentyQLogEntry,
  TwentyQRoundInput,
  calculateTwentyQPoints,
  computeRemainingQuestions,
  getTwentyQAnswerMeta,
  getTwentyQCategoryMeta,
  pickRandomTwentyQWord,
  rankTwentyQPlayers,
} from '../twenty-questions.engine';

type LocalPhase = 'setup_round' | 'guardian_peek' | 'playing' | 'pick_guesser' | 'round_result';

@Component({
  selector: 'app-twenty-questions-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="twenty-q-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Ronda {{ currentRoundDisplay() }}</span>
            <span class="guardian-pill">🛡️ Guardián: <strong>{{ guardianPlayer()?.name }}</strong></span>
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

        <div class="mini-scoreboard">
          @for (item of rankings(); track item.playerId; let i = $index) {
            @let p = getPlayerById(item.playerId);
            <div
              class="score-chip"
              [class.is-guardian]="item.playerId === guardianId()"
              [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
            >
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
            </div>
          }
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARAR RONDA (GUARDIÁN + PALABRA SECRETA)          -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_round') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Preparación • Ronda {{ currentRoundDisplay() }}</span>
            <h2 class="phase-title">Elige Guardián y secreto</h2>
            <p class="phase-subtitle">
              El Guardián puede recibir una palabra aleatoria o escribir una propia.
            </p>
          </div>

          <div class="setup-field">
            <span class="section-label">🛡️ Guardián de esta ronda</span>
            <div class="chips-row">
              @for (p of match().players; track p.id) {
                <button
                  type="button"
                  class="choice-chip"
                  [class.active]="guardianId() === p.id"
                  (click)="selectedGuardianOverride.set(p.id)"
                >
                  {{ p.name }}
                </button>
              }
            </div>
          </div>

          <div class="setup-field">
            <span class="section-label">Origen de la palabra secreta</span>
            <div class="source-toggle">
              <button
                type="button"
                class="toggle-tab"
                [class.active]="wordSource() === 'random'"
                (click)="wordSource.set('random')"
              >
                🎲 Palabra aleatoria
              </button>
              <button
                type="button"
                class="toggle-tab"
                [class.active]="wordSource() === 'custom'"
                (click)="wordSource.set('custom')"
              >
                ✍️ Escribir propia
              </button>
            </div>
          </div>

          @if (wordSource() === 'random') {
            <div class="setup-field">
              <span class="section-label">Categoría</span>
              <div class="chips-row">
                @for (cat of categoryList; track cat.key) {
                  <button
                    type="button"
                    class="choice-chip"
                    [class.active]="selectedCategory() === cat.key"
                    (click)="selectedCategory.set(cat.key)"
                  >
                    <span>{{ cat.emoji }}</span>
                    <span>{{ cat.label }}</span>
                  </button>
                }
              </div>
            </div>
          } @else {
            <div class="setup-field">
              <span class="section-label">Palabra secreta personalizada (oculta)</span>
              <input
                type="password"
                class="custom-word-input"
                [(ngModel)]="customWordDraft"
                placeholder="Escribe la palabra secreta..."
                maxlength="40"
              />
              <small class="input-hint">Se oculta mientras la escribes para evitar spoilers.</small>
            </div>
          }

          <button
            type="button"
            class="btn-primary-hero"
            [disabled]="wordSource() === 'custom' && !customWordDraft.trim()"
            (click)="startRound()"
          >
            <span class="material-symbols-outlined">shield</span>
            <span>Comenzar 20 Preguntas</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: PEEK PRIVADO DEL GUARDIÁN (PASS & PLAY LOCAL)        -->
      <!-- ============================================================ -->
      @if (phase() === 'guardian_peek') {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge">Turno secreto del Guardián</span>
          <h2 class="phase-title">Pasa el móvil a</h2>
          <div class="guardian-spotlight">🛡️ {{ guardianPlayer()?.name }}</div>

          @if (!isGuardianWordVisible()) {
            <button type="button" class="secret-cover-card" (click)="isGuardianWordVisible.set(true)">
              <span class="cover-icon">🤫</span>
              <strong>Toca para ver tu palabra secreta</strong>
              <small>Asegúrate de que nadie más esté mirando</small>
            </button>
          } @else {
            <div class="secret-word-box">
              <span class="sw-cat">{{ currentCategoryMeta().emoji }} {{ currentCategoryMeta().label }}</span>
              <div class="sw-word">{{ secretWord() }}</div>
            </div>
            <div class="peek-actions">
              @if (wordSource() === 'random') {
                <button type="button" class="btn-secondary-pill" (click)="redrawRandomWord()">
                  🎲 Otra palabra
                </button>
              }
              <button type="button" class="btn-primary-hero" (click)="enterPlayingPhase()">
                <span class="material-symbols-outlined">visibility_off</span>
                <span>Ocultar y Empezar</span>
              </button>
            </div>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: CONTADOR 20 -> 0, RESPUESTAS RÁPIDAS E HISTORIAL     -->
      <!-- ============================================================ -->
      @if (phase() === 'playing') {
        <!-- Peek plegable para el Guardián -->
        @if (!isGuardianOnRemote()) {
          <button
            type="button"
            class="btn-peek-toggle"
            (click)="showWordDuringPlay.update((v) => !v)"
          >
            <span class="material-symbols-outlined">{{ showWordDuringPlay() ? 'visibility_off' : 'visibility' }}</span>
            <span>{{ showWordDuringPlay() ? 'Ocultar palabra secreta' : 'Recordar palabra secreta (' + guardianPlayer()?.name + ')' }}</span>
          </button>
          @if (showWordDuringPlay()) {
            <div class="peek-inline-word">
              <span>{{ currentCategoryMeta().emoji }}</span>
              <strong>{{ secretWord() }}</strong>
            </div>
          }
        }

        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <!-- CONTADOR INTERACTIVO DE PREGUNTAS RESTANTES (20 -> 0) -->
          <div class="counter-hero" [class.warning]="remainingQuestions() <= 5" [class.zero]="remainingQuestions() === 0">
            <div class="counter-ring">
              <span class="counter-number tabular-nums">{{ remainingQuestions() }}</span>
              <span class="counter-label">de {{ maxQuestions() }} restantes</span>
            </div>
            <div class="counter-bar-track">
              <div
                class="counter-bar-fill"
                [style.width.%]="(remainingQuestions() / maxQuestions()) * 100"
              ></div>
            </div>
            <span class="counter-cat-pill">
              {{ currentCategoryMeta().emoji }} {{ currentCategoryMeta().label }}
            </span>
          </div>

          <!-- Pregunta pendiente (si la enviaron desde sala remota) -->
          @if (pendingQuestionText()) {
            <div class="pending-question-banner">
              <small>Pregunta de <strong>{{ pendingQuestionBy() || 'el grupo' }}</strong>:</small>
              <strong>"{{ pendingQuestionText() }}"</strong>
            </div>
          }

          <!-- Input opcional para anotar la pregunta en el historial -->
          <div class="optional-q-row">
            <input
              type="text"
              class="q-text-input"
              [(ngModel)]="questionDraft"
              placeholder="Anotar pregunta (opcional)..."
              maxlength="70"
            />
          </div>

          <!-- BOTONES RÁPIDOS DE RESPUESTA -->
          <div class="answer-buttons-grid">
            <button
              type="button"
              class="btn-ans yes"
              [disabled]="remainingQuestions() === 0"
              (click)="recordAnswer('yes')"
            >
              <span class="ans-emoji">✅</span>
              <strong>Sí</strong>
            </button>
            <button
              type="button"
              class="btn-ans no"
              [disabled]="remainingQuestions() === 0"
              (click)="recordAnswer('no')"
            >
              <span class="ans-emoji">❌</span>
              <strong>No</strong>
            </button>
            <button
              type="button"
              class="btn-ans maybe"
              [disabled]="remainingQuestions() === 0"
              (click)="recordAnswer('maybe')"
            >
              <span class="ans-emoji">🟡</span>
              <strong>A veces / Depende</strong>
            </button>
            <button
              type="button"
              class="btn-ans guessed"
              (click)="openPickGuesser()"
            >
              <span class="ans-emoji">🎉</span>
              <strong>¡Adivinó!</strong>
            </button>
          </div>

          <div class="secondary-controls-row">
            <button
              type="button"
              class="btn-mini-ctrl"
              [disabled]="history().length === 0"
              (click)="undoLastEntry()"
            >
              <span class="material-symbols-outlined">undo</span>
              <span>Deshacer última</span>
            </button>
            <button
              type="button"
              class="btn-mini-ctrl danger"
              (click)="finishGuardianWin()"
            >
              <span class="material-symbols-outlined">flag</span>
              <span>Se rindieron</span>
            </button>
          </div>

          <!-- HISTORIAL VISIBLE DE PISTAS REVELADAS -->
          <div class="history-section">
            <div class="history-head">
              <h4>📜 Historial de Pistas ({{ history().length }})</h4>
              <div class="history-stats">
                <span class="hs yes">Sí: {{ countByAnswer('yes') }}</span>
                <span class="hs no">No: {{ countByAnswer('no') }}</span>
                <span class="hs maybe">A veces: {{ countByAnswer('maybe') }}</span>
              </div>
            </div>

            @if (history().length === 0) {
              <p class="empty-history">Aún no se han hecho preguntas. ¡Hagan la primera de Sí o No!</p>
            } @else {
              <div class="history-list">
                @for (entry of reversedHistory(); track entry.id) {
                  @let meta = getAnswerMeta(entry.answer);
                  <div class="history-item" [class]="entry.answer">
                    <span class="h-num tabular-nums">#{{ entry.number }}</span>
                    <span class="h-q">
                      {{ entry.question }}
                      @if (entry.askedByName) {
                        <small>— {{ entry.askedByName }}</small>
                      }
                    </span>
                    <span class="h-badge" [class]="entry.answer">
                      {{ meta.emoji }} {{ meta.label }}
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: ¿QUIÉN DIO LA RESPUESTA EXACTA?                      -->
      <!-- ============================================================ -->
      @if (phase() === 'pick_guesser') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          <div class="phase-header">
            <span class="phase-badge gold">🎉 ¡Palabra Adivinada!</span>
            <h2 class="phase-title">¿Quién acertó "{{ secretWord() }}"?</h2>
            <p class="phase-subtitle">
              Quien la adivinó recibe <strong>+3 pts</strong> (+1 del grupo +2 bonus) y los demás investigadores <strong>+1 pt</strong>.
            </p>
          </div>

          <div class="guesser-grid">
            @for (p of nonGuardianPlayers(); track p.id) {
              <button type="button" class="btn-guesser" (click)="finalizeRound(true, p.id)">
                <span>🎯 {{ p.name }}</span>
              </button>
            }
            <button type="button" class="btn-guesser team" (click)="finalizeRound(true, null)">
              <span>🤝 Todo el grupo (+1 c/u)</span>
            </button>
          </div>

          <button type="button" class="btn-secondary-pill" (click)="phase.set('playing')">
            Cancelar
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 5: RESULTADO DE LA RONDA                                -->
      <!-- ============================================================ -->
      @if (phase() === 'round_result') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="result-banner" [class.guessed]="roundGuessed()">
            <span class="res-emoji">{{ roundGuessed() ? '🎉' : '🛡️' }}</span>
            <h2>{{ roundGuessed() ? '¡Descubrieron el Secreto!' : '¡Gana el Guardián!' }}</h2>
            <p>
              La palabra secreta era: <strong class="revealed-word">{{ secretWord() }}</strong>
            </p>
            <small>
              Preguntas utilizadas: {{ maxQuestions() - remainingQuestions() }} / {{ maxQuestions() }}
            </small>
          </div>

          <div class="points-list">
            @for (p of match().players; track p.id) {
              @let pts = roundPoints()[p.id] ?? 0;
              <div class="pt-row" [class.gain]="pts > 0">
                <span>
                  {{ p.id === guardianId() ? '🛡️' : '🔍' }} {{ p.name }}
                  @if (p.id === winnerGuesserId()) {
                    <small class="bonus-tag">¡Acertó!</small>
                  }
                </span>
                <strong class="pt-val tabular-nums">+{{ pts }} pts</strong>
              </div>
            }
          </div>

          <button type="button" class="btn-primary-hero" (click)="nextRoundOrFinish()">
            <span class="material-symbols-outlined">
              {{ isMatchComplete() ? 'emoji_events' : 'arrow_forward' }}
            </span>
            <span>{{ isMatchComplete() ? 'Ver Podio Final' : 'Siguiente Ronda' }}</span>
          </button>
        </div>
      }

      <div class="secondary-footer">
        <button type="button" class="btn-abandon" (click)="askToAbandonMatch()">
          <span class="material-symbols-outlined">exit_to_app</span>
          <span>Finalizar Partida</span>
        </button>
      </div>

      <!-- MODAL PODIO FINAL -->
      @if (showFinalResultsModal() || match().status === 'completed') {
        <div class="final-results-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="results-header">
              <span class="trophy-badge">🏆</span>
              <h2>¡Partida Finalizada!</h2>
              <span>Ranking de 20 Preguntas</span>
            </div>
            <div class="points-list">
              @for (item of rankings(); track item.playerId) {
                <div class="pt-row" [class.top]="item.rank === 1">
                  <span>
                    {{ item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : item.rank + 'º' }}
                    {{ getPlayerById(item.playerId)?.name }}
                  </span>
                  <strong class="pt-val tabular-nums">{{ item.totalPoints }} pts</strong>
                </div>
              }
            </div>
            <button type="button" class="btn-primary-hero" (click)="returnToCatalog()">Volver al Catálogo</button>
            <button type="button" class="btn-secondary-pill" (click)="viewMatchHistory()">Ver Historial</button>
          </div>
        </div>
      }

      <!-- MODAL SALA REMOTA -->
      @if (showRemoteRoomModal()) {
        <div class="modal-overlay" (click)="closeRemoteRoomModal()">
          <div
            class="remote-room-dialog"
            [style.background-image]="gameTheme()?.gradient"
            (click)="$event.stopPropagation()"
          >
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <button type="button" class="remote-room-close-btn" (click)="closeRemoteRoomModal()">
              <span class="material-symbols-outlined">close</span>
            </button>
            <div class="remote-modal-header">
              <div class="modal-icon-badge">
                <span class="material-symbols-outlined">cell_tower</span>
              </div>
              <div>
                <h3 class="modal-title">Sala Multijugador Remota</h3>
                <span class="modal-subtitle">Contador e historial de pistas en vivo</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🛡️ Secreto privado:</strong> solo el Guardián recibe la palabra en su móvil.</li>
                <li><strong>🔢 Contador en tiempo real:</strong> todos ven cuántas preguntas quedan.</li>
                <li><strong>📜 Historial compartido:</strong> todas las pistas Sí/No/A veces visibles al instante.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala 20 Preguntas" class="room-qr-img" />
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
                      <div class="rp-info">
                        <span class="rp-name">{{ p.name }}</span>
                        <span class="rp-status" [class.ok]="isMaster || !!rInfo?.claimedByUid || rInfo?.isLocalOnly">
                          {{
                            isMaster
                              ? '👑 Anfitrión'
                              : rInfo?.isLocalOnly
                                ? '💻 En Mesa'
                                : rInfo?.claimedByUid
                                  ? '🟢 Conectado'
                                  : '⏳ Esperando...'
                          }}
                        </span>
                      </div>
                      @if (!isMaster) {
                        <button
                          type="button"
                          class="btn-toggle-local"
                          (click)="togglePlayerLocal(p.id, !rInfo?.isLocalOnly)"
                        >
                          {{ rInfo?.isLocalOnly ? 'Usar Móvil' : 'En Mesa' }}
                        </button>
                      }
                    </div>
                  }
                </div>

                <button type="button" class="btn-primary-hero" (click)="startFromRoomModal()">
                  <span class="material-symbols-outlined">play_arrow</span>
                  <span>Comenzar Partida</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .twenty-q-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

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
    .status-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(59, 130, 246, 0.22); color: #93c5fd; border: 1px solid rgba(59, 130, 246, 0.45); }
    .guardian-pill { font-size: 12px; color: var(--color-text-secondary); }

    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245, 158, 11, 0.5); background: rgba(245, 158, 11, 0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16, 185, 129, 0.6); background: rgba(16, 185, 129, 0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255, 255, 255, 0.25); color: #fff; }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; white-space: nowrap; flex-shrink: 0; }
    .score-chip.is-guardian { border-color: rgba(59, 130, 246, 0.6); background: rgba(59, 130, 246, 0.14); }
    .score-chip.is-leader { border-color: rgba(245, 158, 11, 0.6); }
    .chip-rank { font-weight: 800; color: var(--color-text-muted); }
    .chip-name { font-weight: 700; }
    .chip-pts { font-weight: 800; color: #60a5fa; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .phase-header { display: flex; flex-direction: column; gap: 4px; }
    .phase-badge { display: inline-flex; align-self: flex-start; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 3px 10px; border-radius: var(--radius-full); background: rgba(59, 130, 246, 0.22); color: #93c5fd; }
    .phase-badge.gold { background: rgba(245, 158, 11, 0.24); color: #fde047; }
    .phase-title { margin: 2px 0 0; font-size: 24px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 14px; color: var(--color-text-secondary); }

    .setup-field { display: flex; flex-direction: column; gap: 8px; }
    .section-label { font-size: 12px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }
    .chips-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .choice-chip { display: inline-flex; align-items: center; gap: 5px; padding: 7px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 700; cursor: pointer; }
    .choice-chip.active { background: rgba(59, 130, 246, 0.26); border-color: #3b82f6; color: #fff; }

    .source-toggle { display: flex; gap: 6px; padding: 4px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .toggle-tab { flex: 1; padding: 9px; border: none; border-radius: var(--radius-sm); background: transparent; color: var(--color-text-secondary); font-weight: 700; cursor: pointer; }
    .toggle-tab.active { background: rgba(59, 130, 246, 0.3); color: #fff; }

    .custom-word-input { min-height: 48px; padding: 0 14px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 16px; }
    .input-hint { font-size: 11px; color: var(--color-text-secondary); }

    .guardian-spotlight { font-size: 30px; font-weight: 900; color: #60a5fa; }
    .secret-cover-card { width: 100%; min-height: 190px; border-radius: var(--radius-xl); border: 2px dashed rgba(59, 130, 246, 0.6); background: rgba(15, 23, 42, 0.55); color: var(--color-text-primary); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
    .cover-icon { font-size: 46px; }
    .secret-word-box { width: 100%; padding: var(--space-lg); border-radius: var(--radius-xl); background: linear-gradient(135deg, rgba(59, 130, 246, 0.24), rgba(16, 185, 129, 0.18)); border: 2px solid #3b82f6; box-sizing: border-box; }
    .sw-cat { font-size: 13px; font-weight: 700; color: var(--color-text-secondary); }
    .sw-word { font-size: 36px; font-weight: 900; margin-top: 4px; }
    .peek-actions { display: flex; gap: 8px; width: 100%; flex-wrap: wrap; }
    .peek-actions > * { flex: 1; }

    .btn-peek-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 14px; border-radius: var(--radius-lg); border: 1px solid rgba(59, 130, 246, 0.45); background: rgba(59, 130, 246, 0.14); color: var(--color-text-primary); font-size: 13px; font-weight: 800; cursor: pointer; }
    .peek-inline-word { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px; border-radius: var(--radius-md); background: rgba(59, 130, 246, 0.2); font-size: 20px; }

    /* Contador 20 -> 0 */
    .counter-hero { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: var(--space-md); border-radius: var(--radius-xl); background: var(--color-surface-container-high); border: 2px solid rgba(59, 130, 246, 0.45); }
    .counter-hero.warning { border-color: #f59e0b; background: rgba(245, 158, 11, 0.12); }
    .counter-hero.zero { border-color: #ef4444; background: rgba(239, 68, 68, 0.14); }
    .counter-ring { display: flex; align-items: baseline; gap: 8px; }
    .counter-number { font-size: 56px; font-weight: 900; line-height: 1; color: #60a5fa; }
    .counter-hero.warning .counter-number { color: #fbbf24; }
    .counter-hero.zero .counter-number { color: #f87171; }
    .counter-label { font-size: 14px; font-weight: 700; color: var(--color-text-secondary); }
    .counter-bar-track { width: 100%; height: 10px; border-radius: 99px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .counter-bar-fill { height: 100%; background: linear-gradient(90deg, #10b981, #3b82f6); border-radius: 99px; transition: width 0.25s ease; }
    .counter-hero.warning .counter-bar-fill { background: linear-gradient(90deg, #ef4444, #f59e0b); }
    .counter-cat-pill { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }

    .pending-question-banner { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; padding: 10px; border-radius: var(--radius-lg); background: rgba(59, 130, 246, 0.16); border: 1px dashed #3b82f6; }
    .pending-question-banner strong { font-size: 16px; }

    .q-text-input { width: 100%; box-sizing: border-box; min-height: 44px; padding: 0 12px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 14px; }

    .answer-buttons-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .btn-ans { min-height: 68px; border-radius: var(--radius-lg); border: 2px solid transparent; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 15px; font-weight: 900; cursor: pointer; transition: transform 0.1s; }
    .btn-ans:active:not(:disabled) { transform: scale(0.96); }
    .btn-ans:disabled { opacity: 0.42; cursor: not-allowed; }
    .ans-emoji { font-size: 22px; }
    .btn-ans.yes { background: rgba(16, 185, 129, 0.22); border-color: #10b981; color: #6ee7b7; }
    .btn-ans.no { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; color: #fca5a5; }
    .btn-ans.maybe { background: rgba(245, 158, 11, 0.22); border-color: #f59e0b; color: #fde047; }
    .btn-ans.guessed { background: linear-gradient(135deg, #facc15, #10b981); color: #052e16; }

    .secondary-controls-row { display: flex; gap: 8px; }
    .btn-mini-ctrl { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 8px 10px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-mini-ctrl:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-mini-ctrl.danger { color: #fca5a5; border-color: rgba(239, 68, 68, 0.4); }

    /* Historial visible */
    .history-section { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--color-border-subtle); padding-top: 12px; }
    .history-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .history-head h4 { margin: 0; font-size: 14px; font-weight: 800; }
    .history-stats { display: flex; gap: 6px; }
    .hs { font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: var(--radius-full); }
    .hs.yes { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .hs.no { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .hs.maybe { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
    .empty-history { margin: 0; font-size: 13px; color: var(--color-text-secondary); text-align: center; padding: 8px; }
    .history-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; }
    .history-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border-left: 4px solid #64748b; }
    .history-item.yes { border-left-color: #10b981; }
    .history-item.no { border-left-color: #ef4444; }
    .history-item.maybe { border-left-color: #f59e0b; }
    .history-item.guessed { border-left-color: #facc15; }
    .h-num { font-size: 11px; font-weight: 900; color: var(--color-text-muted); min-width: 26px; }
    .h-q { flex: 1; font-size: 13px; font-weight: 700; }
    .h-q small { color: var(--color-text-secondary); font-weight: 600; margin-left: 4px; }
    .h-badge { font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: var(--radius-full); white-space: nowrap; }
    .h-badge.yes { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .h-badge.no { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
    .h-badge.maybe { background: rgba(245, 158, 11, 0.2); color: #fde047; }
    .h-badge.guessed { background: #facc15; color: #0f172a; }

    .guesser-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
    .btn-guesser { padding: 14px 10px; border-radius: var(--radius-lg); border: 1px solid rgba(16, 185, 129, 0.5); background: rgba(16, 185, 129, 0.16); color: var(--color-text-primary); font-size: 14px; font-weight: 800; cursor: pointer; }
    .btn-guesser.team { border-color: #3b82f6; background: rgba(59, 130, 246, 0.18); grid-column: 1 / -1; }

    .result-banner { text-align: center; padding: 14px; border-radius: var(--radius-lg); background: rgba(59, 130, 246, 0.18); border: 1px solid rgba(59, 130, 246, 0.45); }
    .result-banner.guessed { background: rgba(16, 185, 129, 0.18); border-color: #10b981; }
    .res-emoji { font-size: 42px; }
    .result-banner h2 { margin: 4px 0; }
    .result-banner p { margin: 0 0 4px; font-size: 15px; }
    .revealed-word { color: #fde047; font-size: 18px; }

    .points-list { display: flex; flex-direction: column; gap: 6px; }
    .pt-row { display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 14px; }
    .pt-row.gain { border: 1px solid rgba(16, 185, 129, 0.45); }
    .pt-row.top { border: 1px solid rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.16); }
    .pt-val { color: #34d399; font-size: 16px; }
    .bonus-tag { margin-left: 6px; font-size: 10px; font-weight: 800; padding: 1px 6px; border-radius: 99px; background: #facc15; color: #0f172a; }

    .btn-primary-hero { width: 100%; min-height: 50px; border: none; border-radius: var(--radius-lg); background: linear-gradient(135deg, #3b82f6, #10b981); color: #ffffff; font-size: 15px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
    .btn-primary-hero:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary-pill { min-height: 46px; padding: 0 14px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-weight: 700; cursor: pointer; }

    .secondary-footer { display: flex; justify-content: center; }
    .btn-abandon { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: var(--radius-md); border: 1px solid rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.1); color: #f87171; font-size: 13px; font-weight: 700; cursor: pointer; }

    .final-results-overlay, .modal-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: var(--space-md); overflow-y: auto; }
    .final-results-card, .remote-room-dialog { width: 100%; max-width: 520px; max-height: 92vh; overflow-y: auto; padding: var(--space-lg); display: flex; flex-direction: column; gap: var(--space-md); }
    .results-header { text-align: center; }
    .trophy-badge { font-size: 46px; }
    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 44px; height: 44px; border-radius: var(--radius-md); background: linear-gradient(135deg, #3b82f6, #10b981); color: #fff; display: flex; align-items: center; justify-content: center; }
    .modal-title { margin: 0; font-size: 19px; font-weight: 800; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--color-text-secondary); }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { text-align: center; padding: 10px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .code-label { font-size: 10px; font-weight: 800; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; justify-content: center; gap: 10px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #60a5fa; }
    .btn-copy-code { background: transparent; border: 1px solid var(--color-border-default); border-radius: var(--radius-sm); color: var(--color-text-primary); padding: 6px; cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 180px; height: 180px; border-radius: var(--radius-md); background: #fff; padding: 6px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; padding: 8px 10px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); font-size: 12px; }
    .btn-copy-link { padding: 8px 12px; border-radius: var(--radius-md); border: none; background: #3b82f6; color: #fff; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #f59e0b; color: #0f172a; border-color: #f59e0b; }
    .room-players-list { display: flex; flex-direction: column; gap: 6px; max-height: 200px; overflow-y: auto; }
    .room-player-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .rp-info { display: flex; flex-direction: column; }
    .rp-name { font-size: 13px; font-weight: 800; }
    .rp-status { font-size: 11px; color: var(--color-text-secondary); }
    .rp-status.ok { color: #34d399; }
    .btn-toggle-local { padding: 4px 10px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: transparent; color: var(--color-text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
    .firebase-warning-box { padding: 10px 12px; border-radius: var(--radius-md); background: rgba(239, 68, 68, 0.16); border: 1px solid #ef4444; color: #fca5a5; font-size: 12px; }
  `],
})
export class TwentyQuestionsScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<TwentyQConfig, TwentyQRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private remoteRoomService = inject(RemoteRoomService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('twenty-questions')?.metadata?.theme);
  readonly isFirebaseConfigured = this.remoteRoomService.isConfigured;

  readonly categoryList = (Object.keys(TWENTY_Q_CATEGORY_META) as TwentyQCategory[]).map((key) => ({
    key,
    ...TWENTY_Q_CATEGORY_META[key],
  }));

  readonly effectiveMatch = computed<MatchRecord<TwentyQConfig, TwentyQRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<TwentyQConfig, TwentyQRoundInput>) ||
      this.match()
    );
  });

  readonly maxQuestions = computed(() => Math.max(5, Number(this.effectiveMatch().config?.maxQuestions || 20)));
  readonly roundsPerPlayer = computed(() =>
    Number(this.effectiveMatch().config?.roundsPerPlayer ?? 1)
  );
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  selectedGuardianOverride = signal<string | null>(null);
  readonly guardianId = computed(() => {
    const override = this.selectedGuardianOverride();
    const players = this.effectiveMatch().players;
    if (override && players.some((p) => p.id === override)) return override;
    if (!players.length) return '';
    return players[(this.currentRoundDisplay() - 1) % players.length].id;
  });

  readonly guardianPlayer = computed(() => this.getPlayerById(this.guardianId()));
  readonly nonGuardianPlayers = computed(() =>
    this.effectiveMatch().players.filter((p) => p.id !== this.guardianId())
  );

  readonly rankings = computed(() => {
    const m = this.effectiveMatch();
    return rankTwentyQPlayers(
      m.players.map((p) => p.id),
      m.rounds.map((r) => r.data)
    );
  });

  readonly isMatchComplete = computed(() => {
    const m = this.effectiveMatch();
    if (m.status === 'completed') return true;
    const rpp = this.roundsPerPlayer();
    return rpp > 0 && m.rounds.length >= rpp * m.players.length;
  });

  // Estado de ronda
  phase = signal<LocalPhase>('setup_round');
  selectedCategory = signal<TwentyQCategory>('mix');
  wordSource = signal<'random' | 'custom'>('random');
  customWordDraft = '';
  secretWord = signal<string>('');
  usedWordIds: string[] = [];

  isGuardianWordVisible = signal<boolean>(false);
  showWordDuringPlay = signal<boolean>(false);

  history = signal<TwentyQLogEntry[]>([]);
  questionDraft = '';
  pendingQuestionText = signal<string>('');
  pendingQuestionBy = signal<string>('');

  roundGuessed = signal<boolean>(false);
  winnerGuesserId = signal<string | null>(null);
  roundPoints = signal<Record<string, number>>({});
  showFinalResultsModal = signal<boolean>(false);

  readonly remainingQuestions = computed(() =>
    computeRemainingQuestions(this.history(), this.maxQuestions())
  );
  readonly reversedHistory = computed(() => [...this.history()].reverse());
  readonly currentCategoryMeta = computed(() => getTwentyQCategoryMeta(this.selectedCategory()));

  // Sala Remota
  showRemoteRoomModal = signal<boolean>(false);
  remoteRoomId = signal<string | null>(null);
  remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  isCreatingRoom = signal<boolean>(false);
  qrCodeDataUrl = signal<string>('');
  copiedLinkNotice = signal<boolean>(false);
  private remoteRoomUnsub?: Unsubscribe;
  private syncedGuardianKey = '';

  readonly masterPlayerId = computed<string | null>(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return this.match().players[0]?.id || null;
    return (
      doc.masterPlayerId ||
      doc.players?.find((p) => p.isMaster)?.id ||
      this.match().players[0]?.id ||
      null
    );
  });

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedCategory.set(m.config?.category || 'mix');
        try {
          const saved = localStorage.getItem('twenty_q_used_' + m.id);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) this.usedWordIds = parsed;
          }
          const savedRoom = localStorage.getItem('twenty_q_master_room_' + m.id);
          if (savedRoom && this.isFirebaseConfigured() && !this.remoteRoomId()) {
            this.remoteRoomId.set(savedRoom);
            this.subscribeToRemoteRoom(savedRoom);
          }
        } catch {}
      },
      { allowSignalWrites: true }
    );

    this.route.queryParams.subscribe((params) => {
      if (params['createRoom'] === 'true' && this.isFirebaseConfigured() && !this.remoteRoomId()) {
        setTimeout(() => {
          this.createRemoteRoom();
          this.showRemoteRoomModal.set(true);
        }, 150);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
  }

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  getAnswerMeta(answer: TwentyQAnswerType) {
    return getTwentyQAnswerMeta(answer);
  }

  countByAnswer(answer: TwentyQAnswerType): number {
    return this.history().filter((h) => h.answer === answer).length;
  }

  isGuardianOnRemote(): boolean {
    if (!this.remoteRoomId()) return false;
    const info = this.getRemotePlayerInfo(this.guardianId());
    if (!info) return false;
    return !!info.claimedByUid && !info.isMaster && !info.isLocalOnly;
  }

  // ==============================================================
  // FLUJO DE RONDA
  // ==============================================================

  async startRound(): Promise<void> {
    if (this.wordSource() === 'custom') {
      const custom = this.customWordDraft.trim();
      if (!custom) return;
      this.secretWord.set(custom);
      this.customWordDraft = '';
    } else {
      const picked = pickRandomTwentyQWord(this.selectedCategory(), this.usedWordIds);
      this.secretWord.set(picked.word);
      this.usedWordIds.push(picked.id);
      try {
        localStorage.setItem('twenty_q_used_' + this.effectiveMatch().id, JSON.stringify(this.usedWordIds));
      } catch {}
    }

    this.history.set([]);
    this.questionDraft = '';
    this.pendingQuestionText.set('');
    this.pendingQuestionBy.set('');
    this.isGuardianWordVisible.set(false);
    this.showWordDuringPlay.set(false);
    this.roundGuessed.set(false);
    this.winnerGuesserId.set(null);
    this.syncedGuardianKey = '';

    if (this.isGuardianOnRemote()) {
      this.phase.set('playing');
      await this.syncGuardianSecret();
      await this.syncStateToRemote('playing');
    } else if (this.wordSource() === 'custom') {
      // Ya la escribió el Guardián: pasamos directo a jugar
      this.phase.set('playing');
      if (this.remoteRoomId()) await this.syncStateToRemote('playing');
    } else {
      this.phase.set('guardian_peek');
    }
  }

  redrawRandomWord(): void {
    const picked = pickRandomTwentyQWord(this.selectedCategory(), this.usedWordIds);
    this.secretWord.set(picked.word);
    this.usedWordIds.push(picked.id);
  }

  async enterPlayingPhase(): Promise<void> {
    this.isGuardianWordVisible.set(false);
    this.phase.set('playing');
    if (this.remoteRoomId()) {
      await this.syncGuardianSecret();
      await this.syncStateToRemote('playing');
    }
  }

  async recordAnswer(answer: TwentyQAnswerType): Promise<void> {
    if (answer === 'guessed') {
      this.openPickGuesser();
      return;
    }

    if (this.remainingQuestions() <= 0) return;

    const qText = this.questionDraft.trim() || this.pendingQuestionText().trim();
    const askedBy = this.pendingQuestionBy().trim() || undefined;
    this.questionDraft = '';

    if (this.remoteRoomId()) {
      await this.remoteRoomService.recordTwentyQAnswer(this.remoteRoomId()!, answer, qText, askedBy);
    } else {
      const nextNum = this.history().filter((h) => h.answer !== 'guessed').length + 1;
      const entry: TwentyQLogEntry = {
        id: 'tq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        number: nextNum,
        question: qText || `Pregunta #${nextNum}`,
        answer,
        askedByName: askedBy,
        timestamp: Date.now(),
      };
      this.history.update((list) => [...list, entry]);
      this.pendingQuestionText.set('');
      this.pendingQuestionBy.set('');
    }
  }

  async undoLastEntry(): Promise<void> {
    if (this.history().length === 0) return;
    this.history.update((list) => list.slice(0, -1));
    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
    }
  }

  openPickGuesser(): void {
    this.phase.set('pick_guesser');
  }

  async finishGuardianWin(): Promise<void> {
    await this.finalizeRound(false, null);
  }

  async finalizeRound(guessed: boolean, winnerGuesserId: string | null): Promise<void> {
    const m = this.effectiveMatch();
    const playerIds = m.players.map((p) => p.id);
    const gId = this.guardianId();

    if (guessed) {
      const qText = this.questionDraft.trim() || this.pendingQuestionText().trim();
      const entry: TwentyQLogEntry = {
        id: 'tq_win_' + Date.now(),
        number: this.history().filter((h) => h.answer !== 'guessed').length + 1,
        question: qText || '¡Palabra adivinada!',
        answer: 'guessed',
        askedByName: winnerGuesserId ? this.getPlayerById(winnerGuesserId)?.name : undefined,
        timestamp: Date.now(),
      };
      this.history.update((list) => [...list, entry]);
    }

    const pts = calculateTwentyQPoints({
      playerIds,
      guardianId: gId,
      guessed,
      winnerGuesserId,
    });

    this.roundGuessed.set(guessed);
    this.winnerGuesserId.set(winnerGuesserId);
    this.roundPoints.set(pts);
    this.phase.set('round_result');

    const questionsUsed = this.maxQuestions() - this.remainingQuestions();
    const roundInputs: Record<string, TwentyQRoundInput> = {};
    for (const pid of playerIds) {
      roundInputs[pid] = {
        pointsEarned: pts[pid] ?? 0,
        role: pid === gId ? 'guardian' : 'guesser',
        guessed,
        questionsUsed,
        secretWord: this.secretWord(),
        winnerGuesserId,
      };
    }

    await this.matchManager.commitRound(roundInputs);

    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
      if (this.matchManager.currentMatch()?.status === 'completed') {
        await this.remoteRoomService.endRoom(
          this.remoteRoomId()!,
          this.rankings()[0]?.playerId || null
        );
      }
    }
  }

  nextRoundOrFinish(): void {
    if (this.isMatchComplete()) {
      this.showFinalResultsModal.set(true);
      return;
    }
    this.selectedGuardianOverride.set(null);
    this.secretWord.set('');
    this.history.set([]);
    this.phase.set('setup_round');
    if (this.remoteRoomId()) this.syncStateToRemote();
  }

  // ==============================================================
  // SALA REMOTA
  // ==============================================================

  openRemoteRoomModal(): void {
    this.showRemoteRoomModal.set(true);
  }

  closeRemoteRoomModal(): void {
    this.showRemoteRoomModal.set(false);
  }

  startFromRoomModal(): void {
    this.showRemoteRoomModal.set(false);
    if (this.remoteRoomId()) {
      this.remoteRoomService.setRoomStatus(this.remoteRoomId()!, 'playing');
    }
  }

  getJoinRoomUrl(): string {
    const code = this.remoteRoomId();
    if (!code || typeof window === 'undefined') return '';
    return `${window.location.origin}/match/join?room=${code}`;
  }

  async createRemoteRoom(): Promise<void> {
    if (!this.isFirebaseConfigured()) return;
    this.isCreatingRoom.set(true);
    try {
      const user = await this.remoteRoomService.ensureAuth();
      const code = this.remoteRoomService.generateRoomCode();
      const m = this.effectiveMatch();
      const playersData = this.buildRemotePlayersPayload(user.uid);
      await this.remoteRoomService.createOrUpdateTwentyQRoom(
        code,
        m,
        playersData,
        this.buildRemoteStatePayload(),
        'lobby'
      );
      this.remoteRoomId.set(code);
      if (m.players[0]) this.remoteRoomService.saveClaimedSession(code, m.players[0].id);
      try {
        localStorage.setItem(`twenty_q_master_room_${m.id}`, code);
      } catch {}
      const qr = await generateQrDataUrl(this.getJoinRoomUrl(), { width: 260, margin: 2 });
      this.qrCodeDataUrl.set(qr);
      this.subscribeToRemoteRoom(code);
    } finally {
      this.isCreatingRoom.set(false);
    }
  }

  private buildRemotePlayersPayload(masterUid?: string): RemotePlayerInfo[] {
    const m = this.effectiveMatch();
    const existing = this.remoteRoomDoc()?.players || [];
    const rankMap = new Map(this.rankings().map((r) => [r.playerId, r.totalPoints]));
    return m.players.map((p, idx) => {
      const prev = existing.find((ep) => ep.id === p.id);
      return {
        id: p.id,
        name: p.name,
        claimedByUid: prev ? prev.claimedByUid : idx === 0 && masterUid ? masterUid : null,
        claimedByName: prev ? prev.claimedByName : idx === 0 && masterUid ? p.name : null,
        isMaster: prev ? !!prev.isMaster : idx === 0,
        isLocalOnly: prev ? !!prev.isLocalOnly : false,
        tokens: 0,
        timeline: [],
        score: rankMap.get(p.id) ?? 0,
      };
    });
  }

  private buildRemoteStatePayload(): RemoteTwentyQState {
    const meta = this.currentCategoryMeta();
    const curPhase = this.phase();
    const remotePhase: RemoteTwentyQState['phase'] =
      curPhase === 'setup_round' || curPhase === 'guardian_peek'
        ? 'lobby'
        : curPhase === 'round_result'
          ? 'round_result'
          : 'playing';

    return {
      roundNumber: this.currentRoundDisplay(),
      phase: remotePhase,
      guardianPlayerId: this.guardianId(),
      category: this.selectedCategory(),
      categoryLabel: meta.label,
      categoryEmoji: meta.emoji,
      maxQuestions: this.maxQuestions(),
      remainingQuestions: this.remainingQuestions(),
      pendingQuestionText: this.pendingQuestionText(),
      pendingQuestionBy: this.pendingQuestionBy(),
      history: this.history(),
      guessed: this.roundGuessed(),
      winnerGuesserId: this.winnerGuesserId(),
      revealedWord: remotePhase === 'round_result' ? this.secretWord() : null,
      pointsByPlayer: remotePhase === 'round_result' ? this.roundPoints() : null,
    };
  }

  private async syncStateToRemote(status?: 'lobby' | 'playing' | 'ended'): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    await this.remoteRoomService.updateTwentyQState(
      code,
      this.buildRemoteStatePayload(),
      this.buildRemotePlayersPayload(),
      status
    );
  }

  private async syncGuardianSecret(): Promise<void> {
    const code = this.remoteRoomId();
    const word = this.secretWord();
    if (!code || !word) return;
    const gInfo = this.getRemotePlayerInfo(this.guardianId());
    if (!gInfo?.claimedByUid) return;

    const key = `${this.currentRoundDisplay()}_${gInfo.id}_${gInfo.claimedByUid}_${word}`;
    if (this.syncedGuardianKey === key) return;
    this.syncedGuardianKey = key;

    const secret: RemoteTwentyQSecret = {
      roundNumber: this.currentRoundDisplay(),
      playerId: gInfo.id,
      uid: gInfo.claimedByUid,
      role: 'guardian',
      word,
      categoryLabel: this.currentCategoryMeta().label,
      updatedAt: Date.now(),
    };
    await this.remoteRoomService.writeTwentyQGuardianSecret(code, gInfo.claimedByUid, secret);
  }

  private subscribeToRemoteRoom(code: string): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
    this.remoteRoomUnsub = this.remoteRoomService.listenToRoom(code, (doc) => {
      this.remoteRoomDoc.set(doc);
      const st = doc.twentyQState;
      if (st && st.roundNumber === this.currentRoundDisplay()) {
        if (this.phase() === 'playing') {
          if (st.history && st.history.length !== this.history().length) {
            this.history.set(st.history);
          }
          this.pendingQuestionText.set(st.pendingQuestionText || '');
          this.pendingQuestionBy.set(st.pendingQuestionBy || '');
          if (st.guessed && !this.roundGuessed()) {
            this.openPickGuesser();
          }
        }
      }
      if (this.secretWord() && this.phase() === 'playing') {
        this.syncGuardianSecret();
      }
    });
  }

  async selectMasterPlayer(playerId: string): Promise<void> {
    if (this.remoteRoomId()) {
      await this.remoteRoomService.setMasterPlayer(this.remoteRoomId()!, playerId);
    }
  }

  async togglePlayerLocal(playerId: string, isLocalOnly: boolean): Promise<void> {
    if (this.remoteRoomId()) {
      await this.remoteRoomService.togglePlayerLocalOnly(this.remoteRoomId()!, playerId, isLocalOnly);
    }
  }

  copyRoomCode(): void {
    const code = this.remoteRoomId();
    if (code && navigator?.clipboard) navigator.clipboard.writeText(code);
  }

  copyJoinLink(): void {
    const url = this.getJoinRoomUrl();
    if (url && navigator?.clipboard) {
      navigator.clipboard.writeText(url);
      this.copiedLinkNotice.set(true);
      setTimeout(() => this.copiedLinkNotice.set(false), 2500);
    }
  }

  async askToAbandonMatch(): Promise<void> {
    if (!window.confirm('¿Seguro que quieres finalizar la partida?')) return;
    if (this.remoteRoomId()) {
      await this.remoteRoomService.endRoom(this.remoteRoomId()!, this.rankings()[0]?.playerId || null);
    }
    await this.matchManager.finalizeMatch();
    this.showFinalResultsModal.set(true);
  }

  returnToCatalog(): void {
    this.router.navigate(['/tabs/catalog']);
  }

  viewMatchHistory(): void {
    this.router.navigate(['/tabs/history']);
  }
}
