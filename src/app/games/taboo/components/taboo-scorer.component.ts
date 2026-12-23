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
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { MatchRecord } from '../../../core/models/match.interface';
import { MatchManagerService } from '../../../core/services/match-manager.service';
import { GameRegistryService } from '../../../core/services/game-registry.service';
import {
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
  RemoteTabooSpeakerSecret,
  RemoteTabooState,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  TABOO_CATEGORY_META,
  TabooCard,
  TabooCategory,
  encodeForbiddenList,
  getTabooDeck,
  pickNextTabooCard,
} from '../taboo.words';
import {
  TabooActionKind,
  TabooActionLog,
  TabooConfig,
  TabooRoundInput,
  TabooTurnSummary,
  applyAtomicTabooAction,
  computeTabooTurnScore,
  rankTabooPlayers,
} from '../taboo.engine';

type ViewPhase = 'lobby' | 'handoff' | 'playing' | 'turn_result';

@Component({
  selector: 'app-taboo-scorer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="taboo-scorer">
      <!-- BARRA SUPERIOR Y MARCADOR -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Turno {{ roundNumber() }}</span>
            <span class="deck-pill">{{ categoryMeta().emoji }} {{ categoryMeta().label }}</span>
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
              [class.is-turn]="item.playerId === speakerPlayerId() && phase() !== 'turn_result'"
              [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
            >
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} pts</span>
            </div>
          }
        </div>
      </div>

      <!-- LOBBY REMOTO -->
      @if (isRemoteActive() && phase() === 'lobby') {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">🚫</div>
          <h2 class="phase-title">Sala #{{ remoteRoomId() }} Lista</h2>
          <p class="phase-subtitle">
            Conectados: <strong>{{ connectedCount() }}/{{ match().players.length }}</strong>.
            Solo el emisor verá la palabra y las 5 prohibidas en su móvil.
          </p>
          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Ver QR / Código</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="prepareNextTurn()">
              <span class="material-symbols-outlined">play_arrow</span>
              <span>¡Comenzar Turno 1!</span>
            </button>
          </div>
        </div>
      } @else if (phase() === 'handoff') {
        <!-- ============================================================ -->
        <!-- PANTALLA DE TRANSICIÓN / PRIVACIDAD                          -->
        <!-- ============================================================ -->
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge">Pantalla de Privacidad</span>
          <div class="hero-emoji">🫣</div>
          <h2 class="phase-title">
            Pasa el dispositivo a {{ speakerPlayer()?.name }}
          </h2>
          <p class="phase-subtitle">
            La tarjeta y sus 5 palabras prohibidas están ocultas. Pulsa el botón cuando solo
            <strong>{{ speakerPlayer()?.name }}</strong> mire la pantalla para iniciar el reloj de
            <strong>{{ config().roundTimerSeconds }}s</strong>.
          </p>
          <button type="button" class="btn-primary-hero" (click)="startTurnNow()">
            <span class="material-symbols-outlined">timer</span>
            <span>Soy {{ speakerPlayer()?.name }} • Iniciar Reloj</span>
          </button>
        </div>
      } @else if (phase() === 'playing') {
        <!-- ============================================================ -->
        <!-- TURNO ACTIVO (EMISOR O ÁRBITRO EN SALA)                      -->
        <!-- ============================================================ -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <div class="playing-top">
            <div class="speaker-tag">
              <span>🎙️ Emisor:</span>
              <strong>{{ speakerPlayer()?.name }}</strong>
            </div>
            <div class="timer-pill" [class.urgent]="remainingSeconds() <= 10">
              <span class="material-symbols-outlined">timer</span>
              <span class="tabular-nums">{{ remainingSeconds() }}s</span>
            </div>
          </div>

          <!-- Contadores en vivo -->
          <div class="counters-strip">
            <div class="counter-box hit">
              <strong class="tabular-nums">{{ liveHits() }}</strong>
              <span>Aciertos</span>
            </div>
            <div class="counter-box skip">
              <strong class="tabular-nums">
                {{ liveSkips() }}{{ config().maxSkipsPerTurn > 0 ? '/' + config().maxSkipsPerTurn : '' }}
              </strong>
              <span>Omisiones</span>
            </div>
            <div class="counter-box taboo">
              <strong class="tabular-nums">{{ liveTaboos() }}</strong>
              <span>Infracciones</span>
            </div>
            <div class="counter-box score">
              <strong class="tabular-nums">{{ liveTurnScore() }}</strong>
              <span>Puntos</span>
            </div>
          </div>

          <!-- TARJETA TABÚ (visible en local o si el Master es el emisor) -->
          @if (!isRemoteActive() || isMasterSpeaker()) {
            @if (activeCard(); as card) {
              <div class="taboo-card-box">
                <div class="tc-header">
                  <span class="tc-chip">TARJETA #{{ activeCardSeq() + 1 }}</span>
                  <span class="tc-word">{{ card.word }}</span>
                </div>
                <div class="tc-forbidden-list">
                  @for (fw of card.forbidden; track fw) {
                    <div class="tc-forbidden-item">
                      <span class="fw-x">✕</span>
                      <span>{{ fw }}</span>
                    </div>
                  }
                </div>
              </div>
            }
          } @else {
            <!-- Vista árbitro cuando otro jugador remoto es el emisor -->
            <div class="referee-box">
              <span class="ref-emoji">👂</span>
              <h3>Escucha a {{ speakerPlayer()?.name }}</h3>
              <p class="phase-subtitle">
                La tarjeta secreta solo se muestra en el móvil de {{ speakerPlayer()?.name }}.
                Usa los botones de abajo para registrar <strong>¡Acierto!</strong> o
                <strong>¡Infracción!</strong> al instante (control atómico sin doble puntaje).
              </p>
            </div>
          }

          @if (actionFeedback()) {
            <div class="feedback-toast">{{ actionFeedback() }}</div>
          }

          <!-- Botones de acción -->
          <div class="action-buttons-grid">
            <button
              type="button"
              class="btn-act taboo"
              [disabled]="isSubmittingAction()"
              (click)="triggerAction('taboo')"
            >
              <span class="act-icon">🚨</span>
              <span>Infracción {{ config().tabooPenalty ? '(-1)' : '(0)' }}</span>
            </button>

            <button
              type="button"
              class="btn-act skip"
              [disabled]="isSubmittingAction() || !canSkip()"
              (click)="triggerAction('skip')"
            >
              <span class="act-icon">⏭️</span>
              <span>{{ canSkip() ? 'Omitir (0)' : 'Sin omisiones' }}</span>
            </button>

            <button
              type="button"
              class="btn-act hit"
              [disabled]="isSubmittingAction()"
              (click)="triggerAction('hit')"
            >
              <span class="act-icon">✅</span>
              <span>¡Acierto! (+1)</span>
            </button>
          </div>

          <button type="button" class="btn-end-turn-link" (click)="finishCurrentTurn()">
            Terminar turno ahora
          </button>
        </div>
      } @else if (phase() === 'turn_result') {
        <!-- ============================================================ -->
        <!-- RESUMEN DEL TURNO                                            -->
        <!-- ============================================================ -->
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge gold">Tiempo Finalizado</span>
          <h2 class="phase-title">Turno de {{ speakerPlayer()?.name }}</h2>
          @if (lastTurnSummary(); as sum) {
            <div class="summary-big-score tabular-nums">
              {{ sum.score >= 0 ? '+' + sum.score : sum.score }} pts
            </div>
            <div class="counters-strip wide">
              <div class="counter-box hit"><strong>{{ sum.hits }}</strong><span>Aciertos</span></div>
              <div class="counter-box skip"><strong>{{ sum.skips }}</strong><span>Omisiones</span></div>
              <div class="counter-box taboo"><strong>{{ sum.taboos }}</strong><span>Infracciones</span></div>
            </div>
          }

          @if (actionHistory().length > 0) {
            <div class="history-list">
              @for (log of actionHistory(); track log.seq) {
                <div class="log-row" [class]="'log-' + log.action">
                  <span class="log-badge">
                    {{ log.action === 'hit' ? '✅' : log.action === 'taboo' ? '🚨' : '⏭️' }}
                  </span>
                  <span class="log-word">{{ log.word || ('Tarjeta #' + (log.seq + 1)) }}</span>
                  @if (log.byName) {
                    <span class="log-by">{{ log.byName }}</span>
                  }
                </div>
              }
            </div>
          }

          <div class="lobby-actions">
            @if (match().status === 'completed') {
              <button type="button" class="btn-primary-hero" (click)="showFinalModal.set(true)">
                <span class="material-symbols-outlined">emoji_events</span>
                <span>Ver Podio Final</span>
              </button>
            } @else {
              <button type="button" class="btn-primary-hero" (click)="prepareNextTurn()">
                <span class="material-symbols-outlined">arrow_forward</span>
                <span>Siguiente Jugador</span>
              </button>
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
            <h2 class="final-title">¡Partida Finalizada!</h2>
            <div class="results-list">
              @for (item of rankings(); track item.playerId; let i = $index) {
                @let p = getPlayerById(item.playerId);
                <div class="result-row" [class.top]="i === 0">
                  <span class="res-rank">{{ i === 0 ? '👑' : item.rank + 'º' }}</span>
                  <div class="res-info">
                    <span class="res-name">{{ p?.name }}</span>
                    <span class="res-sub">{{ item.totalHits }} aciertos • {{ item.totalTaboos }} infracciones</span>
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
                <h3 class="modal-title">Sala Palabras Prohibidas</h3>
                <span class="modal-subtitle">Tarjeta privada y botones atómicos en vivo</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>🔒 Solo el emisor ve la tarjeta:</strong> guardada en <code>player_secrets</code>.</li>
                <li><strong>⚡ Control atómico:</strong> evita doble puntuación si varios pulsan a la vez.</li>
                <li><strong>🚨 Botón de infracción:</strong> sincronizado en toda la mesa.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Palabras Prohibidas" class="room-qr-img" />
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
                  <span>{{ phase() === 'lobby' ? 'Comenzar Partida' : 'Volver al Juego' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .taboo-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .final-results-card, .remote-room-dialog {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art),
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
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(244,63,94,0.22); color: #fda4af; }
    .deck-pill { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }

    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245,158,11,0.5); background: rgba(245,158,11,0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16,185,129,0.6); background: rgba(16,185,129,0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255,255,255,0.25); color: #fff; }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; white-space: nowrap; flex-shrink: 0; }
    .score-chip.is-turn { border-color: #f43f5e; background: rgba(244,63,94,0.18); }
    .score-chip.is-leader { border-color: rgba(245,158,11,0.65); }
    .chip-pts { font-weight: 800; color: #fb7185; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .hero-emoji { font-size: 52px; }
    .phase-badge { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(244,63,94,0.22); color: #fda4af; }
    .phase-badge.gold { background: rgba(245,158,11,0.22); color: #fde047; }
    .phase-title { margin: 0; font-size: 23px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

    .playing-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .speaker-tag { font-size: 13px; display: inline-flex; gap: 5px; align-items: center; }
    .timer-pill { display: inline-flex; align-items: center; gap: 5px; padding: 6px 14px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 20px; font-weight: 900; }
    .timer-pill.urgent { background: rgba(244,63,94,0.24); border-color: #f43f5e; color: #fda4af; animation: pulse 0.8s infinite; }
    @keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }

    .counters-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; width: 100%; }
    .counters-strip.wide { grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 380px; }
    .counter-box { padding: 8px 6px; border-radius: var(--radius-md); background: var(--color-surface-container-high); display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 10px; color: var(--color-text-secondary); }
    .counter-box strong { font-size: 20px; font-weight: 900; }
    .counter-box.hit strong { color: #34d399; }
    .counter-box.skip strong { color: #fbbf24; }
    .counter-box.taboo strong { color: #fb7185; }
    .counter-box.score strong { color: #f8fafc; }

    .taboo-card-box { border-radius: 20px; overflow: hidden; border: 2px solid #f43f5e; background: var(--color-surface-container-high); box-shadow: 0 12px 28px rgba(0,0,0,0.3); }
    .tc-header { background: linear-gradient(135deg,#f43f5e,#e11d48); padding: 18px 16px; display: flex; flex-direction: column; align-items: center; gap: 4px; color: #fff; text-align: center; }
    .tc-chip { font-size: 10px; font-weight: 800; letter-spacing: 1px; opacity: 0.9; }
    .tc-word { font-size: 30px; font-weight: 900; text-transform: uppercase; }
    .tc-forbidden-list { padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .tc-forbidden-item { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 12px; border-radius: 12px; background: rgba(244,63,94,0.14); border: 1px solid rgba(244,63,94,0.4); font-size: 16px; font-weight: 800; color: var(--color-text-primary); }
    :host-context([data-theme='light']) .tc-forbidden-item { color: #881337; background: rgba(244,63,94,0.12); border-color: rgba(225,29,72,0.45); }
    .fw-x { color: #e11d48; font-weight: 900; }

    .referee-box { padding: 20px 14px; border-radius: 18px; background: var(--color-surface-container-high); border: 1px dashed rgba(244,63,94,0.5); display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
    .ref-emoji { font-size: 40px; }
    .referee-box h3 { margin: 0; font-size: 18px; }

    .feedback-toast { padding: 8px 12px; border-radius: 10px; background: rgba(245,158,11,0.2); border: 1px solid #f59e0b; color: #fde047; font-size: 12px; font-weight: 800; text-align: center; }

    .action-buttons-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .btn-act { min-height: 70px; border-radius: 16px; border: none; color: #fff; font-size: 12px; font-weight: 900; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; cursor: pointer; padding: 8px 4px; text-align: center; }
    .btn-act:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-act.taboo { background: linear-gradient(135deg,#e11d48,#9f1239); }
    .btn-act.skip { background: linear-gradient(135deg,#f59e0b,#d97706); color: #0f172a; }
    .btn-act.hit { background: linear-gradient(135deg,#10b981,#047857); }
    .act-icon { font-size: 22px; }

    .btn-end-turn-link { align-self: center; background: transparent; border: none; color: var(--color-text-secondary); font-size: 12px; font-weight: 700; text-decoration: underline; cursor: pointer; }

    .summary-big-score { font-size: 42px; font-weight: 900; color: #34d399; }
    .history-list { width: 100%; display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
    .log-row { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: var(--color-surface-container-high); font-size: 13px; text-align: left; }
    .log-word { flex: 1; font-weight: 800; }
    .log-by { font-size: 11px; color: var(--color-text-secondary); }

    .btn-primary-hero { min-height: 48px; padding: 0 20px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#f43f5e,#fb923c); color: #fff; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .btn-secondary-outline { min-height: 44px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-decoration: none; }

    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.84); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .remote-room-dialog, .final-results-card { width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .final-results-card { align-items: center; text-align: center; }
    .final-title { margin: 0; font-size: 24px; font-weight: 900; }
    .results-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .result-row { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .result-row.top { border: 1px solid rgba(245,158,11,0.7); background: rgba(245,158,11,0.14); }
    .res-rank { font-size: 20px; width: 32px; text-align: center; }
    .res-info { flex: 1; display: flex; flex-direction: column; text-align: left; }
    .res-name { font-size: 16px; font-weight: 800; }
    .res-sub { font-size: 12px; color: var(--color-text-secondary); }
    .res-total { font-size: 18px; font-weight: 900; color: #fb7185; }
    .final-btns { display: flex; gap: 10px; width: 100%; justify-content: center; }

    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg,#f43f5e,#fb923c); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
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
    .btn-copy-link { padding: 0 14px; border-radius: var(--radius-md); border: none; background: #f43f5e; color: #fff; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #f43f5e; border-color: #f43f5e; color: #fff; }
    .room-players-list { display: flex; flex-direction: column; gap: 6px; }
    .room-player-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 13px; }
    .rp-status.ok { color: #34d399; font-weight: 700; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245,158,11,0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class TabooScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<TabooConfig, TabooRoundInput>>();

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('taboo')?.metadata.theme);
  readonly config = computed<TabooConfig>(() => ({
    category: (this.match().config?.category || 'mix') as TabooCategory,
    roundTimerSeconds: Number(this.match().config?.roundTimerSeconds ?? 60),
    maxSkipsPerTurn: Number(this.match().config?.maxSkipsPerTurn ?? 3),
    roundsPerPlayer: Number(this.match().config?.roundsPerPlayer ?? 1),
    tabooPenalty: this.match().config?.tabooPenalty ?? true,
  }));
  readonly categoryMeta = computed(
    () => TABOO_CATEGORY_META[this.config().category] || TABOO_CATEGORY_META.mix
  );

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);
  readonly showFinalModal = signal(false);

  // Estado local / tarjeta actual retenida por el Master
  readonly localPhase = signal<ViewPhase>('handoff');
  readonly localRoundNumber = signal(1);
  readonly activeCard = signal<TabooCard | null>(null);
  readonly usedCardIds = signal<string[]>([]);
  readonly localCardSeq = signal(0);
  readonly localHits = signal(0);
  readonly localSkips = signal(0);
  readonly localTaboos = signal(0);
  readonly localActionHistory = signal<TabooActionLog[]>([]);
  readonly localTurnSummary = signal<TabooTurnSummary | null>(null);
  readonly remainingSeconds = signal(0);
  readonly isSubmittingAction = signal(false);
  readonly actionFeedback = signal('');

  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private autoCreateTriggered = false;
  private lastSyncedSecretSeq = -1;
  private finishingTurn = false;

  readonly isRemoteActive = computed(() => !!this.remoteRoomId());
  readonly remoteState = computed<RemoteTabooState | null>(
    () => this.remoteRoomDoc()?.tabooState || null
  );

  readonly phase = computed<ViewPhase>(() =>
    this.isRemoteActive() ? this.remoteState()?.phase || 'lobby' : this.localPhase()
  );

  readonly roundNumber = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.roundNumber || 1
      : this.localRoundNumber()
  );

  readonly speakerPlayerId = computed(() => {
    if (this.isRemoteActive() && this.remoteState()?.speakerPlayerId) {
      return this.remoteState()!.speakerPlayerId;
    }
    const idx = (this.match().rounds?.length || 0) % (this.match().players.length || 1);
    return this.match().players[idx]?.id || '';
  });

  readonly speakerPlayer = computed(() => this.getPlayerById(this.speakerPlayerId()));
  readonly isMasterSpeaker = computed(() => this.speakerPlayerId() === this.masterPlayerId());

  readonly activeCardSeq = computed(() =>
    this.isRemoteActive() ? this.remoteState()?.activeCardSeq ?? 0 : this.localCardSeq()
  );

  readonly liveHits = computed(() =>
    this.isRemoteActive() ? this.remoteState()?.hits ?? 0 : this.localHits()
  );
  readonly liveSkips = computed(() =>
    this.isRemoteActive() ? this.remoteState()?.skips ?? 0 : this.localSkips()
  );
  readonly liveTaboos = computed(() =>
    this.isRemoteActive() ? this.remoteState()?.taboos ?? 0 : this.localTaboos()
  );
  readonly liveTurnScore = computed(() =>
    computeTabooTurnScore(this.liveHits(), this.liveTaboos(), this.config().tabooPenalty)
  );
  readonly canSkip = computed(() => {
    const max = this.config().maxSkipsPerTurn;
    return max <= 0 || this.liveSkips() < max;
  });

  readonly actionHistory = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.actionHistory || []
      : this.localActionHistory()
  );

  readonly lastTurnSummary = computed(() =>
    this.isRemoteActive()
      ? this.remoteState()?.lastTurnSummary || null
      : this.localTurnSummary()
  );

  readonly rankings = computed(() =>
    rankTabooPlayers(
      this.match().players.map((p) => p.id),
      (this.match().rounds || []).map((r) => r.data || {})
    )
  );

  readonly connectedCount = computed(() => {
    const mId = this.masterPlayerId();
    return this.match().players.filter(
      (p) => p.id === mId || !!this.getRemotePlayerInfo(p.id)?.claimedByUid
    ).length;
  });

  readonly deck = computed(() => getTabooDeck(this.config().category));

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

    // Sincroniza timer y rotación automática de la tarjeta secreta cuando cambia activeCardSeq
    effect(() => {
      const st = this.remoteState();
      if (!st || !this.isRemoteActive()) return;

      if (st.phase === 'playing') {
        if (st.timerEndsAt) {
          this.setupCountdown(st.timerEndsAt, () => this.finishCurrentTurn());
        }
        if (st.activeCardSeq !== this.lastSyncedSecretSeq) {
          this.lastSyncedSecretSeq = st.activeCardSeq;
          this.rotateAndSendSecretCard(st.roundNumber, st.activeCardSeq, st.speakerPlayerId);
        }
      } else {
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

  private drawNextCard(): TabooCard {
    const card = pickNextTabooCard(this.deck(), this.usedCardIds());
    this.usedCardIds.update((list) => [...list, card.id]);
    this.activeCard.set(card);
    return card;
  }

  private async rotateAndSendSecretCard(
    roundNumber: number,
    cardSeq: number,
    speakerId: string
  ): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) return;
    const card = this.drawNextCard();

    const pInfo = this.getRemotePlayerInfo(speakerId);
    const uid =
      pInfo?.claimedByUid ||
      (speakerId === this.masterPlayerId() ? this.remoteRoom.currentUserId() : null);
    if (!uid) return;

    const secret: RemoteTabooSpeakerSecret = {
      roundNumber,
      round: cardSeq,
      playerId: speakerId,
      uid,
      role: 'taboo_speaker',
      word: card.word,
      hint: encodeForbiddenList(card.forbidden),
      categoryLabel: this.categoryMeta().label,
      updatedAt: Date.now(),
    };
    await this.remoteRoom.writeTabooSpeakerSecret(rId, uid, secret);
  }

  async prepareNextTurn(): Promise<void> {
    const nextRound = (this.match().rounds?.length || 0) + 1;
    const speakerIdx = (this.match().rounds?.length || 0) % (this.match().players.length || 1);
    const speakerId = this.match().players[speakerIdx]?.id || '';

    this.activeCard.set(null);
    this.localCardSeq.set(0);
    this.localHits.set(0);
    this.localSkips.set(0);
    this.localTaboos.set(0);
    this.localActionHistory.set([]);
    this.localTurnSummary.set(null);
    this.lastSyncedSecretSeq = -1;
    this.finishingTurn = false;
    this.actionFeedback.set('');

    if (this.isRemoteActive()) {
      const nextState: RemoteTabooState = {
        roundNumber: nextRound,
        phase: 'handoff',
        speakerPlayerId: speakerId,
        activeCardSeq: 0,
        usedCardIds: this.usedCardIds(),
        timerEndsAt: null,
        timerSeconds: this.config().roundTimerSeconds,
        hits: 0,
        skips: 0,
        taboos: 0,
        maxSkipsPerTurn: this.config().maxSkipsPerTurn,
        tabooPenalty: this.config().tabooPenalty,
        lastAction: null,
        actionHistory: [],
        lastTurnSummary: null,
      };
      await this.remoteRoom.updateTabooState(
        this.remoteRoomId()!,
        nextState,
        this.buildRemotePlayers(),
        'playing'
      );
      return;
    }

    this.localRoundNumber.set(nextRound);
    this.localPhase.set('handoff');
  }

  async startTurnNow(): Promise<void> {
    const timerSec = this.config().roundTimerSeconds;
    const timerEndsAt = Date.now() + timerSec * 1000;

    if (this.isRemoteActive()) {
      const st = this.remoteState();
      if (!st) return;
      const nextState: RemoteTabooState = {
        ...st,
        phase: 'playing',
        activeCardSeq: 0,
        timerEndsAt,
        hits: 0,
        skips: 0,
        taboos: 0,
        lastAction: null,
        actionHistory: [],
      };
      await this.remoteRoom.updateTabooState(this.remoteRoomId()!, nextState);
      return;
    }

    this.drawNextCard();
    this.localPhase.set('playing');
    this.setupCountdown(timerEndsAt, () => this.finishCurrentTurn());
  }

  async triggerAction(action: TabooActionKind): Promise<void> {
    if (this.phase() !== 'playing' || this.isSubmittingAction()) return;

    const seq = this.activeCardSeq();
    const resolvedWord = this.activeCard()?.word || '';
    const actorName = this.getPlayerById(this.masterPlayerId() || '')?.name || 'Anfitrión';

    if (this.isRemoteActive()) {
      this.isSubmittingAction.set(true);
      try {
        const res = await this.remoteRoom.performTabooAction(
          this.remoteRoomId()!,
          seq,
          action,
          actorName,
          this.isMasterSpeaker() ? resolvedWord : ''
        );
        if (!res.applied && res.reason === 'stale_card') {
          this.flashFeedback('⚠️ Esta tarjeta ya fue registrada por otro jugador.');
        } else if (!res.applied && res.reason === 'skip_limit') {
          this.flashFeedback('⛔ Sin omisiones restantes.');
        }
      } finally {
        this.isSubmittingAction.set(false);
      }
      return;
    }

    // Pass & Play local (también pasa por la misma función atómica)
    const outcome = applyAtomicTabooAction({
      activeCardSeq: this.localCardSeq(),
      expectedCardSeq: seq,
      action,
      hits: this.localHits(),
      skips: this.localSkips(),
      taboos: this.localTaboos(),
      maxSkipsPerTurn: this.config().maxSkipsPerTurn,
      tabooPenalty: this.config().tabooPenalty,
    });
    if (!outcome.applied) return;

    this.localCardSeq.set(outcome.nextCardSeq);
    this.localHits.set(outcome.hits);
    this.localSkips.set(outcome.skips);
    this.localTaboos.set(outcome.taboos);
    this.localActionHistory.update((h) => [
      ...h,
      { seq, word: resolvedWord, action },
    ]);
    this.drawNextCard();
  }

  async finishCurrentTurn(): Promise<void> {
    if (this.phase() !== 'playing' || this.finishingTurn) return;
    this.finishingTurn = true;
    this.clearCountdown();

    const hits = this.liveHits();
    const skips = this.liveSkips();
    const taboos = this.liveTaboos();
    const score = computeTabooTurnScore(hits, taboos, this.config().tabooPenalty);
    const summary: TabooTurnSummary = { hits, skips, taboos, score };
    const speakerId = this.speakerPlayerId();

    const roundInputs: Record<string, TabooRoundInput> = {};
    for (const p of this.match().players) {
      if (p.id === speakerId) {
        roundInputs[p.id] = { pointsEarned: score, hits, skips, taboos };
      } else {
        roundInputs[p.id] = { pointsEarned: 0, hits: 0, skips: 0, taboos: 0 };
      }
    }

    await this.matchManager.commitRound(roundInputs);
    const updatedMatch =
      (this.matchManager.currentMatch() as MatchRecord<TabooConfig, TabooRoundInput>) ||
      this.match();
    const isGameOver = updatedMatch.status === 'completed';

    if (this.isRemoteActive()) {
      const rId = this.remoteRoomId()!;
      const st = this.remoteState()!;
      const nextState: RemoteTabooState = {
        ...st,
        phase: 'turn_result',
        timerEndsAt: null,
        lastTurnSummary: summary,
      };
      await this.remoteRoom.updateTabooState(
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
      return;
    }

    this.localTurnSummary.set(summary);
    this.localPhase.set('turn_result');
    if (isGameOver) {
      this.showFinalModal.set(true);
    }
  }

  private flashFeedback(msg: string): void {
    this.actionFeedback.set(msg);
    setTimeout(() => {
      if (this.actionFeedback() === msg) this.actionFeedback.set('');
    }, 2200);
  }

  private buildRemotePlayers(matchOverride?: MatchRecord<TabooConfig, TabooRoundInput>): RemotePlayerInfo[] {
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

      const initialState: RemoteTabooState = {
        roundNumber: 0,
        phase: 'lobby',
        speakerPlayerId: this.match().players[0]?.id || '',
        activeCardSeq: 0,
        usedCardIds: [],
        timerEndsAt: null,
        timerSeconds: this.config().roundTimerSeconds,
        hits: 0,
        skips: 0,
        taboos: 0,
        maxSkipsPerTurn: this.config().maxSkipsPerTurn,
        tabooPenalty: this.config().tabooPenalty,
        lastAction: null,
        actionHistory: [],
        lastTurnSummary: null,
      };

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateTabooRoom(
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
    if (this.phase() === 'lobby') {
      this.prepareNextTurn();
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
    return `${origin}/match/join?room=${code}&game=taboo`;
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
    this.router.navigate(['/match/new/taboo']);
  }
}
