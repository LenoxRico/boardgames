import {
  Component,
  HostListener,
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
  RemoteBigLieSecret,
  RemoteBigLieState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  BIG_LIE_CATEGORY_META,
  BigLieCategory,
  BigLieQuestion,
} from '../big-lie.questions';
import {
  BIG_LIE_POINTS,
  BigLieConfig,
  BigLieRevealedOption,
  BigLieRoundInput,
  buildShuffledAnswerOptions,
  calculateBigLieRoundResults,
  getBigLieCategoryMeta,
  matchesRealAnswer,
  pickRandomBigLieQuestion,
  rankBigLiePlayers,
} from '../big-lie.engine';

type LocalPhase = 'setup_round' | 'writing' | 'voting' | 'reveal';

@Component({
  selector: 'app-big-lie-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="big-lie-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">
              Ronda {{ currentRoundDisplay() }}
              @if (totalRoundsLimit() > 0) {
                <span>/ {{ totalRoundsLimit() }}</span>
              } @else {
                <span>(Libre)</span>
              }
            </span>
            <span class="pts-rule-pill">Verdad +2 • Engaño +1</span>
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
            <div class="score-chip" [class.is-leader]="item.rank === 1 && item.totalPoints > 0">
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
            </div>
          }
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARAR RONDA                                       -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_round') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Preparación • Ronda {{ currentRoundDisplay() }}</span>
            <h2 class="phase-title">Elige categoría de curiosidades</h2>
            <p class="phase-subtitle">
              Cada jugador inventará una mentira creíble para completar el espacio en blanco.
            </p>
          </div>

          <div class="category-chips">
            @for (cat of categoryList; track cat.key) {
              <button
                type="button"
                class="cat-chip"
                [class.active]="selectedCategory() === cat.key"
                (click)="selectedCategory.set(cat.key)"
              >
                <span>{{ cat.emoji }}</span>
                <span>{{ cat.label }}</span>
              </button>
            }
          </div>

          <button type="button" class="btn-primary-hero" (click)="startNewRound()">
            <span class="material-symbols-outlined">psychology</span>
            <span>Mostrar Pregunta Curiosa</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: INVENTAR MENTIRA CREÍBLE                             -->
      <!-- ============================================================ -->
      @if (phase() === 'writing' && currentQuestion(); as q) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-top-row">
            <span class="phase-badge">
              {{ getCategoryMeta(q.category).emoji }} {{ getCategoryMeta(q.category).label }}
            </span>
            @if (timerSeconds() > 0) {
              <span class="timer-pill" [class.low]="timerRemaining() <= 10">
                ⏱ {{ formatTime(timerRemaining()) }}
              </span>
            }
          </div>

          <!-- Pregunta con espacio en blanco destacado -->
          <div class="question-showcase">
            <span>{{ promptParts().before }}</span>
            <span class="blank-slot">________</span>
            <span>{{ promptParts().after }}</span>
          </div>

          @if (remoteRoomId()) {
            <!-- Modo Sala Remota -->
            <div class="progress-chips-grid">
              @for (p of match().players; track p.id) {
                @let done = isLieSubmitted(p.id);
                <span class="status-chip" [class.done]="done">
                  {{ done ? '✅' : '✍️' }} {{ p.name }}
                </span>
              }
            </div>

            <!-- Inputs para el Master y jugadores "En Mesa" -->
            @for (pid of localPlayersInRemote(); track pid) {
              @if (!isLieSubmitted(pid)) {
                <div class="local-entry-box">
                  <label class="entry-label">
                    Tu mentira ({{ getPlayerById(pid)?.name }}):
                  </label>
                  <div class="lie-input-row">
                    <input
                      type="text"
                      class="lie-input"
                      [(ngModel)]="localLieDrafts[pid]"
                      placeholder="Escribe una mentira creíble..."
                      maxlength="55"
                      (keyup.enter)="submitLieForPlayer(pid)"
                    />
                    <button
                      type="button"
                      class="btn-send"
                      [disabled]="!(localLieDrafts[pid] || '').trim()"
                      (click)="submitLieForPlayer(pid)"
                    >
                      Enviar
                    </button>
                  </div>
                </div>
              }
            }

            @if (truthWarning()) {
              <div class="truth-alert">{{ truthWarning() }}</div>
            }

            <button
              type="button"
              class="btn-primary-hero"
              [class.ready]="writtenCount() >= match().players.length"
              (click)="startVotingPhase()"
            >
              <span class="material-symbols-outlined">shuffle</span>
              <span>
                Mezclar Respuestas y Votar ({{ writtenCount() }}/{{ match().players.length }})
              </span>
            </button>
          } @else {
            <!-- Modo Pass & Play Local con pantalla intermedia de privacidad -->
            @let curPlayer = match().players[localWriteIndex()];
            @if (!isLocalHandoffUnlocked()) {
              <div class="handoff-card">
                <span class="handoff-icon">🤫</span>
                <span class="handoff-badge">Turno {{ localWriteIndex() + 1 }} / {{ match().players.length }}</span>
                <h3 class="handoff-title">Pasa el dispositivo a</h3>
                <div class="handoff-player">{{ curPlayer.name }}</div>
                <p class="handoff-sub">Nadie más debe mirar para que las respuestas sigan siendo secretas.</p>
                <button
                  type="button"
                  class="btn-primary-hero"
                  (click)="unlockLocalStep()"
                >
                  <span class="material-symbols-outlined">lock_open</span>
                  <span>Soy {{ curPlayer.name }}, escribir mentira</span>
                </button>
              </div>
            } @else {
              <div class="local-entry-box">
                <label class="entry-label">
                  Inventa una mentira creíble, <strong>{{ curPlayer.name }}</strong>:
                </label>
                <input
                  type="text"
                  class="lie-input full"
                  [(ngModel)]="singleDraftText"
                  placeholder="Ej. un robot cocinero, patatas fritas..."
                  maxlength="55"
                  (keyup.enter)="submitLocalLieAndAdvance(curPlayer.id)"
                />
                @if (truthWarning()) {
                  <div class="truth-alert">{{ truthWarning() }}</div>
                }
                <button
                  type="button"
                  class="btn-primary-hero"
                  [disabled]="!singleDraftText.trim()"
                  (click)="submitLocalLieAndAdvance(curPlayer.id)"
                >
                  <span class="material-symbols-outlined">visibility_off</span>
                  <span>
                    {{
                      localWriteIndex() + 1 < match().players.length
                        ? 'Guardar y Pasar al Siguiente'
                        : 'Guardar y Mezclar Respuestas'
                    }}
                  </span>
                </button>
              </div>
            }
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: VOTACIÓN (OPCIONES MEZCLADAS CON LA VERDAD)          -->
      <!-- ============================================================ -->
      @if (phase() === 'voting' && currentQuestion(); as q) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-top-row">
            <span class="phase-badge">🗳️ ¿Cuál es la respuesta real?</span>
            @if (timerSeconds() > 0) {
              <span class="timer-pill" [class.low]="timerRemaining() <= 10">
                ⏱ {{ formatTime(timerRemaining()) }}
              </span>
            }
          </div>

          <div class="question-showcase compact">
            <span>{{ promptParts().before }}</span>
            <span class="blank-slot">________</span>
            <span>{{ promptParts().after }}</span>
          </div>

          @if (remoteRoomId()) {
            <div class="progress-chips-grid">
              @for (p of match().players; track p.id) {
                @let done = !!votes()[p.id];
                <span class="status-chip" [class.done]="done">
                  {{ done ? '✅' : '⏳' }} {{ p.name }}
                </span>
              }
            </div>

            @for (voterId of localPlayersInRemote(); track voterId) {
              @if (!votes()[voterId]) {
                <div class="local-entry-box">
                  <span class="entry-label">
                    🗳️ Voto de <strong>{{ getPlayerById(voterId)?.name }}</strong>:
                  </span>
                  <div class="options-grid">
                    @for (opt of shuffledOptions(); track opt.id) {
                      @let isOwn = opt.authorIds.includes(voterId);
                      <button
                        type="button"
                        class="btn-option-card"
                        [disabled]="isOwn"
                        (click)="castVoteForPlayer(voterId, opt.id)"
                      >
                        <span>{{ opt.text }}</span>
                        @if (isOwn) {
                          <small class="own-tag">(Tu mentira)</small>
                        }
                      </button>
                    }
                  </div>
                </div>
              }
            }

            <button
              type="button"
              class="btn-primary-hero"
              [class.ready]="votedCount() >= match().players.length"
              (click)="revealRound()"
            >
              <span class="material-symbols-outlined">auto_awesome</span>
              <span>Revelar la Verdad ({{ votedCount() }}/{{ match().players.length }})</span>
            </button>
          } @else {
            <!-- Votación Pass & Play Local con pantalla intermedia -->
            @let voter = match().players[localVoteIndex()];
            @if (!isLocalHandoffUnlocked()) {
              <div class="handoff-card">
                <span class="handoff-icon">🗳️</span>
                <span class="handoff-badge">Voto {{ localVoteIndex() + 1 }} / {{ match().players.length }}</span>
                <h3 class="handoff-title">Pasa el dispositivo a</h3>
                <div class="handoff-player">{{ voter.name }}</div>
                <p class="handoff-sub">Elige cuál crees que es la respuesta real sin mostrar tu voto.</p>
                <button type="button" class="btn-primary-hero" (click)="unlockLocalStep()">
                  <span class="material-symbols-outlined">lock_open</span>
                  <span>Soy {{ voter.name }}, votar ahora</span>
                </button>
              </div>
            } @else {
              <div class="local-entry-box">
                <span class="entry-label">
                  ¿Cuál es la verdad, <strong>{{ voter.name }}</strong>?
                </span>
                <div class="options-grid">
                  @for (opt of shuffledOptions(); track opt.id) {
                    @let isOwn = opt.authorIds.includes(voter.id);
                    <button
                      type="button"
                      class="btn-option-card"
                      [disabled]="isOwn"
                      (click)="castLocalVoteAndAdvance(voter.id, opt.id)"
                    >
                      <span>{{ opt.text }}</span>
                      @if (isOwn) {
                        <small class="own-tag">(Tu mentira)</small>
                      }
                    </button>
                  }
                </div>
              </div>
            }
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: REVELACIÓN Y PUNTOS                                  -->
      <!-- ============================================================ -->
      @if (phase() === 'reveal' && currentQuestion(); as q) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="reveal-header">
            <span class="phase-badge gold">✨ ¡La Verdad Revelada!</span>
            <p class="revealed-sentence">
              {{ promptParts().before }}
              <strong class="truth-highlight">{{ q.answer }}</strong>
              {{ promptParts().after }}
            </p>
          </div>

          <div class="revealed-options-list">
            @for (opt of revealedOptions(); track opt.id) {
              <div class="revealed-opt-card" [class.is-real]="opt.isReal">
                <div class="ro-top">
                  <span class="ro-text">{{ opt.text }}</span>
                  @if (opt.isReal) {
                    <span class="ro-badge real">✅ VERDAD (+2 pts)</span>
                  } @else {
                    <span class="ro-badge lie">
                      🎭 {{ getNamesList(opt.authorIds) }}
                      @if (opt.voterIds.length > 0) {
                        (+{{ opt.voterIds.length }} pt)
                      }
                    </span>
                  }
                </div>
                <div class="ro-voters">
                  @if (opt.voterIds.length === 0) {
                    <small class="no-voters">Nadie votó por esta opción</small>
                  } @else {
                    <small>Votaron: <strong>{{ getNamesList(opt.voterIds) }}</strong></small>
                  }
                </div>
              </div>
            }
          </div>

          <div class="round-points-grid">
            @for (p of match().players; track p.id) {
              @let pts = roundPointsByPlayer()[p.id] ?? 0;
              <div class="rp-card" [class.gain]="pts > 0">
                <span class="rp-player">{{ p.name }}</span>
                <strong class="rp-val tabular-nums">+{{ pts }} pts</strong>
                <small>
                  {{ roundCorrectByPlayer()[p.id] ? '✓ Verdad' : '✗ No acertó' }}
                  @if ((roundFooledByPlayer()[p.id] ?? 0) > 0) {
                    • {{ roundFooledByPlayer()[p.id] }} engañado(s)
                  }
                </small>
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
              <span>Ranking de La Gran Mentira</span>
            </div>
            <div class="podium-list">
              @for (item of rankings(); track item.playerId) {
                <div class="podium-row" [class.top]="item.rank === 1">
                  <div class="p-left">
                    <span class="medal">
                      {{ item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : item.rank + 'º' }}
                    </span>
                    <div>
                      <strong>{{ getPlayerById(item.playerId)?.name }}</strong>
                      <small>Verdades: {{ item.truthsFound }} • Engaños: {{ item.playersFooled }}</small>
                    </div>
                  </div>
                  <strong class="p-score tabular-nums">{{ item.totalPoints }} pts</strong>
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
                <span class="modal-subtitle">Todos inventan y votan desde su propio móvil</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🔒 Sin spoilers:</strong> la respuesta real no se envía a los móviles hasta revelar.</li>
                <li><strong>✍️ Simultaneous Bluff:</strong> todos escriben su mentira a la vez.</li>
                <li><strong>🗳️ Votación rápida:</strong> cada jugador vota sin poder elegir su propia mentira.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala La Gran Mentira" class="room-qr-img" />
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
    .big-lie-scorer {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 90px;
    }

    .top-status-card,
    .phase-card,
    .final-results-card,
    .remote-room-dialog {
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
      opacity: 0.45;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-sm); }
    .status-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(234, 179, 8, 0.22);
      color: #fef08a;
      border: 1px solid rgba(234, 179, 8, 0.45);
    }
    .pts-rule-pill { font-size: 11px; font-weight: 700; color: var(--color-text-secondary); }

    .btn-remote-room {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: var(--radius-full);
      border: 1px solid rgba(245, 158, 11, 0.5);
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .btn-remote-room.room-active { border-color: rgba(16, 185, 129, 0.6); background: rgba(16, 185, 129, 0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255, 255, 255, 0.25); color: #fff; }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      font-size: 12px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .score-chip.is-leader { border-color: rgba(250, 204, 21, 0.6); background: rgba(250, 204, 21, 0.12); }
    .chip-rank { font-weight: 800; color: var(--color-text-muted); }
    .chip-name { font-weight: 700; }
    .chip-pts { font-weight: 800; color: #facc15; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-header { display: flex; flex-direction: column; gap: 4px; }
    .phase-top-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .phase-badge {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(139, 92, 246, 0.24);
      color: #ddd6fe;
    }
    .phase-badge.gold { background: rgba(234, 179, 8, 0.24); color: #fef08a; }
    .timer-pill { font-size: 13px; font-weight: 900; padding: 3px 10px; border-radius: var(--radius-full); background: var(--color-surface-container-high); }
    .timer-pill.low { background: rgba(239, 68, 68, 0.25); color: #fca5a5; }
    .phase-title { margin: 2px 0 0; font-size: 24px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 14px; color: var(--color-text-secondary); }

    .category-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .cat-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .cat-chip.active { background: rgba(234, 179, 8, 0.25); border-color: #facc15; color: #fff; }

    .question-showcase {
      padding: var(--space-lg);
      border-radius: var(--radius-xl);
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(234, 179, 8, 0.14));
      border: 2px solid rgba(250, 204, 21, 0.4);
      font-size: clamp(19px, 4.8vw, 24px);
      font-weight: 800;
      line-height: 1.4;
      text-align: center;
      color: var(--color-text-primary);
    }
    .question-showcase.compact { padding: var(--space-md); font-size: 18px; }
    .blank-slot {
      display: inline-block;
      padding: 0 10px;
      margin: 0 4px;
      border-radius: 8px;
      background: rgba(250, 204, 21, 0.24);
      color: #fde047;
      border-bottom: 3px solid #facc15;
    }

    /* Pantalla intermedia Pass & Play */
    .handoff-card {
      padding: var(--space-lg);
      border-radius: var(--radius-xl);
      background: rgba(15, 23, 42, 0.6);
      border: 2px dashed rgba(250, 204, 21, 0.55);
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
    }
    .handoff-icon { font-size: 46px; }
    .handoff-badge { font-size: 11px; font-weight: 800; padding: 2px 10px; border-radius: var(--radius-full); background: rgba(139, 92, 246, 0.28); color: #ddd6fe; }
    .handoff-title { margin: 0; font-size: 16px; color: var(--color-text-secondary); }
    .handoff-player { font-size: 32px; font-weight: 900; color: #facc15; }
    .handoff-sub { margin: 0 0 8px; font-size: 13px; color: var(--color-text-secondary); max-width: 340px; }

    .local-entry-box { display: flex; flex-direction: column; gap: 8px; }
    .entry-label { font-size: 14px; font-weight: 700; color: var(--color-text-primary); }
    .lie-input-row { display: flex; gap: 8px; }
    .lie-input {
      flex: 1;
      min-height: 48px;
      padding: 0 14px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 16px;
      font-family: inherit;
    }
    .lie-input.full { width: 100%; box-sizing: border-box; }
    .btn-send {
      min-height: 48px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-md);
      background: #eab308;
      color: #0f172a;
      font-weight: 800;
      cursor: pointer;
    }
    .btn-send:disabled { opacity: 0.5; }

    .truth-alert {
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: rgba(245, 158, 11, 0.2);
      border: 1px solid #f59e0b;
      color: #fde047;
      font-size: 13px;
      font-weight: 700;
      text-align: center;
    }

    .progress-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .status-chip {
      padding: 5px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }
    .status-chip.done { background: rgba(16, 185, 129, 0.18); color: #34d399; }

    .options-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; }
    .btn-option-card {
      padding: 14px 12px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 15px;
      font-weight: 800;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      text-align: center;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .btn-option-card:hover:not(:disabled) { border-color: #facc15; background: rgba(250, 204, 21, 0.14); }
    .btn-option-card:disabled { opacity: 0.45; cursor: not-allowed; }
    .own-tag { font-size: 10px; color: var(--color-text-muted); font-weight: 600; }

    /* Revelación */
    .reveal-header { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .revealed-sentence { margin: 0; font-size: 18px; line-height: 1.45; font-weight: 700; }
    .truth-highlight { color: #34d399; font-weight: 900; text-decoration: underline; }

    .revealed-options-list { display: flex; flex-direction: column; gap: 8px; }
    .revealed-opt-card {
      padding: 12px 14px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .revealed-opt-card.is-real {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.18);
    }
    .ro-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .ro-text { font-size: 16px; font-weight: 900; }
    .ro-badge { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: var(--radius-full); }
    .ro-badge.real { background: #10b981; color: #052e16; }
    .ro-badge.lie { background: rgba(139, 92, 246, 0.28); color: #ddd6fe; }
    .ro-voters { font-size: 12px; color: var(--color-text-secondary); }
    .no-voters { opacity: 0.7; }

    .round-points-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
    .rp-card {
      padding: 10px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .rp-card.gain { border: 1px solid rgba(250, 204, 21, 0.5); }
    .rp-player { font-size: 13px; font-weight: 800; }
    .rp-val { font-size: 18px; color: #facc15; }
    .rp-card small { font-size: 10px; color: var(--color-text-secondary); }

    .btn-primary-hero {
      width: 100%;
      min-height: 52px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #eab308, #8b5cf6);
      color: #ffffff;
      font-size: 15px;
      font-weight: 900;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
    }
    .btn-primary-hero.ready { background: linear-gradient(135deg, #10b981, #06b6d4); color: #052e16; }
    .btn-primary-hero:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary-pill {
      min-height: 46px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-weight: 700;
      cursor: pointer;
    }

    .secondary-footer { display: flex; justify-content: center; }
    .btn-abandon {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: var(--radius-md);
      border: 1px solid rgba(239, 68, 68, 0.4);
      background: rgba(239, 68, 68, 0.1);
      color: #f87171;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    .final-results-overlay, .modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.8);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: var(--space-md);
      overflow-y: auto;
    }
    .final-results-card, .remote-room-dialog {
      width: 100%;
      max-width: 520px;
      max-height: 92vh;
      overflow-y: auto;
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }
    .results-header { text-align: center; }
    .trophy-badge { font-size: 46px; }
    .podium-list { display: flex; flex-direction: column; gap: 8px; }
    .podium-row { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .podium-row.top { background: rgba(250, 204, 21, 0.2); border: 1px solid rgba(250, 204, 21, 0.55); }
    .p-left { display: flex; align-items: center; gap: 10px; }
    .p-left div { display: flex; flex-direction: column; }
    .p-left small { font-size: 11px; color: var(--color-text-secondary); }
    .medal { font-size: 22px; min-width: 28px; text-align: center; }
    .p-score { font-size: 18px; color: #facc15; }

    .remote-room-close-btn {
      position: absolute !important;
      top: 12px;
      right: 12px;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 5 !important;
    }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 44px; height: 44px; border-radius: var(--radius-md); background: linear-gradient(135deg, #eab308, #8b5cf6); color: #fff; display: flex; align-items: center; justify-content: center; }
    .modal-title { margin: 0; font-size: 19px; font-weight: 800; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--color-text-secondary); }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { text-align: center; padding: 10px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .code-label { font-size: 10px; font-weight: 800; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; justify-content: center; gap: 10px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #facc15; }
    .btn-copy-code { background: transparent; border: 1px solid var(--color-border-default); border-radius: var(--radius-sm); color: var(--color-text-primary); padding: 6px; cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 180px; height: 180px; border-radius: var(--radius-md); background: #fff; padding: 6px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; padding: 8px 10px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); font-size: 12px; }
    .btn-copy-link { padding: 8px 12px; border-radius: var(--radius-md); border: none; background: #eab308; color: #0f172a; font-weight: 800; cursor: pointer; }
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
export class BigLieScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<BigLieConfig, BigLieRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private remoteRoomService = inject(RemoteRoomService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('big-lie')?.metadata?.theme);
  readonly isFirebaseConfigured = this.remoteRoomService.isConfigured;

  readonly categoryList = (Object.keys(BIG_LIE_CATEGORY_META) as BigLieCategory[]).map((key) => ({
    key,
    ...BIG_LIE_CATEGORY_META[key],
  }));

  readonly effectiveMatch = computed<MatchRecord<BigLieConfig, BigLieRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<BigLieConfig, BigLieRoundInput>) ||
      this.match()
    );
  });

  readonly totalRoundsLimit = computed(() => Number(this.effectiveMatch().config?.totalRounds ?? 5));
  readonly writeTimerSeconds = computed(() =>
    Number(this.effectiveMatch().config?.writeTimerSeconds ?? 45)
  );
  readonly voteTimerSeconds = computed(() =>
    Number(this.effectiveMatch().config?.voteTimerSeconds ?? 30)
  );
  readonly timerSeconds = computed(() =>
    this.phase() === 'writing'
      ? this.writeTimerSeconds()
      : this.phase() === 'voting'
        ? this.voteTimerSeconds()
        : 0
  );
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  readonly rankings = computed(() => {
    const m = this.effectiveMatch();
    return rankBigLiePlayers(
      m.players.map((p) => p.id),
      m.rounds.map((r) => r.data)
    );
  });

  readonly isMatchComplete = computed(() => {
    const m = this.effectiveMatch();
    if (m.status === 'completed') return true;
    const limit = this.totalRoundsLimit();
    return limit > 0 && m.rounds.length >= limit;
  });

  // Estado de ronda
  phase = signal<LocalPhase>('setup_round');
  selectedCategory = signal<BigLieCategory>('mix');
  usedQuestionIds = signal<string[]>([]);
  currentQuestion = signal<BigLieQuestion | null>(null);

  submittedLies = signal<Record<string, string>>({});
  shuffledOptions = signal<BigLieRevealedOption[]>([]);
  votes = signal<Record<string, string>>({});
  revealedOptions = signal<BigLieRevealedOption[]>([]);
  roundPointsByPlayer = signal<Record<string, number>>({});
  roundCorrectByPlayer = signal<Record<string, boolean>>({});
  roundFooledByPlayer = signal<Record<string, number>>({});

  // Pass & Play local handoff
  localWriteIndex = signal<number>(0);
  localVoteIndex = signal<number>(0);
  isLocalHandoffUnlocked = signal<boolean>(false);
  singleDraftText = '';
  localLieDrafts: Record<string, string> = {};
  truthWarning = signal<string>('');
  showFinalResultsModal = signal<boolean>(false);

  // Timer
  timerRemaining = signal<number>(0);
  private timerEndsAt: number | null = null;
  private timerInterval?: any;

  // Sala Remota
  showRemoteRoomModal = signal<boolean>(false);
  remoteRoomId = signal<string | null>(null);
  remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  isCreatingRoom = signal<boolean>(false);
  qrCodeDataUrl = signal<string>('');
  copiedLinkNotice = signal<boolean>(false);
  private remoteRoomUnsub?: Unsubscribe;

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

  readonly promptParts = computed(() => {
    const p = this.currentQuestion()?.prompt || '';
    const idx = p.indexOf('____');
    if (idx === -1) return { before: p, after: '' };
    return {
      before: p.slice(0, idx),
      after: p.slice(idx + 4),
    };
  });

  readonly writtenCount = computed(() => Object.keys(this.submittedLies()).length);
  readonly votedCount = computed(() => Object.keys(this.votes()).length);

  readonly localPlayersInRemote = computed<string[]>(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return [];
    return this.match()
      .players.filter((p) => {
        const info = doc.players?.find((rp) => rp.id === p.id);
        return !info || info.isMaster || info.isLocalOnly || !info.claimedByUid;
      })
      .map((p) => p.id);
  });

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedCategory.set(m.config?.category || 'mix');
        try {
          const savedUsed = localStorage.getItem('big_lie_used_' + m.id);
          if (savedUsed) {
            const parsed = JSON.parse(savedUsed);
            if (Array.isArray(parsed)) this.usedQuestionIds.set(parsed);
          }
          const savedRoom = localStorage.getItem('big_lie_master_room_' + m.id);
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

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (!document.hidden && this.timerEndsAt) {
      this.timerRemaining.set(Math.max(0, Math.ceil((this.timerEndsAt - Date.now()) / 1000)));
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
  }

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  getNamesList(ids: string[]): string {
    return ids.map((id) => this.getPlayerById(id)?.name || 'Jugador').join(', ');
  }

  getCategoryMeta(cat: BigLieCategory | string | undefined) {
    return getBigLieCategoryMeta(cat);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  isLieSubmitted(playerId: string): boolean {
    return !!(this.submittedLies()[playerId] || '').trim();
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ==============================================================
  // FLUJO DE RONDA
  // ==============================================================

  async startNewRound(): Promise<void> {
    const m = this.effectiveMatch();
    const q = pickRandomBigLieQuestion(this.selectedCategory(), this.usedQuestionIds());
    const nextUsed = [...this.usedQuestionIds(), q.id];
    this.usedQuestionIds.set(nextUsed);
    try {
      localStorage.setItem('big_lie_used_' + m.id, JSON.stringify(nextUsed));
    } catch {}

    this.currentQuestion.set(q);
    this.submittedLies.set({});
    this.shuffledOptions.set([]);
    this.votes.set({});
    this.revealedOptions.set([]);
    this.localWriteIndex.set(0);
    this.localVoteIndex.set(0);
    this.isLocalHandoffUnlocked.set(false);
    this.singleDraftText = '';
    this.localLieDrafts = {};
    this.truthWarning.set('');
    this.phase.set('writing');
    this.startTimer(this.writeTimerSeconds());

    if (this.remoteRoomId()) {
      await this.syncStateToRemote('playing');
    }
  }

  unlockLocalStep(): void {
    this.truthWarning.set('');
    this.isLocalHandoffUnlocked.set(true);
  }

  submitLocalLieAndAdvance(playerId: string): void {
    const text = this.singleDraftText.trim();
    const q = this.currentQuestion();
    if (!text || !q) return;

    if (matchesRealAnswer(text, q.answer)) {
      this.truthWarning.set('¡Uy! Esa es la respuesta real. Escribe otra mentira distinta.');
      return;
    }

    this.truthWarning.set('');
    this.submittedLies.update((prev) => ({ ...prev, [playerId]: text }));
    this.singleDraftText = '';
    this.isLocalHandoffUnlocked.set(false);

    if (this.localWriteIndex() + 1 < this.effectiveMatch().players.length) {
      this.localWriteIndex.update((i) => i + 1);
    } else {
      this.startVotingPhase();
    }
  }

  async submitLieForPlayer(playerId: string): Promise<void> {
    const text = (this.localLieDrafts[playerId] || '').trim();
    const q = this.currentQuestion();
    if (!text || !q) return;

    if (matchesRealAnswer(text, q.answer)) {
      this.truthWarning.set(`¡${this.getPlayerById(playerId)?.name} escribió la verdad! Inventa otra mentira.`);
      return;
    }

    this.truthWarning.set('');
    this.localLieDrafts[playerId] = '';
    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitBigLieText(this.remoteRoomId()!, playerId, text);
    } else {
      this.submittedLies.update((prev) => ({ ...prev, [playerId]: text }));
    }
  }

  async startVotingPhase(): Promise<void> {
    const q = this.currentQuestion();
    if (!q) return;

    // Filtrar cualquier mentira remota que coincida exactamente con la verdad
    const cleanLies: Record<string, string> = {};
    for (const [pid, txt] of Object.entries(this.submittedLies())) {
      if (!matchesRealAnswer(txt, q.answer)) {
        cleanLies[pid] = txt;
      }
    }

    const mixed = buildShuffledAnswerOptions(cleanLies, q.answer);
    this.shuffledOptions.set(mixed);
    this.votes.set({});
    this.localVoteIndex.set(0);
    this.isLocalHandoffUnlocked.set(false);
    this.truthWarning.set('');
    this.phase.set('voting');
    this.startTimer(this.voteTimerSeconds());

    if (this.remoteRoomId()) {
      await this.writeOwnOptionSecrets(mixed);
      await this.syncStateToRemote();
    }
  }

  private async writeOwnOptionSecrets(options: BigLieRevealedOption[]): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    const players = this.remoteRoomDoc()?.players || [];
    for (const rp of players) {
      if (!rp.claimedByUid) continue;
      const own = options.find((o) => o.authorIds.includes(rp.id));
      const secret: RemoteBigLieSecret = {
        roundNumber: this.currentRoundDisplay(),
        playerId: rp.id,
        uid: rp.claimedByUid,
        role: 'big_lie',
        ownOptionId: own?.id || null,
        updatedAt: Date.now(),
      };
      await this.remoteRoomService.writeBigLiePlayerSecret(code, rp.claimedByUid, secret);
    }
  }

  async castVoteForPlayer(voterId: string, optionId: string): Promise<void> {
    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitBigLieVote(this.remoteRoomId()!, voterId, optionId);
    } else {
      this.votes.update((v) => ({ ...v, [voterId]: optionId }));
    }
  }

  castLocalVoteAndAdvance(voterId: string, optionId: string): void {
    this.votes.update((v) => ({ ...v, [voterId]: optionId }));
    this.isLocalHandoffUnlocked.set(false);

    if (this.localVoteIndex() + 1 < this.effectiveMatch().players.length) {
      this.localVoteIndex.update((i) => i + 1);
    } else {
      this.revealRound();
    }
  }

  async revealRound(): Promise<void> {
    this.stopTimer();
    const m = this.effectiveMatch();
    const q = this.currentQuestion()!;
    const playerIds = m.players.map((p) => p.id);

    const res = calculateBigLieRoundResults({
      playerIds,
      options: this.shuffledOptions(),
      votes: this.votes(),
    });

    this.revealedOptions.set(res.revealedOptions);
    this.roundPointsByPlayer.set(res.pointsByPlayer);
    this.roundCorrectByPlayer.set(res.correctGuessByPlayer);
    this.roundFooledByPlayer.set(res.fooledCountByPlayer);
    this.phase.set('reveal');

    const roundInputs: Record<string, BigLieRoundInput> = {};
    const optMap = new Map(res.revealedOptions.map((o) => [o.id, o.text]));
    for (const pid of playerIds) {
      roundInputs[pid] = {
        pointsEarned: res.pointsByPlayer[pid] ?? 0,
        correctGuess: !!res.correctGuessByPlayer[pid],
        fooledCount: res.fooledCountByPlayer[pid] ?? 0,
        lieWritten: this.submittedLies()[pid],
        votedText: this.votes()[pid] ? optMap.get(this.votes()[pid]) : undefined,
        questionPrompt: q.prompt,
        realAnswer: q.answer,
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
    this.phase.set('setup_round');
    this.currentQuestion.set(null);
    this.submittedLies.set({});
    this.shuffledOptions.set([]);
    this.votes.set({});
    this.revealedOptions.set([]);
    if (this.remoteRoomId()) this.syncStateToRemote();
  }

  // ==============================================================
  // TIMER
  // ==============================================================

  private startTimer(seconds: number): void {
    this.stopTimer();
    if (seconds <= 0) {
      this.timerRemaining.set(0);
      return;
    }
    this.timerRemaining.set(seconds);
    this.timerEndsAt = Date.now() + seconds * 1000;
    this.timerInterval = setInterval(() => {
      if (!this.timerEndsAt) return;
      const rem = Math.max(0, Math.ceil((this.timerEndsAt - Date.now()) / 1000));
      this.timerRemaining.set(rem);
      if (rem <= 0) this.stopTimer();
    }, 300);
  }

  private stopTimer(): void {
    this.timerEndsAt = null;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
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
      await this.remoteRoomService.createOrUpdateBigLieRoom(
        code,
        m,
        playersData,
        this.buildRemoteStatePayload(),
        'lobby'
      );
      this.remoteRoomId.set(code);
      if (m.players[0]) this.remoteRoomService.saveClaimedSession(code, m.players[0].id);
      try {
        localStorage.setItem(`big_lie_master_room_${m.id}`, code);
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

  private buildRemoteStatePayload(): RemoteBigLieState {
    const q = this.currentQuestion();
    const meta = getBigLieCategoryMeta(q?.category || this.selectedCategory());
    const curPhase = this.phase();
    const remotePhase: RemoteBigLieState['phase'] =
      curPhase === 'setup_round' ? 'lobby' : curPhase;

    return {
      roundNumber: this.currentRoundDisplay(),
      phase: remotePhase,
      category: q?.category || this.selectedCategory(),
      categoryLabel: meta.label,
      categoryEmoji: meta.emoji,
      prompt: q?.prompt || '',
      writtenPlayerIds: Object.keys(this.submittedLies()),
      // Anti-spoilers: en fase de votación limpiamos las mentiras crudas
      submittedLies: remotePhase === 'writing' ? this.submittedLies() : {},
      publicOptions:
        remotePhase === 'voting' || remotePhase === 'reveal'
          ? this.shuffledOptions().map((o) => ({ id: o.id, text: o.text }))
          : [],
      votes: this.votes(),
      votedPlayerIds: Object.keys(this.votes()),
      timerEndsAt: this.timerEndsAt,
      timerSeconds: this.timerSeconds(),
      revealedSummary:
        remotePhase === 'reveal' && q
          ? {
              realAnswer: q.answer,
              revealedOptions: this.revealedOptions(),
              pointsByPlayer: this.roundPointsByPlayer(),
              correctGuessByPlayer: this.roundCorrectByPlayer(),
              fooledCountByPlayer: this.roundFooledByPlayer(),
            }
          : null,
    };
  }

  private async syncStateToRemote(status?: 'lobby' | 'playing' | 'ended'): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    await this.remoteRoomService.updateBigLieState(
      code,
      this.buildRemoteStatePayload(),
      this.buildRemotePlayersPayload(),
      status
    );
  }

  private subscribeToRemoteRoom(code: string): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
    this.remoteRoomUnsub = this.remoteRoomService.listenToRoom(code, (doc) => {
      this.remoteRoomDoc.set(doc);
      const st = doc.bigLieState;
      if (st && st.roundNumber === this.currentRoundDisplay()) {
        if (this.phase() === 'writing' && st.submittedLies) {
          if (JSON.stringify(st.submittedLies) !== JSON.stringify(this.submittedLies())) {
            this.submittedLies.set(st.submittedLies);
          }
        }
        if (this.phase() === 'voting' && st.votes) {
          if (JSON.stringify(st.votes) !== JSON.stringify(this.votes())) {
            this.votes.set(st.votes);
          }
        }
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
