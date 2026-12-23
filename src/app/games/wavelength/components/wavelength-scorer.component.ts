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
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
  RemoteWavelengthSecret,
  RemoteWavelengthState,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  WAVELENGTH_CATEGORY_LABELS,
  WavelengthCategory,
  WavelengthSpectrumCard,
} from '../wavelength.cards';
import {
  WavelengthConfig,
  WavelengthRoundInput,
  WavelengthScoreOutcome,
  WavelengthSideGuess,
  WavelengthTeamId,
  calculateWavelengthOutcome,
  clampDialValue,
  generateTargetPosition,
  getCoopSyncRank,
  getWavelengthCategoryMeta,
  pickRandomSpectrumCard,
} from '../wavelength.engine';
import { WavelengthDialComponent } from './wavelength-dial.component';

type WavelengthLocalPhase =
  | 'setup_round'
  | 'leader_peek'
  | 'team_guess'
  | 'counter_guess'
  | 'pre_reveal'
  | 'reveal';

@Component({
  selector: 'app-wavelength-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, WavelengthDialComponent],
  template: `
    <div class="wavelength-scorer">
      <!-- BARRA SUPERIOR Y MARCADOR -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">
              Turno {{ currentRoundDisplay() }}
              @if (gameMode() === 'coop' && totalRoundsLimit() > 0) {
                <span>/ {{ totalRoundsLimit() }}</span>
              }
            </span>
            <span class="mode-pill">
              {{ gameMode() === 'teams' ? '⚔️ Dos Equipos' : '🤝 Cooperativo' }}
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

        <!-- Marcador de Equipos o Grupo -->
        @if (gameMode() === 'teams') {
          <div class="teams-scoreboard">
            <div class="team-score-box team-a" [class.active]="activeTeamId() === 'A'">
              <span class="team-tag">Equipo A</span>
              <span class="team-points tabular-nums">{{ teamScores().A }}</span>
              <span class="team-meta">Meta: {{ targetScore() }}</span>
            </div>
            <div class="vs-badge">VS</div>
            <div class="team-score-box team-b" [class.active]="activeTeamId() === 'B'">
              <span class="team-tag">Equipo B</span>
              <span class="team-points tabular-nums">{{ teamScores().B }}</span>
              <span class="team-meta">Meta: {{ targetScore() }}</span>
            </div>
          </div>
        } @else {
          <div class="coop-scoreboard">
            <div class="coop-score-left">
              <span class="team-tag">Puntaje del Grupo</span>
              <span class="coop-rank-badge">{{ coopRank().emoji }} {{ coopRank().title }}</span>
            </div>
            <span class="team-points tabular-nums">{{ teamScores().coop }} pts</span>
          </div>
        }
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARAR TURNO -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_round') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Turno {{ currentRoundDisplay() }}</span>
            <h2 class="phase-title">
              @if (gameMode() === 'teams') {
                Turno del <span [class.cyan-text]="activeTeamId() === 'A'" [class.orange-text]="activeTeamId() === 'B'">Equipo {{ activeTeamId() }}</span>
              } @else {
                ¡En sintonía grupal!
              }
            </h2>
            <p class="phase-subtitle">
              Líder (Psíquico): <strong>{{ getPlayerById(psychicPlayerId())?.name }}</strong>
            </p>
          </div>

          <!-- Asignación de equipos (editable antes de empezar o en setup) -->
          @if (gameMode() === 'teams') {
            <div class="setup-field-box">
              <label class="field-label">Equipos (toca un nombre para cambiarlo de equipo)</label>
              <div class="team-chips-grid">
                @for (p of match().players; track p.id) {
                  @let tId = getTeamOfPlayer(p.id);
                  <button
                    type="button"
                    class="player-team-chip"
                    [class.team-a]="tId === 'A'"
                    [class.team-b]="tId === 'B'"
                    (click)="togglePlayerTeam(p.id)"
                  >
                    <span class="team-dot"></span>
                    <span>{{ p.name }}</span>
                    <small>{{ tId }}</small>
                  </button>
                }
              </div>
            </div>
          }

          <!-- Categorías de espectro -->
          <div class="setup-field-box">
            <label class="field-label">Categoría de espectro</label>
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
          </div>

          <button type="button" class="btn-primary-hero" (click)="startNewTurn()">
            <span class="material-symbols-outlined">waves</span>
            <span>Sacar Tarjeta de Espectro</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: EL LÍDER (PSÍQUICO) VE EL OBJETIVO EN SECRETO -->
      <!-- ============================================================ -->
      @if (phase() === 'leader_peek' && currentCard(); as card) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <div class="phase-top-row">
              <span class="phase-badge">🧠 Líder / Psíquico</span>
              <span class="category-mini-pill">
                {{ getCategoryMeta(card.category).emoji }} {{ getCategoryMeta(card.category).label }}
              </span>
            </div>
            <h2 class="phase-title">
              {{ getPlayerById(psychicPlayerId())?.name }}
            </h2>
            @if (isPsychicOnRemoteDevice()) {
              <p class="phase-subtitle">
                El líder está viendo la zona objetivo en su móvil. Escribe o espera su pista.
              </p>
            } @else {
              <p class="phase-subtitle">
                Solo el líder debe mirar la pantalla. Observa la zona objetivo y da una pista al equipo.
              </p>
            }
          </div>

          @if (isPsychicOnRemoteDevice()) {
            <div class="waiting-psychic-box">
              <span class="loading-spinner"></span>
              <span>Esperando la pista de <strong>{{ getPlayerById(psychicPlayerId())?.name }}</strong>...</span>
            </div>
            <div class="clue-input-box">
              <input
                type="text"
                class="clue-text-input"
                [(ngModel)]="clueDraftText"
                placeholder="O escribe aquí la pista si la dijo en voz alta..."
                maxlength="60"
                (keyup.enter)="confirmLeaderClueAndHide()"
              />
              <button type="button" class="btn-primary-inline" (click)="confirmLeaderClueAndHide()">
                Continuar
              </button>
            </div>
          } @else if (!isLeaderTargetVisible()) {
            <div class="secret-peek-prompt">
              <span class="peek-icon">🙈</span>
              <strong>Pasa el teléfono a {{ getPlayerById(psychicPlayerId())?.name }}</strong>
              <p>Asegúrate de que el resto del equipo no pueda ver la pantalla.</p>
              <button
                type="button"
                class="btn-primary-hero"
                (click)="isLeaderTargetVisible.set(true)"
              >
                <span class="material-symbols-outlined">visibility</span>
                <span>Ver Zona Objetivo</span>
              </button>
            </div>
          } @else {
            <app-wavelength-dial
              [leftLabel]="card.left"
              [rightLabel]="card.right"
              [targetValue]="targetPosition()"
              [showTarget]="true"
              [showNeedle]="false"
              [interactive]="false"
            />

            <div class="clue-field-wrap">
              <label class="field-label">Pista del líder (opcional si la dices en voz alta)</label>
              <input
                type="text"
                class="clue-text-input full"
                [(ngModel)]="clueDraftText"
                placeholder="Ej. Café con leche, El Padrino, Verano..."
                maxlength="60"
              />
            </div>

            <div class="phase-actions-row">
              <button type="button" class="btn-secondary-pill" (click)="redrawSpectrumCard()">
                <span class="material-symbols-outlined">shuffle</span>
                <span>Otra carta</span>
              </button>
              <button type="button" class="btn-primary-hero" (click)="confirmLeaderClueAndHide()">
                <span class="material-symbols-outlined">visibility_off</span>
                <span>Ocultar y Pasar al Equipo</span>
              </button>
            </div>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: EL EQUIPO DEBATE Y MUEVE LA AGUJA -->
      <!-- ============================================================ -->
      @if (phase() === 'team_guess' && currentCard(); as card) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <div class="phase-top-row">
              <span class="phase-badge">
                {{ gameMode() === 'teams' ? 'Equipo ' + activeTeamId() + ' adivina' : 'Equipo en debate' }}
              </span>
              @if (timerDuration() > 0) {
                <button type="button" class="timer-mini-btn" [class.low]="timerRemaining() <= 15 && timerRunning()" (click)="toggleTimer()">
                  <span class="material-symbols-outlined">{{ timerRunning() ? 'pause' : 'timer' }}</span>
                  <span class="tabular-nums">{{ formatTime(timerRemaining()) }}</span>
                </button>
              }
            </div>
            @if (clue()) {
              <div class="clue-showcase-banner">
                <span class="clue-by">Pista de {{ getPlayerById(psychicPlayerId())?.name }}:</span>
                <strong class="clue-big">"{{ clue() }}"</strong>
              </div>
            } @else {
              <p class="phase-subtitle">
                Debatan la pista de <strong>{{ getPlayerById(psychicPlayerId())?.name }}</strong> y coloquen la aguja.
              </p>
            }
          </div>

          <app-wavelength-dial
            [leftLabel]="card.left"
            [rightLabel]="card.right"
            [value]="dialValue()"
            [targetValue]="targetPosition()"
            [showTarget]="false"
            [isRevealed]="false"
            [interactive]="true"
            (valueChange)="onDialChange($event)"
            (dragEnd)="onDialDragEnd($event)"
          />

          <button type="button" class="btn-primary-hero" (click)="lockDial()">
            <span class="material-symbols-outlined">lock</span>
            <span>Bloquear Aguja</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: CONTRA-PREDICCIÓN RIVAL (IZQUIERDA / DERECHA) -->
      <!-- ============================================================ -->
      @if (phase() === 'counter_guess' && currentCard(); as card) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge orange-badge">⚔️ Turno del Equipo {{ rivalTeamId() }}</span>
            <h2 class="phase-title">¿Izquierda o Derecha?</h2>
            <p class="phase-subtitle">
              Si aciertan de qué lado de la aguja está el centro real (y no es 4 pts), ganan <strong>+1 pt</strong>.
            </p>
          </div>

          @if (clue()) {
            <div class="clue-showcase-banner compact">
              <strong class="clue-big">"{{ clue() }}"</strong>
            </div>
          }

          <app-wavelength-dial
            [leftLabel]="card.left"
            [rightLabel]="card.right"
            [value]="dialValue()"
            [targetValue]="targetPosition()"
            [showTarget]="false"
            [isRevealed]="false"
            [interactive]="false"
            [showLeftRightHint]="true"
          />

          <div class="counter-guess-grid">
            <button type="button" class="btn-counter left" (click)="submitCounterGuess('left')">
              <span>⬅️ Izquierda</span>
              <small>Más cerca de "{{ card.left }}"</small>
            </button>
            <button type="button" class="btn-counter right" (click)="submitCounterGuess('right')">
              <span>Derecha ➡️</span>
              <small>Más cerca de "{{ card.right }}"</small>
            </button>
          </div>

          <button type="button" class="btn-link-skip" (click)="submitCounterGuess(null)">
            Omitir predicción y revelar
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 5: LISTO PARA REVELAR (SUSPENSO) -->
      <!-- ============================================================ -->
      @if (phase() === 'pre_reveal' && currentCard(); as card) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Aguja Bloqueada</span>
            <h2 class="phase-title">¿Habrán sintonizado la onda?</h2>
            @if (rivalGuess()) {
              <p class="phase-subtitle">
                Equipo {{ rivalTeamId() }} apostó:
                <strong>{{ rivalGuess() === 'left' ? '⬅️ Izquierda' : 'Derecha ➡️' }}</strong>
              </p>
            }
          </div>

          <app-wavelength-dial
            [leftLabel]="card.left"
            [rightLabel]="card.right"
            [value]="dialValue()"
            [targetValue]="targetPosition()"
            [showTarget]="false"
            [isRevealed]="false"
            [interactive]="false"
          />

          <button type="button" class="btn-reveal-dramatic" (click)="revealTarget()">
            <span class="material-symbols-outlined">auto_awesome</span>
            <span>¡Revelar Objetivo!</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 6: REVELACIÓN ANIMADA Y PUNTOS -->
      <!-- ============================================================ -->
      @if (phase() === 'reveal' && currentCard(); as card) {
        @let outcome = currentOutcome()!;
        <div class="phase-card reveal-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="reveal-banner" [class.bullseye]="outcome.points === 4" [class.miss]="outcome.points === 0">
            <h2 class="reveal-title">{{ outcome.label }}</h2>
            <p class="reveal-sub">
              @if (gameMode() === 'teams') {
                Equipo {{ activeTeamId() }} suma <strong>+{{ outcome.points }} pts</strong>
                @if (rivalGuess()) {
                  <span>
                    • Equipo {{ rivalTeamId() }}:
                    @if (outcome.rivalCorrect) {
                      <strong>+1 pt (acertó {{ rivalGuess() === 'left' ? 'Izquierda' : 'Derecha' }})</strong>
                    } @else if (outcome.points === 4) {
                      <span>sin bonus (centro exacto)</span>
                    } @else {
                      <span>0 pts (falló)</span>
                    }
                  </span>
                }
              } @else {
                El grupo suma <strong>+{{ outcome.points }} pts</strong>
              }
            </p>
          </div>

          <app-wavelength-dial
            [leftLabel]="card.left"
            [rightLabel]="card.right"
            [value]="dialValue()"
            [targetValue]="targetPosition()"
            [showTarget]="true"
            [isRevealed]="true"
            [interactive]="false"
            [lastPoints]="outcome.points"
          />

          <div class="reveal-legend-row">
            <span class="legend-chip c4">4 pts • Centro</span>
            <span class="legend-chip c3">3 pts • Cerca</span>
            <span class="legend-chip c2">2 pts • Zona</span>
          </div>

          <button type="button" class="btn-primary-hero" (click)="nextTurnOrFinish()">
            <span class="material-symbols-outlined">
              {{ isMatchComplete() ? 'emoji_events' : 'arrow_forward' }}
            </span>
            <span>{{ isMatchComplete() ? 'Ver Podio Final' : 'Siguiente Turno' }}</span>
          </button>
        </div>
      }

      <!-- Footer -->
      <div class="secondary-footer">
        <button type="button" class="btn-abandon" (click)="askToAbandonMatch()">
          <span class="material-symbols-outlined">exit_to_app</span>
          <span>Finalizar Partida</span>
        </button>
      </div>

      <!-- ============================================================ -->
      <!-- MODAL RESULTADOS FINALES -->
      <!-- ============================================================ -->
      @if (showFinalResultsModal() || match().status === 'completed') {
        <div class="final-results-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="results-header">
              <span class="trophy-badge">🏆</span>
              <h2 class="results-title">¡Partida Finalizada!</h2>
              @if (gameMode() === 'teams') {
                <span class="results-sub">
                  @if (teamScores().A > teamScores().B) {
                    ¡Gana el Equipo A!
                  } @else if (teamScores().B > teamScores().A) {
                    ¡Gana el Equipo B!
                  } @else {
                    ¡Empate entre ambos equipos!
                  }
                </span>
              } @else {
                <span class="results-sub">{{ coopRank().emoji }} {{ coopRank().title }}</span>
              }
            </div>

            @if (gameMode() === 'teams') {
              <div class="teams-scoreboard">
                <div class="team-score-box team-a" [class.active]="teamScores().A >= teamScores().B">
                  <span class="team-tag">Equipo A</span>
                  <span class="team-points tabular-nums">{{ teamScores().A }}</span>
                </div>
                <div class="team-score-box team-b" [class.active]="teamScores().B >= teamScores().A">
                  <span class="team-tag">Equipo B</span>
                  <span class="team-points tabular-nums">{{ teamScores().B }}</span>
                </div>
              </div>
            } @else {
              <div class="coop-final-score tabular-nums">{{ teamScores().coop }} pts</div>
            }

            <div class="results-actions">
              <button type="button" class="btn-primary-hero" (click)="returnToCatalog()">
                Volver al Catálogo
              </button>
              <button type="button" class="btn-secondary-pill" (click)="viewMatchHistory()">
                Ver Historial
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- MODAL SALA MULTIJUGADOR REMOTA -->
      <!-- ============================================================ -->
      @if (showRemoteRoomModal()) {
        <div class="modal-overlay" (click)="closeRemoteRoomModal()">
          <div
            class="modal-dialog-card remote-room-dialog"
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
                <span class="modal-subtitle">Dial sincronizado en vivo entre todos los móviles</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                <strong>Firebase no está configurado</strong>
                <p>Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.</p>
              </div>
            } @else if (!remoteRoomId()) {
              <div class="room-setup-prompt">
                <ul class="room-features-list">
                  <li><strong>🧠 Objetivo secreto:</strong> solo el Líder (Psíquico) ve la zona objetivo en su teléfono.</li>
                  <li><strong>🎚️ Aguja en vivo:</strong> el equipo mueve el dial y todos lo ven en tiempo real.</li>
                  <li><strong>✨ Revelación simultánea:</strong> la cortina se abre en todos los móviles a la vez.</li>
                </ul>
                @if (remoteRoomError()) {
                  <div class="room-error-banner">{{ remoteRoomError() }}</div>
                }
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
              </div>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Longitud de Onda" class="room-qr-img" />
                  }
                  <span class="qr-hint">Escanea este QR con tu móvil para unirte</span>
                </div>

                <div class="direct-link-row">
                  <input type="text" class="direct-link-input" readonly [value]="getJoinRoomUrl()" />
                  <button type="button" class="btn-copy-link" (click)="copyJoinLink()">
                    <span class="material-symbols-outlined">{{ copiedLinkNotice() ? 'check' : 'link' }}</span>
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
                        <span class="rp-name">{{ p.name }} @if (gameMode() === 'teams') { <small>({{ getTeamOfPlayer(p.id) }})</small> }</span>
                        <span class="rp-status" [class.ok]="isMaster || !!rInfo?.claimedByUid || rInfo?.isLocalOnly">
                          {{
                            isMaster
                              ? '👑 Anfitrión'
                              : rInfo?.isLocalOnly
                                ? '💻 En Mesa (Local)'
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
    .wavelength-scorer {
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
      opacity: 0.5;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: var(--space-sm);
    }

    .status-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(6, 182, 212, 0.2);
      color: #67e8f9;
      border: 1px solid rgba(6, 182, 212, 0.4);
    }

    .mode-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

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

    .btn-remote-room.room-active {
      border-color: rgba(16, 185, 129, 0.6);
      background: rgba(16, 185, 129, 0.18);
      color: #34d399;
    }

    .live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }

    .beta-mini {
      font-size: 9px;
      font-weight: 900;
      padding: 2px 5px;
      border-radius: 4px;
      background: #f59e0b;
      color: #0f172a;
    }

    .beta-mini.white {
      background: rgba(255, 255, 255, 0.25);
      color: #ffffff;
    }

    .teams-scoreboard {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .team-score-box {
      flex: 1;
      padding: 10px 12px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 2px solid transparent;
      display: flex;
      flex-direction: column;
      align-items: center;
      transition: border-color 0.2s, transform 0.2s;
    }

    .team-score-box.team-a.active {
      border-color: #06b6d4;
      background: rgba(6, 182, 212, 0.14);
    }

    .team-score-box.team-b.active {
      border-color: #f97316;
      background: rgba(249, 115, 22, 0.14);
    }

    .team-tag {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--color-text-secondary);
    }

    .team-points {
      font-size: 28px;
      font-weight: 900;
      line-height: 1.1;
    }

    .team-meta {
      font-size: 10px;
      color: var(--color-text-muted);
    }

    .vs-badge {
      font-size: 12px;
      font-weight: 900;
      color: var(--color-text-muted);
    }

    .coop-scoreboard {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      background: rgba(6, 182, 212, 0.12);
      border: 1px solid rgba(6, 182, 212, 0.35);
    }

    .coop-score-left {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .coop-rank-badge {
      font-size: 14px;
      font-weight: 800;
      color: #67e8f9;
    }

    .coop-final-score {
      text-align: center;
      font-size: 40px;
      font-weight: 900;
      color: #38bdf8;
    }

    .phase-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding: var(--space-lg);
    }

    .phase-header {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .phase-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .phase-badge {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(6, 182, 212, 0.2);
      color: #67e8f9;
    }

    .phase-badge.orange-badge {
      background: rgba(249, 115, 22, 0.22);
      color: #fdba74;
    }

    .category-mini-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    .phase-title {
      margin: 2px 0 0;
      font-size: 24px;
      font-weight: 900;
    }

    .phase-subtitle {
      margin: 0;
      font-size: 14px;
      color: var(--color-text-secondary);
    }

    .cyan-text { color: #22d3ee; }
    .orange-text { color: #fb923c; }

    .setup-field-box {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .field-label {
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      color: var(--color-text-secondary);
    }

    .team-chips-grid,
    .category-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .player-team-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    .player-team-chip .team-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
    }

    .player-team-chip.team-a {
      border-color: rgba(6, 182, 212, 0.55);
      background: rgba(6, 182, 212, 0.14);
    }
    .player-team-chip.team-a .team-dot { background: #06b6d4; }

    .player-team-chip.team-b {
      border-color: rgba(249, 115, 22, 0.55);
      background: rgba(249, 115, 22, 0.14);
    }
    .player-team-chip.team-b .team-dot { background: #f97316; }

    .cat-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 7px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .cat-chip.active {
      background: rgba(6, 182, 212, 0.25);
      border-color: #06b6d4;
      color: #ffffff;
    }

    .secret-peek-prompt {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 10px;
      padding: var(--space-lg);
      border-radius: var(--radius-xl);
      border: 2px dashed rgba(6, 182, 212, 0.5);
      background: rgba(15, 23, 42, 0.45);
    }

    .peek-icon {
      font-size: 48px;
    }

    .secret-peek-prompt p {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .waiting-psychic-box {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border-radius: var(--radius-md);
      background: rgba(6, 182, 212, 0.14);
      border: 1px dashed rgba(6, 182, 212, 0.45);
      font-size: 13px;
    }

    .clue-field-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .clue-input-box {
      display: flex;
      gap: 8px;
    }

    .clue-text-input {
      flex: 1;
      min-height: 46px;
      padding: 0 14px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 15px;
    }

    .clue-text-input.full {
      width: 100%;
      box-sizing: border-box;
    }

    .btn-primary-inline {
      min-height: 46px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-md);
      background: #06b6d4;
      color: #082f49;
      font-weight: 800;
      cursor: pointer;
    }

    .clue-showcase-banner {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, rgba(6, 182, 212, 0.18), rgba(249, 115, 22, 0.15));
      border: 1px solid rgba(6, 182, 212, 0.4);
    }

    .clue-showcase-banner.compact {
      padding: 8px 12px;
    }

    .clue-by {
      font-size: 11px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .clue-big {
      font-size: 22px;
      font-weight: 900;
      color: var(--color-text-primary);
    }

    .timer-mini-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
    }

    .timer-mini-btn.low {
      border-color: #ef4444;
      color: #f87171;
    }

    .counter-guess-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .btn-counter {
      padding: 14px 10px;
      border-radius: var(--radius-lg);
      border: 2px solid transparent;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      font-size: 16px;
      font-weight: 900;
      cursor: pointer;
      color: var(--color-text-primary);
    }

    .btn-counter small {
      font-size: 11px;
      font-weight: 600;
      color: var(--color-text-secondary);
    }

    .btn-counter.left {
      background: rgba(6, 182, 212, 0.2);
      border-color: #06b6d4;
    }

    .btn-counter.right {
      background: rgba(249, 115, 22, 0.2);
      border-color: #f97316;
    }

    .btn-link-skip {
      align-self: center;
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      font-size: 12px;
      font-weight: 700;
      text-decoration: underline;
      cursor: pointer;
    }

    .btn-primary-hero {
      width: 100%;
      min-height: 50px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #06b6d4, #3b82f6);
      color: #ffffff;
      font-size: 15px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(6, 182, 212, 0.3);
    }

    .btn-reveal-dramatic {
      width: 100%;
      min-height: 56px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f97316, #ef4444, #facc15);
      color: #0f172a;
      font-size: 18px;
      font-weight: 900;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 6px 24px rgba(249, 115, 22, 0.45);
      animation: pulseReveal 1.6s ease-in-out infinite;
    }

    @keyframes pulseReveal {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.02); }
    }

    .btn-secondary-pill {
      min-height: 48px;
      padding: 0 16px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
    }

    .phase-actions-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .phase-actions-row .btn-primary-hero {
      flex: 1;
      min-width: 190px;
    }

    .reveal-banner {
      text-align: center;
      padding: 12px;
      border-radius: var(--radius-lg);
      background: rgba(249, 115, 22, 0.16);
      border: 1px solid rgba(249, 115, 22, 0.45);
    }

    .reveal-banner.bullseye {
      background: rgba(6, 182, 212, 0.2);
      border-color: #06b6d4;
    }

    .reveal-banner.miss {
      background: rgba(71, 85, 105, 0.3);
      border-color: rgba(148, 163, 184, 0.4);
    }

    .reveal-title {
      margin: 0;
      font-size: 24px;
      font-weight: 900;
    }

    .reveal-sub {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .reveal-legend-row {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .legend-chip {
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      color: #0f172a;
    }
    .legend-chip.c4 { background: #06b6d4; }
    .legend-chip.c3 { background: #fb923c; }
    .legend-chip.c2 { background: #facc15; }

    .secondary-footer {
      display: flex;
      justify-content: center;
    }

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

    /* Modales */
    .final-results-overlay,
    .modal-overlay {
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

    .final-results-card,
    .remote-room-dialog {
      width: 100%;
      max-width: 520px;
      max-height: 92vh;
      overflow-y: auto;
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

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

    .remote-modal-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-right: 36px;
    }

    .modal-icon-badge {
      width: 46px;
      height: 46px;
      border-radius: var(--radius-md);
      background: linear-gradient(135deg, #06b6d4, #f97316);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .modal-title { margin: 0; font-size: 19px; font-weight: 800; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }

    .room-features-list {
      margin: 0 0 var(--space-md);
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }

    .room-code-showcase {
      text-align: center;
      padding: 10px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
    }

    .code-label { font-size: 10px; font-weight: 800; letter-spacing: 0.1em; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; justify-content: center; gap: 10px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #38bdf8; }

    .btn-copy-code {
      background: transparent;
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-sm);
      color: var(--color-text-primary);
      padding: 6px;
      cursor: pointer;
    }

    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 190px; height: 190px; border-radius: var(--radius-md); background: #fff; padding: 6px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }

    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input {
      flex: 1;
      padding: 8px 10px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
      font-size: 12px;
    }

    .btn-copy-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      border: none;
      background: #06b6d4;
      color: #082f49;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }

    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn {
      padding: 6px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .master-chip-btn.selected { background: #f59e0b; color: #0f172a; border-color: #f59e0b; }

    .room-players-list { display: flex; flex-direction: column; gap: 6px; max-height: 200px; overflow-y: auto; }
    .room-player-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
    }
    .rp-info { display: flex; flex-direction: column; }
    .rp-name { font-size: 13px; font-weight: 800; }
    .rp-status { font-size: 11px; color: var(--color-text-secondary); }
    .rp-status.ok { color: #34d399; }
    .btn-toggle-local {
      padding: 4px 10px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: transparent;
      color: var(--color-text-primary);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }

    .room-error-banner,
    .firebase-warning-box {
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid #ef4444;
      color: #fca5a5;
      font-size: 12px;
    }

    .results-header { text-align: center; }
    .trophy-badge { font-size: 48px; }
    .results-title { margin: 4px 0; font-size: 24px; font-weight: 900; }
    .results-sub { font-size: 13px; color: var(--color-text-secondary); }
    .results-actions { display: flex; flex-direction: column; gap: 8px; }

    .loading-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.25);
      border-top-color: #06b6d4;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class WavelengthScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<WavelengthConfig, WavelengthRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private remoteRoomService = inject(RemoteRoomService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('wavelength')?.metadata?.theme);
  readonly isFirebaseConfigured = this.remoteRoomService.isConfigured;

  readonly categoryList = (Object.keys(WAVELENGTH_CATEGORY_LABELS) as WavelengthCategory[]).map(
    (key) => ({
      key,
      label: WAVELENGTH_CATEGORY_LABELS[key].label,
      emoji: WAVELENGTH_CATEGORY_LABELS[key].emoji,
    })
  );

  readonly effectiveMatch = computed<MatchRecord<WavelengthConfig, WavelengthRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<WavelengthConfig, WavelengthRoundInput>) ||
      this.match()
    );
  });

  readonly gameMode = computed(() => this.effectiveMatch().config?.gameMode || 'teams');
  readonly targetScore = computed(() => Number(this.effectiveMatch().config?.targetScore || 10));
  readonly totalRoundsLimit = computed(() => Number(this.effectiveMatch().config?.totalRounds || 0));
  readonly enableLeftRight = computed(
    () => this.effectiveMatch().config?.enableLeftRightGuess !== false
  );
  readonly timerDuration = computed(() => Number(this.effectiveMatch().config?.timerSeconds || 0));
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  // Asignación de equipos (se alternan por defecto A, B, A, B...)
  teamAssignments = signal<Record<string, WavelengthTeamId>>({});

  readonly teamScores = computed<{ A: number; B: number; coop: number }>(() => {
    const m = this.effectiveMatch();
    let A = 0;
    let B = 0;
    let coop = 0;
    for (const r of m.rounds) {
      const seenTeams = new Set<string>();
      for (const [pid, inp] of Object.entries(r.data)) {
        if (m.config?.gameMode === 'coop') {
          if (inp.activeTeamPoints !== undefined) {
            coop += inp.activeTeamPoints;
            break;
          }
          coop += inp.pointsEarned ?? 0;
          break;
        }
        const t = inp.teamId || this.getTeamOfPlayer(pid);
        if (!seenTeams.has(t) && inp.activeTeamPoints !== undefined) {
          seenTeams.add(t);
          if (t === 'A') A += inp.activeTeamPoints;
          if (t === 'B') B += inp.activeTeamPoints;
        }
        if (inp.rivalBonusPoints && inp.rivalBonusPoints > 0) {
          if (t === 'A') B += inp.rivalBonusPoints;
          if (t === 'B') A += inp.rivalBonusPoints;
        }
      }
    }
    return { A, B, coop };
  });

  readonly coopRank = computed(() =>
    getCoopSyncRank(this.teamScores().coop, Math.max(1, this.effectiveMatch().rounds.length))
  );

  readonly isMatchComplete = computed(() => {
    const m = this.effectiveMatch();
    if (m.status === 'completed') return true;
    const sc = this.teamScores();
    if (this.gameMode() === 'coop') {
      const limit = this.totalRoundsLimit() || 7;
      return m.rounds.length >= limit;
    }
    const target = this.targetScore();
    return Math.max(sc.A, sc.B) >= target;
  });

  // Estado de la ronda
  phase = signal<WavelengthLocalPhase>('setup_round');
  selectedCategory = signal<WavelengthCategory>('all');
  usedCardIds = signal<string[]>([]);
  currentCard = signal<WavelengthSpectrumCard | null>(null);
  targetPosition = signal<number>(50);
  dialValue = signal<number>(50);
  clue = signal<string>('');
  clueDraftText = '';
  isLeaderTargetVisible = signal<boolean>(false);
  rivalGuess = signal<WavelengthSideGuess | null>(null);
  currentOutcome = signal<WavelengthScoreOutcome | null>(null);
  showFinalResultsModal = signal<boolean>(false);

  // Timer
  timerRemaining = signal<number>(90);
  timerRunning = signal<boolean>(false);
  private timerInterval?: any;
  private debateEndsAt: number | null = null;

  // Turno y psíquico
  readonly activeTeamId = computed<WavelengthTeamId>(() => {
    if (this.gameMode() === 'coop') return 'A';
    return (this.currentRoundDisplay() - 1) % 2 === 0 ? 'A' : 'B';
  });

  readonly rivalTeamId = computed<WavelengthTeamId>(() =>
    this.activeTeamId() === 'A' ? 'B' : 'A'
  );

  readonly psychicPlayerId = computed<string>(() => {
    const m = this.effectiveMatch();
    const players = m.players;
    if (!players.length) return '';
    if (this.gameMode() === 'coop') {
      return players[(this.currentRoundDisplay() - 1) % players.length].id;
    }
    const teamPlayers = players.filter((p) => this.getTeamOfPlayer(p.id) === this.activeTeamId());
    const pool = teamPlayers.length > 0 ? teamPlayers : players;
    const teamRoundIdx = Math.floor((this.currentRoundDisplay() - 1) / 2);
    return pool[teamRoundIdx % pool.length].id;
  });

  // Sala Remota
  showRemoteRoomModal = signal<boolean>(false);
  remoteRoomId = signal<string | null>(null);
  remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  isCreatingRoom = signal<boolean>(false);
  remoteRoomError = signal<string>('');
  qrCodeDataUrl = signal<string>('');
  copiedLinkNotice = signal<boolean>(false);
  private remoteRoomUnsub?: Unsubscribe;
  private syncedPsychicSecretKey = '';
  private lastDialSyncAt = 0;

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
        this.selectedCategory.set(m.config?.category || 'all');
        this.timerRemaining.set(Number(m.config?.timerSeconds || 0));

        // Inicializar equipos alternados si no están definidos
        if (Object.keys(this.teamAssignments()).length === 0) {
          const initial: Record<string, WavelengthTeamId> = {};
          m.players.forEach((p, idx) => {
            initial[p.id] = idx % 2 === 0 ? 'A' : 'B';
          });
          this.teamAssignments.set(initial);
        }

        try {
          const savedUsed = localStorage.getItem('wavelength_used_cards_' + m.id);
          if (savedUsed) {
            const parsed = JSON.parse(savedUsed);
            if (Array.isArray(parsed)) this.usedCardIds.set(parsed);
          }
          const savedRoom = localStorage.getItem('wavelength_master_room_' + m.id);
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
    if (!document.hidden && this.timerRunning() && this.debateEndsAt) {
      const rem = Math.max(0, Math.round((this.debateEndsAt - Date.now()) / 1000));
      this.timerRemaining.set(rem);
      if (rem <= 0) this.pauseTimer(false);
    }
  }

  ngOnDestroy(): void {
    if (this.timerInterval) clearInterval(this.timerInterval);
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
  }

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  getTeamOfPlayer(id: string): WavelengthTeamId {
    return this.teamAssignments()[id] || 'A';
  }

  togglePlayerTeam(playerId: string): void {
    this.teamAssignments.update((prev) => ({
      ...prev,
      [playerId]: (prev[playerId] || 'A') === 'A' ? 'B' : 'A',
    }));
    if (this.remoteRoomId()) {
      this.syncStateToRemote();
    }
  }

  getCategoryMeta(cat: WavelengthCategory | string | undefined) {
    return getWavelengthCategoryMeta(cat);
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  isPsychicOnRemoteDevice(): boolean {
    if (!this.remoteRoomId()) return false;
    const pId = this.psychicPlayerId();
    const info = this.getRemotePlayerInfo(pId);
    if (!info) return false;
    return !!info.claimedByUid && !info.isMaster && !info.isLocalOnly;
  }

  // ==============================================================
  // FLUJO DE TURNO
  // ==============================================================

  async startNewTurn(): Promise<void> {
    const m = this.effectiveMatch();
    const card = pickRandomSpectrumCard(this.selectedCategory(), this.usedCardIds());
    const nextUsed = [...this.usedCardIds(), card.id];
    this.usedCardIds.set(nextUsed);
    try {
      localStorage.setItem('wavelength_used_cards_' + m.id, JSON.stringify(nextUsed));
    } catch {}

    this.currentCard.set(card);
    this.targetPosition.set(generateTargetPosition(10, 90));
    this.dialValue.set(50);
    this.clue.set('');
    this.clueDraftText = '';
    this.isLeaderTargetVisible.set(false);
    this.rivalGuess.set(null);
    this.currentOutcome.set(null);
    this.syncedPsychicSecretKey = '';
    this.resetTimer(false);
    this.phase.set('leader_peek');

    if (this.remoteRoomId()) {
      await this.syncPsychicSecretToRemote();
      await this.syncStateToRemote('playing');
    }
  }

  async redrawSpectrumCard(): Promise<void> {
    const card = pickRandomSpectrumCard(this.selectedCategory(), this.usedCardIds());
    this.currentCard.set(card);
    this.targetPosition.set(generateTargetPosition(10, 90));
    this.syncedPsychicSecretKey = '';
    if (this.remoteRoomId()) {
      await this.syncPsychicSecretToRemote();
      await this.syncStateToRemote();
    }
  }

  async confirmLeaderClueAndHide(): Promise<void> {
    this.clue.set(this.clueDraftText.trim());
    this.isLeaderTargetVisible.set(false);
    this.phase.set('team_guess');
    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
    }
  }

  onDialChange(value: number): void {
    this.dialValue.set(clampDialValue(value));
    const now = Date.now();
    if (this.remoteRoomId() && now - this.lastDialSyncAt > 120) {
      this.lastDialSyncAt = now;
      this.remoteRoomService.updateWavelengthDial(this.remoteRoomId()!, this.dialValue());
    }
  }

  onDialDragEnd(value: number): void {
    this.dialValue.set(clampDialValue(value));
    if (this.remoteRoomId()) {
      this.remoteRoomService.updateWavelengthDial(this.remoteRoomId()!, this.dialValue());
    }
  }

  async lockDial(): Promise<void> {
    this.pauseTimer(false);
    if (this.gameMode() === 'teams' && this.enableLeftRight()) {
      this.phase.set('counter_guess');
    } else {
      this.phase.set('pre_reveal');
    }
    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
    }
  }

  async submitCounterGuess(side: WavelengthSideGuess | null): Promise<void> {
    this.rivalGuess.set(side);
    this.phase.set('pre_reveal');
    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
    }
  }

  async revealTarget(): Promise<void> {
    const outcome = calculateWavelengthOutcome(
      this.targetPosition(),
      this.dialValue(),
      this.rivalGuess(),
      this.gameMode() === 'teams' && this.enableLeftRight()
    );
    this.currentOutcome.set(outcome);
    this.phase.set('reveal');

    // Registrar puntos en MatchManager
    const m = this.effectiveMatch();
    const card = this.currentCard();
    const activeTeam = this.activeTeamId();
    const roundInputs: Record<string, WavelengthRoundInput> = {};

    for (const p of m.players) {
      const pTeam = this.getTeamOfPlayer(p.id);
      const isActive = this.gameMode() === 'coop' || pTeam === activeTeam;
      const pts = isActive ? outcome.points : outcome.rivalBonus;

      roundInputs[p.id] = {
        pointsEarned: pts,
        teamId: activeTeam,
        activeTeamPoints: p.id === this.psychicPlayerId() ? outcome.points : 0,
        rivalBonusPoints: p.id === this.psychicPlayerId() ? outcome.rivalBonus : 0,
        targetPosition: this.targetPosition(),
        guessPosition: this.dialValue(),
        leftLabel: card?.left,
        rightLabel: card?.right,
        clue: this.clue(),
        rivalGuess: this.rivalGuess(),
        rivalCorrect: outcome.rivalCorrect,
      };
    }

    await this.matchManager.commitRound(roundInputs);

    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
      if (this.isMatchComplete()) {
        await this.remoteRoomService.endRoom(
          this.remoteRoomId()!,
          this.teamScores().A >= this.teamScores().B ? 'TEAM_A' : 'TEAM_B'
        );
      }
    }
  }

  nextTurnOrFinish(): void {
    if (this.isMatchComplete()) {
      this.showFinalResultsModal.set(true);
      return;
    }
    this.phase.set('setup_round');
    this.currentCard.set(null);
    this.clue.set('');
    this.clueDraftText = '';
    this.rivalGuess.set(null);
    this.currentOutcome.set(null);
    this.dialValue.set(50);
    this.resetTimer(false);
    if (this.remoteRoomId()) {
      this.syncStateToRemote();
    }
  }

  // ==============================================================
  // TEMPORIZADOR
  // ==============================================================

  toggleTimer(): void {
    if (this.timerRunning()) {
      this.pauseTimer(true);
    } else {
      if (this.timerRemaining() <= 0) this.timerRemaining.set(this.timerDuration() || 90);
      this.debateEndsAt = Date.now() + this.timerRemaining() * 1000;
      this.timerRunning.set(true);
      if (this.timerInterval) clearInterval(this.timerInterval);
      this.timerInterval = setInterval(() => {
        if (!this.debateEndsAt) return;
        const rem = Math.max(0, Math.round((this.debateEndsAt - Date.now()) / 1000));
        this.timerRemaining.set(rem);
        if (rem <= 0) this.pauseTimer(true);
      }, 500);
      if (this.remoteRoomId()) this.syncStateToRemote();
    }
  }

  pauseTimer(syncRemote = true): void {
    this.timerRunning.set(false);
    this.debateEndsAt = null;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
    if (syncRemote && this.remoteRoomId()) this.syncStateToRemote();
  }

  resetTimer(syncRemote = true): void {
    this.pauseTimer(false);
    this.timerRemaining.set(this.timerDuration());
    if (syncRemote && this.remoteRoomId()) this.syncStateToRemote();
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
    this.remoteRoomError.set('');

    try {
      const user = await this.remoteRoomService.ensureAuth();
      const code = this.remoteRoomService.generateRoomCode();
      const m = this.effectiveMatch();
      const playersData = this.buildRemotePlayersPayload(user.uid);

      await this.remoteRoomService.createOrUpdateWavelengthRoom(
        code,
        m,
        playersData,
        this.buildRemoteStatePayload(),
        'lobby'
      );

      this.remoteRoomId.set(code);
      if (m.players[0]) this.remoteRoomService.saveClaimedSession(code, m.players[0].id);
      try {
        localStorage.setItem(`wavelength_master_room_${m.id}`, code);
      } catch {}

      const qr = await generateQrDataUrl(this.getJoinRoomUrl(), { width: 260, margin: 2 });
      this.qrCodeDataUrl.set(qr);
      this.subscribeToRemoteRoom(code);
    } catch (err: any) {
      this.remoteRoomError.set(err?.message || 'Error al crear la sala remota');
    } finally {
      this.isCreatingRoom.set(false);
    }
  }

  private buildRemotePlayersPayload(masterUid?: string): RemotePlayerInfo[] {
    const m = this.effectiveMatch();
    const existing = this.remoteRoomDoc()?.players || [];
    const sc = this.teamScores();

    return m.players.map((p, idx) => {
      const prev = existing.find((ep) => ep.id === p.id);
      const t = this.getTeamOfPlayer(p.id);
      return {
        id: p.id,
        name: p.name,
        claimedByUid: prev ? prev.claimedByUid : idx === 0 && masterUid ? masterUid : null,
        claimedByName: prev ? prev.claimedByName : idx === 0 && masterUid ? p.name : null,
        isMaster: prev ? !!prev.isMaster : idx === 0,
        isLocalOnly: prev ? !!prev.isLocalOnly : false,
        tokens: 0,
        timeline: [],
        score: this.gameMode() === 'coop' ? sc.coop : t === 'A' ? sc.A : sc.B,
      };
    });
  }

  private buildRemoteStatePayload(): RemoteWavelengthState {
    const card = this.currentCard();
    const catMeta = getWavelengthCategoryMeta(card?.category || this.selectedCategory());
    const curPhase = this.phase();
    const remotePhase: RemoteWavelengthState['phase'] =
      curPhase === 'setup_round'
        ? 'lobby'
        : curPhase === 'leader_peek'
          ? 'psychic_clue'
          : curPhase;
    const outcome = this.currentOutcome();

    return {
      roundNumber: this.currentRoundDisplay(),
      phase: remotePhase,
      activeTeamId: this.activeTeamId(),
      psychicPlayerId: this.psychicPlayerId(),
      leftLabel: card?.left || '',
      rightLabel: card?.right || '',
      category: card?.category || this.selectedCategory(),
      categoryLabel: catMeta.label,
      categoryEmoji: catMeta.emoji,
      clue: this.clue(),
      dialValue: this.dialValue(),
      rivalGuess: this.rivalGuess(),
      teamScores: this.teamScores(),
      teamAssignments: this.teamAssignments(),
      debateEndsAt: this.timerRunning() ? this.debateEndsAt : null,
      debateSecondsRemaining: this.timerRemaining(),
      revealedSummary:
        remotePhase === 'reveal' && outcome
          ? {
              targetPosition: this.targetPosition(),
              guessPosition: this.dialValue(),
              points: outcome.points,
              label: outcome.label,
              actualSideFromGuess: outcome.actualSideFromGuess,
              rivalGuess: this.rivalGuess(),
              rivalCorrect: outcome.rivalCorrect,
              rivalBonus: outcome.rivalBonus,
              activeTeamId: this.activeTeamId(),
            }
          : null,
    };
  }

  private async syncStateToRemote(status?: 'lobby' | 'playing' | 'ended'): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    try {
      await this.remoteRoomService.updateWavelengthState(
        code,
        this.buildRemoteStatePayload(),
        this.buildRemotePlayersPayload(),
        status
      );
    } catch (e) {
      console.warn('Error sincronizando estado de Longitud de Onda:', e);
    }
  }

  private async syncPsychicSecretToRemote(): Promise<void> {
    const code = this.remoteRoomId();
    const card = this.currentCard();
    if (!code || !card) return;
    const pId = this.psychicPlayerId();
    const pInfo = this.getRemotePlayerInfo(pId);
    if (!pInfo?.claimedByUid) return;

    const key = `${this.currentRoundDisplay()}_${pId}_${pInfo.claimedByUid}_${card.id}`;
    if (this.syncedPsychicSecretKey === key) return;
    this.syncedPsychicSecretKey = key;

    const secret: RemoteWavelengthSecret = {
      roundNumber: this.currentRoundDisplay(),
      playerId: pId,
      uid: pInfo.claimedByUid,
      role: 'psychic',
      targetPosition: this.targetPosition(),
      leftLabel: card.left,
      rightLabel: card.right,
      updatedAt: Date.now(),
    };
    await this.remoteRoomService.writeWavelengthPsychicSecret(code, pInfo.claimedByUid, secret);
  }

  private subscribeToRemoteRoom(code: string): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
    this.remoteRoomUnsub = this.remoteRoomService.listenToRoom(code, (doc) => {
      this.remoteRoomDoc.set(doc);
      const st = doc.wavelengthState;
      if (st && st.roundNumber === this.currentRoundDisplay()) {
        // Pista enviada por el psíquico remoto
        if (this.phase() === 'leader_peek' && st.phase === 'team_guess' && st.clue) {
          this.clue.set(st.clue);
          this.clueDraftText = st.clue;
          this.phase.set('team_guess');
        }
        // Movimiento del dial en vivo por parte de un jugador del equipo activo
        if (this.phase() === 'team_guess' && typeof st.dialValue === 'number') {
          if (Math.abs(st.dialValue - this.dialValue()) > 0.2) {
            this.dialValue.set(st.dialValue);
          }
        }
        // Contra-predicción rival enviada desde un móvil
        if (this.phase() === 'counter_guess' && st.phase === 'pre_reveal') {
          this.rivalGuess.set(st.rivalGuess);
          this.phase.set('pre_reveal');
        }
      }

      if (this.currentCard() && this.phase() !== 'setup_round') {
        this.syncPsychicSecretToRemote();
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
      await this.remoteRoomService.endRoom(this.remoteRoomId()!, null);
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
