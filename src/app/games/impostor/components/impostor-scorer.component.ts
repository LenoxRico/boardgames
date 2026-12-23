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
  RemoteImpostorPlayerSecret,
  RemoteImpostorState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  IMPOSTOR_CATEGORY_LABELS,
  ImpostorCategory,
  ImpostorWordPair,
} from '../impostor.words';
import {
  ImpostorClueEntry,
  ImpostorConfig,
  ImpostorEngine,
  ImpostorRoundInput,
  ImpostorRoundOutcome,
  assignImpostorIds,
  buildRoundInputsFromOutcome,
  calculateRoundOutcome,
  getCategoryLabel,
  getEffectiveImpostorCount,
  getWordInitialLetter,
  isLastChanceGuessCorrect,
  pickRandomWordPair,
  rankImpostorPlayers,
  shuffleList,
  tallyVotes,
} from '../impostor.engine';

type ScorerPhase =
  | 'setup_round'
  | 'reveal_local'
  | 'clues'
  | 'voting'
  | 'last_chance'
  | 'round_result';

@Component({
  selector: 'app-impostor-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="impostor-scorer">
      <!-- BARRA SUPERIOR: RONDA, SALA REMOTA Y ACCIONES -->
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
            <span class="mode-pill">
              {{ gameMode() === 'infiltrated' ? '🎭 Palabra diferente' : '🕵️ Clásico' }}
            </span>
          </div>

          <div class="status-right">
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
        </div>

        <!-- Mini Scoreboard de Jugadores -->
        <div class="mini-scoreboard">
          @for (item of rankings(); track item.playerId; let i = $index) {
            @let p = getPlayerById(item.playerId);
            @let rInfo = getRemotePlayerInfo(item.playerId);
            <div
              class="score-chip"
              [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
              [class.is-master]="item.playerId === masterPlayerId()"
            >
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
              @if (remoteRoomId()) {
                <span
                  class="chip-conn-dot"
                  [class.connected]="!!rInfo?.claimedByUid || rInfo?.isLocalOnly || rInfo?.isMaster"
                  [title]="
                    rInfo?.isMaster
                      ? 'Anfitrión'
                      : rInfo?.isLocalOnly
                        ? 'En mesa (Local)'
                        : rInfo?.claimedByUid
                          ? 'Conectado'
                          : 'Esperando conexión'
                  "
                ></span>
              }
            </div>
          }
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARAR RONDA -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_round') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Preparación • Ronda {{ currentRoundDisplay() }}</span>
            <h2 class="phase-title">¿Listos para repartir roles?</h2>
            <p class="phase-subtitle">
              @if (effectiveImpostorCount() === 1) {
                Habrá <strong>1 impostor</strong> infiltrado entre {{ match().players.length }} jugadores.
              } @else {
                Habrá <strong>{{ effectiveImpostorCount() }} impostores</strong> entre {{ match().players.length }} jugadores.
              }
            </p>
          </div>

          <!-- Selector rápido de categoría para esta ronda -->
          <div class="setup-field-box">
            <label class="field-label">Categoría de la palabra secreta</label>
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

          <div class="round-config-summary">
            <div class="summary-pill">
              <span class="material-symbols-outlined">record_voice_over</span>
              <span>{{ clueMode() === 'written' ? 'Pistas escritas' : 'Pistas habladas' }} ({{ clueRounds() }} {{ clueRounds() === 1 ? 'vuelta' : 'vueltas' }})</span>
            </div>
            <div class="summary-pill">
              <span class="material-symbols-outlined">lightbulb</span>
              <span>Ayuda: {{ hintLabel() }}</span>
            </div>
            <div class="summary-pill">
              <span class="material-symbols-outlined">psychology</span>
              <span>Última oportunidad: {{ allowLastChance() ? 'ON' : 'OFF' }}</span>
            </div>
            <div class="summary-pill">
              <span class="material-symbols-outlined">timer</span>
              <span>Debate: {{ formatTime(debateDuration()) }}</span>
            </div>
          </div>

          @if (remoteRoomId() && connectedRemoteCount() < match().players.length - localOnlyCount()) {
            <div class="info-banner-warn">
              <span class="material-symbols-outlined">info</span>
              <span>
                Faltan jugadores por conectarse a la sala. Puedes esperarlos en <strong>"Sala #{{ remoteRoomId() }}"</strong> o marcarlos como <em>En Mesa</em>.
              </span>
            </div>
          }

          <button type="button" class="btn-primary-hero" (click)="dealNewRound()">
            <span class="material-symbols-outlined">style</span>
            <span>Repartir Roles y Palabras</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: REVELAR ROLES (LOCAL / PASS-AND-PLAY) -->
      <!-- ============================================================ -->
      @if (phase() === 'reveal_local') {
        @let currentRevealId = localRevealQueue()[localRevealIndex()];
        @let currentPlayer = getPlayerById(currentRevealId);
        <div class="phase-card reveal-phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">
              Turno secreto {{ localRevealIndex() + 1 }} / {{ localRevealQueue().length }}
            </span>
            <h2 class="phase-title">Pasa el teléfono a</h2>
            <div class="target-player-spotlight">{{ currentPlayer?.name }}</div>
            <p class="phase-subtitle">
              Asegúrate de que nadie más esté mirando la pantalla antes de revelar tu tarjeta.
            </p>
          </div>

          @if (!isLocalCardRevealed()) {
            <button type="button" class="secret-cover-card" (click)="isLocalCardRevealed.set(true)">
              <span class="cover-icon">🤫</span>
              <strong>Toca para revelar tu rol secreto</strong>
              <span class="cover-sub">Solo {{ currentPlayer?.name }} debe ver esto</span>
            </button>
          } @else {
            @let secret = buildSecretDataForPlayer(currentRevealId);
            <div
              class="secret-role-card"
              [class.is-impostor]="secret.visibleRole === 'impostor'"
              [class.is-civilian]="secret.visibleRole === 'civilian'"
              [class.is-unknown]="secret.visibleRole === 'unknown'"
            >
              @if (secret.visibleRole === 'impostor') {
                <span class="role-emoji">🕵️</span>
                <span class="role-tag impostor-tag">ERES EL IMPOSTOR</span>
                <p class="role-desc">
                  No conoces la palabra secreta. Escucha las pistas de los demás y finge que la sabes.
                </p>
                @if (secret.hintCategory || secret.hintLetter) {
                  <div class="hints-row">
                    @if (secret.hintCategory) {
                      <span class="hint-chip">
                        {{ secret.categoryEmoji }} Categoría: <strong>{{ secret.hintCategory }}</strong>
                      </span>
                    }
                    @if (secret.hintLetter) {
                      <span class="hint-chip">
                        🔤 Empieza por: <strong>{{ secret.hintLetter }}</strong>
                      </span>
                    }
                  </div>
                } @else {
                  <div class="hints-row">
                    <span class="hint-chip muted">Sin ayudas activas</span>
                  </div>
                }
              } @else {
                <span class="role-emoji">{{ secret.categoryEmoji }}</span>
                <span class="role-tag" [class.civilian-tag]="secret.visibleRole === 'civilian'">
                  {{ secret.visibleRole === 'unknown' ? 'TU PALABRA SECRETA' : 'ERES CIVIL' }}
                </span>
                <div class="secret-word-display">{{ secret.displayWord }}</div>
                <span class="secret-category-sub">
                  Categoría: {{ secret.categoryLabel }}
                </span>
                @if (secret.visibleRole === 'unknown') {
                  <p class="role-desc-mini">
                    Modo Palabra Diferente: ¡presta atención a si tu palabra encaja con las pistas!
                  </p>
                }
              }
            </div>

            <button type="button" class="btn-primary-hero" (click)="advanceLocalReveal()">
              <span class="material-symbols-outlined">visibility_off</span>
              <span>
                {{
                  localRevealIndex() + 1 < localRevealQueue().length
                    ? 'Ocultar y Pasar al Siguiente'
                    : 'Ocultar y Comenzar Pistas'
                }}
              </span>
            </button>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: PISTAS Y DEBATE -->
      <!-- ============================================================ -->
      @if (phase() === 'clues') {
        <!-- Tarjeta plegable para que el Master consulte su rol secreto en sala remota -->
        @if (remoteRoomId() && masterPlayerId()) {
          <div class="master-secret-peek">
            <button
              type="button"
              class="btn-peek-toggle"
              (click)="showMasterSecretInClues.update((v) => !v)"
            >
              <span class="material-symbols-outlined">
                {{ showMasterSecretInClues() ? 'visibility_off' : 'visibility' }}
              </span>
              <span>
                {{ showMasterSecretInClues() ? 'Ocultar mi rol secreto' : 'Ver mi rol secreto (' + (getPlayerById(masterPlayerId()!)?.name || 'Anfitrión') + ')' }}
              </span>
            </button>

            @if (showMasterSecretInClues()) {
              @let mSecret = buildSecretDataForPlayer(masterPlayerId()!);
              <div
                class="secret-role-card compact"
                [class.is-impostor]="mSecret.visibleRole === 'impostor'"
                [class.is-civilian]="mSecret.visibleRole === 'civilian'"
                [class.is-unknown]="mSecret.visibleRole === 'unknown'"
              >
                @if (mSecret.visibleRole === 'impostor') {
                  <strong>🕵️ ERES EL IMPOSTOR</strong>
                  <div class="hints-row">
                    @if (mSecret.hintCategory) {
                      <span class="hint-chip">{{ mSecret.categoryEmoji }} {{ mSecret.hintCategory }}</span>
                    }
                    @if (mSecret.hintLetter) {
                      <span class="hint-chip">🔤 {{ mSecret.hintLetter }}</span>
                    }
                  </div>
                } @else {
                  <span class="secret-category-sub">{{ mSecret.categoryEmoji }} {{ mSecret.categoryLabel }}</span>
                  <div class="secret-word-display compact">{{ mSecret.displayWord }}</div>
                }
              </div>
            }
          </div>
        }

        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <div class="phase-top-row">
              <span class="phase-badge">
                Fase de Pistas • Vuelta {{ currentClueRound() }} / {{ clueRounds() }}
              </span>
              @if (currentWordPair(); as wp) {
                <span class="category-mini-pill">
                  {{ getCategoryEmoji(wp.category) }} {{ getCategoryText(wp.category) }}
                </span>
              }
            </div>
            <h2 class="phase-title">
              {{ clueMode() === 'written' ? 'Escriban una pista' : 'Den una pista en voz alta' }}
            </h2>
            @if (activeCluePlayerId()) {
              <p class="phase-subtitle">
                Turno de <strong>{{ getPlayerById(activeCluePlayerId()!)?.name }}</strong>
              </p>
            } @else {
              <p class="phase-subtitle">
                ¡Todas las pistas listas! Debatan y pasen a votación.
              </p>
            }
          </div>

          <!-- Cronómetro de Debate -->
          <div class="timer-bar">
            <div class="timer-display" [class.timer-low]="timerRemaining() <= 15 && timerRunning()">
              <span class="material-symbols-outlined">timer</span>
              <span class="tabular-nums">{{ formatTime(timerRemaining()) }}</span>
            </div>
            <div class="timer-controls">
              <button type="button" class="btn-timer-ctrl" (click)="toggleTimer()">
                <span class="material-symbols-outlined">{{ timerRunning() ? 'pause' : 'play_arrow' }}</span>
                <span>{{ timerRunning() ? 'Pausar' : 'Iniciar' }}</span>
              </button>
              <button type="button" class="btn-timer-ctrl" (click)="addTimerSeconds(30)">+30s</button>
              <button type="button" class="btn-timer-ctrl" (click)="resetTimer()">
                <span class="material-symbols-outlined">restart_alt</span>
              </button>
            </div>
          </div>

          <!-- Orden de Turnos -->
          <div class="turn-order-strip">
            @for (pid of turnOrder(); track pid; let idx = $index) {
              @let p = getPlayerById(pid);
              @let isActive = pid === activeCluePlayerId();
              <div class="turn-order-chip" [class.active]="isActive">
                <span class="order-num">{{ idx + 1 }}</span>
                <span>{{ p?.name }}</span>
              </div>
            }
          </div>

          <!-- Input para pistas escritas -->
          @if (clueMode() === 'written' && activeCluePlayerId()) {
            @if (canMasterTypeClueFor(activeCluePlayerId()!)) {
              <div class="clue-input-box">
                <input
                  type="text"
                  class="clue-text-input"
                  [(ngModel)]="clueDraftText"
                  [placeholder]="'Pista de ' + (getPlayerById(activeCluePlayerId()!)?.name || 'jugador') + ' (1 palabra)...'"
                  maxlength="40"
                  (keyup.enter)="submitActiveClue()"
                />
                <button
                  type="button"
                  class="btn-send-clue"
                  [disabled]="!clueDraftText.trim()"
                  (click)="submitActiveClue()"
                >
                  <span class="material-symbols-outlined">send</span>
                  <span>Enviar</span>
                </button>
              </div>
            } @else {
              <div class="waiting-clue-banner">
                <span class="loading-spinner"></span>
                <span>
                  Esperando la pista escrita de <strong>{{ getPlayerById(activeCluePlayerId()!)?.name }}</strong> desde su móvil...
                </span>
                <button type="button" class="btn-skip-turn" (click)="advanceClueTurn()">Saltar</button>
              </div>
            }
          }

          <!-- Tablero de Pistas Escritas -->
          @if (clues().length > 0) {
            <div class="clues-board">
              @for (entry of clues(); track entry.id) {
                <div class="clue-bubble-row">
                  <div class="clue-meta">
                    <span class="clue-player">{{ entry.playerName }}</span>
                    <span class="clue-lap">V{{ entry.clueRound }}</span>
                  </div>
                  <div class="clue-text-val">"{{ entry.text }}"</div>
                </div>
              }
            </div>
          }

          <!-- Controles de avance -->
          <div class="phase-actions-row">
            @if (clueMode() === 'spoken' && activeCluePlayerId()) {
              <button type="button" class="btn-secondary-pill" (click)="advanceClueTurn()">
                <span class="material-symbols-outlined">skip_next</span>
                <span>Siguiente Turno</span>
              </button>
            }
            <button type="button" class="btn-primary-hero" (click)="goToVoting()">
              <span class="material-symbols-outlined">how_to_vote</span>
              <span>Ir a Votación</span>
            </button>
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: VOTACIÓN SECRETA -->
      <!-- ============================================================ -->
      @if (phase() === 'voting') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Votación</span>
            <h2 class="phase-title">¿Quién es El Impostor?</h2>
            @if (remoteRoomId()) {
              <p class="phase-subtitle">
                {{ votedCount() }} / {{ match().players.length }} jugadores han emitido su voto secreto.
              </p>
            } @else {
              <p class="phase-subtitle">
                Elige votación secreta pasando el móvil o acusación directa a mano alzada.
              </p>
            }
          </div>

          <!-- Pistas visibles de referencia -->
          @if (clues().length > 0) {
            <div class="clues-recap-strip">
              @for (entry of clues(); track entry.id) {
                <span class="recap-chip">
                  <strong>{{ entry.playerName }}:</strong> {{ entry.text }}
                </span>
              }
            </div>
          }

          <!-- Modo Remoto: progreso + votos de jugadores locales / master -->
          @if (remoteRoomId()) {
            <div class="vote-progress-grid">
              @for (p of match().players; track p.id) {
                @let hasVoted = isPlayerVoted(p.id);
                <div class="vote-status-chip" [class.done]="hasVoted">
                  <span class="material-symbols-outlined">{{ hasVoted ? 'check_circle' : 'hourglass_empty' }}</span>
                  <span>{{ p.name }}</span>
                </div>
              }
            </div>

            <!-- Votos que deben registrarse en el dispositivo del Master -->
            @for (voterId of localVotersInRemote(); track voterId) {
              @if (!isPlayerVoted(voterId)) {
                <div class="local-ballot-box">
                  <span class="ballot-label">
                    🗳️ Voto de <strong>{{ getPlayerById(voterId)?.name }}</strong>:
                  </span>
                  <div class="vote-buttons-grid">
                    @for (candidate of match().players; track candidate.id) {
                      @if (candidate.id !== voterId) {
                        <button
                          type="button"
                          class="btn-vote-candidate"
                          (click)="castRemoteOrMasterVote(voterId, candidate.id)"
                        >
                          <span>{{ candidate.name }}</span>
                        </button>
                      }
                    }
                  </div>
                </div>
              }
            }

            <button
              type="button"
              class="btn-primary-hero"
              [class.highlight-ready]="votedCount() >= match().players.length"
              (click)="closeVotingAndEvaluate()"
            >
              <span class="material-symbols-outlined">gavel</span>
              <span>
                {{
                  votedCount() >= match().players.length
                    ? 'Revelar Resultado de la Votación'
                    : 'Cerrar Votación y Revelar (' + votedCount() + '/' + match().players.length + ')'
                }}
              </span>
            </button>
          } @else {
            <!-- Modo Local: selector entre Votación Secreta o Rápida -->
            <div class="voting-mode-toggle">
              <button
                type="button"
                class="toggle-tab"
                [class.active]="localVotingMode() === 'secret'"
                (click)="setLocalVotingMode('secret')"
              >
                🤫 Votación secreta
              </button>
              <button
                type="button"
                class="toggle-tab"
                [class.active]="localVotingMode() === 'direct'"
                (click)="setLocalVotingMode('direct')"
              >
                ✋ Votación rápida
              </button>
            </div>

            @if (localVotingMode() === 'direct') {
              <div class="vote-buttons-grid large">
                @for (p of match().players; track p.id) {
                  <button
                    type="button"
                    class="btn-vote-candidate large"
                    (click)="resolveDirectAccusation(p.id)"
                  >
                    <span class="vote-emoji">👉</span>
                    <span>Acusar a <strong>{{ p.name }}</strong></span>
                  </button>
                }
                <button
                  type="button"
                  class="btn-vote-candidate large tie-btn"
                  (click)="resolveDirectAccusation(null)"
                >
                  <span class="vote-emoji">⚖️</span>
                  <span>Empate / No expulsar</span>
                </button>
              </div>
            } @else {
              @let voterId = match().players[localVoteIndex()]?.id;
              @if (voterId) {
                <div class="local-ballot-box">
                  <div class="ballot-header">
                    <span class="phase-badge">Voto {{ localVoteIndex() + 1 }} / {{ match().players.length }}</span>
                    <h3>Pasa el móvil a <strong>{{ getPlayerById(voterId)?.name }}</strong></h3>
                  </div>

                  @if (!isLocalBallotUnlocked()) {
                    <button type="button" class="secret-cover-card mini" (click)="isLocalBallotUnlocked.set(true)">
                      <span>🗳️ Toca para votar en secreto</span>
                    </button>
                  } @else {
                    <div class="vote-buttons-grid">
                      @for (candidate of match().players; track candidate.id) {
                        @if (candidate.id !== voterId) {
                          <button
                            type="button"
                            class="btn-vote-candidate"
                            (click)="castLocalSecretVote(voterId, candidate.id)"
                          >
                            <span>{{ candidate.name }}</span>
                          </button>
                        }
                      }
                    </div>
                  }
                </div>
              }
            }
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 5: ÚLTIMA OPORTUNIDAD DEL IMPOSTOR -->
      <!-- ============================================================ -->
      @if (phase() === 'last_chance') {
        <div class="phase-card last-chance-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge danger-badge">⚡ Última Oportunidad</span>
            <h2 class="phase-title">
              ¡Atraparon a {{ getPlayerById(accusedPlayerId()!)?.name }}!
            </h2>
            <p class="phase-subtitle">
              Era el <strong>Impostor</strong>, pero tiene un último intento para adivinar la palabra secreta y robar la ronda (+3 pts).
            </p>
          </div>

          @if (lastChanceGuessSubmitted()) {
            <div class="guess-review-box">
              <span class="review-label">Intento del Impostor:</span>
              <div class="guess-submitted-word">"{{ lastChanceGuess() }}"</div>
              <div class="secret-compare-hint">
                Palabra secreta real: <strong>{{ currentWordPair()?.word }}</strong>
              </div>
              <div class="review-actions">
                <button
                  type="button"
                  class="btn-resolve-win"
                  (click)="finalizeLastChance(true)"
                >
                  ✅ Aceptar (Adivinó +3 pts)
                </button>
                <button
                  type="button"
                  class="btn-resolve-fail"
                  (click)="finalizeLastChance(false)"
                >
                  ❌ Rechazar (Ganan Civiles +2 pts)
                </button>
              </div>
            </div>
          } @else {
            <div class="clue-input-box">
              <input
                type="text"
                class="clue-text-input"
                [(ngModel)]="lastChanceDraftText"
                placeholder="Escribe la palabra que cree el impostor..."
                (keyup.enter)="submitLastChanceFromMaster()"
              />
              <button
                type="button"
                class="btn-send-clue"
                [disabled]="!lastChanceDraftText.trim()"
                (click)="submitLastChanceFromMaster()"
              >
                <span>Comprobar</span>
              </button>
            </div>
            @if (remoteRoomId() && !isPlayerLocalOnlyOrMaster(accusedPlayerId()!)) {
              <p class="waiting-sub-note">
                El impostor también puede escribir su respuesta directamente desde su móvil.
              </p>
            }
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 6: RESULTADO DE LA RONDA -->
      <!-- ============================================================ -->
      @if (phase() === 'round_result' && currentOutcome(); as outcome) {
        <div class="phase-card result-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="result-hero" [class.civilians-won]="outcome.winnerSide === 'civilians'">
            <span class="result-emoji">
              {{
                outcome.winnerSide === 'civilians'
                  ? '🛡️'
                  : outcome.winnerSide === 'impostor_guessed'
                    ? '🔥'
                    : '🕵️'
              }}
            </span>
            <h2 class="result-title">
              {{
                outcome.winnerSide === 'civilians'
                  ? '¡Ganan los Civiles!'
                  : outcome.winnerSide === 'impostor_guessed'
                    ? '¡Robo del Impostor!'
                    : '¡Gana el Impostor!'
              }}
            </h2>
            <p class="result-reason">{{ outcome.reason }}</p>
          </div>

          <div class="reveal-words-box">
            <div class="word-reveal-item">
              <span class="w-label">Palabra Secreta</span>
              <span class="w-value">{{ currentWordPair()?.word }}</span>
              <span class="w-cat">{{ getCategoryEmoji(currentWordPair()?.category) }} {{ getCategoryText(currentWordPair()?.category) }}</span>
            </div>
            @if (gameMode() === 'infiltrated' && currentWordPair()?.infiltrateWord) {
              <div class="word-reveal-item infiltrate">
                <span class="w-label">Palabra del Infiltrado</span>
                <span class="w-value">{{ currentWordPair()?.infiltrateWord }}</span>
              </div>
            }
          </div>

          <div class="impostors-reveal-row">
            <span class="imp-label">🕵️ Impostor(es) de la ronda:</span>
            <div class="imp-chips">
              @for (impId of impostorIds(); track impId) {
                <span class="imp-chip">{{ getPlayerById(impId)?.name }}</span>
              }
            </div>
          </div>

          @if (lastChanceGuess()) {
            <div class="last-chance-recap">
              Intento de Última Oportunidad: <strong>"{{ lastChanceGuess() }}"</strong> —
              <span>{{ outcome.lastChanceSuccess ? '¡CORRECTO!' : 'Incorrecto' }}</span>
            </div>
          }

          <!-- Desglose de puntos y votos -->
          <div class="round-breakdown-list">
            @for (p of match().players; track p.id) {
              @let isImp = impostorIds().includes(p.id);
              @let pts = outcome.pointsByPlayer[p.id] ?? 0;
              @let votesOnPlayer = currentVoteCounts()[p.id] ?? 0;
              <div class="breakdown-row" [class.is-imp]="isImp">
                <div class="b-left">
                  <span class="b-role-icon">{{ isImp ? '🕵️' : '🛡️' }}</span>
                  <div>
                    <div class="b-name">{{ p.name }}</div>
                    <div class="b-sub">
                      {{ isImp ? 'Impostor' : 'Civil' }}
                      @if (votesOnPlayer > 0) {
                        • {{ votesOnPlayer }} {{ votesOnPlayer === 1 ? 'voto' : 'votos' }}
                      }
                      @if (votes()[p.id]; as votedFor) {
                        • votó por {{ getPlayerById(votedFor)?.name }}
                      }
                    </div>
                  </div>
                </div>
                <span class="b-pts" [class.positive]="pts > 0">+{{ pts }} pts</span>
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

      <!-- Acciones secundarias -->
      <div class="secondary-footer">
        <button type="button" class="btn-abandon" (click)="askToAbandonMatch()">
          <span class="material-symbols-outlined">exit_to_app</span>
          <span>Finalizar Partida</span>
        </button>
      </div>

      <!-- ============================================================ -->
      <!-- MODAL DE RESULTADOS FINALES -->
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
              <span class="results-sub">Ranking final de El Impostor</span>
            </div>

            <div class="results-podium">
              @for (item of rankings(); track item.playerId) {
                <div class="podium-row" [class.winner-row]="item.rank === 1">
                  <div class="podium-left">
                    <span class="medal-icon">
                      {{ item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : item.rank + 'º' }}
                    </span>
                    <div>
                      <div class="podium-name">{{ getPlayerById(item.playerId)?.name }}</div>
                      <div class="podium-stats-sub">
                        🕵️ {{ item.winsAsImpostor }} • 🛡️ {{ item.winsAsCivilian }} rondas ganadas
                      </div>
                    </div>
                  </div>
                  <span class="podium-score tabular-nums">{{ item.totalPoints }} pts</span>
                </div>
              }
            </div>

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
      <!-- MODAL: SALA MULTIJUGADOR REMOTA (IGUAL QUE HITSTER) -->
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
            <button
              type="button"
              class="remote-room-close-btn"
              (click)="closeRemoteRoomModal()"
              aria-label="Cerrar modal"
            >
              <span class="material-symbols-outlined">close</span>
            </button>

            <div class="remote-modal-header">
              <div class="modal-icon-badge">
                <span class="material-symbols-outlined">cell_tower</span>
              </div>
              <div>
                <h3 class="modal-title">Sala Multijugador Remota</h3>
                <span class="modal-subtitle">
                  Cada jugador recibe su rol secreto en su propio móvil
                </span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                <span class="material-symbols-outlined">warning</span>
                <div>
                  <strong>Firebase no está configurado</strong>
                  <p>
                    Configura tus credenciales en <code>src/environments/firebase.config.ts</code> para habilitar salas remotas.
                  </p>
                </div>
              </div>
            } @else if (!remoteRoomId()) {
              <div class="room-setup-prompt">
                <ul class="room-features-list">
                  <li><strong>🔒 Rol privado anti-spoilers:</strong> cada jugador ve únicamente su palabra o rol de Impostor.</li>
                  <li><strong>💬 Pistas en vivo:</strong> pistas habladas o escritas sincronizadas en tiempo real.</li>
                  <li><strong>🗳️ Votación secreta:</strong> cada móvil vota y el anfitrión revela el veredicto.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala El Impostor" class="room-qr-img" />
                  } @else {
                    <div class="qr-loading">Generando QR...</div>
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

                <!-- Selector del jugador Anfitrión (Master) -->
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

                <!-- Lista de jugadores conectados -->
                <div class="room-players-list">
                  @for (p of match().players; track p.id) {
                    @let rInfo = getRemotePlayerInfo(p.id);
                    @let isMaster = p.id === masterPlayerId();
                    <div class="room-player-row">
                      <div class="rp-info">
                        <span class="rp-name">{{ p.name }}</span>
                        <span
                          class="rp-status"
                          [class.ok]="isMaster || !!rInfo?.claimedByUid || rInfo?.isLocalOnly"
                        >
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

                @if (remoteRoomError()) {
                  <div class="room-error-banner">{{ remoteRoomError() }}</div>
                }

                <button
                  type="button"
                  class="btn-primary-hero"
                  (click)="startFromRoomModal()"
                >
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
    .impostor-scorer {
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
      opacity: 0.55;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
      flex-wrap: wrap;
      margin-bottom: var(--space-sm);
    }

    .status-left {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(239, 68, 68, 0.2);
      color: #fca5a5;
      border: 1px solid rgba(239, 68, 68, 0.35);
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

    .mini-scoreboard {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 2px;
    }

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

    .score-chip.is-leader {
      border-color: rgba(245, 158, 11, 0.55);
      background: rgba(245, 158, 11, 0.12);
    }

    .chip-rank {
      font-weight: 800;
      color: var(--color-text-muted);
    }

    .chip-name {
      font-weight: 700;
      color: var(--color-text-primary);
    }

    .chip-pts {
      font-weight: 800;
      color: #f43f5e;
    }

    .chip-conn-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: rgba(148, 163, 184, 0.5);
    }

    .chip-conn-dot.connected {
      background: #10b981;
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
      background: rgba(244, 63, 94, 0.18);
      color: #fb7185;
    }

    .phase-badge.danger-badge {
      background: rgba(245, 158, 11, 0.25);
      color: #fbbf24;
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
      margin: 4px 0 0;
      font-size: 24px;
      font-weight: 900;
      color: var(--color-text-primary);
    }

    .phase-subtitle {
      margin: 0;
      font-size: 14px;
      color: var(--color-text-secondary);
    }

    .setup-field-box {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .field-label {
      font-size: 12px;
      font-weight: 800;
      color: var(--color-text-secondary);
      text-transform: uppercase;
    }

    .category-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .cat-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 7px 12px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-default);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .cat-chip.active {
      background: rgba(244, 63, 94, 0.22);
      border-color: #f43f5e;
      color: #ffffff;
    }

    .round-config-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 8px;
    }

    .summary-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 10px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .summary-pill .material-symbols-outlined {
      font-size: 18px;
      color: #f43f5e;
    }

    .info-banner-warn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.4);
      color: var(--color-text-primary);
      font-size: 12px;
    }

    .btn-primary-hero {
      width: 100%;
      min-height: 50px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f43f5e, #8b5cf6);
      color: #ffffff;
      font-size: 15px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(244, 63, 94, 0.3);
    }

    .btn-primary-hero.highlight-ready {
      background: linear-gradient(135deg, #10b981, #059669);
    }

    .btn-secondary-pill {
      min-height: 46px;
      padding: 0 18px;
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

    /* Revelado local */
    .reveal-phase-card {
      align-items: center;
      text-align: center;
    }

    .target-player-spotlight {
      font-size: 32px;
      font-weight: 900;
      color: #f43f5e;
      margin: 4px 0;
    }

    .secret-cover-card {
      width: 100%;
      min-height: 220px;
      border-radius: var(--radius-xl);
      border: 2px dashed rgba(244, 63, 94, 0.55);
      background: rgba(15, 23, 42, 0.6);
      color: var(--color-text-primary);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      cursor: pointer;
      padding: var(--space-lg);
    }

    .secret-cover-card.mini {
      min-height: 110px;
      font-size: 15px;
      font-weight: 800;
    }

    .cover-icon {
      font-size: 52px;
    }

    .cover-sub {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .secret-role-card {
      width: 100%;
      border-radius: var(--radius-xl);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      border: 2px solid var(--color-border-default);
      box-sizing: border-box;
      text-align: center;
    }

    .secret-role-card.compact {
      padding: var(--space-md);
      margin-top: 8px;
    }

    .secret-role-card.is-impostor {
      background: linear-gradient(135deg, rgba(239, 68, 68, 0.25), rgba(127, 29, 29, 0.35));
      border-color: #ef4444;
    }

    .secret-role-card.is-civilian {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(6, 78, 59, 0.3));
      border-color: #10b981;
    }

    .secret-role-card.is-unknown {
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.22), rgba(30, 27, 75, 0.4));
      border-color: #8b5cf6;
    }

    .role-emoji {
      font-size: 48px;
    }

    .role-tag {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      padding: 4px 12px;
      border-radius: var(--radius-full);
      background: rgba(139, 92, 246, 0.3);
      color: #ddd6fe;
    }

    .role-tag.impostor-tag {
      background: #ef4444;
      color: #ffffff;
    }

    .role-tag.civilian-tag {
      background: #10b981;
      color: #052e16;
    }

    .secret-word-display {
      font-size: 32px;
      font-weight: 900;
      color: var(--color-text-primary);
      letter-spacing: -0.5px;
    }

    .secret-word-display.compact {
      font-size: 24px;
    }

    .secret-category-sub {
      font-size: 13px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .role-desc,
    .role-desc-mini {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--color-text-secondary);
      max-width: 420px;
    }

    .hints-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 4px;
    }

    .hint-chip {
      padding: 5px 12px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.3);
      font-size: 12px;
      color: var(--color-text-primary);
    }

    .hint-chip.muted {
      opacity: 0.7;
    }

    /* Peek del Master */
    .master-secret-peek {
      display: flex;
      flex-direction: column;
    }

    .btn-peek-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      border: 1px solid rgba(139, 92, 246, 0.5);
      background: rgba(139, 92, 246, 0.14);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
    }

    /* Timer */
    .timer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      flex-wrap: wrap;
    }

    .timer-display {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 22px;
      font-weight: 900;
      color: var(--color-text-primary);
    }

    .timer-display.timer-low {
      color: #ef4444;
    }

    .timer-controls {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .btn-timer-ctrl {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 6px 10px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    /* Turn order */
    .turn-order-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .turn-order-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .turn-order-chip.active {
      border-color: #f43f5e;
      background: rgba(244, 63, 94, 0.2);
      color: var(--color-text-primary);
    }

    .order-num {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 900;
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
      font-family: inherit;
    }

    .btn-send-clue {
      min-height: 46px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-md);
      background: #f43f5e;
      color: #ffffff;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }

    .btn-send-clue:disabled {
      opacity: 0.5;
    }

    .waiting-clue-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border-radius: var(--radius-md);
      background: rgba(139, 92, 246, 0.14);
      border: 1px dashed rgba(139, 92, 246, 0.45);
      font-size: 13px;
    }

    .btn-skip-turn {
      margin-left: auto;
      padding: 4px 10px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container);
      color: var(--color-text-secondary);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }

    .clues-board {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 260px;
      overflow-y: auto;
    }

    .clue-bubble-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
    }

    .clue-meta {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .clue-player {
      font-size: 13px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .clue-lap {
      font-size: 10px;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(139, 92, 246, 0.25);
      color: #c4b5fd;
    }

    .clue-text-val {
      font-size: 14px;
      font-weight: 700;
      color: #fb7185;
    }

    .phase-actions-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .phase-actions-row .btn-primary-hero {
      flex: 1;
      min-width: 200px;
    }

    /* Votación */
    .clues-recap-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .recap-chip {
      font-size: 12px;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    .vote-progress-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .vote-status-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 12px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .vote-status-chip.done {
      background: rgba(16, 185, 129, 0.18);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .vote-status-chip .material-symbols-outlined {
      font-size: 16px;
    }

    .local-ballot-box {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
    }

    .ballot-header h3 {
      margin: 4px 0 0;
      font-size: 18px;
    }

    .ballot-label {
      font-size: 14px;
      color: var(--color-text-primary);
    }

    .vote-buttons-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 8px;
    }

    .vote-buttons-grid.large {
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    }

    .btn-vote-candidate {
      padding: 12px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }

    .btn-vote-candidate:hover {
      border-color: #f43f5e;
      background: rgba(244, 63, 94, 0.14);
    }

    .btn-vote-candidate.tie-btn {
      border-style: dashed;
      color: var(--color-text-secondary);
    }

    .voting-mode-toggle {
      display: flex;
      gap: 6px;
      background: var(--color-surface-container-high);
      padding: 4px;
      border-radius: var(--radius-md);
    }

    .toggle-tab {
      flex: 1;
      padding: 8px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--color-text-secondary);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    .toggle-tab.active {
      background: rgba(244, 63, 94, 0.25);
      color: #ffffff;
    }

    /* Última oportunidad */
    .guess-review-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      text-align: center;
    }

    .review-label {
      font-size: 12px;
      color: var(--color-text-secondary);
      text-transform: uppercase;
      font-weight: 800;
    }

    .guess-submitted-word {
      font-size: 28px;
      font-weight: 900;
      color: #fbbf24;
    }

    .secret-compare-hint {
      font-size: 14px;
      color: var(--color-text-secondary);
    }

    .review-actions {
      display: flex;
      gap: 10px;
      width: 100%;
      flex-wrap: wrap;
    }

    .btn-resolve-win,
    .btn-resolve-fail {
      flex: 1;
      min-height: 46px;
      border: none;
      border-radius: var(--radius-md);
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      color: #ffffff;
    }

    .btn-resolve-win {
      background: #f59e0b;
      color: #0f172a;
    }

    .btn-resolve-fail {
      background: #10b981;
      color: #052e16;
    }

    .waiting-sub-note {
      margin: 0;
      font-size: 12px;
      color: var(--color-text-secondary);
      text-align: center;
    }

    /* Resultado */
    .result-hero {
      text-align: center;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid rgba(239, 68, 68, 0.4);
    }

    .result-hero.civilians-won {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.4);
    }

    .result-emoji {
      font-size: 46px;
    }

    .result-title {
      margin: 4px 0;
      font-size: 26px;
      font-weight: 900;
    }

    .result-reason {
      margin: 0;
      font-size: 14px;
      color: var(--color-text-secondary);
    }

    .reveal-words-box {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }

    .word-reveal-item {
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .word-reveal-item.infiltrate {
      border: 1px solid rgba(244, 63, 94, 0.45);
    }

    .w-label {
      font-size: 11px;
      font-weight: 800;
      color: var(--color-text-secondary);
      text-transform: uppercase;
    }

    .w-value {
      font-size: 24px;
      font-weight: 900;
      color: var(--color-text-primary);
    }

    .w-cat {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .impostors-reveal-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding: 10px 14px;
      border-radius: var(--radius-md);
      background: rgba(239, 68, 68, 0.12);
    }

    .imp-label {
      font-size: 13px;
      font-weight: 800;
      color: #fca5a5;
    }

    .imp-chips {
      display: flex;
      gap: 6px;
    }

    .imp-chip {
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: #ef4444;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
    }

    .last-chance-recap {
      font-size: 13px;
      text-align: center;
      color: var(--color-text-secondary);
    }

    .round-breakdown-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .breakdown-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
    }

    .breakdown-row.is-imp {
      border-color: rgba(239, 68, 68, 0.4);
    }

    .b-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .b-role-icon {
      font-size: 20px;
    }

    .b-name {
      font-size: 14px;
      font-weight: 800;
    }

    .b-sub {
      font-size: 11px;
      color: var(--color-text-secondary);
    }

    .b-pts {
      font-size: 14px;
      font-weight: 900;
      color: var(--color-text-muted);
    }

    .b-pts.positive {
      color: #10b981;
    }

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
      background: linear-gradient(135deg, #f43f5e, #8b5cf6);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .modal-title {
      margin: 0;
      font-size: 19px;
      font-weight: 800;
    }

    .modal-subtitle {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .room-features-list {
      margin: 0 0 var(--space-md);
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .active-room-panel {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .room-code-showcase {
      text-align: center;
      padding: 10px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
    }

    .code-label {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: var(--color-text-secondary);
    }

    .code-display {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 2px;
    }

    .code-text {
      font-size: 32px;
      font-weight: 900;
      letter-spacing: 6px;
      color: #fb7185;
    }

    .btn-copy-code {
      background: transparent;
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-sm);
      color: var(--color-text-primary);
      padding: 6px;
      cursor: pointer;
    }

    .qr-showcase-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    .room-qr-img {
      width: 190px;
      height: 190px;
      border-radius: var(--radius-md);
      background: #ffffff;
      padding: 6px;
    }

    .qr-hint {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .direct-link-row {
      display: flex;
      gap: 6px;
    }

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
      background: #f43f5e;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }

    .master-selection-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .box-title {
      font-size: 12px;
      font-weight: 800;
      color: var(--color-text-secondary);
    }

    .master-chips-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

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

    .master-chip-btn.selected {
      background: #f59e0b;
      color: #0f172a;
      border-color: #f59e0b;
    }

    .room-players-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 200px;
      overflow-y: auto;
    }

    .room-player-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
    }

    .rp-info {
      display: flex;
      flex-direction: column;
    }

    .rp-name {
      font-size: 13px;
      font-weight: 800;
    }

    .rp-status {
      font-size: 11px;
      color: var(--color-text-secondary);
    }

    .rp-status.ok {
      color: #34d399;
    }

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

    .results-header {
      text-align: center;
    }

    .trophy-badge {
      font-size: 48px;
    }

    .results-title {
      margin: 4px 0;
      font-size: 24px;
      font-weight: 900;
    }

    .results-sub {
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .results-podium {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .podium-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
    }

    .podium-row.winner-row {
      background: rgba(245, 158, 11, 0.2);
      border: 1px solid rgba(245, 158, 11, 0.5);
    }

    .podium-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .medal-icon {
      font-size: 22px;
      font-weight: 900;
      min-width: 28px;
      text-align: center;
    }

    .podium-name {
      font-size: 15px;
      font-weight: 800;
    }

    .podium-stats-sub {
      font-size: 11px;
      color: var(--color-text-secondary);
    }

    .podium-score {
      font-size: 18px;
      font-weight: 900;
      color: #fb7185;
    }

    .results-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .loading-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.25);
      border-top-color: #f43f5e;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class ImpostorScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<ImpostorConfig, ImpostorRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private remoteRoomService = inject(RemoteRoomService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private engine = new ImpostorEngine();

  readonly gameTheme = computed(() => this.registry.getGame('impostor')?.metadata?.theme);
  readonly isFirebaseConfigured = this.remoteRoomService.isConfigured;

  readonly categoryList = (Object.keys(IMPOSTOR_CATEGORY_LABELS) as ImpostorCategory[]).map(
    (key) => ({
      key,
      label: IMPOSTOR_CATEGORY_LABELS[key].label,
      emoji: IMPOSTOR_CATEGORY_LABELS[key].emoji,
    })
  );

  // Estado de configuración reactiva desde match
  readonly effectiveMatch = computed<MatchRecord<ImpostorConfig, ImpostorRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<ImpostorConfig, ImpostorRoundInput>) ||
      this.match()
    );
  });

  readonly gameMode = computed(() => this.effectiveMatch().config?.gameMode || 'classic');
  readonly requestedImpostorCount = computed(() =>
    Number(this.effectiveMatch().config?.impostorCount || 1)
  );
  readonly effectiveImpostorCount = computed(() =>
    getEffectiveImpostorCount(this.requestedImpostorCount(), this.effectiveMatch().players.length)
  );
  readonly difficulty = computed(() => this.effectiveMatch().config?.difficulty || 'all');
  readonly impostorHint = computed(() => this.effectiveMatch().config?.impostorHint || 'category');
  readonly allowLastChance = computed(
    () => this.effectiveMatch().config?.allowLastChanceGuess !== false
  );
  readonly clueMode = computed(() => this.effectiveMatch().config?.clueMode || 'spoken');
  readonly clueRounds = computed(() => Number(this.effectiveMatch().config?.clueRounds || 1));
  readonly debateDuration = computed(() =>
    Number(this.effectiveMatch().config?.debateTimerSeconds || 120)
  );
  readonly totalRoundsLimit = computed(() => Number(this.effectiveMatch().config?.totalRounds || 0));

  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  readonly rankings = computed(() => {
    const m = this.effectiveMatch();
    return rankImpostorPlayers(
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

  // Estado de la ronda actual
  phase = signal<ScorerPhase>('setup_round');
  selectedCategory = signal<ImpostorCategory>('remix');
  usedWordIds = signal<string[]>([]);
  currentWordPair = signal<ImpostorWordPair | null>(null);
  impostorIds = signal<string[]>([]);
  turnOrder = signal<string[]>([]);
  currentClueRound = signal<number>(1);
  activeCluePlayerId = signal<string | null>(null);
  clues = signal<ImpostorClueEntry[]>([]);
  clueDraftText = '';

  // Local pass-and-play reveal
  localRevealQueue = signal<string[]>([]);
  localRevealIndex = signal<number>(0);
  isLocalCardRevealed = signal<boolean>(false);
  showMasterSecretInClues = signal<boolean>(false);

  // Votación
  votes = signal<Record<string, string>>({});
  localVotingMode = signal<'secret' | 'direct'>('secret');
  localVoteIndex = signal<number>(0);
  isLocalBallotUnlocked = signal<boolean>(false);
  accusedPlayerId = signal<string | null>(null);

  // Última oportunidad
  lastChanceGuess = signal<string | null>(null);
  lastChanceGuessSubmitted = signal<boolean>(false);
  lastChanceDraftText = '';

  // Resultado
  currentOutcome = signal<ImpostorRoundOutcome | null>(null);
  currentVoteCounts = signal<Record<string, number>>({});
  showFinalResultsModal = signal<boolean>(false);

  // Timer de debate
  timerRemaining = signal<number>(120);
  timerRunning = signal<boolean>(false);
  private timerInterval?: any;
  private debateEndsAt: number | null = null;

  // Sala Remota
  showRemoteRoomModal = signal<boolean>(false);
  remoteRoomId = signal<string | null>(null);
  remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  isCreatingRoom = signal<boolean>(false);
  remoteRoomError = signal<string>('');
  qrCodeDataUrl = signal<string>('');
  copiedLinkNotice = signal<boolean>(false);
  private remoteRoomUnsub?: Unsubscribe;
  private syncedSecretsRound = new Map<string, number>();

  readonly masterPlayerId = computed<string | null>(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return this.match().players[0]?.id || null;
    return doc.masterPlayerId || doc.players?.find((p) => p.isMaster)?.id || this.match().players[0]?.id || null;
  });

  readonly connectedRemoteCount = computed(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return 0;
    return (doc.players || []).filter((p) => !!p.claimedByUid && !p.isLocalOnly).length;
  });

  readonly localOnlyCount = computed(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return this.match().players.length;
    return (doc.players || []).filter((p) => !!p.isLocalOnly).length;
  });

  readonly votedCount = computed(() => Object.keys(this.votes()).length);

  readonly localVotersInRemote = computed<string[]>(() => {
    const doc = this.remoteRoomDoc();
    if (!doc) return [];
    return this.match()
      .players.filter((p) => {
        const info = doc.players?.find((rp) => rp.id === p.id);
        return !info || info.isMaster || info.isLocalOnly || !info.claimedByUid;
      })
      .map((p) => p.id);
  });

  readonly hintLabel = computed(() => {
    switch (this.impostorHint()) {
      case 'category':
        return 'Categoría';
      case 'first_letter':
        return 'Letra inicial';
      case 'both':
        return 'Categoría + letra';
      default:
        return 'Sin ayudas';
    }
  });

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedCategory.set(m.config?.category || 'remix');
        this.timerRemaining.set(Number(m.config?.debateTimerSeconds || 120));

        try {
          const savedUsed = localStorage.getItem('impostor_used_words_' + m.id);
          if (savedUsed) {
            const parsed = JSON.parse(savedUsed);
            if (Array.isArray(parsed)) this.usedWordIds.set(parsed);
          }
          const savedRoom = localStorage.getItem('impostor_master_room_' + m.id);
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

  // ==============================================================
  // HELPERS
  // ==============================================================

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  getCategoryText(cat: ImpostorCategory | undefined): string {
    return getCategoryLabel(cat).label;
  }

  getCategoryEmoji(cat: ImpostorCategory | undefined): string {
    return getCategoryLabel(cat).emoji;
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  isPlayerVoted(playerId: string): boolean {
    return !!this.votes()[playerId];
  }

  isPlayerLocalOnlyOrMaster(playerId: string): boolean {
    const info = this.getRemotePlayerInfo(playerId);
    if (!info) return true;
    return !!info.isMaster || !!info.isLocalOnly || !info.claimedByUid;
  }

  canMasterTypeClueFor(playerId: string): boolean {
    if (!this.remoteRoomId()) return true;
    return this.isPlayerLocalOnlyOrMaster(playerId);
  }

  buildSecretDataForPlayer(playerId: string): RemoteImpostorPlayerSecret {
    const wp = this.currentWordPair()!;
    const isImp = this.impostorIds().includes(playerId);
    const isInfiltrated = this.gameMode() === 'infiltrated';
    const catMeta = getCategoryLabel(wp.category);
    const hint = this.impostorHint();

    return {
      roundNumber: this.currentRoundDisplay(),
      playerId,
      uid: this.getRemotePlayerInfo(playerId)?.claimedByUid || '',
      visibleRole: isInfiltrated ? 'unknown' : isImp ? 'impostor' : 'civilian',
      displayWord: isInfiltrated
        ? isImp
          ? wp.infiltrateWord
          : wp.word
        : isImp
          ? null
          : wp.word,
      categoryLabel: catMeta.label,
      categoryEmoji: catMeta.emoji,
      hintCategory: !isInfiltrated && isImp && (hint === 'category' || hint === 'both') ? catMeta.label : null,
      hintLetter:
        !isInfiltrated && isImp && (hint === 'first_letter' || hint === 'both')
          ? getWordInitialLetter(wp.word)
          : null,
      isDifferentWordMode: isInfiltrated,
      updatedAt: Date.now(),
    };
  }

  // ==============================================================
  // FLUJO DE RONDA
  // ==============================================================

  async dealNewRound(): Promise<void> {
    const m = this.effectiveMatch();
    const playerIds = m.players.map((p) => p.id);
    const wp = pickRandomWordPair(this.selectedCategory(), this.difficulty(), this.usedWordIds());
    const nextUsed = [...this.usedWordIds(), wp.id];
    this.usedWordIds.set(nextUsed);
    try {
      localStorage.setItem('impostor_used_words_' + m.id, JSON.stringify(nextUsed));
    } catch {}

    const assignedImpostors = assignImpostorIds(playerIds, this.requestedImpostorCount());
    const order = shuffleList(playerIds);

    this.currentWordPair.set(wp);
    this.impostorIds.set(assignedImpostors);
    this.turnOrder.set(order);
    this.currentClueRound.set(1);
    this.activeCluePlayerId.set(order[0] || null);
    this.clues.set([]);
    this.clueDraftText = '';
    this.votes.set({});
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
    this.accusedPlayerId.set(null);
    this.lastChanceGuess.set(null);
    this.lastChanceGuessSubmitted.set(false);
    this.lastChanceDraftText = '';
    this.currentOutcome.set(null);
    this.currentVoteCounts.set({});
    this.showMasterSecretInClues.set(false);
    this.resetTimer(false);
    this.syncedSecretsRound.clear();

    if (this.remoteRoomId()) {
      // En sala remota, enviamos secretos privados a todos los móviles conectados
      this.phase.set('clues');
      await this.syncAllSecretsToRemote();
      await this.syncImpostorStateToRemote('playing');

      // Si hay jugadores marcados como "En Mesa" (sin móvil y distintos del master), revelarlos localmente
      const localGuests = (this.remoteRoomDoc()?.players || [])
        .filter((p) => p.isLocalOnly && !p.isMaster)
        .map((p) => p.id);
      if (localGuests.length > 0) {
        this.localRevealQueue.set(localGuests);
        this.localRevealIndex.set(0);
        this.isLocalCardRevealed.set(false);
        this.phase.set('reveal_local');
      }
    } else {
      this.localRevealQueue.set(playerIds);
      this.localRevealIndex.set(0);
      this.isLocalCardRevealed.set(false);
      this.phase.set('reveal_local');
    }
  }

  advanceLocalReveal(): void {
    this.isLocalCardRevealed.set(false);
    if (this.localRevealIndex() + 1 < this.localRevealQueue().length) {
      this.localRevealIndex.update((i) => i + 1);
    } else {
      this.phase.set('clues');
    }
  }

  async submitActiveClue(): Promise<void> {
    const text = this.clueDraftText.trim();
    const activeId = this.activeCluePlayerId();
    if (!text || !activeId) return;

    const entry: ImpostorClueEntry = {
      id: 'clue_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      playerId: activeId,
      playerName: this.getPlayerById(activeId)?.name || 'Jugador',
      text,
      clueRound: this.currentClueRound(),
      timestamp: Date.now(),
    };

    this.clueDraftText = '';

    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitImpostorClue(this.remoteRoomId()!, entry);
    } else {
      this.clues.update((list) => [...list, entry]);
      this.advanceClueTurnLocal();
    }
  }

  advanceClueTurn(): void {
    this.advanceClueTurnLocal();
    if (this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
    }
  }

  private advanceClueTurnLocal(): void {
    const order = this.turnOrder();
    const currentId = this.activeCluePlayerId();
    if (!currentId || order.length === 0) return;

    const idx = order.indexOf(currentId);
    if (idx + 1 < order.length) {
      this.activeCluePlayerId.set(order[idx + 1]);
    } else if (this.currentClueRound() < this.clueRounds()) {
      this.currentClueRound.update((r) => r + 1);
      this.activeCluePlayerId.set(order[0]);
    } else {
      this.activeCluePlayerId.set(null);
    }
  }

  async goToVoting(): Promise<void> {
    this.phase.set('voting');
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
    if (this.remoteRoomId()) {
      await this.syncImpostorStateToRemote();
    }
  }

  setLocalVotingMode(mode: 'secret' | 'direct'): void {
    this.localVotingMode.set(mode);
    this.votes.set({});
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
  }

  async castRemoteOrMasterVote(voterId: string, targetId: string): Promise<void> {
    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitImpostorVote(this.remoteRoomId()!, voterId, targetId);
    } else {
      this.votes.update((prev) => ({ ...prev, [voterId]: targetId }));
    }
  }

  async castLocalSecretVote(voterId: string, targetId: string): Promise<void> {
    this.votes.update((prev) => ({ ...prev, [voterId]: targetId }));
    this.isLocalBallotUnlocked.set(false);

    if (this.localVoteIndex() + 1 < this.effectiveMatch().players.length) {
      this.localVoteIndex.update((i) => i + 1);
    } else {
      await this.closeVotingAndEvaluate();
    }
  }

  async resolveDirectAccusation(targetPlayerId: string | null): Promise<void> {
    this.pauseTimer(false);
    const isTie = targetPlayerId === null;
    this.currentVoteCounts.set(targetPlayerId ? { [targetPlayerId]: this.effectiveMatch().players.length } : {});
    this.votes.set({});
    await this.evaluateAccusation(targetPlayerId, isTie);
  }

  async closeVotingAndEvaluate(): Promise<void> {
    this.pauseTimer(false);
    const tally = tallyVotes(this.votes());
    this.currentVoteCounts.set(tally.counts);
    await this.evaluateAccusation(tally.accusedPlayerId, tally.isTie);
  }

  private async evaluateAccusation(accusedId: string | null, isTie: boolean): Promise<void> {
    this.accusedPlayerId.set(accusedId);
    const impostorCaught = !isTie && accusedId !== null && this.impostorIds().includes(accusedId);

    if (impostorCaught && this.allowLastChance()) {
      this.lastChanceGuess.set(null);
      this.lastChanceGuessSubmitted.set(false);
      this.lastChanceDraftText = '';
      this.phase.set('last_chance');
      if (this.remoteRoomId()) {
        await this.syncImpostorStateToRemote();
      }
      return;
    }

    await this.commitRoundOutcome(accusedId, isTie, false, null);
  }

  submitLastChanceFromMaster(): void {
    const guess = this.lastChanceDraftText.trim();
    if (!guess) return;
    this.lastChanceGuess.set(guess);
    this.lastChanceGuessSubmitted.set(true);

    const wp = this.currentWordPair();
    if (wp && isLastChanceGuessCorrect(guess, wp.word)) {
      // Auto-resuelve si coincide exacto (ignorando tildes/mayúsculas)
      this.finalizeLastChance(true);
    }
  }

  async finalizeLastChance(success: boolean): Promise<void> {
    await this.commitRoundOutcome(this.accusedPlayerId(), false, success, this.lastChanceGuess());
  }

  private async commitRoundOutcome(
    accusedId: string | null,
    isTie: boolean,
    lastChanceSuccess: boolean,
    guess: string | null
  ): Promise<void> {
    const m = this.effectiveMatch();
    const playerIds = m.players.map((p) => p.id);
    const wp = this.currentWordPair()!;

    const outcome = calculateRoundOutcome({
      playerIds,
      impostorIds: this.impostorIds(),
      accusedPlayerId: accusedId,
      isTie,
      lastChanceSuccess,
    });

    this.currentOutcome.set(outcome);
    this.phase.set('round_result');

    const roundInputs = buildRoundInputsFromOutcome({
      playerIds,
      impostorIds: this.impostorIds(),
      outcome,
      votes: this.votes(),
      voteCounts: this.currentVoteCounts(),
      secretWord: wp.word,
      infiltrateWord: this.gameMode() === 'infiltrated' ? wp.infiltrateWord : undefined,
      category: wp.category,
      lastChanceGuess: guess,
    });

    await this.matchManager.commitRound(roundInputs);

    if (this.remoteRoomId()) {
      await this.syncImpostorStateToRemote();
      const updated = this.matchManager.currentMatch();
      if (updated?.status === 'completed') {
        const winnerId = this.rankings()[0]?.playerId || null;
        await this.remoteRoomService.endRoom(this.remoteRoomId()!, winnerId);
      }
    }
  }

  nextRoundOrFinish(): void {
    if (this.isMatchComplete()) {
      this.showFinalResultsModal.set(true);
      return;
    }
    this.phase.set('setup_round');
    this.currentWordPair.set(null);
    this.impostorIds.set([]);
    this.clues.set([]);
    this.votes.set({});
    this.currentOutcome.set(null);
    this.resetTimer(false);
    if (this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
    }
  }

  // ==============================================================
  // TEMPORIZADOR DE DEBATE
  // ==============================================================

  toggleTimer(): void {
    if (this.timerRunning()) {
      this.pauseTimer(true);
    } else {
      this.startTimer();
    }
  }

  startTimer(): void {
    if (this.timerRemaining() <= 0) {
      this.timerRemaining.set(this.debateDuration());
    }
    this.debateEndsAt = Date.now() + this.timerRemaining() * 1000;
    this.timerRunning.set(true);
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (!this.debateEndsAt) return;
      const rem = Math.max(0, Math.round((this.debateEndsAt - Date.now()) / 1000));
      this.timerRemaining.set(rem);
      if (rem <= 0) {
        this.pauseTimer(true);
      }
    }, 500);
    if (this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
    }
  }

  pauseTimer(syncRemote = true): void {
    this.timerRunning.set(false);
    this.debateEndsAt = null;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
    if (syncRemote && this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
    }
  }

  addTimerSeconds(sec: number): void {
    this.timerRemaining.update((v) => v + sec);
    if (this.timerRunning() && this.debateEndsAt) {
      this.debateEndsAt += sec * 1000;
    }
    if (this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
    }
  }

  resetTimer(syncRemote = true): void {
    this.pauseTimer(false);
    this.timerRemaining.set(this.debateDuration());
    if (syncRemote && this.remoteRoomId()) {
      this.syncImpostorStateToRemote();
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
    this.remoteRoomError.set('');

    try {
      const user = await this.remoteRoomService.ensureAuth();
      const code = this.remoteRoomService.generateRoomCode();
      const m = this.effectiveMatch();
      const playersData = this.buildRemotePlayersPayload(user.uid);

      await this.remoteRoomService.createOrUpdateImpostorRoom(
        code,
        m,
        playersData,
        this.buildRemoteImpostorStatePayload(),
        'lobby'
      );

      this.remoteRoomId.set(code);
      if (m.players[0]) {
        this.remoteRoomService.saveClaimedSession(code, m.players[0].id);
      }
      try {
        localStorage.setItem(`impostor_master_room_${m.id}`, code);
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
    const rankMap = new Map(this.rankings().map((r) => [r.playerId, r.totalPoints]));
    const existing = this.remoteRoomDoc()?.players || [];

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

  private buildRemoteImpostorStatePayload(): RemoteImpostorState {
    const wp = this.currentWordPair();
    const catMeta = getCategoryLabel(wp?.category || this.selectedCategory());
    const currentPhase = this.phase();
    const remotePhase: RemoteImpostorState['phase'] =
      currentPhase === 'setup_round'
        ? 'lobby'
        : currentPhase === 'reveal_local'
          ? 'clues'
          : currentPhase;

    const outcome = this.currentOutcome();

    return {
      roundNumber: this.currentRoundDisplay(),
      phase: remotePhase,
      category: wp?.category || this.selectedCategory(),
      categoryLabel: catMeta.label,
      categoryEmoji: catMeta.emoji,
      turnOrder: this.turnOrder(),
      currentClueRound: this.currentClueRound(),
      maxClueRounds: this.clueRounds(),
      activeCluePlayerId: this.activeCluePlayerId(),
      clues: this.clues(),
      votes: this.votes(),
      votedPlayerIds: Object.keys(this.votes()),
      debateEndsAt: this.timerRunning() ? this.debateEndsAt : null,
      debateSecondsRemaining: this.timerRemaining(),
      accusedPlayerId: this.accusedPlayerId(),
      lastChanceGuess: this.lastChanceGuess(),
      lastChanceSubmitted: this.lastChanceGuessSubmitted(),
      revealedSummary:
        remotePhase === 'round_result' && outcome && wp
          ? {
              winnerSide: outcome.winnerSide,
              reason: outcome.reason,
              secretWord: wp.word,
              infiltrateWord: this.gameMode() === 'infiltrated' ? wp.infiltrateWord : null,
              impostorIds: this.impostorIds(),
              accusedPlayerId: outcome.accusedPlayerId,
              isTie: outcome.isTie,
              lastChanceGuess: this.lastChanceGuess(),
              lastChanceSuccess: outcome.lastChanceSuccess,
              voteCounts: this.currentVoteCounts(),
              votes: this.votes(),
              pointsByPlayer: outcome.pointsByPlayer,
            }
          : null,
    };
  }

  private async syncImpostorStateToRemote(status?: 'lobby' | 'playing' | 'ended'): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    try {
      await this.remoteRoomService.updateImpostorState(
        code,
        this.buildRemoteImpostorStatePayload(),
        this.buildRemotePlayersPayload(),
        status
      );
    } catch (e) {
      console.warn('Error sincronizando estado de El Impostor:', e);
    }
  }

  private async syncAllSecretsToRemote(): Promise<void> {
    const code = this.remoteRoomId();
    const wp = this.currentWordPair();
    if (!code || !wp) return;

    const roundNum = this.currentRoundDisplay();
    const players = this.remoteRoomDoc()?.players || [];

    for (const rp of players) {
      if (rp.claimedByUid) {
        const key = `${rp.id}_${rp.claimedByUid}`;
        if (this.syncedSecretsRound.get(key) !== roundNum) {
          this.syncedSecretsRound.set(key, roundNum);
          await this.remoteRoomService.writeImpostorPlayerSecret(
            code,
            rp.claimedByUid,
            this.buildSecretDataForPlayer(rp.id)
          );
        }
      }
    }
  }

  private subscribeToRemoteRoom(code: string): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
    this.remoteRoomUnsub = this.remoteRoomService.listenToRoom(code, (doc) => {
      this.remoteRoomDoc.set(doc);

      const st = doc.impostorState;
      if (st && st.roundNumber === this.currentRoundDisplay()) {
        if (this.phase() === 'clues' || this.phase() === 'reveal_local') {
          if (st.clues && st.clues.length !== this.clues().length) {
            this.clues.set(st.clues);
            this.currentClueRound.set(st.currentClueRound || 1);
            this.activeCluePlayerId.set(st.activeCluePlayerId ?? null);
          }
        }

        if (this.phase() === 'voting' && st.votes) {
          if (JSON.stringify(st.votes) !== JSON.stringify(this.votes())) {
            this.votes.set(st.votes);
          }
        }

        if (this.phase() === 'last_chance' && st.lastChanceSubmitted && st.lastChanceGuess) {
          if (!this.lastChanceGuessSubmitted()) {
            this.lastChanceGuess.set(st.lastChanceGuess);
            this.lastChanceGuessSubmitted.set(true);
            const wp = this.currentWordPair();
            if (wp && isLastChanceGuessCorrect(st.lastChanceGuess, wp.word)) {
              this.finalizeLastChance(true);
            }
          }
        }
      }

      // Si algún jugador se conectó o reconectó en medio de la ronda, enviarle su secreto
      if (this.currentWordPair() && this.phase() !== 'setup_round') {
        this.syncAllSecretsToRemote();
      }
    });
  }

  async selectMasterPlayer(playerId: string): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    await this.remoteRoomService.setMasterPlayer(code, playerId);
  }

  async togglePlayerLocal(playerId: string, isLocalOnly: boolean): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    await this.remoteRoomService.togglePlayerLocalOnly(code, playerId, isLocalOnly);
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
    const confirmed = window.confirm(
      '¿Seguro que quieres finalizar la partida? Se cerrará la sala remota si hay una abierta.'
    );
    if (!confirmed) return;

    if (this.remoteRoomId()) {
      const winnerId = this.rankings()[0]?.playerId || null;
      await this.remoteRoomService.endRoom(this.remoteRoomId()!, winnerId);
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
