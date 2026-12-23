import {
  Component,
  HostListener,
  OnDestroy,
  ViewChild,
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
  RemoteFakeArtistSecret,
  RemoteFakeArtistState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  FAKE_ARTIST_PACKS,
  FakeArtistPackId,
  FakeArtistWordItem,
} from '../fake-artist.words';
import {
  FakeArtistConfig,
  FakeArtistPoint,
  FakeArtistRoundInput,
  FakeArtistRoundOutcome,
  FakeArtistStroke,
  calculateFakeArtistOutcome,
  getFakeArtistColor,
  getFakeArtistPackMeta,
  isFakeArtistGuessCorrect,
  pickRandomFakeArtistWord,
  rankFakeArtistPlayers,
  shuffleFakeArtistOrder,
  tallyFakeArtistVotes,
} from '../fake-artist.engine';
import { FakeArtistCanvasComponent } from './fake-artist-canvas.component';

type LocalPhase =
  | 'setup_round'
  | 'reveal_local'
  | 'drawing'
  | 'voting'
  | 'last_chance'
  | 'round_result';

@Component({
  selector: 'app-fake-artist-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, FakeArtistCanvasComponent],
  template: `
    <div class="fake-artist-scorer">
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
            <span class="mode-pill">🎨 1 trazo por turno</span>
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
            @let color = getPlayerColor(item.playerId);
            <div class="score-chip" [class.is-leader]="item.rank === 1 && item.totalPoints > 0">
              <span class="color-dot" [style.background]="color"></span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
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
            <h2 class="phase-title">Elige un pack temático</h2>
            <p class="phase-subtitle">
              1 jugador será el <strong>Falso Artista</strong> y no conocerá la palabra secreta.
            </p>
          </div>

          <div class="packs-grid">
            @for (pack of packList; track pack.key) {
              <button
                type="button"
                class="pack-card"
                [class.active]="selectedPack() === pack.key"
                (click)="selectedPack.set(pack.key)"
              >
                <span class="pack-emoji">{{ pack.emoji }}</span>
                <div class="pack-text">
                  <strong>{{ pack.label }}</strong>
                  <small>{{ pack.description }}</small>
                </div>
              </button>
            }
          </div>

          <div class="round-config-pills">
            <span class="cfg-pill">🔁 {{ strokeRounds() }} {{ strokeRounds() === 1 ? 'vuelta' : 'vueltas' }} de trazos</span>
            <span class="cfg-pill">⏱ {{ turnTimerSeconds() > 0 ? turnTimerSeconds() + 's por trazo' : 'Sin timer' }}</span>
            <span class="cfg-pill">⚡ Última oportunidad: {{ allowLastChance() ? 'ON' : 'OFF' }}</span>
          </div>

          <button type="button" class="btn-primary-hero" (click)="startNewRound()">
            <span class="material-symbols-outlined">palette</span>
            <span>Repartir Roles y Empezar a Dibujar</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: REVELACIÓN PRIVADA LOCAL (PASS & PLAY) -->
      <!-- ============================================================ -->
      @if (phase() === 'reveal_local') {
        @let currentId = localRevealQueue()[localRevealIndex()];
        @let currentPlayer = getPlayerById(currentId);
        @let currentColor = getPlayerColor(currentId);
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge">
            Revelación {{ localRevealIndex() + 1 }} / {{ localRevealQueue().length }}
          </span>
          <h2 class="phase-title">Pasa el móvil a</h2>
          <div class="player-spotlight" [style.color]="currentColor">
            <span class="spotlight-dot" [style.background]="currentColor"></span>
            <span>{{ currentPlayer?.name }}</span>
          </div>

          @if (!isLocalCardRevealed()) {
            <button type="button" class="secret-cover-card" (click)="isLocalCardRevealed.set(true)">
              <span class="cover-icon">🤫</span>
              <strong>Toca para ver tu rol secreto</strong>
              <small>Tu color asignado es este círculo</small>
            </button>
          } @else {
            @let isFake = currentId === fakeArtistId();
            @let word = currentWord()!;
            @let meta = getPackMeta(word.category);
            <div class="secret-role-card" [class.is-fake]="isFake" [class.is-artist]="!isFake">
              <span class="role-emoji">{{ isFake ? '🎭' : meta.emoji }}</span>
              <span class="role-tag" [class.fake-tag]="isFake">
                {{ isFake ? 'ERES EL FALSO ARTISTA' : 'ARTISTA VERDADERO' }}
              </span>
              @if (isFake) {
                <div class="secret-word-text">???</div>
                <span class="cat-line">{{ meta.emoji }} Categoría: <strong>{{ meta.label }}</strong></span>
                <p class="role-note">
                  No conoces la palabra. Observa los trazos de los demás y dibuja algo creíble en 1 solo trazo.
                </p>
              } @else {
                <div class="secret-word-text">{{ word.word }}</div>
                <span class="cat-line">{{ meta.emoji }} Categoría: <strong>{{ meta.label }}</strong></span>
                <p class="role-note">
                  Dibuja solo 1 trazo continuo por turno. ¡No la pongas demasiado fácil al Falso Artista!
                </p>
              }
            </div>

            <button type="button" class="btn-primary-hero" (click)="advanceLocalReveal()">
              <span class="material-symbols-outlined">visibility_off</span>
              <span>
                {{
                  localRevealIndex() + 1 < localRevealQueue().length
                    ? 'Ocultar y Pasar al Siguiente'
                    : 'Ocultar y Abrir el Lienzo'
                }}
              </span>
            </button>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: LIENZO COMPARTIDO POR TURNOS (1 TRAZO CONTINUO) -->
      <!-- ============================================================ -->
      @if (phase() === 'drawing') {
        @let activeId = activeDrawingPlayerId();
        @let activePlayer = getPlayerById(activeId);
        @let activeColor = getPlayerColor(activeId);

        <!-- Peek plegable para el Master en sala remota -->
        @if (remoteRoomId() && masterPlayerId()) {
          <button
            type="button"
            class="btn-peek-toggle"
            (click)="showMasterSecret.update((v) => !v)"
          >
            <span class="material-symbols-outlined">{{ showMasterSecret() ? 'visibility_off' : 'visibility' }}</span>
            <span>
              {{ showMasterSecret() ? 'Ocultar mi rol secreto' : 'Ver mi rol (' + (getPlayerById(masterPlayerId())?.name || 'Master') + ')' }}
            </span>
          </button>
          @if (showMasterSecret() && currentWord(); as w) {
            @let mIsFake = masterPlayerId() === fakeArtistId();
            <div class="master-secret-chip" [class.fake]="mIsFake">
              @if (mIsFake) {
                <span>🎭 Eres el <strong>Falso Artista</strong> • Categoría: {{ getPackMeta(w.category).label }}</span>
              } @else {
                <span>🎨 Palabra: <strong>{{ w.word }}</strong> ({{ getPackMeta(w.category).label }})</span>
              }
            </div>
          }
        }

        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <div class="phase-top-row">
              <span class="phase-badge">
                Vuelta {{ currentLap() }} / {{ strokeRounds() }}
              </span>
              @if (currentWord(); as w) {
                <span class="cat-mini-pill">
                  {{ getPackMeta(w.category).emoji }} {{ getPackMeta(w.category).label }}
                </span>
              }
              @if (turnTimerSeconds() > 0) {
                <span class="timer-pill" [class.low]="timerRemaining() <= 7">
                  ⏱ {{ timerRemaining() }}s
                </span>
              }
            </div>

            <div class="turn-banner" [style.border-color]="activeColor">
              <span class="turn-color-dot" [style.background]="activeColor"></span>
              <div class="turn-banner-text">
                <strong>Turno de {{ activePlayer?.name }}</strong>
                <small>
                  {{
                    canMasterDrawFor(activeId)
                      ? 'Dibuja exactamente 1 trazo continuo en el lienzo'
                      : 'Dibujando desde su móvil...'
                  }}
                </small>
              </div>
            </div>
          </div>

          <app-fake-artist-canvas
            #sharedCanvas
            [strokes]="strokes()"
            [interactive]="canMasterDrawFor(activeId)"
            [strokeColor]="activeColor"
            [badgeText]="activePlayer ? activePlayer.name : ''"
            (strokeCompleted)="onMasterStrokeCompleted($event)"
          />

          <!-- Orden de colores / jugadores -->
          <div class="legend-players-row">
            @for (pid of turnOrder(); track pid) {
              @let isTurn = pid === activeId;
              <div class="legend-player-chip" [class.active]="isTurn">
                <span class="lp-dot" [style.background]="getPlayerColor(pid)"></span>
                <span>{{ getPlayerById(pid)?.name }}</span>
              </div>
            }
          </div>

          <div class="phase-actions-row">
            <button type="button" class="btn-secondary-pill" (click)="skipCurrentDrawTurn()">
              <span class="material-symbols-outlined">skip_next</span>
              <span>Saltar turno</span>
            </button>
            <button type="button" class="btn-secondary-pill" (click)="goToVoting()">
              <span class="material-symbols-outlined">how_to_vote</span>
              <span>Ir a votar ya</span>
            </button>
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: VOTACIÓN (CON RESALTADO DE TRAZOS POR JUGADOR) -->
      <!-- ============================================================ -->
      @if (phase() === 'voting') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Votación</span>
            <h2 class="phase-title">¿Quién es el Falso Artista?</h2>
            <p class="phase-subtitle">
              Toca un color para resaltar sus trazos en el lienzo antes de acusar.
            </p>
          </div>

          <app-fake-artist-canvas
            [strokes]="strokes()"
            [interactive]="false"
            [highlightPlayerId]="highlightedPlayerId()"
          />

          <!-- Filtro para inspeccionar trazos -->
          <div class="legend-players-row">
            @for (pid of turnOrder(); track pid) {
              <button
                type="button"
                class="legend-player-chip clickable"
                [class.selected]="highlightedPlayerId() === pid"
                (click)="toggleHighlightPlayer(pid)"
              >
                <span class="lp-dot" [style.background]="getPlayerColor(pid)"></span>
                <span>{{ getPlayerById(pid)?.name }}</span>
              </button>
            }
          </div>

          @if (remoteRoomId()) {
            <div class="vote-progress-grid">
              @for (p of match().players; track p.id) {
                <span class="vote-chip" [class.done]="!!votes()[p.id]">
                  {{ votes()[p.id] ? '✅' : '⏳' }} {{ p.name }}
                </span>
              }
            </div>

            @for (voterId of localVotersInRemote(); track voterId) {
              @if (!votes()[voterId]) {
                <div class="ballot-box">
                  <span class="ballot-title">🗳️ Voto de <strong>{{ getPlayerById(voterId)?.name }}</strong>:</span>
                  <div class="vote-grid">
                    @for (candidate of match().players; track candidate.id) {
                      @if (candidate.id !== voterId) {
                        <button
                          type="button"
                          class="btn-vote"
                          (click)="castVote(voterId, candidate.id)"
                        >
                          <span class="lp-dot" [style.background]="getPlayerColor(candidate.id)"></span>
                          <span>{{ candidate.name }}</span>
                        </button>
                      }
                    }
                  </div>
                </div>
              }
            }

            <button type="button" class="btn-primary-hero" (click)="closeVotingAndEvaluate()">
              <span class="material-symbols-outlined">gavel</span>
              <span>Revelar Veredicto ({{ votedCount() }}/{{ match().players.length }})</span>
            </button>
          } @else {
            <div class="voting-mode-toggle">
              <button
                type="button"
                class="toggle-tab"
                [class.active]="localVotingMode() === 'secret'"
                (click)="setLocalVotingMode('secret')"
              >
                🤫 Secreta
              </button>
              <button
                type="button"
                class="toggle-tab"
                [class.active]="localVotingMode() === 'direct'"
                (click)="setLocalVotingMode('direct')"
              >
                ✋ Rápida
              </button>
            </div>

            @if (localVotingMode() === 'direct') {
              <div class="vote-grid">
                @for (p of match().players; track p.id) {
                  <button type="button" class="btn-vote" (click)="resolveDirectAccusation(p.id)">
                    <span class="lp-dot" [style.background]="getPlayerColor(p.id)"></span>
                    <span>{{ p.name }}</span>
                  </button>
                }
                <button type="button" class="btn-vote tie" (click)="resolveDirectAccusation(null)">
                  ⚖️ Empate
                </button>
              </div>
            } @else {
              @let voterId = match().players[localVoteIndex()]?.id;
              @if (voterId) {
                <div class="ballot-box">
                  <span class="ballot-title">
                    Voto {{ localVoteIndex() + 1 }}/{{ match().players.length }}: Pasa el móvil a <strong>{{ getPlayerById(voterId)?.name }}</strong>
                  </span>
                  @if (!isLocalBallotUnlocked()) {
                    <button type="button" class="secret-cover-card mini" (click)="isLocalBallotUnlocked.set(true)">
                      🗳️ Toca para votar en secreto
                    </button>
                  } @else {
                    <div class="vote-grid">
                      @for (candidate of match().players; track candidate.id) {
                        @if (candidate.id !== voterId) {
                          <button
                            type="button"
                            class="btn-vote"
                            (click)="castLocalSecretVote(voterId, candidate.id)"
                          >
                            <span class="lp-dot" [style.background]="getPlayerColor(candidate.id)"></span>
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
      <!-- FASE 5: ÚLTIMA OPORTUNIDAD DEL FALSO ARTISTA -->
      <!-- ============================================================ -->
      @if (phase() === 'last_chance') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge warn">⚡ Última Oportunidad</span>
          <h2 class="phase-title">¡Atraparon a {{ getPlayerById(fakeArtistId())?.name }}!</h2>
          <p class="phase-subtitle">
            Si adivina qué estaban dibujando, roba la ronda (+3 pts).
          </p>

          <app-fake-artist-canvas [strokes]="strokes()" [interactive]="false" />

          @if (lastChanceSubmitted()) {
            <div class="guess-review-box">
              <small>Intento:</small>
              <strong class="guess-big">"{{ lastChanceGuess() }}"</strong>
              <span>Palabra real: <strong>{{ currentWord()?.word }}</strong></span>
              <div class="review-actions">
                <button type="button" class="btn-ok" (click)="finalizeLastChance(true)">✅ Adivinó (+3 pts)</button>
                <button type="button" class="btn-no" (click)="finalizeLastChance(false)">❌ Falló (Ganan Artistas)</button>
              </div>
            </div>
          } @else {
            <div class="clue-row">
              <input
                type="text"
                class="clue-input"
                [(ngModel)]="lastChanceDraft"
                placeholder="¿Qué crees que dibujaban?"
                (keyup.enter)="submitLastChanceFromMaster()"
              />
              <button
                type="button"
                class="btn-send"
                [disabled]="!lastChanceDraft.trim()"
                (click)="submitLastChanceFromMaster()"
              >
                Comprobar
              </button>
            </div>
          }
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 6: RESULTADO DE RONDA -->
      <!-- ============================================================ -->
      @if (phase() === 'round_result' && currentOutcome(); as outcome) {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="result-banner" [class.artists-won]="outcome.winnerSide === 'artists'">
            <span class="result-emoji">
              {{ outcome.winnerSide === 'artists' ? '🎨' : outcome.winnerSide === 'fake_artist_guessed' ? '🔥' : '🎭' }}
            </span>
            <h2>
              {{
                outcome.winnerSide === 'artists'
                  ? '¡Ganan los Artistas!'
                  : outcome.winnerSide === 'fake_artist_guessed'
                    ? '¡Robo del Falso Artista!'
                    : '¡Gana el Falso Artista!'
              }}
            </h2>
            <p>{{ outcome.reason }}</p>
          </div>

          <app-fake-artist-canvas
            [strokes]="strokes()"
            [interactive]="false"
            [highlightPlayerId]="fakeArtistId()"
          />

          <div class="reveal-info-grid">
            <div class="info-box">
              <small>Obra Secreta</small>
              <strong>{{ currentWord()?.word }}</strong>
            </div>
            <div class="info-box fake">
              <small>Falso Artista</small>
              <strong>🎭 {{ getPlayerById(fakeArtistId())?.name }}</strong>
            </div>
          </div>

          <div class="breakdown-list">
            @for (p of match().players; track p.id) {
              @let isFake = p.id === fakeArtistId();
              <div class="breakdown-row" [class.is-fake]="isFake">
                <div class="b-left">
                  <span class="lp-dot" [style.background]="getPlayerColor(p.id)"></span>
                  <span><strong>{{ p.name }}</strong> ({{ isFake ? 'Falso Artista' : 'Artista' }})</span>
                </div>
                <strong class="pts-gain">+{{ outcome.pointsByPlayer[p.id] ?? 0 }} pts</strong>
              </div>
            }
          </div>

          <button type="button" class="btn-primary-hero" (click)="nextRoundOrFinish()">
            <span class="material-symbols-outlined">{{ isMatchComplete() ? 'emoji_events' : 'arrow_forward' }}</span>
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

      <!-- MODAL RESULTADOS FINALES -->
      @if (showFinalResultsModal() || match().status === 'completed') {
        <div class="final-results-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="results-header">
              <span class="trophy-badge">🏆</span>
              <h2>¡Partida Finalizada!</h2>
              <span>Ranking de Falso Artista</span>
            </div>
            <div class="breakdown-list">
              @for (item of rankings(); track item.playerId) {
                <div class="breakdown-row" [class.top]="item.rank === 1">
                  <span>{{ item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : item.rank + 'º' }} {{ getPlayerById(item.playerId)?.name }}</span>
                  <strong class="pts-gain">{{ item.totalPoints }} pts</strong>
                </div>
              }
            </div>
            <button type="button" class="btn-primary-hero" (click)="returnToCatalog()">Volver al Catálogo</button>
            <button type="button" class="btn-secondary-pill" (click)="viewMatchHistory()">Ver Historial</button>
          </div>
        </div>
      }

      <!-- MODAL SALA MULTIJUGADOR REMOTA -->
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
                <span class="modal-subtitle">Lienzo compartido sincronizado por turnos</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🔒 Rol privado:</strong> solo el Falso Artista desconoce la palabra.</li>
                <li><strong>🖌️ Lienzo en vivo:</strong> cada jugador aporta 1 trazo continuo en su color.</li>
                <li><strong>🗳️ Votación desde el móvil:</strong> acusa tras analizar cada línea.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Falso Artista" class="room-qr-img" />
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
                        <span class="rp-name">
                          <span class="lp-dot" [style.background]="getPlayerColor(p.id)"></span>
                          {{ p.name }}
                        </span>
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
    .fake-artist-scorer {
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
      opacity: 0.46;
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

    .status-left { display: flex; align-items: center; gap: 8px; }

    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(168, 85, 247, 0.22);
      color: #d8b4fe;
      border: 1px solid rgba(168, 85, 247, 0.45);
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
    .score-chip.is-leader { border-color: rgba(245, 158, 11, 0.6); }
    .color-dot, .lp-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
      display: inline-block;
    }
    .chip-name { font-weight: 700; }
    .chip-pts { font-weight: 800; color: #c084fc; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .phase-header { display: flex; flex-direction: column; gap: 4px; }
    .phase-top-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

    .phase-badge {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(168, 85, 247, 0.22);
      color: #d8b4fe;
    }
    .phase-badge.warn { background: rgba(245, 158, 11, 0.24); color: #fbbf24; }
    .cat-mini-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
    }
    .timer-pill {
      margin-left: auto;
      font-size: 13px;
      font-weight: 900;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(16, 185, 129, 0.2);
      color: #34d399;
    }
    .timer-pill.low { background: rgba(239, 68, 68, 0.25); color: #fca5a5; }

    .phase-title { margin: 2px 0 0; font-size: 24px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 14px; color: var(--color-text-secondary); }

    .packs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 8px; }
    .pack-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      text-align: left;
      cursor: pointer;
    }
    .pack-card.active { border-color: #a855f7; background: rgba(168, 85, 247, 0.2); }
    .pack-emoji { font-size: 24px; flex-shrink: 0; }
    .pack-text { display: flex; flex-direction: column; }
    .pack-text strong { font-size: 13px; }
    .pack-text small { font-size: 11px; color: var(--color-text-secondary); }

    .round-config-pills { display: flex; flex-wrap: wrap; gap: 6px; }
    .cfg-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    .player-spotlight {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 30px;
      font-weight: 900;
    }
    .spotlight-dot { width: 22px; height: 22px; border-radius: 50%; border: 3px solid #fff; }

    .secret-cover-card {
      width: 100%;
      min-height: 200px;
      border-radius: var(--radius-xl);
      border: 2px dashed rgba(168, 85, 247, 0.6);
      background: rgba(15, 23, 42, 0.55);
      color: var(--color-text-primary);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
    }
    .secret-cover-card.mini { min-height: 96px; font-weight: 800; }
    .cover-icon { font-size: 46px; }

    .secret-role-card {
      width: 100%;
      padding: var(--space-lg);
      border-radius: var(--radius-xl);
      border: 2px solid var(--color-border-default);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      box-sizing: border-box;
    }
    .secret-role-card.is-artist { background: rgba(16, 185, 129, 0.16); border-color: #10b981; }
    .secret-role-card.is-fake { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; }
    .role-emoji { font-size: 46px; }
    .role-tag {
      font-size: 12px;
      font-weight: 900;
      padding: 4px 12px;
      border-radius: var(--radius-full);
      background: #10b981;
      color: #052e16;
    }
    .role-tag.fake-tag { background: #ef4444; color: #fff; }
    .secret-word-text { font-size: 34px; font-weight: 900; }
    .cat-line { font-size: 14px; color: var(--color-text-secondary); }
    .role-note { margin: 0; font-size: 13px; color: var(--color-text-secondary); max-width: 380px; }

    .btn-peek-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 9px 14px;
      border-radius: var(--radius-lg);
      border: 1px solid rgba(168, 85, 247, 0.45);
      background: rgba(168, 85, 247, 0.14);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
    }
    .master-secret-chip {
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: rgba(16, 185, 129, 0.16);
      border: 1px solid rgba(16, 185, 129, 0.45);
      text-align: center;
      font-size: 13px;
    }
    .master-secret-chip.fake { background: rgba(239, 68, 68, 0.18); border-color: #ef4444; }

    .turn-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border-left: 5px solid #a855f7;
    }
    .turn-color-dot { width: 18px; height: 18px; border-radius: 50%; flex-shrink: 0; }
    .turn-banner-text { display: flex; flex-direction: column; }
    .turn-banner-text strong { font-size: 16px; }
    .turn-banner-text small { font-size: 12px; color: var(--color-text-secondary); }

    .legend-players-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .legend-player-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
    }
    .legend-player-chip.active,
    .legend-player-chip.selected {
      border-color: #a855f7;
      background: rgba(168, 85, 247, 0.24);
    }
    .legend-player-chip.clickable { cursor: pointer; }

    .phase-actions-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .phase-actions-row > * { flex: 1; }

    .vote-progress-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .vote-chip {
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      font-size: 12px;
      font-weight: 700;
    }
    .vote-chip.done { background: rgba(16, 185, 129, 0.18); color: #34d399; }

    .voting-mode-toggle { display: flex; gap: 6px; padding: 4px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .toggle-tab {
      flex: 1;
      padding: 8px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--color-text-secondary);
      font-weight: 700;
      cursor: pointer;
    }
    .toggle-tab.active { background: rgba(168, 85, 247, 0.28); color: #fff; }

    .ballot-box { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .ballot-title { font-size: 14px; }
    .vote-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 8px; }
    .btn-vote {
      padding: 12px 10px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
    }
    .btn-vote.tie { border-style: dashed; }

    .clue-row { display: flex; gap: 8px; }
    .clue-input {
      flex: 1;
      min-height: 46px;
      padding: 0 12px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 15px;
    }
    .btn-send {
      min-height: 46px;
      padding: 0 16px;
      border: none;
      border-radius: var(--radius-md);
      background: #a855f7;
      color: #fff;
      font-weight: 800;
      cursor: pointer;
    }

    .guess-review-box { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); text-align: center; }
    .guess-big { font-size: 26px; color: #fbbf24; }
    .review-actions { display: flex; gap: 8px; width: 100%; flex-wrap: wrap; }
    .btn-ok, .btn-no { flex: 1; min-height: 44px; border: none; border-radius: var(--radius-md); font-weight: 800; cursor: pointer; }
    .btn-ok { background: #f59e0b; color: #0f172a; }
    .btn-no { background: #10b981; color: #052e16; }

    .result-banner { text-align: center; padding: 12px; border-radius: var(--radius-lg); background: rgba(239, 68, 68, 0.16); border: 1px solid rgba(239, 68, 68, 0.4); }
    .result-banner.artists-won { background: rgba(16, 185, 129, 0.16); border-color: rgba(16, 185, 129, 0.45); }
    .result-emoji { font-size: 42px; }
    .result-banner h2 { margin: 4px 0; }
    .result-banner p { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .reveal-info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .info-box { padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); text-align: center; display: flex; flex-direction: column; gap: 2px; }
    .info-box.fake { border: 1px solid rgba(239, 68, 68, 0.45); }
    .info-box strong { font-size: 20px; }

    .breakdown-list { display: flex; flex-direction: column; gap: 6px; }
    .breakdown-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      font-size: 13px;
    }
    .breakdown-row.is-fake { border: 1px solid rgba(239, 68, 68, 0.45); }
    .breakdown-row.top { border: 1px solid rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.16); }
    .b-left { display: flex; align-items: center; gap: 8px; }
    .pts-gain { color: #10b981; }

    .btn-primary-hero {
      width: 100%;
      min-height: 50px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #a855f7, #f59e0b);
      color: #ffffff;
      font-size: 15px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
    }

    .btn-secondary-pill {
      min-height: 44px;
      padding: 0 14px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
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
    .modal-icon-badge {
      width: 44px;
      height: 44px;
      border-radius: var(--radius-md);
      background: linear-gradient(135deg, #a855f7, #f59e0b);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .modal-title { margin: 0; font-size: 19px; font-weight: 800; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--color-text-secondary); }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { text-align: center; padding: 10px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .code-label { font-size: 10px; font-weight: 800; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; justify-content: center; gap: 10px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #c084fc; }
    .btn-copy-code { background: transparent; border: 1px solid var(--color-border-default); border-radius: var(--radius-sm); color: var(--color-text-primary); padding: 6px; cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 180px; height: 180px; border-radius: var(--radius-md); background: #fff; padding: 6px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; padding: 8px 10px; border-radius: var(--radius-md); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-secondary); font-size: 12px; }
    .btn-copy-link { padding: 8px 12px; border-radius: var(--radius-md); border: none; background: #a855f7; color: #fff; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #f59e0b; color: #0f172a; border-color: #f59e0b; }
    .room-players-list { display: flex; flex-direction: column; gap: 6px; max-height: 200px; overflow-y: auto; }
    .room-player-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); }
    .rp-info { display: flex; flex-direction: column; }
    .rp-name { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; }
    .rp-status { font-size: 11px; color: var(--color-text-secondary); }
    .rp-status.ok { color: #34d399; }
    .btn-toggle-local { padding: 4px 10px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: transparent; color: var(--color-text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
    .firebase-warning-box { padding: 10px 12px; border-radius: var(--radius-md); background: rgba(239, 68, 68, 0.16); border: 1px solid #ef4444; color: #fca5a5; font-size: 12px; }
  `],
})
export class FakeArtistScorerComponent implements OnDestroy {
  @ViewChild('sharedCanvas') sharedCanvas?: FakeArtistCanvasComponent;

  readonly match = input.required<MatchRecord<FakeArtistConfig, FakeArtistRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private remoteRoomService = inject(RemoteRoomService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('fake-artist')?.metadata?.theme);
  readonly isFirebaseConfigured = this.remoteRoomService.isConfigured;

  readonly packList = (Object.keys(FAKE_ARTIST_PACKS) as FakeArtistPackId[]).map((key) => ({
    key,
    ...FAKE_ARTIST_PACKS[key],
  }));

  readonly effectiveMatch = computed<MatchRecord<FakeArtistConfig, FakeArtistRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<FakeArtistConfig, FakeArtistRoundInput>) ||
      this.match()
    );
  });

  readonly strokeRounds = computed(() => Number(this.effectiveMatch().config?.strokeRounds || 2));
  readonly turnTimerSeconds = computed(() =>
    Number(this.effectiveMatch().config?.turnTimerSeconds ?? 20)
  );
  readonly allowLastChance = computed(
    () => this.effectiveMatch().config?.allowLastChanceGuess !== false
  );
  readonly totalRoundsLimit = computed(() => Number(this.effectiveMatch().config?.totalRounds || 0));
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  readonly rankings = computed(() => {
    const m = this.effectiveMatch();
    return rankFakeArtistPlayers(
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

  // Estado de la ronda
  phase = signal<LocalPhase>('setup_round');
  selectedPack = signal<FakeArtistPackId>('mix_familiar');
  usedWordIds = signal<string[]>([]);
  currentWord = signal<FakeArtistWordItem | null>(null);
  fakeArtistId = signal<string>('');
  playerColors = signal<Record<string, string>>({});
  turnOrder = signal<string[]>([]);
  currentLap = signal<number>(1);
  activeDrawingPlayerId = signal<string | null>(null);
  strokes = signal<FakeArtistStroke[]>([]);

  // Revelación local
  localRevealQueue = signal<string[]>([]);
  localRevealIndex = signal<number>(0);
  isLocalCardRevealed = signal<boolean>(false);
  showMasterSecret = signal<boolean>(false);

  // Votación
  highlightedPlayerId = signal<string | null>(null);
  votes = signal<Record<string, string>>({});
  localVotingMode = signal<'secret' | 'direct'>('secret');
  localVoteIndex = signal<number>(0);
  isLocalBallotUnlocked = signal<boolean>(false);
  accusedPlayerId = signal<string | null>(null);

  // Última oportunidad
  lastChanceGuess = signal<string | null>(null);
  lastChanceSubmitted = signal<boolean>(false);
  lastChanceDraft = '';

  // Resultado
  currentOutcome = signal<FakeArtistRoundOutcome | null>(null);
  showFinalResultsModal = signal<boolean>(false);

  // Timer corto por turno de trazo
  timerRemaining = signal<number>(20);
  private turnEndsAt: number | null = null;
  private timerInterval?: any;

  // Sala Remota
  showRemoteRoomModal = signal<boolean>(false);
  remoteRoomId = signal<string | null>(null);
  remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  isCreatingRoom = signal<boolean>(false);
  qrCodeDataUrl = signal<string>('');
  copiedLinkNotice = signal<boolean>(false);
  private remoteRoomUnsub?: Unsubscribe;
  private syncedSecretsRound = new Map<string, number>();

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

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedPack.set(m.config?.packId || 'mix_familiar');
        const colors: Record<string, string> = {};
        m.players.forEach((p, idx) => {
          colors[p.id] = getFakeArtistColor(idx);
        });
        this.playerColors.set(colors);

        try {
          const savedUsed = localStorage.getItem('fake_artist_used_' + m.id);
          if (savedUsed) {
            const parsed = JSON.parse(savedUsed);
            if (Array.isArray(parsed)) this.usedWordIds.set(parsed);
          }
          const savedRoom = localStorage.getItem('fake_artist_master_room_' + m.id);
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
    if (!document.hidden && this.turnEndsAt) {
      this.timerRemaining.set(Math.max(0, Math.round((this.turnEndsAt - Date.now()) / 1000)));
    }
  }

  ngOnDestroy(): void {
    this.stopTurnTimer();
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
  }

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  getPlayerColor(id: string | null | undefined): string {
    if (!id) return '#a855f7';
    return this.playerColors()[id] || '#a855f7';
  }

  getPackMeta(packId: FakeArtistPackId | string | undefined) {
    return getFakeArtistPackMeta(packId);
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  canMasterDrawFor(playerId: string | null): boolean {
    if (!playerId) return false;
    if (!this.remoteRoomId()) return true;
    const info = this.getRemotePlayerInfo(playerId);
    if (!info) return true;
    return !!info.isMaster || !!info.isLocalOnly || !info.claimedByUid;
  }

  toggleHighlightPlayer(playerId: string): void {
    this.highlightedPlayerId.update((cur) => (cur === playerId ? null : playerId));
  }

  // ==============================================================
  // FLUJO DE RONDA
  // ==============================================================

  async startNewRound(): Promise<void> {
    const m = this.effectiveMatch();
    const playerIds = m.players.map((p) => p.id);
    const word = pickRandomFakeArtistWord(this.selectedPack(), this.usedWordIds());
    const nextUsed = [...this.usedWordIds(), word.id];
    this.usedWordIds.set(nextUsed);
    try {
      localStorage.setItem('fake_artist_used_' + m.id, JSON.stringify(nextUsed));
    } catch {}

    const order = shuffleFakeArtistOrder(playerIds);
    const fakeId = playerIds[Math.floor(Math.random() * playerIds.length)];

    this.currentWord.set(word);
    this.fakeArtistId.set(fakeId);
    this.turnOrder.set(order);
    this.currentLap.set(1);
    this.activeDrawingPlayerId.set(order[0] || null);
    this.strokes.set([]);
    this.votes.set({});
    this.highlightedPlayerId.set(null);
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
    this.accusedPlayerId.set(null);
    this.lastChanceGuess.set(null);
    this.lastChanceSubmitted.set(false);
    this.lastChanceDraft = '';
    this.currentOutcome.set(null);
    this.showMasterSecret.set(false);
    this.syncedSecretsRound.clear();

    if (this.remoteRoomId()) {
      await this.syncAllSecretsToRemote();
      this.phase.set('drawing');
      this.startTurnTimer();
      await this.syncStateToRemote('playing');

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
      this.phase.set('drawing');
      this.startTurnTimer();
    }
  }

  async onMasterStrokeCompleted(points: FakeArtistPoint[]): Promise<void> {
    const activeId = this.activeDrawingPlayerId();
    if (!activeId) return;

    const stroke: FakeArtistStroke = {
      id: 'st_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      playerId: activeId,
      playerName: this.getPlayerById(activeId)?.name || 'Artista',
      color: this.getPlayerColor(activeId),
      roundLap: this.currentLap(),
      points,
      timestamp: Date.now(),
    };

    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitFakeArtistStroke(this.remoteRoomId()!, stroke);
    } else {
      this.strokes.update((list) => [...list, stroke]);
      this.advanceDrawingTurnLocal();
    }
  }

  skipCurrentDrawTurn(): void {
    this.advanceDrawingTurnLocal();
    if (this.remoteRoomId()) {
      this.syncStateToRemote();
    }
  }

  private advanceDrawingTurnLocal(): void {
    const order = this.turnOrder();
    const curId = this.activeDrawingPlayerId();
    const idx = curId ? order.indexOf(curId) : -1;

    if (idx >= 0 && idx + 1 < order.length) {
      this.activeDrawingPlayerId.set(order[idx + 1]);
      this.startTurnTimer();
    } else if (this.currentLap() < this.strokeRounds()) {
      this.currentLap.update((l) => l + 1);
      this.activeDrawingPlayerId.set(order[0] || null);
      this.startTurnTimer();
    } else {
      this.goToVoting();
      return;
    }

    setTimeout(() => this.sharedCanvas?.resetTurnLock(), 0);
  }

  private startTurnTimer(): void {
    this.stopTurnTimer();
    const sec = this.turnTimerSeconds();
    if (sec <= 0) {
      this.timerRemaining.set(0);
      this.turnEndsAt = null;
      return;
    }
    this.timerRemaining.set(sec);
    this.turnEndsAt = Date.now() + sec * 1000;
    this.timerInterval = setInterval(() => {
      if (!this.turnEndsAt) return;
      const rem = Math.max(0, Math.round((this.turnEndsAt - Date.now()) / 1000));
      this.timerRemaining.set(rem);
      if (rem <= 0) {
        this.stopTurnTimer();
      }
    }, 300);
  }

  private stopTurnTimer(): void {
    this.turnEndsAt = null;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  async goToVoting(): Promise<void> {
    this.stopTurnTimer();
    this.activeDrawingPlayerId.set(null);
    this.phase.set('voting');
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
    if (this.remoteRoomId()) {
      await this.syncStateToRemote();
    }
  }

  setLocalVotingMode(mode: 'secret' | 'direct'): void {
    this.localVotingMode.set(mode);
    this.votes.set({});
    this.localVoteIndex.set(0);
    this.isLocalBallotUnlocked.set(false);
  }

  async castVote(voterId: string, targetId: string): Promise<void> {
    if (this.remoteRoomId()) {
      await this.remoteRoomService.submitFakeArtistVote(this.remoteRoomId()!, voterId, targetId);
    } else {
      this.votes.update((v) => ({ ...v, [voterId]: targetId }));
    }
  }

  async castLocalSecretVote(voterId: string, targetId: string): Promise<void> {
    this.votes.update((v) => ({ ...v, [voterId]: targetId }));
    this.isLocalBallotUnlocked.set(false);
    if (this.localVoteIndex() + 1 < this.effectiveMatch().players.length) {
      this.localVoteIndex.update((i) => i + 1);
    } else {
      await this.closeVotingAndEvaluate();
    }
  }

  async resolveDirectAccusation(targetPlayerId: string | null): Promise<void> {
    await this.evaluateAccusation(targetPlayerId, targetPlayerId === null, {});
  }

  async closeVotingAndEvaluate(): Promise<void> {
    const tally = tallyFakeArtistVotes(this.votes());
    await this.evaluateAccusation(tally.accusedPlayerId, tally.isTie, tally.counts);
  }

  private async evaluateAccusation(
    accusedId: string | null,
    isTie: boolean,
    voteCounts: Record<string, number>
  ): Promise<void> {
    this.accusedPlayerId.set(accusedId);
    const caught = !isTie && accusedId === this.fakeArtistId();
    if (caught && this.allowLastChance()) {
      this.lastChanceGuess.set(null);
      this.lastChanceSubmitted.set(false);
      this.lastChanceDraft = '';
      this.phase.set('last_chance');
      if (this.remoteRoomId()) await this.syncStateToRemote();
      return;
    }
    await this.commitRoundOutcome(accusedId, isTie, false, null, voteCounts);
  }

  submitLastChanceFromMaster(): void {
    const guess = this.lastChanceDraft.trim();
    if (!guess) return;
    this.lastChanceGuess.set(guess);
    this.lastChanceSubmitted.set(true);
    const w = this.currentWord();
    if (w && isFakeArtistGuessCorrect(guess, w.word)) {
      this.finalizeLastChance(true);
    }
  }

  async finalizeLastChance(success: boolean): Promise<void> {
    const tally = tallyFakeArtistVotes(this.votes());
    await this.commitRoundOutcome(
      this.accusedPlayerId(),
      false,
      success,
      this.lastChanceGuess(),
      tally.counts
    );
  }

  private async commitRoundOutcome(
    accusedId: string | null,
    isTie: boolean,
    lastChanceSuccess: boolean,
    guess: string | null,
    voteCounts: Record<string, number>
  ): Promise<void> {
    const m = this.effectiveMatch();
    const playerIds = m.players.map((p) => p.id);
    const w = this.currentWord()!;
    const outcome = calculateFakeArtistOutcome({
      playerIds,
      fakeArtistId: this.fakeArtistId(),
      accusedPlayerId: accusedId,
      isTie,
      lastChanceSuccess,
    });

    this.currentOutcome.set(outcome);
    this.phase.set('round_result');

    const roundInputs: Record<string, FakeArtistRoundInput> = {};
    for (const pid of playerIds) {
      const isFake = pid === this.fakeArtistId();
      const wonRound =
        outcome.winnerSide === 'artists' ? !isFake : isFake;
      roundInputs[pid] = {
        pointsEarned: outcome.pointsByPlayer[pid] ?? 0,
        role: isFake ? 'fake_artist' : 'artist',
        wonRound,
        votedForId: this.votes()[pid] ?? null,
        votesReceived: voteCounts[pid] ?? 0,
        secretWord: w.word,
        category: w.category,
        winnerSide: outcome.winnerSide,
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
    this.currentWord.set(null);
    this.fakeArtistId.set('');
    this.strokes.set([]);
    this.votes.set({});
    this.currentOutcome.set(null);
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
      await this.remoteRoomService.createOrUpdateFakeArtistRoom(
        code,
        m,
        playersData,
        this.buildRemoteStatePayload(),
        'lobby'
      );
      this.remoteRoomId.set(code);
      if (m.players[0]) this.remoteRoomService.saveClaimedSession(code, m.players[0].id);
      try {
        localStorage.setItem(`fake_artist_master_room_${m.id}`, code);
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

  private buildRemoteStatePayload(): RemoteFakeArtistState {
    const w = this.currentWord();
    const meta = getFakeArtistPackMeta(w?.category || this.selectedPack());
    const curPhase = this.phase();
    const remotePhase: RemoteFakeArtistState['phase'] =
      curPhase === 'setup_round'
        ? 'lobby'
        : curPhase === 'reveal_local'
          ? 'drawing'
          : curPhase;
    const outcome = this.currentOutcome();
    const tally = tallyFakeArtistVotes(this.votes());

    return {
      roundNumber: this.currentRoundDisplay(),
      phase: remotePhase,
      category: w?.category || this.selectedPack(),
      categoryLabel: meta.label,
      categoryEmoji: meta.emoji,
      turnOrder: this.turnOrder(),
      playerColors: this.playerColors(),
      currentLap: this.currentLap(),
      maxLaps: this.strokeRounds(),
      activePlayerId: this.activeDrawingPlayerId(),
      turnEndsAt: this.turnEndsAt,
      turnTimerSeconds: this.turnTimerSeconds(),
      strokes: this.strokes(),
      votes: this.votes(),
      votedPlayerIds: Object.keys(this.votes()),
      accusedPlayerId: this.accusedPlayerId(),
      lastChanceGuess: this.lastChanceGuess(),
      lastChanceSubmitted: this.lastChanceSubmitted(),
      revealedSummary:
        remotePhase === 'round_result' && outcome && w
          ? {
              winnerSide: outcome.winnerSide,
              reason: outcome.reason,
              secretWord: w.word,
              fakeArtistId: this.fakeArtistId(),
              accusedPlayerId: outcome.accusedPlayerId,
              isTie: outcome.isTie,
              lastChanceGuess: this.lastChanceGuess(),
              lastChanceSuccess: outcome.lastChanceSuccess,
              voteCounts: tally.counts,
              votes: this.votes(),
              pointsByPlayer: outcome.pointsByPlayer,
            }
          : null,
    };
  }

  private async syncStateToRemote(status?: 'lobby' | 'playing' | 'ended'): Promise<void> {
    const code = this.remoteRoomId();
    if (!code) return;
    await this.remoteRoomService.updateFakeArtistState(
      code,
      this.buildRemoteStatePayload(),
      this.buildRemotePlayersPayload(),
      status
    );
  }

  private async syncAllSecretsToRemote(): Promise<void> {
    const code = this.remoteRoomId();
    const w = this.currentWord();
    if (!code || !w) return;
    const roundNum = this.currentRoundDisplay();
    const meta = getFakeArtistPackMeta(w.category);
    const players = this.remoteRoomDoc()?.players || [];

    for (const rp of players) {
      if (rp.claimedByUid) {
        const key = `${rp.id}_${rp.claimedByUid}`;
        if (this.syncedSecretsRound.get(key) !== roundNum) {
          this.syncedSecretsRound.set(key, roundNum);
          const isFake = rp.id === this.fakeArtistId();
          const secret: RemoteFakeArtistSecret = {
            roundNumber: roundNum,
            playerId: rp.id,
            uid: rp.claimedByUid,
            role: isFake ? 'fake_artist' : 'artist',
            isImpostor: isFake,
            word: isFake ? null : w.word,
            category: w.category,
            categoryLabel: meta.label,
            updatedAt: Date.now(),
          };
          await this.remoteRoomService.writeFakeArtistPlayerSecret(code, rp.claimedByUid, secret);
        }
      }
    }
  }

  private subscribeToRemoteRoom(code: string): void {
    if (this.remoteRoomUnsub) this.remoteRoomUnsub();
    this.remoteRoomUnsub = this.remoteRoomService.listenToRoom(code, (doc) => {
      this.remoteRoomDoc.set(doc);
      const st = doc.fakeArtistState;
      if (st && st.roundNumber === this.currentRoundDisplay()) {
        if (this.phase() === 'drawing' || this.phase() === 'reveal_local') {
          if (st.strokes && st.strokes.length !== this.strokes().length) {
            this.strokes.set(st.strokes);
            this.currentLap.set(st.currentLap || 1);
            this.activeDrawingPlayerId.set(st.activePlayerId ?? null);
            this.turnEndsAt = st.turnEndsAt ?? null;
            if (st.phase === 'voting') {
              this.stopTurnTimer();
              this.phase.set('voting');
            } else {
              this.startTurnTimer();
              setTimeout(() => this.sharedCanvas?.resetTurnLock(), 0);
            }
          }
        }
        if (this.phase() === 'voting' && st.votes) {
          if (JSON.stringify(st.votes) !== JSON.stringify(this.votes())) {
            this.votes.set(st.votes);
          }
        }
        if (this.phase() === 'last_chance' && st.lastChanceSubmitted && st.lastChanceGuess) {
          if (!this.lastChanceSubmitted()) {
            this.lastChanceGuess.set(st.lastChanceGuess);
            this.lastChanceSubmitted.set(true);
            const w = this.currentWord();
            if (w && isFakeArtistGuessCorrect(st.lastChanceGuess, w.word)) {
              this.finalizeLastChance(true);
            }
          }
        }
      }
      if (this.currentWord() && this.phase() !== 'setup_round') {
        this.syncAllSecretsToRemote();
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
