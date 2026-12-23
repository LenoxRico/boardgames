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
import { Router, RouterModule } from '@angular/router';
import { MatchRecord } from '../../../core/models/match.interface';
import { MatchManagerService } from '../../../core/services/match-manager.service';
import { GameRegistryService } from '../../../core/services/game-registry.service';
import {
  CHARADES_DECKS,
  CharadesDeckId,
  CharadesWordItem,
} from '../charades.words';
import {
  CharadesConfig,
  CharadesRoundEntry,
  CharadesRoundInput,
  buildShuffledDeck,
  computeForeheadTilt,
  evaluateTiltAction,
  getCharadesDeckMeta,
  playCharadesSound,
  rankCharadesPlayers,
  triggerCharadesVibration,
} from '../charades.engine';

type CharadesPhase = 'setup_turn' | 'countdown' | 'playing' | 'round_summary';
type FlashState = 'none' | 'correct' | 'pass';

@Component({
  selector: 'app-charades-scorer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="charades-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Turno {{ currentRoundDisplay() }}</span>
            <span class="mode-pill">📱 Solo Local • {{ roundDuration() }}s</span>
          </div>
          <span class="active-turn-pill">
            Le toca a <strong>{{ activePlayer()?.name }}</strong>
          </span>
        </div>

        <div class="mini-scoreboard">
          @for (item of rankings(); track item.playerId; let i = $index) {
            @let p = getPlayerById(item.playerId);
            <div
              class="score-chip"
              [class.is-turn]="item.playerId === activePlayer()?.id"
              [class.is-leader]="item.rank === 1 && item.totalCorrect > 0"
            >
              <span class="chip-rank">{{ i === 0 && item.totalCorrect > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalCorrect }} pts</span>
            </div>
          }
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARAR TURNO (SELECCIÓN DE MAZO Y SENSORES) -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_turn') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Pass &amp; Play Local</span>
            <h2 class="phase-title">
              {{ activePlayer()?.name }}, ¡pon el móvil en tu frente!
            </h2>
            <p class="phase-subtitle">
              Sostén el teléfono en <strong>horizontal</strong> mirando al grupo. Inclina hacia
              <strong>abajo = Acierto</strong>, hacia <strong>arriba = Paso</strong>.
            </p>
          </div>

          <!-- Mazos Familiares -->
          <div class="setup-section">
            <span class="section-label">Elige un mazo familiar</span>
            <div class="decks-grid">
              @for (deck of deckList; track deck.id) {
                <button
                  type="button"
                  class="deck-card"
                  [class.active]="selectedDeck() === deck.id"
                  [style.--deck-accent]="deck.accentColor"
                  (click)="selectedDeck.set(deck.id)"
                >
                  <span class="deck-emoji">{{ deck.emoji }}</span>
                  <div class="deck-text">
                    <strong>{{ deck.label }}</strong>
                    <small>{{ deck.description }}</small>
                  </div>
                </button>
              }
            </div>
          </div>

          <!-- Controles rápidos -->
          <div class="toggles-row">
            <button
              type="button"
              class="toggle-chip"
              [class.on]="tiltEnabled()"
              (click)="tiltEnabled.update((v) => !v)"
            >
              <span class="material-symbols-outlined">screen_rotation</span>
              <span>Giroscopio: {{ tiltEnabled() ? 'ON' : 'OFF' }}</span>
            </button>

            <button
              type="button"
              class="toggle-chip"
              [class.on]="soundEnabled()"
              (click)="soundEnabled.update((v) => !v)"
            >
              <span class="material-symbols-outlined">{{ soundEnabled() ? 'volume_up' : 'volume_off' }}</span>
              <span>Sonido</span>
            </button>

            <button
              type="button"
              class="toggle-chip"
              [class.on]="vibrationEnabled()"
              (click)="vibrationEnabled.update((v) => !v)"
            >
              <span class="material-symbols-outlined">vibration</span>
              <span>Vibración</span>
            </button>

            <button
              type="button"
              class="toggle-chip"
              [class.on]="forceRotate90()"
              (click)="forceRotate90.update((v) => !v)"
            >
              <span class="material-symbols-outlined">rotate_90_degrees_cw</span>
              <span>Rotar 90°</span>
            </button>
          </div>

          @if (gyroPermissionNotice()) {
            <div class="gyro-notice">
              <span class="material-symbols-outlined">info</span>
              <span>{{ gyroPermissionNotice() }}</span>
            </div>
          }

          <button type="button" class="btn-start-forehead" (click)="prepareAndStartTurn()">
            <span class="material-symbols-outlined">play_circle</span>
            <span>¡Colocar en la Frente! ({{ roundDuration() }}s)</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 4: RESUMEN DEL TURNO (ACERTADAS Y OMITIDAS) -->
      <!-- ============================================================ -->
      @if (phase() === 'round_summary') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="summary-hero">
            <span class="phase-badge">Resumen del Turno • {{ activePlayer()?.name }}</span>
            <div class="summary-score-big tabular-nums">
              {{ correctWords().length }}
              <small>{{ correctWords().length === 1 ? 'acierto' : 'aciertos' }}</small>
            </div>
            <div class="summary-counts-row">
              <span class="count-pill ok">✓ {{ correctWords().length }} acertadas</span>
              <span class="count-pill skip">→ {{ passedWords().length }} omitidas</span>
            </div>
          </div>

          <div class="words-summary-columns">
            <div class="words-list-card ok">
              <h4>✅ Acertadas ({{ correctWords().length }})</h4>
              @if (correctWords().length === 0) {
                <p class="empty-msg">Sin aciertos esta ronda.</p>
              } @else {
                <ul>
                  @for (item of correctWords(); track $index) {
                    <li>{{ item.word }}</li>
                  }
                </ul>
              }
            </div>

            <div class="words-list-card skip">
              <h4>⏭ Omitidas ({{ passedWords().length }})</h4>
              @if (passedWords().length === 0) {
                <p class="empty-msg">¡No pasaste ninguna palabra!</p>
              } @else {
                <ul>
                  @for (item of passedWords(); track $index) {
                    <li>{{ item.word }}</li>
                  }
                </ul>
              }
            </div>
          </div>

          <button type="button" class="btn-start-forehead" (click)="nextTurnOrFinish()">
            <span class="material-symbols-outlined">
              {{ isMatchComplete() ? 'emoji_events' : 'arrow_forward' }}
            </span>
            <span>
              {{ isMatchComplete() ? 'Ver Podio Final' : 'Siguiente Jugador (' + nextPlayerName() + ')' }}
            </span>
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
      <!-- OVERLAY PANTALLA COMPLETA HORIZONTAL (CUENTA ATRÁS Y JUEGO) -->
      <!-- ============================================================ -->
      @if (phase() === 'countdown' || phase() === 'playing') {
        <div
          class="forehead-fullscreen"
          [class.rotated-90]="forceRotate90()"
          [class.flash-correct]="flashState() === 'correct'"
          [class.flash-pass]="flashState() === 'pass'"
          [style.--deck-bg]="currentDeckMeta().accentColor"
        >
          <div class="forehead-inner">
            <!-- Barra superior minimalista -->
            <div class="fh-top-bar">
              <div class="fh-pill">
                <span>{{ currentDeckMeta().emoji }}</span>
                <span>{{ currentDeckMeta().label }}</span>
              </div>

              @if (phase() === 'playing') {
                <div class="fh-timer tabular-nums" [class.low]="timeRemaining() <= 10">
                  {{ formatTime(timeRemaining()) }}
                </div>
              }

              <div class="fh-right-controls">
                <span class="fh-score-pill tabular-nums">✓ {{ correctWords().length }}</span>
                <button
                  type="button"
                  class="fh-icon-btn"
                  (click)="forceRotate90.update((v) => !v)"
                  title="Rotar pantalla 90°"
                >
                  <span class="material-symbols-outlined">rotate_90_degrees_cw</span>
                </button>
                <button
                  type="button"
                  class="fh-icon-btn"
                  (click)="finishTurnEarly()"
                  title="Terminar turno"
                >
                  <span class="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <!-- Centro: Cuenta regresiva o Palabra gigante -->
            @if (phase() === 'countdown') {
              <div class="fh-countdown-stage">
                <span class="fh-ready-label">¡PON EL MÓVIL EN TU FRENTE!</span>
                <div class="fh-countdown-num tabular-nums">
                  {{ countdownValue() > 0 ? countdownValue() : '¡YA!' }}
                </div>
                <span class="fh-tilt-guide">
                  ↓ Inclina abajo: <strong>ACIERTO</strong> &nbsp;•&nbsp; ↑ Inclina arriba: <strong>PASO</strong>
                </span>
              </div>
            } @else {
              <div class="fh-play-stage">
                <!-- Botón táctil grande IZQUIERDA (PASO / ROJO) -->
                <button
                  type="button"
                  class="fh-touch-zone pass-zone"
                  (click)="markWord('pass')"
                  aria-label="Pasar palabra"
                >
                  <span class="material-symbols-outlined">skip_next</span>
                  <span>PASO</span>
                </button>

                <!-- Palabra central o flash de feedback -->
                <div class="fh-word-center">
                  @if (flashState() === 'correct') {
                    <div class="fh-flash-text">✓ ¡ACIERTO!</div>
                  } @else if (flashState() === 'pass') {
                    <div class="fh-flash-text">→ PASO</div>
                  } @else {
                    <div class="fh-giant-word">{{ currentWordText() }}</div>
                    @if (tiltActiveStatus()) {
                      <span class="fh-sensor-hint">{{ tiltActiveStatus() }}</span>
                    }
                  }
                </div>

                <!-- Botón táctil grande DERECHA (ACIERTO / VERDE) -->
                <button
                  type="button"
                  class="fh-touch-zone correct-zone"
                  (click)="markWord('correct')"
                  aria-label="Acierto"
                >
                  <span class="material-symbols-outlined">check_circle</span>
                  <span>ACIERTO</span>
                </button>
              </div>
            }
          </div>
        </div>
      }

      <!-- ============================================================ -->
      <!-- MODAL DE PODIO FINAL -->
      <!-- ============================================================ -->
      @if (showFinalResultsModal() || match().status === 'completed') {
        <div class="final-results-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="results-header">
              <span class="trophy-badge">🏆</span>
              <h2>¡Partida Finalizada!</h2>
              <span>Ranking de Charadas / En la Frente</span>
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
                      <small>Mejor turno: {{ item.bestRound }} • Omitidas: {{ item.totalPassed }}</small>
                    </div>
                  </div>
                  <strong class="p-score tabular-nums">{{ item.totalCorrect }} pts</strong>
                </div>
              }
            </div>

            <button type="button" class="btn-start-forehead" (click)="returnToCatalog()">
              Volver al Catálogo
            </button>
            <button type="button" class="btn-secondary-pill" (click)="viewMatchHistory()">
              Ver Historial
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .charades-scorer {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 90px;
    }

    .top-status-card,
    .phase-card,
    .final-results-card {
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
    .final-results-card > *:not(.card-thematic-art) {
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
      opacity: 0.48;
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

    .status-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(16, 185, 129, 0.22);
      color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.45);
    }

    .mode-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    .active-turn-pill {
      font-size: 13px;
      color: var(--color-text-primary);
    }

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
    .score-chip.is-turn { border-color: #10b981; background: rgba(16, 185, 129, 0.16); }
    .score-chip.is-leader { border-color: rgba(245, 158, 11, 0.6); }
    .chip-rank { font-weight: 800; color: var(--color-text-muted); }
    .chip-name { font-weight: 700; }
    .chip-pts { font-weight: 800; color: #34d399; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-header { display: flex; flex-direction: column; gap: 6px; }
    .phase-badge {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(16, 185, 129, 0.22);
      color: #6ee7b7;
    }
    .phase-title { margin: 0; font-size: 24px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 14px; color: var(--color-text-secondary); }

    .setup-section { display: flex; flex-direction: column; gap: 8px; }
    .section-label { font-size: 12px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }

    .decks-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr)); gap: 8px; }
    .deck-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px;
      border-radius: var(--radius-lg);
      border: 2px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      text-align: left;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .deck-card.active {
      border-color: var(--deck-accent, #10b981);
      background: color-mix(in srgb, var(--deck-accent, #10b981) 20%, transparent);
    }
    .deck-emoji { font-size: 28px; flex-shrink: 0; }
    .deck-text { display: flex; flex-direction: column; }
    .deck-text strong { font-size: 14px; }
    .deck-text small { font-size: 11px; color: var(--color-text-secondary); }

    .toggles-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .toggle-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 7px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .toggle-chip.on {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.18);
      color: var(--color-text-primary);
    }
    .toggle-chip .material-symbols-outlined { font-size: 18px; }

    .gyro-notice {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: rgba(245, 158, 11, 0.16);
      border: 1px solid rgba(245, 158, 11, 0.45);
      font-size: 12px;
      color: var(--color-text-primary);
    }

    .btn-start-forehead {
      width: 100%;
      min-height: 54px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #10b981, #06b6d4);
      color: #052e16;
      font-size: 16px;
      font-weight: 900;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 4px 18px rgba(16, 185, 129, 0.35);
    }

    .btn-secondary-pill {
      min-height: 46px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-weight: 700;
      cursor: pointer;
    }

    /* RESUMEN */
    .summary-hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      text-align: center;
    }
    .summary-score-big {
      font-size: 56px;
      font-weight: 900;
      line-height: 1;
      color: #10b981;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .summary-score-big small { font-size: 18px; color: var(--color-text-secondary); }
    .summary-counts-row { display: flex; gap: 10px; }
    .count-pill {
      padding: 4px 12px;
      border-radius: var(--radius-full);
      font-size: 13px;
      font-weight: 800;
    }
    .count-pill.ok { background: rgba(16, 185, 129, 0.22); color: #34d399; }
    .count-pill.skip { background: rgba(239, 68, 68, 0.22); color: #fca5a5; }

    .words-summary-columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
    }
    .words-list-card {
      padding: 12px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
    }
    .words-list-card.ok { border-color: rgba(16, 185, 129, 0.45); }
    .words-list-card.skip { border-color: rgba(239, 68, 68, 0.45); }
    .words-list-card h4 { margin: 0 0 8px; font-size: 14px; }
    .words-list-card ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 14px; font-weight: 700; }
    .empty-msg { margin: 0; font-size: 13px; color: var(--color-text-muted); }

    /* ============================================================ */
    /* PANTALLA COMPLETA HORIZONTAL (EN LA FRENTE)                  */
    /* ============================================================ */
    .forehead-fullscreen {
      position: fixed;
      inset: 0;
      z-index: 2000;
      background: linear-gradient(135deg, var(--deck-bg, #059669), #0f172a 130%);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      transition: background 0.16s ease;
      user-select: none;
      -webkit-user-select: none;
    }

    .forehead-fullscreen.flash-correct {
      background: #10b981 !important;
    }

    .forehead-fullscreen.flash-pass {
      background: #ef4444 !important;
    }

    .forehead-inner {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      padding: env(safe-area-inset-top, 12px) env(safe-area-inset-right, 16px) env(safe-area-inset-bottom, 12px) env(safe-area-inset-left, 16px);
      box-sizing: border-box;
    }

    /* Rotación forzada 90° para móviles bloqueados en vertical */
    .forehead-fullscreen.rotated-90 .forehead-inner {
      width: 100vh;
      height: 100vw;
      transform: rotate(90deg);
      transform-origin: center center;
      flex-shrink: 0;
    }

    .fh-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      z-index: 2;
    }

    .fh-pill, .fh-score-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.28);
      font-size: 14px;
      font-weight: 800;
    }

    .fh-timer {
      font-size: 32px;
      font-weight: 900;
      padding: 4px 18px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.35);
      letter-spacing: 1px;
    }
    .fh-timer.low {
      background: rgba(239, 68, 68, 0.85);
      animation: timerPulse 0.7s ease-in-out infinite;
    }
    @keyframes timerPulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.08); }
    }

    .fh-right-controls { display: flex; align-items: center; gap: 8px; }
    .fh-icon-btn {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.3);
      background: rgba(0, 0, 0, 0.3);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .fh-countdown-stage {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      text-align: center;
      padding: 16px;
    }
    .fh-ready-label { font-size: 20px; font-weight: 900; letter-spacing: 0.08em; opacity: 0.9; }
    .fh-countdown-num { font-size: clamp(72px, 22vw, 150px); font-weight: 900; line-height: 1; text-shadow: 0 8px 32px rgba(0, 0, 0, 0.35); }
    .fh-tilt-guide { font-size: 16px; font-weight: 700; opacity: 0.9; background: rgba(0, 0, 0, 0.28); padding: 8px 18px; border-radius: var(--radius-full); }

    .fh-play-stage {
      flex: 1;
      display: grid;
      grid-template-columns: minmax(92px, 16%) 1fr minmax(92px, 16%);
      align-items: stretch;
      gap: 12px;
      min-height: 0;
      padding: 4px 8px 12px;
    }

    .fh-touch-zone {
      border-radius: var(--radius-xl);
      border: 2px solid rgba(255, 255, 255, 0.35);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      color: #ffffff;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.06em;
      cursor: pointer;
      transition: transform 0.1s, opacity 0.15s;
    }
    .fh-touch-zone .material-symbols-outlined { font-size: 38px; }
    .fh-touch-zone:active { transform: scale(0.96); }
    .fh-touch-zone.pass-zone { background: rgba(239, 68, 68, 0.42); }
    .fh-touch-zone.correct-zone { background: rgba(16, 185, 129, 0.42); }

    .fh-word-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 12px;
      gap: 12px;
      min-width: 0;
    }

    .fh-giant-word {
      font-size: clamp(38px, 8.5vw, 92px);
      font-weight: 900;
      line-height: 1.08;
      text-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
      word-break: break-word;
    }

    .fh-flash-text {
      font-size: clamp(40px, 8vw, 84px);
      font-weight: 900;
      text-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
    }

    .fh-sensor-hint {
      font-size: 13px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.28);
      opacity: 0.85;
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

    .final-results-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.8);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1500;
      padding: var(--space-md);
    }
    .final-results-card {
      width: 100%;
      max-width: 480px;
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }
    .results-header { text-align: center; }
    .trophy-badge { font-size: 48px; }
    .podium-list { display: flex; flex-direction: column; gap: 8px; }
    .podium-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
    }
    .podium-row.top { background: rgba(245, 158, 11, 0.2); border: 1px solid rgba(245, 158, 11, 0.5); }
    .p-left { display: flex; align-items: center; gap: 10px; }
    .p-left div { display: flex; flex-direction: column; }
    .p-left small { font-size: 11px; color: var(--color-text-secondary); }
    .medal { font-size: 22px; min-width: 28px; text-align: center; }
    .p-score { font-size: 18px; color: #34d399; }
  `],
})
export class CharadesScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<CharadesConfig, CharadesRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('charades')?.metadata?.theme);

  readonly deckList = Object.values(CHARADES_DECKS);

  readonly effectiveMatch = computed<MatchRecord<CharadesConfig, CharadesRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<CharadesConfig, CharadesRoundInput>) ||
      this.match()
    );
  });

  readonly roundDuration = computed(() => Number(this.effectiveMatch().config?.roundSeconds || 60));
  readonly roundsPerPlayer = computed(() =>
    Number(this.effectiveMatch().config?.roundsPerPlayer ?? 1)
  );
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  readonly activePlayer = computed(() => {
    const players = this.effectiveMatch().players;
    if (!players.length) return undefined;
    return players[(this.currentRoundDisplay() - 1) % players.length];
  });

  readonly nextPlayerName = computed(() => {
    const players = this.effectiveMatch().players;
    if (!players.length) return '';
    return players[this.currentRoundDisplay() % players.length]?.name || '';
  });

  readonly rankings = computed(() => {
    const m = this.effectiveMatch();
    return rankCharadesPlayers(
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

  // Estado
  phase = signal<CharadesPhase>('setup_turn');
  selectedDeck = signal<CharadesDeckId>('mix_familiar');
  tiltEnabled = signal<boolean>(true);
  soundEnabled = signal<boolean>(true);
  vibrationEnabled = signal<boolean>(true);
  forceRotate90 = signal<boolean>(false);
  gyroPermissionNotice = signal<string>('');

  // Turno en curso
  private deckQueue: CharadesWordItem[] = [];
  private deckCursor = 0;
  private usedWordIds: string[] = [];

  currentWordText = signal<string>('');
  correctWords = signal<CharadesRoundEntry[]>([]);
  passedWords = signal<CharadesRoundEntry[]>([]);
  countdownValue = signal<number>(3);
  timeRemaining = signal<number>(60);
  flashState = signal<FlashState>('none');
  tiltActiveStatus = signal<string>('');
  showFinalResultsModal = signal<boolean>(false);

  readonly currentDeckMeta = computed(() => getCharadesDeckMeta(this.selectedDeck()));

  private countdownInterval?: any;
  private roundTimerInterval?: any;
  private flashTimeout?: any;
  private roundEndsAt: number | null = null;
  private lastTickSecond = -1;

  // Histéresis del giroscopio para evitar disparos dobles
  private tiltLocked = false;
  private orientationListenerActive = false;
  private boundOrientationHandler = (ev: DeviceOrientationEvent) => this.handleDeviceOrientation(ev);

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedDeck.set(m.config?.deckId || 'mix_familiar');
        this.tiltEnabled.set(m.config?.enableTilt !== false);
        this.soundEnabled.set(m.config?.enableSound !== false);
        this.vibrationEnabled.set(m.config?.enableVibration !== false);
        try {
          const saved = localStorage.getItem('charades_used_' + m.id);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) this.usedWordIds = parsed;
          }
        } catch {}
      },
      { allowSignalWrites: true }
    );
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (!document.hidden && this.phase() === 'playing' && this.roundEndsAt) {
      const rem = Math.max(0, Math.round((this.roundEndsAt - Date.now()) / 1000));
      this.timeRemaining.set(rem);
      if (rem <= 0) this.endTurnAndSave();
    }
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.detachGyroListener();
  }

  getPlayerById(id: string | null | undefined) {
    if (!id) return undefined;
    return this.effectiveMatch().players.find((p) => p.id === id);
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ==============================================================
  // GIROSCOPIO (IOS 13+ & ANDROID)
  // ==============================================================

  private async requestGyroPermissionIfNeeded(): Promise<boolean> {
    if (!this.tiltEnabled() || typeof window === 'undefined') return false;
    const DOE = (window as any).DeviceOrientationEvent;
    if (!DOE) {
      this.gyroPermissionNotice.set(
        'Este dispositivo no expone giroscopio. Usa los botones grandes de Acierto y Paso.'
      );
      return false;
    }

    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          this.gyroPermissionNotice.set(
            'Permiso de movimiento denegado. Puedes jugar usando los botones táctiles.'
          );
          return false;
        }
      } catch {
        this.gyroPermissionNotice.set(
          'No se pudo activar el sensor de movimiento. Usa los botones táctiles.'
        );
        return false;
      }
    }
    this.gyroPermissionNotice.set('');
    return true;
  }

  private attachGyroListener(): void {
    if (this.orientationListenerActive || typeof window === 'undefined') return;
    window.addEventListener('deviceorientation', this.boundOrientationHandler, true);
    this.orientationListenerActive = true;
    this.tiltLocked = false;
    this.tiltActiveStatus.set('Sensor activo: ↓ Acierto • ↑ Paso');
  }

  private detachGyroListener(): void {
    if (!this.orientationListenerActive || typeof window === 'undefined') return;
    window.removeEventListener('deviceorientation', this.boundOrientationHandler, true);
    this.orientationListenerActive = false;
    this.tiltActiveStatus.set('');
  }

  private handleDeviceOrientation(ev: DeviceOrientationEvent): void {
    if (this.phase() !== 'playing' || !this.tiltEnabled() || this.flashState() !== 'none') return;
    if (ev.gamma === null || ev.gamma === undefined) return;

    const screenAngle =
      (window.screen?.orientation?.angle ?? (window as any).orientation ?? 0) as number;
    const landscapeSign: 1 | -1 = screenAngle === -90 || screenAngle === 270 ? -1 : 1;
    const tilt = computeForeheadTilt(ev.gamma, landscapeSign);
    const action = evaluateTiltAction(tilt, 38, 18);

    if (this.tiltLocked) {
      if (Math.abs(tilt) <= 18) {
        this.tiltLocked = false;
      }
      return;
    }

    if (action === 'correct') {
      this.tiltLocked = true;
      this.markWord('correct');
    } else if (action === 'pass') {
      this.tiltLocked = true;
      this.markWord('pass');
    }
  }

  // ==============================================================
  // FLUJO DE TURNO
  // ==============================================================

  async prepareAndStartTurn(): Promise<void> {
    const canUseGyro = await this.requestGyroPermissionIfNeeded();
    if (canUseGyro && this.tiltEnabled()) {
      this.attachGyroListener();
    } else {
      this.tiltActiveStatus.set('');
    }

    this.deckQueue = buildShuffledDeck(this.selectedDeck(), this.usedWordIds);
    this.deckCursor = 0;
    this.correctWords.set([]);
    this.passedWords.set([]);
    this.flashState.set('none');
    this.timeRemaining.set(this.roundDuration());
    this.countdownValue.set(3);
    this.lastTickSecond = -1;
    this.phase.set('countdown');

    playCharadesSound('tick', this.soundEnabled());

    this.clearTimers();
    this.countdownInterval = setInterval(() => {
      const next = this.countdownValue() - 1;
      if (next > 0) {
        this.countdownValue.set(next);
        playCharadesSound('tick', this.soundEnabled());
      } else if (next === 0) {
        this.countdownValue.set(0);
        playCharadesSound('correct', this.soundEnabled());
      } else {
        clearInterval(this.countdownInterval);
        this.countdownInterval = undefined;
        this.beginPlayingPhase();
      }
    }, 800);
  }

  private beginPlayingPhase(): void {
    this.advanceToNextWord();
    this.phase.set('playing');
    const dur = this.roundDuration();
    this.timeRemaining.set(dur);
    this.roundEndsAt = Date.now() + dur * 1000;

    this.roundTimerInterval = setInterval(() => {
      if (!this.roundEndsAt) return;
      const rem = Math.max(0, Math.ceil((this.roundEndsAt - Date.now()) / 1000));
      this.timeRemaining.set(rem);

      if (rem > 0 && rem <= 5 && rem !== this.lastTickSecond) {
        this.lastTickSecond = rem;
        playCharadesSound('tick', this.soundEnabled());
      }

      if (rem <= 0) {
        this.endTurnAndSave();
      }
    }, 200);
  }

  private advanceToNextWord(): void {
    if (this.deckCursor >= this.deckQueue.length) {
      this.deckQueue = buildShuffledDeck(this.selectedDeck(), []);
      this.deckCursor = 0;
    }
    const word = this.deckQueue[this.deckCursor++];
    this.currentWordText.set(word?.text || '¡Adivina!');
    if (word && !this.usedWordIds.includes(word.id)) {
      this.usedWordIds.push(word.id);
    }
  }

  markWord(result: 'correct' | 'pass'): void {
    if (this.phase() !== 'playing' || this.flashState() !== 'none') return;
    const text = this.currentWordText();
    const entry: CharadesRoundEntry = {
      word: text,
      deck: this.selectedDeck(),
      result,
    };

    if (result === 'correct') {
      this.correctWords.update((list) => [...list, entry]);
    } else {
      this.passedWords.update((list) => [...list, entry]);
    }

    this.flashState.set(result);
    playCharadesSound(result, this.soundEnabled());
    triggerCharadesVibration(result, this.vibrationEnabled());

    if (this.flashTimeout) clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => {
      this.flashState.set('none');
      if (this.phase() === 'playing') {
        this.advanceToNextWord();
      }
    }, 520);
  }

  finishTurnEarly(): void {
    if (this.phase() === 'countdown') {
      this.clearTimers();
      this.detachGyroListener();
      this.phase.set('setup_turn');
      return;
    }
    this.endTurnAndSave();
  }

  private async endTurnAndSave(): Promise<void> {
    if (this.phase() !== 'playing') return;
    this.clearTimers();
    this.detachGyroListener();
    this.flashState.set('none');
    playCharadesSound('finish', this.soundEnabled());
    triggerCharadesVibration('finish', this.vibrationEnabled());
    this.phase.set('round_summary');

    const m = this.effectiveMatch();
    try {
      localStorage.setItem('charades_used_' + m.id, JSON.stringify(this.usedWordIds));
    } catch {}

    const activeId = this.activePlayer()?.id;
    const correctCount = this.correctWords().length;
    const passCount = this.passedWords().length;
    const roundInputs: Record<string, CharadesRoundInput> = {};

    for (const p of m.players) {
      if (p.id === activeId) {
        roundInputs[p.id] = {
          pointsEarned: correctCount,
          correctCount,
          passCount,
          deckId: this.selectedDeck(),
          wordsLog: [...this.correctWords(), ...this.passedWords()],
        };
      } else {
        roundInputs[p.id] = {
          pointsEarned: 0,
          correctCount: 0,
          passCount: 0,
        };
      }
    }

    await this.matchManager.commitRound(roundInputs);
  }

  nextTurnOrFinish(): void {
    if (this.isMatchComplete()) {
      this.showFinalResultsModal.set(true);
      return;
    }
    this.correctWords.set([]);
    this.passedWords.set([]);
    this.phase.set('setup_turn');
  }

  private clearTimers(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = undefined;
    }
    if (this.roundTimerInterval) {
      clearInterval(this.roundTimerInterval);
      this.roundTimerInterval = undefined;
    }
    if (this.flashTimeout) {
      clearTimeout(this.flashTimeout);
      this.flashTimeout = undefined;
    }
    this.roundEndsAt = null;
  }

  async askToAbandonMatch(): Promise<void> {
    if (!window.confirm('¿Seguro que quieres finalizar la partida?')) return;
    this.clearTimers();
    this.detachGyroListener();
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
