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
  RemoteCodenamesLeaderSecret,
  RemoteCodenamesState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  CODENAMES_PACK_META,
  CodenamesPack,
  getCodenamesWordPool,
} from '../codenames.words';
import {
  CodenamesBoardCard,
  CodenamesBoardSize,
  CodenamesCardRole,
  CodenamesClue,
  CodenamesConfig,
  CodenamesRoundInput,
  CodenamesTeam,
  applyCodenamesGuess,
  assignCodenamesTeamsAndLeaders,
  computeGuessesAllowed,
  countRemainingAgents,
  decodeCodenamesKey,
  encodeCodenamesKey,
  generateCodenamesBoard,
} from '../codenames.engine';

type ViewPhase = 'lobby' | 'clue' | 'guessing' | 'round_over';

@Component({
  selector: 'app-codenames-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="codenames-scorer">
      <!-- BARRA SUPERIOR Y MARCADOR -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Ronda {{ roundNumber() }}</span>
            <span class="pack-pill">{{ packMeta().emoji }} {{ packMeta().label }}</span>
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

        <div class="teams-bar">
          <div class="team-pill red" [class.active]="activeTeam() === 'red' && phase() !== 'round_over'">
            <span class="tp-name">🔴 ROJO</span>
            <strong class="tp-rem tabular-nums">{{ remainingRed() }}</strong>
            <span class="tp-sub">restantes</span>
          </div>
          <div class="series-pill tabular-nums">
            {{ teamWins().red }} – {{ teamWins().blue }}
          </div>
          <div class="team-pill blue" [class.active]="activeTeam() === 'blue' && phase() !== 'round_over'">
            <span class="tp-name">🔵 AZUL</span>
            <strong class="tp-rem tabular-nums">{{ remainingBlue() }}</strong>
            <span class="tp-sub">restantes</span>
          </div>
        </div>
      </div>

      <!-- LOBBY REMOTO -->
      @if (isRemoteActive() && phase() === 'lobby') {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">🕵️</div>
          <h2 class="phase-title">Sala #{{ remoteRoomId() }} Lista</h2>
          <p class="phase-subtitle">
            Conectados: <strong>{{ connectedCount() }}/{{ match().players.length }}</strong>.
            Asigna a los líderes de equipo en el modal de sala antes de empezar.
          </p>
          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Configurar Líderes / QR</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="startNewBoard()">
              <span class="material-symbols-outlined">play_arrow</span>
              <span>¡Repartir Tablero!</span>
            </button>
          </div>
        </div>
      } @else {
        <!-- BANNER DE TURNO / PISTA / INTENTOS -->
        <div class="turn-banner-card" [class]="'turn-' + activeTeam()" [style.background-image]="gameTheme()?.gradient">
          @if (phase() === 'round_over') {
            <div class="over-banner">
              <div class="over-emoji">{{ winReason() === 'assassin' ? '☠️' : '🏆' }}</div>
              <h2 class="over-title">
                ¡Gana el Equipo {{ winnerTeam() === 'red' ? 'ROJO' : 'AZUL' }}!
              </h2>
              <p class="over-sub">
                {{
                  winReason() === 'assassin'
                    ? 'El rival reveló la carta eliminatoria (Asesino).'
                    : '¡Encontraron todos sus agentes secretos!'
                }}
              </p>
              <div class="lobby-actions">
                @if (match().status === 'completed') {
                  <button type="button" class="btn-primary-hero" (click)="showFinalModal.set(true)">
                    <span class="material-symbols-outlined">emoji_events</span>
                    <span>Ver Resultado Final</span>
                  </button>
                } @else {
                  <button type="button" class="btn-primary-hero" (click)="startNewBoard()">
                    <span class="material-symbols-outlined">refresh</span>
                    <span>Nueva Ronda</span>
                  </button>
                }
              </div>
            </div>
          } @else if (phase() === 'clue') {
            <div class="clue-phase-bar">
              <div>
                <span class="turn-tag">
                  TURNO DEL EQUIPO {{ activeTeam() === 'red' ? 'ROJO' : 'AZUL' }}
                </span>
                <h3 class="turn-heading">
                  {{ isMyTurnAsLeader() || !isRemoteActive() ? 'Da una pista de 1 palabra + número' : 'Esperando pista del Líder...' }}
                </h3>
              </div>

              @if (!isRemoteActive()) {
                <button type="button" class="btn-leader-peek" (click)="openLeaderPrivacyGate()">
                  <span class="material-symbols-outlined">visibility</span>
                  <span>Vista Líder</span>
                </button>
              } @else if (isMyTurnAsLeader()) {
                <button type="button" class="btn-leader-peek" (click)="showKeyOverlay.set(!showKeyOverlay())">
                  <span class="material-symbols-outlined">{{ showKeyOverlay() ? 'visibility_off' : 'visibility' }}</span>
                  <span>{{ showKeyOverlay() ? 'Ocultar Clave' : 'Ver Clave' }}</span>
                </button>
              }
            </div>

            @if (!isRemoteActive() || isMyTurnAsLeader()) {
              <div class="clue-input-row">
                <input
                  type="text"
                  class="clue-word-input"
                  [(ngModel)]="clueWordDraft"
                  placeholder="Ej. OCÉANO"
                  maxlength="24"
                  autocomplete="off"
                />
                <select class="clue-num-select" [(ngModel)]="clueCountDraft">
                  <option [ngValue]="1">1</option>
                  <option [ngValue]="2">2</option>
                  <option [ngValue]="3">3</option>
                  <option [ngValue]="4">4</option>
                  <option [ngValue]="5">5</option>
                  <option [ngValue]="6">6</option>
                  <option [ngValue]="0">∞</option>
                </select>
                <button
                  type="button"
                  class="btn-send-clue"
                  [disabled]="!clueWordDraft().trim()"
                  (click)="submitClue()"
                >
                  Dar Pista
                </button>
              </div>
            }
          } @else if (phase() === 'guessing') {
            <div class="guessing-banner">
              <div class="gb-left">
                <span class="turn-tag">
                  PISTA {{ activeTeam() === 'red' ? 'ROJA' : 'AZUL' }}
                </span>
                <div class="active-clue-display">
                  <strong>{{ currentClue()?.word }}</strong>
                  <span class="clue-badge">{{ currentClue()?.count === 0 ? '∞' : currentClue()?.count }}</span>
                </div>
              </div>
              <div class="gb-right">
                <div class="attempts-pill">
                  <span>Intentos:</span>
                  <strong class="tabular-nums">{{ guessesRemaining() >= 90 ? '∞' : guessesRemaining() }}</strong>
                </div>
                <button type="button" class="btn-pass-turn" (click)="passTurn()">
                  Pasar turno
                </button>
              </div>
            </div>
            @if (!isRemoteActive()) {
              <div class="local-spy-row">
                <button type="button" class="btn-mini-peek" (click)="openLeaderPrivacyGate()">
                  👁️ Vista secreta del Líder
                </button>
              </div>
            } @else if (isMasterLeader()) {
              <div class="local-spy-row">
                <button type="button" class="btn-mini-peek" (click)="showKeyOverlay.set(!showKeyOverlay())">
                  {{ showKeyOverlay() ? '🙈 Ocultar mi clave de Líder' : '👁️ Ver mi clave de Líder' }}
                </button>
              </div>
            }
          }
        </div>

        <!-- TABLERO DE PALABRAS -->
        <div class="board-grid" [class.grid-4]="boardSize() === 16" [class.grid-5]="boardSize() === 25">
          @for (card of cards(); track card.index) {
            @let displayRole = getDisplayRoleForCard(card);
            <button
              type="button"
              class="word-card"
              [class.revealed]="card.revealed"
              [class.role-red]="displayRole === 'red'"
              [class.role-blue]="displayRole === 'blue'"
              [class.role-neutral]="displayRole === 'neutral'"
              [class.role-assassin]="displayRole === 'assassin'"
              [class.peek-only]="!card.revealed && displayRole !== null"
              [disabled]="card.revealed || phase() !== 'guessing' || (isRemoteActive() && isMasterLeader() && !allowHostGuessOverride)"
              (click)="onCardTap(card.index)"
            >
              @if (displayRole === 'assassin') {
                <span class="card-icon">☠</span>
              }
              <span class="card-word">{{ card.word }}</span>
            </button>
          }
        </div>

        <!-- HISTORIAL DE PISTAS -->
        @if (clueHistory().length > 0) {
          <div class="history-card" [style.background-image]="gameTheme()?.gradient">
            <span class="section-label">Historial de pistas</span>
            <div class="history-chips">
              @for (c of clueHistory(); track c.timestamp) {
                <span class="hist-chip" [class]="'hist-' + c.team">
                  {{ c.team === 'red' ? '🔴' : '🔵' }} {{ c.word }} <strong>{{ c.count === 0 ? '∞' : c.count }}</strong>
                </span>
              }
            </div>
          </div>
        }
      }

      <!-- MODAL DE PRIVACIDAD PARA PASAR AL LÍDER (LOCAL) -->
      @if (showLeaderGate()) {
        <div class="modal-overlay">
          <div class="privacy-dialog" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="hero-emoji">🫣</div>
            <h3 class="modal-title">Pasa el teléfono al Líder</h3>
            <p class="phase-subtitle">
              Solo el <strong>Líder del Equipo {{ activeTeam() === 'red' ? 'ROJO' : 'AZUL' }}</strong> debe mirar la clave secreta de colores.
            </p>
            <div class="final-btns">
              <button type="button" class="btn-secondary-outline" (click)="showLeaderGate.set(false)">Cancelar</button>
              <button type="button" class="btn-primary-hero" (click)="revealLocalLeaderKey()">
                Soy el Líder • Mostrar
              </button>
            </div>
          </div>
        </div>
      }

      <!-- MODAL DE CLAVE SECRETA (LOCAL) -->
      @if (showLocalKeyModal()) {
        <div class="modal-overlay">
          <div class="key-modal-dialog" [style.background-image]="gameTheme()?.gradient">
            <div class="km-header">
              <div>
                <h3 class="modal-title">Clave Secreta • Equipo {{ activeTeam() === 'red' ? 'ROJO' : 'AZUL' }}</h3>
                <span class="modal-subtitle">🔴 {{ remainingRed() }} • 🔵 {{ remainingBlue() }} • ☠ Negro = derrota</span>
              </div>
              <button type="button" class="btn-hide-key" (click)="showLocalKeyModal.set(false)">
                Ocultar
              </button>
            </div>

            <div class="board-grid mini" [class.grid-4]="boardSize() === 16" [class.grid-5]="boardSize() === 25">
              @for (card of cards(); track card.index) {
                @let role = localSecretKey()[card.index];
                <div
                  class="word-card mini-key"
                  [class.revealed]="card.revealed"
                  [class.role-red]="role === 'red'"
                  [class.role-blue]="role === 'blue'"
                  [class.role-neutral]="role === 'neutral'"
                  [class.role-assassin]="role === 'assassin'"
                >
                  @if (role === 'assassin') {
                    <span class="card-icon">☠</span>
                  }
                  <span class="card-word">{{ card.word }}</span>
                </div>
              }
            </div>

            @if (phase() === 'clue') {
              <div class="clue-input-row">
                <input
                  type="text"
                  class="clue-word-input"
                  [(ngModel)]="clueWordDraft"
                  placeholder="1 palabra..."
                  maxlength="24"
                />
                <select class="clue-num-select" [(ngModel)]="clueCountDraft">
                  <option [ngValue]="1">1</option>
                  <option [ngValue]="2">2</option>
                  <option [ngValue]="3">3</option>
                  <option [ngValue]="4">4</option>
                  <option [ngValue]="5">5</option>
                  <option [ngValue]="0">∞</option>
                </select>
                <button
                  type="button"
                  class="btn-send-clue"
                  [disabled]="!clueWordDraft().trim()"
                  (click)="submitClueAndHideKey()"
                >
                  Listo
                </button>
              </div>
            }
          </div>
        </div>
      }

      <!-- MODAL FINAL -->
      @if (showFinalModal() || match().status === 'completed') {
        <div class="modal-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="hero-emoji">🏆</div>
            <h2 class="final-title">
              ¡Victoria del Equipo {{ teamWins().red >= teamWins().blue ? 'ROJO' : 'AZUL' }}!
            </h2>
            <p class="phase-subtitle">
              Marcador final: 🔴 {{ teamWins().red }} – {{ teamWins().blue }} 🔵
            </p>
            <div class="final-btns">
              <a routerLink="/tabs/catalog" class="btn-secondary-outline">Catálogo</a>
              <button type="button" class="btn-primary-hero" (click)="playAgain()">Jugar Otra Vez</button>
            </div>
          </div>
        </div>
      }

      <!-- MODAL SALA REMOTA -->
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
                <h3 class="modal-title">Sala Código Secreto</h3>
                <span class="modal-subtitle">Clave privada solo para líderes de equipo</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🕵️ Roles separados:</strong> los líderes ven la clave; los agentes solo el tablero.</li>
                <li><strong>🔒 Anti-spoilers:</strong> el mapa se guarda en <code>player_secrets</code>.</li>
                <li><strong>☠ Asesino sincronizado:</strong> derrota inmediata al descubrir la carta negra.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Código Secreto" class="room-qr-img" />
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
                    @let team = teamAssignments()[p.id] || 'red';
                    @let isLeader = p.id === redLeaderId() || p.id === blueLeaderId();
                    <div class="room-player-row">
                      <span class="rp-name">
                        {{ team === 'red' ? '🔴' : '🔵' }} {{ p.name }}
                        <span class="rp-status" [class.ok]="p.id === masterPlayerId() || !!rInfo?.claimedByUid">
                          {{ p.id === masterPlayerId() ? '(Tú)' : rInfo?.claimedByUid ? '•' : '⏳' }}
                        </span>
                      </span>
                      <div class="rp-actions">
                        <button
                          type="button"
                          class="btn-mini-role"
                          [class.selected]="isLeader"
                          (click)="toggleTeamLeader(p.id, team)"
                        >
                          {{ isLeader ? '🕵️ Líder' : 'Agente' }}
                        </button>
                        <button
                          type="button"
                          class="btn-mini-team"
                          (click)="switchPlayerTeam(p.id)"
                        >
                          Cambiar Eq.
                        </button>
                      </div>
                    </div>
                  }
                </div>

                <button type="button" class="btn-primary-hero" (click)="startFromRoomModal()">
                  <span class="material-symbols-outlined">play_arrow</span>
                  <span>{{ phase() === 'lobby' ? 'Comenzar Partida' : 'Volver al Tablero' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .codenames-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .turn-banner-card, .history-card, .privacy-dialog, .key-modal-dialog, .final-results-card, .remote-room-dialog {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art),
    .privacy-dialog > *:not(.card-thematic-art),
    .final-results-card > *:not(.card-thematic-art),
    .remote-room-dialog > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 220px; height: 220px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.4; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-sm); }
    .status-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(245,158,11,0.22); color: #fde047; }
    .pack-pill { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }

    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245,158,11,0.5); background: rgba(245,158,11,0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16,185,129,0.6); background: rgba(16,185,129,0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255,255,255,0.25); color: #fff; }

    .teams-bar { display: flex; align-items: center; gap: 10px; }
    .team-pill { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); border: 2px solid transparent; }
    .team-pill.red.active { border-color: #ef4444; background: rgba(239,68,68,0.18); }
    .team-pill.blue.active { border-color: #3b82f6; background: rgba(59,130,246,0.18); }
    .tp-name { font-size: 12px; font-weight: 900; }
    .tp-rem { font-size: 22px; font-weight: 900; }
    .tp-sub { font-size: 10px; color: var(--color-text-secondary); }
    .series-pill { padding: 6px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); font-weight: 900; font-size: 14px; }

    .phase-card.centered { display: flex; flex-direction: column; align-items: center; text-align: center; gap: var(--space-md); padding: var(--space-lg); }
    .hero-emoji { font-size: 48px; }
    .phase-title { margin: 0; font-size: 22px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

    .turn-banner-card { border-width: 2px; display: flex; flex-direction: column; gap: 10px; }
    .turn-banner-card.turn-red { border-color: rgba(239,68,68,0.6); }
    .turn-banner-card.turn-blue { border-color: rgba(59,130,246,0.6); }
    .turn-tag { font-size: 10px; font-weight: 900; letter-spacing: 0.8px; color: var(--color-text-secondary); }
    .turn-heading { margin: 2px 0 0; font-size: 17px; font-weight: 900; }
    .clue-phase-bar, .guessing-banner { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .btn-leader-peek { display: inline-flex; align-items: center; gap: 5px; padding: 8px 14px; border-radius: var(--radius-full); border: 1px solid #f59e0b; background: rgba(245,158,11,0.18); color: #fde047; font-size: 12px; font-weight: 800; cursor: pointer; }
    .clue-input-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .clue-word-input { flex: 1; min-width: 140px; height: 42px; padding: 0 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 15px; font-weight: 800; text-transform: uppercase; }
    .clue-num-select { width: 64px; height: 42px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 16px; font-weight: 900; text-align: center; }
    .btn-send-clue { height: 42px; padding: 0 18px; border-radius: var(--radius-md); border: none; background: linear-gradient(135deg,#ef4444,#3b82f6); color: #fff; font-weight: 900; cursor: pointer; }
    .btn-send-clue:disabled { opacity: 0.45; cursor: not-allowed; }

    .active-clue-display { display: flex; align-items: center; gap: 8px; font-size: 22px; text-transform: uppercase; }
    .clue-badge { padding: 2px 10px; border-radius: var(--radius-full); background: #f59e0b; color: #0f172a; font-size: 16px; font-weight: 900; }
    .gb-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .attempts-pill { display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); font-size: 13px; }
    .btn-pass-turn { padding: 7px 14px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; }
    .local-spy-row { display: flex; justify-content: flex-end; }
    .btn-mini-peek { background: transparent; border: none; color: #fbbf24; font-size: 12px; font-weight: 700; text-decoration: underline; cursor: pointer; }

    .over-banner { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
    .over-emoji { font-size: 46px; }
    .over-title { margin: 0; font-size: 22px; font-weight: 900; }
    .over-sub { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    /* TABLERO */
    .board-grid { display: grid; gap: 7px; }
    .board-grid.grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .board-grid.grid-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .board-grid.mini { gap: 5px; }

    .word-card {
      min-height: 62px; padding: 6px 4px; border-radius: 11px;
      background: var(--color-surface-container-high);
      border: 2px solid var(--color-border-default);
      color: var(--color-text-primary);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      cursor: pointer; text-align: center; transition: transform 0.1s;
    }
    .word-card:active:not(:disabled) { transform: scale(0.96); }
    .word-card:disabled { cursor: default; }
    .word-card.mini-key { min-height: 46px; cursor: default; }
    .card-word { font-size: 10.5px; font-weight: 900; line-height: 1.15; word-break: break-word; text-transform: uppercase; }
    .card-icon { font-size: 14px; line-height: 1; }

    .word-card.role-red { background: #dc2626; border-color: #fca5a5; color: #fff; }
    .word-card.role-blue { background: #2563eb; border-color: #93c5fd; color: #fff; }
    .word-card.role-neutral { background: #78716c; border-color: #d6d3d1; color: #f5f5f4; }
    .word-card.role-assassin { background: #0f172a; border-color: #f59e0b; color: #fde047; }
    .word-card.peek-only { opacity: 0.78; border-style: dashed; }
    .word-card.revealed.mini-key { opacity: 0.3; text-decoration: line-through; }

    .history-card { display: flex; flex-direction: column; gap: 6px; }
    .section-label { font-size: 11px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }
    .history-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .hist-chip { padding: 4px 9px; border-radius: var(--radius-full); font-size: 11px; background: var(--color-surface-container-high); }
    .hist-chip.hist-red { border: 1px solid rgba(239,68,68,0.5); }
    .hist-chip.hist-blue { border: 1px solid rgba(59,130,246,0.5); }

    .btn-primary-hero { min-height: 48px; padding: 0 20px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#ef4444,#3b82f6); color: #fff; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .btn-secondary-outline { min-height: 44px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-decoration: none; }

    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.84); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .privacy-dialog, .final-results-card { width: 100%; max-width: 440px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: var(--space-lg); }
    .key-modal-dialog { width: 100%; max-width: 560px; display: flex; flex-direction: column; gap: 12px; padding: var(--space-md); }
    .km-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .btn-hide-key { padding: 7px 14px; border-radius: var(--radius-full); border: 1px solid #f59e0b; background: rgba(245,158,11,0.2); color: #fde047; font-weight: 800; cursor: pointer; }
    .final-title { margin: 0; font-size: 24px; font-weight: 900; }
    .final-btns { display: flex; gap: 10px; width: 100%; justify-content: center; }

    .remote-room-dialog { width: 100%; max-width: 490px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg,#ef4444,#3b82f6); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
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
    .room-qr-img { width: 164px; height: 164px; border-radius: 14px; background: #fff; padding: 8px; }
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
    .room-player-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 12px; flex-wrap: wrap; }
    .rp-name { font-weight: 700; }
    .rp-status.ok { color: #34d399; }
    .rp-actions { display: flex; gap: 5px; }
    .btn-mini-role, .btn-mini-team { padding: 4px 8px; border-radius: 8px; border: 1px solid var(--color-border-default); background: var(--color-surface-container); color: var(--color-text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
    .btn-mini-role.selected { background: rgba(245,158,11,0.28); border-color: #f59e0b; color: #fde047; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245,158,11,0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class CodenamesScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<CodenamesConfig, CodenamesRoundInput>>();

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('codenames')?.metadata.theme);
  readonly config = computed<CodenamesConfig>(() => ({
    boardSize: (Number(this.match().config?.boardSize) === 16 ? 16 : 25) as CodenamesBoardSize,
    pack: (this.match().config?.pack || 'all') as CodenamesPack,
    targetWins: Number(this.match().config?.targetWins ?? 1),
  }));
  readonly packMeta = computed(() => CODENAMES_PACK_META[this.config().pack] || CODENAMES_PACK_META.all);

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);
  readonly showFinalModal = signal(false);

  // Estado local Pass & Play (y clave secreta retenida en memoria por el Master)
  readonly localRoundNumber = signal(1);
  readonly localPhase = signal<ViewPhase>('clue');
  readonly localStartingTeam = signal<CodenamesTeam>('red');
  readonly localActiveTeam = signal<CodenamesTeam>('red');
  readonly localCards = signal<CodenamesBoardCard[]>([]);
  readonly localSecretKey = signal<CodenamesCardRole[]>([]);
  readonly localCurrentClue = signal<CodenamesClue | null>(null);
  readonly localClueHistory = signal<CodenamesClue[]>([]);
  readonly localGuessesRemaining = signal(0);
  readonly localWinnerTeam = signal<CodenamesTeam | null>(null);
  readonly localWinReason = signal<'all_found' | 'assassin' | null>(null);

  readonly showLeaderGate = signal(false);
  readonly showLocalKeyModal = signal(false);
  readonly showKeyOverlay = signal(false);

  readonly clueWordDraft = signal('');
  readonly clueCountDraft = signal<number>(2);
  readonly allowHostGuessOverride = true;

  private roomUnsub?: Unsubscribe;
  private autoCreateTriggered = false;
  private resolvingPendingGuess = false;

  readonly isRemoteActive = computed(() => !!this.remoteRoomId());
  readonly remoteState = computed<RemoteCodenamesState | null>(
    () => this.remoteRoomDoc()?.codenamesState || null
  );

  readonly phase = computed<ViewPhase>(() =>
    this.isRemoteActive() ? this.remoteState()?.phase || 'lobby' : this.localPhase()
  );
  readonly boardSize = computed<CodenamesBoardSize>(() =>
    this.isRemoteActive()
      ? this.remoteState()?.boardSize || this.config().boardSize
      : this.config().boardSize
  );
  readonly roundNumber = computed(() =>
    this.isRemoteActive() ? this.remoteState()?.roundNumber || 1 : this.localRoundNumber()
  );
  readonly activeTeam = computed<CodenamesTeam>(() =>
    this.isRemoteActive() ? this.remoteState()?.activeTeam || 'red' : this.localActiveTeam()
  );
  readonly cards = computed<CodenamesBoardCard[]>(() =>
    this.isRemoteActive() ? this.remoteState()?.cards || [] : this.localCards()
  );
  readonly currentClue = computed<CodenamesClue | null>(() =>
    this.isRemoteActive() ? this.remoteState()?.currentClue || null : this.localCurrentClue()
  );
  readonly clueHistory = computed<CodenamesClue[]>(() =>
    this.isRemoteActive() ? this.remoteState()?.clueHistory || [] : this.localClueHistory()
  );
  readonly guessesRemaining = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.guessesRemaining || 0
      : this.localGuessesRemaining()
  );
  readonly winnerTeam = computed<CodenamesTeam | null>(() =>
    this.isRemoteActive() ? this.remoteState()?.winnerTeam || null : this.localWinnerTeam()
  );
  readonly winReason = computed<'all_found' | 'assassin' | null>(() =>
    this.isRemoteActive() ? this.remoteState()?.winReason || null : this.localWinReason()
  );

  readonly remainingRed = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.remainingRed ?? countRemainingAgents(this.cards(), this.localSecretKey()).red
      : countRemainingAgents(this.localCards(), this.localSecretKey()).red
  );
  readonly remainingBlue = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.remainingBlue ?? countRemainingAgents(this.cards(), this.localSecretKey()).blue
      : countRemainingAgents(this.localCards(), this.localSecretKey()).blue
  );

  readonly teamAssignments = computed<Record<string, CodenamesTeam>>(() => {
    const remote = this.remoteState()?.teamAssignments;
    if (remote && Object.keys(remote).length > 0) return remote;
    return assignCodenamesTeamsAndLeaders(this.match().players.map((p) => p.id)).teamAssignments;
  });

  readonly redLeaderId = computed(() => {
    if (this.isRemoteActive()) return this.remoteState()?.redLeaderId || null;
    return assignCodenamesTeamsAndLeaders(this.match().players.map((p) => p.id)).redLeaderId;
  });

  readonly blueLeaderId = computed(() => {
    if (this.isRemoteActive()) return this.remoteState()?.blueLeaderId || null;
    return assignCodenamesTeamsAndLeaders(this.match().players.map((p) => p.id)).blueLeaderId;
  });

  readonly isMasterLeader = computed(() => {
    const mId = this.masterPlayerId();
    return !!mId && (mId === this.redLeaderId() || mId === this.blueLeaderId());
  });

  readonly isMyTurnAsLeader = computed(() => {
    const mId = this.masterPlayerId();
    if (!mId) return false;
    return this.activeTeam() === 'red' ? mId === this.redLeaderId() : mId === this.blueLeaderId();
  });

  readonly teamWins = computed(() => {
    const assign = this.teamAssignments();
    const redPid = Object.keys(assign).find((id) => assign[id] === 'red');
    const bluePid = Object.keys(assign).find((id) => assign[id] === 'blue');
    const totals = this.match().cumulativeScores || {};
    return {
      red: redPid ? totals[redPid] || 0 : 0,
      blue: bluePid ? totals[bluePid] || 0 : 0,
    };
  });

  readonly connectedCount = computed(() => {
    const mId = this.masterPlayerId();
    return this.match().players.filter(
      (p) => p.id === mId || !!this.getRemotePlayerInfo(p.id)?.claimedByUid
    ).length;
  });

  constructor() {
    effect(() => {
      const m = this.match();
      if (!this.masterPlayerId() && m.players.length > 0) {
        this.masterPlayerId.set(m.players[0].id);
      }
      if (!this.isRemoteActive() && this.localCards().length === 0) {
        this.initLocalBoard();
      }
    });

    effect(() => {
      const createFlag = this.route.snapshot.queryParamMap.get('createRoom');
      if (createFlag === 'true' && !this.autoCreateTriggered && !this.remoteRoomId()) {
        this.autoCreateTriggered = true;
        setTimeout(() => this.openRemoteRoomModal(true), 80);
      }
    });

    // Auto-resolver cartas propuestas por agentes remotos usando la clave secreta del Master
    effect(() => {
      const st = this.remoteState();
      if (!st || !this.isRemoteActive() || st.phase !== 'guessing') return;
      if (st.pendingGuessIndex === null || st.pendingGuessIndex === undefined) return;
      if (this.resolvingPendingGuess || this.localSecretKey().length === 0) return;

      this.resolvingPendingGuess = true;
      this.resolveGuess(st.pendingGuessIndex).finally(() => {
        this.resolvingPendingGuess = false;
      });
    });
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  getDisplayRoleForCard(card: CodenamesBoardCard): CodenamesCardRole | null {
    if (card.revealed) return card.revealedRole;
    if (this.phase() === 'round_over') {
      if (this.localSecretKey().length > card.index) return this.localSecretKey()[card.index];
      const decoded = decodeCodenamesKey(this.remoteState()?.revealedKey);
      return decoded[card.index] || null;
    }
    if (this.isRemoteActive() && this.showKeyOverlay() && this.isMasterLeader()) {
      return this.localSecretKey()[card.index] || null;
    }
    return null;
  }

  private initLocalBoard(): void {
    const startTeam: CodenamesTeam = Math.random() < 0.5 ? 'red' : 'blue';
    const board = generateCodenamesBoard(
      getCodenamesWordPool(this.config().pack),
      startTeam,
      this.config().boardSize
    );
    this.localStartingTeam.set(startTeam);
    this.localActiveTeam.set(startTeam);
    this.localCards.set(board.cards);
    this.localSecretKey.set(board.key);
    this.localPhase.set('clue');
    this.localCurrentClue.set(null);
    this.localClueHistory.set([]);
    this.localGuessesRemaining.set(0);
    this.localWinnerTeam.set(null);
    this.localWinReason.set(null);
    this.clueWordDraft.set('');
  }

  openLeaderPrivacyGate(): void {
    this.showLeaderGate.set(true);
  }

  revealLocalLeaderKey(): void {
    this.showLeaderGate.set(false);
    this.showLocalKeyModal.set(true);
  }

  async submitClueAndHideKey(): Promise<void> {
    await this.submitClue();
    this.showLocalKeyModal.set(false);
  }

  async submitClue(): Promise<void> {
    const word = this.clueWordDraft().trim().toUpperCase();
    if (!word) return;
    const count = Number(this.clueCountDraft()) || 0;
    const clue: CodenamesClue = {
      word,
      count,
      team: this.activeTeam(),
      timestamp: Date.now(),
    };
    const allowed = computeGuessesAllowed(count);
    this.clueWordDraft.set('');
    this.showKeyOverlay.set(false);

    if (this.isRemoteActive()) {
      await this.remoteRoom.submitCodenamesClue(this.remoteRoomId()!, clue, allowed);
      return;
    }

    this.localCurrentClue.set(clue);
    this.localClueHistory.update((h) => [...h, clue]);
    this.localGuessesRemaining.set(allowed);
    this.localPhase.set('guessing');
  }

  async onCardTap(cardIndex: number): Promise<void> {
    if (this.phase() !== 'guessing') return;
    await this.resolveGuess(cardIndex);
  }

  private async resolveGuess(cardIndex: number): Promise<void> {
    const currentCards = this.cards();
    const key = this.localSecretKey();
    if (!key.length) return;

    const outcome = applyCodenamesGuess({
      cards: currentCards,
      key,
      cardIndex,
      activeTeam: this.activeTeam(),
      guessesRemaining: this.guessesRemaining(),
    });

    if (this.isRemoteActive()) {
      const rId = this.remoteRoomId()!;
      const st = this.remoteState()!;
      let isGameOver = false;
      let updatedMatch = this.match();

      if (outcome.winnerTeam) {
        await this.commitWin(outcome.winnerTeam, outcome.winReason || 'all_found');
        updatedMatch =
          (this.matchManager.currentMatch() as MatchRecord<CodenamesConfig, CodenamesRoundInput>) ||
          this.match();
        isGameOver = updatedMatch.status === 'completed';
      }

      const nextState: RemoteCodenamesState = {
        ...st,
        phase: outcome.nextPhase,
        activeTeam: outcome.nextTeam,
        cards: outcome.cards,
        remainingRed: outcome.remainingRed,
        remainingBlue: outcome.remainingBlue,
        guessesRemaining: outcome.nextGuessesRemaining,
        pendingGuessIndex: null,
        pendingGuessBy: null,
        winnerTeam: outcome.winnerTeam,
        winReason: outcome.winReason,
        revealedKey: outcome.nextPhase === 'round_over' ? encodeCodenamesKey(key) : null,
        teamWins: outcome.winnerTeam ? this.computeWinsFromMatch(updatedMatch) : st.teamWins,
      };

      await this.remoteRoom.updateCodenamesState(
        rId,
        nextState,
        this.buildRemotePlayers(updatedMatch),
        isGameOver ? 'ended' : 'playing'
      );

      if (isGameOver) {
        await this.remoteRoom.endRoom(rId, null);
        this.showFinalModal.set(true);
      }
      return;
    }

    // Pass & Play local
    this.localCards.set(outcome.cards);
    this.localActiveTeam.set(outcome.nextTeam);
    this.localPhase.set(outcome.nextPhase);
    this.localGuessesRemaining.set(outcome.nextGuessesRemaining);
    this.localWinnerTeam.set(outcome.winnerTeam);
    this.localWinReason.set(outcome.winReason);

    if (outcome.winnerTeam) {
      await this.commitWin(outcome.winnerTeam, outcome.winReason || 'all_found');
    }
  }

  private async commitWin(winnerTeam: CodenamesTeam, winReason: 'all_found' | 'assassin'): Promise<void> {
    const assign = this.teamAssignments();
    const roundInputs: Record<string, CodenamesRoundInput> = {};
    for (const p of this.match().players) {
      const team = assign[p.id] || 'red';
      roundInputs[p.id] = {
        pointsEarned: team === winnerTeam ? 1 : 0,
        team,
        winReason,
      };
    }
    await this.matchManager.commitRound(roundInputs);
  }

  private computeWinsFromMatch(m: MatchRecord<CodenamesConfig, CodenamesRoundInput>) {
    const assign = this.teamAssignments();
    const redPid = Object.keys(assign).find((id) => assign[id] === 'red');
    const bluePid = Object.keys(assign).find((id) => assign[id] === 'blue');
    const totals = m.cumulativeScores || {};
    return {
      red: redPid ? totals[redPid] || 0 : 0,
      blue: bluePid ? totals[bluePid] || 0 : 0,
    };
  }

  async passTurn(): Promise<void> {
    if (this.phase() !== 'guessing') return;
    if (this.isRemoteActive()) {
      await this.remoteRoom.passCodenamesTurn(this.remoteRoomId()!);
      return;
    }
    this.localActiveTeam.update((t) => (t === 'red' ? 'blue' : 'red'));
    this.localPhase.set('clue');
    this.localGuessesRemaining.set(0);
  }

  async startNewBoard(): Promise<void> {
    const startTeam: CodenamesTeam = Math.random() < 0.5 ? 'red' : 'blue';
    const board = generateCodenamesBoard(
      getCodenamesWordPool(this.config().pack),
      startTeam,
      this.config().boardSize
    );
    const rem = countRemainingAgents(board.cards, board.key);
    this.localSecretKey.set(board.key);
    this.showKeyOverlay.set(false);
    this.clueWordDraft.set('');

    if (this.isRemoteActive()) {
      const rId = this.remoteRoomId()!;
      const prev = this.remoteState();
      const nextRound = (prev?.roundNumber || 0) + 1;
      const nextState: RemoteCodenamesState = {
        roundNumber: nextRound,
        phase: 'clue',
        boardSize: this.config().boardSize,
        startingTeam: startTeam,
        activeTeam: startTeam,
        teamAssignments: this.teamAssignments(),
        redLeaderId: this.redLeaderId(),
        blueLeaderId: this.blueLeaderId(),
        teamWins: this.teamWins(),
        remainingRed: rem.red,
        remainingBlue: rem.blue,
        cards: board.cards,
        currentClue: null,
        clueHistory: [],
        guessesRemaining: 0,
        pendingGuessIndex: null,
        pendingGuessBy: null,
        winnerTeam: null,
        winReason: null,
        revealedKey: null,
      };
      await this.remoteRoom.updateCodenamesState(
        rId,
        nextState,
        this.buildRemotePlayers(),
        'playing'
      );
      await this.syncLeaderSecrets(rId, nextRound, board.key);
      return;
    }

    this.localRoundNumber.update((r) => r + 1);
    this.localStartingTeam.set(startTeam);
    this.localActiveTeam.set(startTeam);
    this.localCards.set(board.cards);
    this.localPhase.set('clue');
    this.localCurrentClue.set(null);
    this.localClueHistory.set([]);
    this.localGuessesRemaining.set(0);
    this.localWinnerTeam.set(null);
    this.localWinReason.set(null);
  }

  private async syncLeaderSecrets(
    roomId: string,
    roundNumber: number,
    key: CodenamesCardRole[]
  ): Promise<void> {
    const encoded = encodeCodenamesKey(key);
    const leaderIds = [this.redLeaderId(), this.blueLeaderId()].filter(Boolean) as string[];
    const players = this.remoteRoomDoc()?.players || this.buildRemotePlayers();

    for (const pid of leaderIds) {
      const pInfo = players.find((p) => p.id === pid);
      const uid =
        pInfo?.claimedByUid ||
        (pid === this.masterPlayerId() ? this.remoteRoom.currentUserId() : null);
      if (!uid) continue;

      const secret: RemoteCodenamesLeaderSecret = {
        roundNumber,
        playerId: pid,
        uid,
        role: 'codenames_leader',
        hint: encoded,
        category: this.teamAssignments()[pid] || 'red',
        updatedAt: Date.now(),
      };
      await this.remoteRoom.writeCodenamesLeaderSecret(roomId, uid, secret);
    }
  }

  private buildRemotePlayers(matchOverride?: MatchRecord<CodenamesConfig, CodenamesRoundInput>): RemotePlayerInfo[] {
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
      const { teamAssignments, redLeaderId, blueLeaderId } = assignCodenamesTeamsAndLeaders(
        this.match().players.map((p) => p.id)
      );

      const initialState: RemoteCodenamesState = {
        roundNumber: 0,
        phase: 'lobby',
        boardSize: this.config().boardSize,
        startingTeam: 'red',
        activeTeam: 'red',
        teamAssignments,
        redLeaderId,
        blueLeaderId,
        teamWins: { red: 0, blue: 0 },
        remainingRed: 0,
        remainingBlue: 0,
        cards: [],
        currentClue: null,
        clueHistory: [],
        guessesRemaining: 0,
        pendingGuessIndex: null,
        pendingGuessBy: null,
        winnerTeam: null,
        winReason: null,
        revealedKey: null,
      };

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateCodenamesRoom(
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
      if (this.localSecretKey().length > 0 && this.phase() !== 'lobby') {
        await this.syncLeaderSecrets(rId, this.roundNumber(), this.localSecretKey());
      }
    }
  }

  async toggleTeamLeader(playerId: string, team: CodenamesTeam): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.remoteState();
    if (!rId || !st) return;
    const nextState: RemoteCodenamesState = {
      ...st,
      redLeaderId: team === 'red' ? playerId : st.redLeaderId,
      blueLeaderId: team === 'blue' ? playerId : st.blueLeaderId,
    };
    await this.remoteRoom.updateCodenamesState(rId, nextState);
    if (this.localSecretKey().length > 0 && st.phase !== 'lobby') {
      await this.syncLeaderSecrets(rId, st.roundNumber, this.localSecretKey());
    }
  }

  async switchPlayerTeam(playerId: string): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.remoteState();
    if (!rId || !st) return;
    const nextTeam: CodenamesTeam = (st.teamAssignments[playerId] || 'red') === 'red' ? 'blue' : 'red';
    const teamAssignments = { ...st.teamAssignments, [playerId]: nextTeam };
    const nextState: RemoteCodenamesState = {
      ...st,
      teamAssignments,
      redLeaderId: st.redLeaderId === playerId && nextTeam !== 'red' ? null : st.redLeaderId,
      blueLeaderId: st.blueLeaderId === playerId && nextTeam !== 'blue' ? null : st.blueLeaderId,
    };
    await this.remoteRoom.updateCodenamesState(rId, nextState);
  }

  startFromRoomModal(): void {
    this.showRemoteModal.set(false);
    if (this.phase() === 'lobby') {
      this.startNewBoard();
    }
  }

  getJoinRoomUrl(): string {
    const code = this.remoteRoomId() || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/match/join?room=${code}&game=codenames`;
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
    this.router.navigate(['/match/new/codenames']);
  }
}
