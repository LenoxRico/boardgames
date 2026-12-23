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
import { Router, RouterModule } from '@angular/router';
import { MatchRecord } from '../../../core/models/match.interface';
import { MatchManagerService } from '../../../core/services/match-manager.service';
import { GameRegistryService } from '../../../core/services/game-registry.service';
import {
  MIMIC_CATEGORY_META,
  MimicCardItem,
  MimicCategoryId,
} from '../mimic.words';
import {
  MimicConfig,
  MimicRoundInput,
  MimicTeamId,
  MimicTurnLogEntry,
  buildShuffledMimicDeck,
  calculateMimicTeamTotals,
  canSkipInMimicTurn,
  getMimicCategoryMeta,
  playMimicSound,
} from '../mimic.engine';

type MimicPhase = 'setup_turn' | 'playing' | 'round_summary';

@Component({
  selector: 'app-mimic-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="mimic-scorer">
      <!-- MARCADOR GLOBAL DE LOS 2 EQUIPOS -->
      <div class="scoreboard-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-top-row">
          <span class="round-pill">Ronda {{ currentRoundDisplay() }}</span>
          <span class="meta-pill">🎯 Meta: {{ targetScore() }} pts • ⏱ {{ roundSeconds() }}s</span>
        </div>

        <div class="teams-global-grid">
          <div class="team-box team-a" [class.active]="activeTeamId() === 'A'">
            <div class="team-box-head">
              <span class="team-dot a"></span>
              <span class="team-name">{{ teamAName() }}</span>
            </div>
            <div class="team-score-num tabular-nums">{{ teamTotals().teamA }}</div>
            <div class="team-progress-track">
              <div
                class="team-progress-fill a"
                [style.width.%]="getProgressPercent(teamTotals().teamA)"
              ></div>
            </div>
            <small class="team-rounds-sub">{{ teamTotals().roundsA }} turnos • {{ teamTotals().skipsA }} pasos</small>
          </div>

          <div class="vs-col">VS</div>

          <div class="team-box team-b" [class.active]="activeTeamId() === 'B'">
            <div class="team-box-head">
              <span class="team-dot b"></span>
              <span class="team-name">{{ teamBName() }}</span>
            </div>
            <div class="team-score-num tabular-nums">{{ teamTotals().teamB }}</div>
            <div class="team-progress-track">
              <div
                class="team-progress-fill b"
                [style.width.%]="getProgressPercent(teamTotals().teamB)"
              ></div>
            </div>
            <small class="team-rounds-sub">{{ teamTotals().roundsB }} turnos • {{ teamTotals().skipsB }} pasos</small>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- FASE 1: PREPARACIÓN DEL TURNO Y EDICIÓN DE EQUIPOS           -->
      <!-- ============================================================ -->
      @if (phase() === 'setup_turn') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge" [class.orange]="activeTeamId() === 'B'">
              Turno de {{ activeTeamName() }}
            </span>
            <h2 class="phase-title">
              @if (activeActorName()) {
                ¡Le toca actuar a {{ activeActorName() }}!
              } @else {
                ¡Preparados para actuar!
              }
            </h2>
            <p class="phase-subtitle">
              Sin hablar ni hacer sonidos. Podrás ocultar la tarjeta con un toque durante el turno.
            </p>
          </div>

          <!-- Edición rápida de nombres de equipo -->
          <div class="teams-config-box">
            <span class="section-label">Nombres de los 2 equipos</span>
            <div class="team-names-inputs">
              <div class="team-input-wrap a">
                <span class="team-dot a"></span>
                <input
                  type="text"
                  class="team-name-input"
                  [ngModel]="teamAName()"
                  (ngModelChange)="teamAName.set($event)"
                  placeholder="Equipo A"
                  maxlength="22"
                />
              </div>
              <div class="team-input-wrap b">
                <span class="team-dot b"></span>
                <input
                  type="text"
                  class="team-name-input"
                  [ngModel]="teamBName()"
                  (ngModelChange)="teamBName.set($event)"
                  placeholder="Equipo B"
                  maxlength="22"
                />
              </div>
            </div>

            @if (match().players.length > 2) {
              <div class="assign-players-row">
                <span class="assign-hint">Toca un jugador para cambiarlo de equipo:</span>
                <div class="assign-chips">
                  @for (p of match().players; track p.id) {
                    @let tId = getTeamOfPlayer(p.id);
                    <button
                      type="button"
                      class="player-assign-chip"
                      [class.a]="tId === 'A'"
                      [class.b]="tId === 'B'"
                      (click)="togglePlayerTeam(p.id)"
                    >
                      <span class="team-dot" [class.a]="tId === 'A'" [class.b]="tId === 'B'"></span>
                      <span>{{ p.name }}</span>
                      <small>{{ tId }}</small>
                    </button>
                  }
                </div>
              </div>
            }
          </div>

          <!-- Selector rápido de categoría -->
          <div class="setup-field">
            <span class="section-label">Categoría de tarjetas</span>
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

          <!-- Selector rápido de duración y info de pasos -->
          <div class="quick-opts-row">
            <div class="quick-timer-pills">
              <span class="quick-label">⏱ Tiempo:</span>
              @for (sec of [45, 60, 90]; track sec) {
                <button
                  type="button"
                  class="sec-pill"
                  [class.active]="roundSeconds() === sec"
                  (click)="overrideRoundSeconds.set(sec)"
                >
                  {{ sec }}s
                </button>
              }
            </div>
            <span class="skips-info-pill">⏭ Máx. {{ maxSkips() }} pasos</span>
          </div>

          <button type="button" class="btn-primary-hero" (click)="startTurn()">
            <span class="material-symbols-outlined">play_circle</span>
            <span>Iniciar Turno ({{ roundSeconds() }}s)</span>
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 2: TURNO EN VIVO (TARJETA GRANDE + OCULTAR + BOTONES)   -->
      <!-- ============================================================ -->
      @if (phase() === 'playing') {
        <div
          class="phase-card playing-card"
          [class.flash-ok]="flashState() === 'correct'"
          [class.flash-skip]="flashState() === 'skip'"
          [style.background-image]="gameTheme()?.gradient"
        >
          <div class="playing-top-bar">
            <span class="team-badge-live" [class.b]="activeTeamId() === 'B'">
              {{ activeTeamName() }}
            </span>

            <div class="live-timer tabular-nums" [class.low]="timeRemaining() <= 10">
              <span class="material-symbols-outlined">timer</span>
              <span>{{ formatTime(timeRemaining()) }}</span>
            </div>

            <span class="turn-hits-pill tabular-nums">
              ✓ {{ turnCorrect() }}
            </span>
          </div>

          <!-- Tarjeta grande interactiva (toca para ocultar / mostrar) -->
          @if (currentCard(); as card) {
            <button
              type="button"
              class="mimic-word-card"
              [class.is-hidden]="isCardHidden()"
              [class.is-character]="card.type === 'personaje' && !isCardHidden()"
              (click)="isCardHidden.update((v) => !v)"
            >
              @if (isCardHidden()) {
                <span class="hidden-eye-icon">🙈</span>
                <strong class="hidden-title">Tarjeta oculta</strong>
                <span class="hidden-sub">Toca para volver a ver tu acción o personaje</span>
              } @else {
                <span class="card-type-pill" [class.character]="card.type === 'personaje'">
                  {{ card.type === 'personaje' ? '🦸 PERSONAJE' : '🤸 ACCIÓN' }}
                </span>
                <div class="card-big-text">{{ card.text }}</div>
                <span class="card-tap-hint">
                  <span class="material-symbols-outlined">visibility_off</span>
                  Toca la tarjeta para ocultarla
                </span>
              }
            </button>
          }

          <!-- Botones principales: Acertó y Pasar (con límite) -->
          <div class="action-buttons-grid">
            <button
              type="button"
              class="btn-mimic-action pass"
              [disabled]="!canSkip()"
              (click)="onSkip()"
            >
              <span class="material-symbols-outlined">skip_next</span>
              <strong>Pasar</strong>
              <small>
                @if (maxSkips() <= 0) {
                  Sin pasos permitidos
                } @else if (remainingSkips() > 0) {
                  Te {{ remainingSkips() === 1 ? 'queda' : 'quedan' }} {{ remainingSkips() }}/{{ maxSkips() }}
                } @else {
                  Límite alcanzado (0)
                }
              </small>
            </button>

            <button
              type="button"
              class="btn-mimic-action correct"
              (click)="onCorrect()"
            >
              <span class="material-symbols-outlined">check_circle</span>
              <strong>Acertó</strong>
              <small>+1 punto para {{ activeTeamName() }}</small>
            </button>
          </div>

          <button type="button" class="btn-end-turn-link" (click)="endTurn()">
            Terminar turno antes de tiempo
          </button>
        </div>
      }

      <!-- ============================================================ -->
      <!-- FASE 3: RESUMEN DEL TURNO ENTRE RONDAS                       -->
      <!-- ============================================================ -->
      @if (phase() === 'round_summary') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="summary-hero">
            <span class="phase-badge" [class.orange]="activeTeamId() === 'B'">
              ¡Tiempo! • {{ activeTeamName() }}
            </span>
            <div class="summary-pts-big tabular-nums">
              +{{ turnCorrect() }}
              <small>{{ turnCorrect() === 1 ? 'punto' : 'puntos' }}</small>
            </div>
            <p class="phase-subtitle">
              Aciertos: <strong>{{ turnCorrect() }}</strong> • Pasos usados: <strong>{{ turnSkips() }} / {{ maxSkips() }}</strong>
            </p>
          </div>

          @if (turnLog().length > 0) {
            <div class="turn-log-list">
              @for (entry of turnLog(); track $index) {
                <div class="log-row" [class.skip]="entry.result === 'skip'">
                  <div class="log-left">
                    <span class="log-icon">{{ entry.result === 'correct' ? '✅' : '⏭' }}</span>
                    <span class="log-text">{{ entry.text }}</span>
                  </div>
                  <span class="log-type-tag">{{ entry.type === 'personaje' ? 'Personaje' : 'Acción' }}</span>
                </div>
              }
            </div>
          }

          <button type="button" class="btn-primary-hero" (click)="nextTurnOrFinish()">
            <span class="material-symbols-outlined">
              {{ isMatchComplete() ? 'emoji_events' : 'arrow_forward' }}
            </span>
            <span>
              {{
                isMatchComplete()
                  ? 'Ver Resultado Final'
                  : 'Siguiente Turno (' + nextTeamName() + ')'
              }}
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
      <!-- MODAL FINAL DE VICTORIA                                      -->
      <!-- ============================================================ -->
      @if (showFinalResultsModal() || match().status === 'completed') {
        <div class="final-results-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="results-header">
              <span class="trophy-badge">🏆</span>
              <h2 class="results-title">
                @if (teamTotals().teamA > teamTotals().teamB) {
                  ¡Gana {{ teamAName() }}!
                } @else if (teamTotals().teamB > teamTotals().teamA) {
                  ¡Gana {{ teamBName() }}!
                } @else {
                  ¡Empate de Actores!
                }
              </h2>
              <span class="results-sub">Marcador final de Mímica por Equipos</span>
            </div>

            <div class="teams-global-grid">
              <div class="team-box team-a" [class.active]="teamTotals().teamA >= teamTotals().teamB">
                <span class="team-name">{{ teamAName() }}</span>
                <div class="team-score-num tabular-nums">{{ teamTotals().teamA }}</div>
              </div>
              <div class="vs-col">VS</div>
              <div class="team-box team-b" [class.active]="teamTotals().teamB >= teamTotals().teamA">
                <span class="team-name">{{ teamBName() }}</span>
                <div class="team-score-num tabular-nums">{{ teamTotals().teamB }}</div>
              </div>
            </div>

            <button type="button" class="btn-primary-hero" (click)="returnToCatalog()">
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
    .mimic-scorer {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 90px;
    }

    .scoreboard-card,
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

    .scoreboard-card > *:not(.card-thematic-art),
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
      opacity: 0.45;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: var(--space-sm);
    }

    .round-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(249, 115, 22, 0.22);
      color: #fdba74;
      border: 1px solid rgba(249, 115, 22, 0.45);
    }

    .meta-pill {
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .teams-global-grid {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 10px;
    }

    .team-box {
      padding: 12px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 2px solid transparent;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      transition: border-color 0.2s, background 0.2s;
    }

    .team-box.team-a.active {
      border-color: #38bdf8;
      background: rgba(56, 189, 248, 0.14);
    }

    .team-box.team-b.active {
      border-color: #fb923c;
      background: rgba(251, 146, 60, 0.14);
    }

    .team-box-head { display: inline-flex; align-items: center; gap: 6px; }
    .team-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    .team-dot.a { background: #38bdf8; }
    .team-dot.b { background: #fb923c; }
    .team-name { font-size: 13px; font-weight: 800; color: var(--color-text-primary); text-align: center; }
    .team-score-num { font-size: 32px; font-weight: 900; line-height: 1; }
    .team-progress-track { width: 100%; height: 6px; border-radius: 99px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
    .team-progress-fill { height: 100%; border-radius: 99px; transition: width 0.3s ease; }
    .team-progress-fill.a { background: #38bdf8; }
    .team-progress-fill.b { background: #fb923c; }
    .team-rounds-sub { font-size: 10px; color: var(--color-text-muted); }
    .vs-col { font-size: 12px; font-weight: 900; color: var(--color-text-muted); }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-header { display: flex; flex-direction: column; gap: 4px; }
    .phase-badge {
      display: inline-flex;
      align-self: flex-start;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(56, 189, 248, 0.22);
      color: #7dd3fc;
    }
    .phase-badge.orange { background: rgba(251, 146, 60, 0.24); color: #fdba74; }
    .phase-title { margin: 2px 0 0; font-size: 24px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 14px; color: var(--color-text-secondary); }

    .section-label { font-size: 12px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }
    .teams-config-box, .setup-field { display: flex; flex-direction: column; gap: 8px; }
    .team-names-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .team-input-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px;
      min-height: 44px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-default);
    }
    .team-input-wrap.a { border-color: rgba(56, 189, 248, 0.45); }
    .team-input-wrap.b { border-color: rgba(251, 146, 60, 0.45); }
    .team-name-input {
      width: 100%;
      border: none;
      background: transparent;
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 800;
      outline: none;
    }

    .assign-players-row { display: flex; flex-direction: column; gap: 6px; }
    .assign-hint { font-size: 12px; color: var(--color-text-secondary); }
    .assign-chips, .category-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .player-assign-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .player-assign-chip.a { border-color: rgba(56, 189, 248, 0.55); background: rgba(56, 189, 248, 0.14); }
    .player-assign-chip.b { border-color: rgba(251, 146, 60, 0.55); background: rgba(251, 146, 60, 0.14); }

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
    .cat-chip.active { background: rgba(249, 115, 22, 0.24); border-color: #f97316; color: #fff; }

    .quick-opts-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .quick-timer-pills { display: inline-flex; align-items: center; gap: 6px; }
    .quick-label { font-size: 12px; font-weight: 700; color: var(--color-text-secondary); }
    .sec-pill {
      padding: 5px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .sec-pill.active { background: #f97316; color: #0f172a; border-color: #f97316; }
    .skips-info-pill {
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    /* TURNO EN VIVO */
    .playing-card {
      transition: box-shadow 0.18s ease, border-color 0.18s ease;
    }
    .playing-card.flash-ok { border-color: #10b981; box-shadow: 0 0 28px rgba(16, 185, 129, 0.45); }
    .playing-card.flash-skip { border-color: #f59e0b; box-shadow: 0 0 24px rgba(245, 158, 11, 0.4); }

    .playing-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .team-badge-live {
      font-size: 13px;
      font-weight: 900;
      padding: 5px 12px;
      border-radius: var(--radius-full);
      background: rgba(56, 189, 248, 0.22);
      color: #7dd3fc;
    }
    .team-badge-live.b { background: rgba(251, 146, 60, 0.22); color: #fdba74; }

    .live-timer {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 28px;
      font-weight: 900;
      color: var(--color-text-primary);
    }
    .live-timer.low {
      color: #ef4444;
      animation: timerBlink 0.65s ease-in-out infinite;
    }
    @keyframes timerBlink {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.08); }
    }

    .turn-hits-pill {
      font-size: 15px;
      font-weight: 900;
      padding: 5px 12px;
      border-radius: var(--radius-full);
      background: rgba(16, 185, 129, 0.22);
      color: #34d399;
    }

    .mimic-word-card {
      width: 100%;
      min-height: 230px;
      border-radius: var(--radius-xl);
      border: 2px solid rgba(249, 115, 22, 0.55);
      background: linear-gradient(145deg, rgba(249, 115, 22, 0.2), rgba(236, 72, 153, 0.14));
      color: var(--color-text-primary);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      padding: var(--space-lg);
      text-align: center;
      cursor: pointer;
      transition: transform 0.12s ease, background 0.2s ease;
    }
    .mimic-word-card.is-character {
      border-color: rgba(139, 92, 246, 0.6);
      background: linear-gradient(145deg, rgba(139, 92, 246, 0.24), rgba(56, 189, 248, 0.15));
    }
    .mimic-word-card.is-hidden {
      border-style: dashed;
      border-color: var(--color-border-strong);
      background: var(--color-surface-container-high);
    }
    .mimic-word-card:active { transform: scale(0.985); }

    .card-type-pill {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      padding: 4px 12px;
      border-radius: var(--radius-full);
      background: #f97316;
      color: #0f172a;
    }
    .card-type-pill.character { background: #a855f7; color: #ffffff; }

    .card-big-text {
      font-size: clamp(28px, 7.5vw, 44px);
      font-weight: 900;
      line-height: 1.12;
      word-break: break-word;
    }

    .card-tap-hint {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      color: var(--color-text-secondary);
      opacity: 0.85;
    }
    .card-tap-hint .material-symbols-outlined { font-size: 16px; }

    .hidden-eye-icon { font-size: 48px; }
    .hidden-title { font-size: 22px; font-weight: 900; }
    .hidden-sub { font-size: 13px; color: var(--color-text-secondary); }

    .action-buttons-grid {
      display: grid;
      grid-template-columns: 1fr 1.25fr;
      gap: 10px;
    }

    .btn-mimic-action {
      min-height: 82px;
      border-radius: var(--radius-xl);
      border: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      padding: 10px;
      transition: transform 0.1s ease, opacity 0.15s ease;
    }
    .btn-mimic-action:active:not(:disabled) { transform: scale(0.96); }
    .btn-mimic-action:disabled { opacity: 0.42; cursor: not-allowed; }
    .btn-mimic-action .material-symbols-outlined { font-size: 28px; }
    .btn-mimic-action strong { font-size: 18px; font-weight: 900; }
    .btn-mimic-action small { font-size: 11px; opacity: 0.9; }
    .btn-mimic-action.pass {
      background: rgba(245, 158, 11, 0.2);
      border: 2px solid #f59e0b;
      color: var(--color-text-primary);
    }
    .btn-mimic-action.correct {
      background: linear-gradient(135deg, #10b981, #059669);
      color: #052e16;
      box-shadow: 0 4px 16px rgba(16, 185, 129, 0.35);
    }

    .btn-end-turn-link {
      align-self: center;
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      font-size: 12px;
      font-weight: 700;
      text-decoration: underline;
      cursor: pointer;
    }

    /* RESUMEN */
    .summary-hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
    }
    .summary-pts-big {
      font-size: 56px;
      font-weight: 900;
      line-height: 1;
      color: #10b981;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .summary-pts-big small { font-size: 18px; color: var(--color-text-secondary); }

    .turn-log-list { display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; }
    .log-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.35);
    }
    .log-row.skip {
      background: rgba(245, 158, 11, 0.12);
      border-color: rgba(245, 158, 11, 0.35);
    }
    .log-left { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
    .log-type-tag {
      font-size: 10px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.25);
      color: var(--color-text-secondary);
    }

    .btn-primary-hero {
      width: 100%;
      min-height: 52px;
      border: none;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f97316, #ec4899);
      color: #ffffff;
      font-size: 16px;
      font-weight: 900;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(249, 115, 22, 0.32);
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
    .results-title { margin: 4px 0; font-size: 24px; font-weight: 900; }
    .results-sub { font-size: 13px; color: var(--color-text-secondary); }
  `],
})
export class MimicScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<MimicConfig, MimicRoundInput>>();

  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);
  private router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('mimic')?.metadata?.theme);

  readonly categoryList = (Object.keys(MIMIC_CATEGORY_META) as MimicCategoryId[]).map((key) => ({
    key,
    ...MIMIC_CATEGORY_META[key],
  }));

  readonly effectiveMatch = computed<MatchRecord<MimicConfig, MimicRoundInput>>(() => {
    return (
      (this.matchManager.currentMatch() as MatchRecord<MimicConfig, MimicRoundInput>) ||
      this.match()
    );
  });

  teamAName = signal<string>('Equipo A');
  teamBName = signal<string>('Equipo B');
  teamAssignments = signal<Record<string, MimicTeamId>>({});
  selectedCategory = signal<MimicCategoryId>('mix');
  overrideRoundSeconds = signal<number | null>(null);

  readonly roundSeconds = computed(
    () => this.overrideRoundSeconds() ?? Number(this.effectiveMatch().config?.roundSeconds || 60)
  );
  readonly targetScore = computed(() =>
    Math.max(1, Number(this.effectiveMatch().config?.targetScore || 15))
  );
  readonly maxSkips = computed(() =>
    Math.max(0, Number(this.effectiveMatch().config?.maxSkipsPerTurn ?? 3))
  );
  readonly soundEnabled = computed(() => this.effectiveMatch().config?.enableSound !== false);
  readonly currentRoundDisplay = computed(() => this.effectiveMatch().currentRound || 1);

  readonly activeTeamId = computed<MimicTeamId>(() =>
    (this.currentRoundDisplay() - 1) % 2 === 0 ? 'A' : 'B'
  );
  readonly activeTeamName = computed(() =>
    this.activeTeamId() === 'A' ? this.teamAName() || 'Equipo A' : this.teamBName() || 'Equipo B'
  );
  readonly nextTeamName = computed(() =>
    this.activeTeamId() === 'A' ? this.teamBName() || 'Equipo B' : this.teamAName() || 'Equipo A'
  );

  readonly activeActorName = computed(() => {
    const players = this.effectiveMatch().players;
    if (players.length <= 2) return '';
    const teamPlayers = players.filter((p) => this.getTeamOfPlayer(p.id) === this.activeTeamId());
    if (teamPlayers.length === 0) return '';
    const teamIdx = Math.floor((this.currentRoundDisplay() - 1) / 2);
    return teamPlayers[teamIdx % teamPlayers.length]?.name || '';
  });

  readonly teamTotals = computed(() =>
    calculateMimicTeamTotals(this.effectiveMatch().rounds.map((r) => r.data))
  );

  readonly isMatchComplete = computed(() => {
    const t = this.teamTotals();
    return (
      this.effectiveMatch().status === 'completed' ||
      Math.max(t.teamA, t.teamB) >= this.targetScore()
    );
  });

  // Estado del turno
  phase = signal<MimicPhase>('setup_turn');
  currentCard = signal<MimicCardItem | null>(null);
  isCardHidden = signal<boolean>(false);
  turnCorrect = signal<number>(0);
  turnSkips = signal<number>(0);
  turnLog = signal<MimicTurnLogEntry[]>([]);
  timeRemaining = signal<number>(60);
  flashState = signal<'none' | 'correct' | 'skip'>('none');
  showFinalResultsModal = signal<boolean>(false);

  readonly remainingSkips = computed(() => Math.max(0, this.maxSkips() - this.turnSkips()));
  readonly canSkip = computed(() => canSkipInMimicTurn(this.turnSkips(), this.maxSkips()));

  private deckQueue: MimicCardItem[] = [];
  private deckCursor = 0;
  private usedCardIds: string[] = [];
  private timerInterval?: any;
  private flashTimeout?: any;
  private turnEndsAt: number | null = null;
  private lastTickSecond = -1;

  constructor() {
    effect(
      () => {
        const m = this.match();
        this.selectedCategory.set(m.config?.category || 'mix');
        if (m.players.length === 2) {
          this.teamAName.set(m.players[0].name || 'Equipo A');
          this.teamBName.set(m.players[1].name || 'Equipo B');
        }
        if (Object.keys(this.teamAssignments()).length === 0) {
          const map: Record<string, MimicTeamId> = {};
          m.players.forEach((p, i) => {
            map[p.id] = i % 2 === 0 ? 'A' : 'B';
          });
          this.teamAssignments.set(map);
        }
        try {
          const saved = localStorage.getItem('mimic_used_' + m.id);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) this.usedCardIds = parsed;
          }
        } catch {}
      },
      { allowSignalWrites: true }
    );
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (!document.hidden && this.phase() === 'playing' && this.turnEndsAt) {
      const rem = Math.max(0, Math.ceil((this.turnEndsAt - Date.now()) / 1000));
      this.timeRemaining.set(rem);
      if (rem <= 0) this.endTurn();
    }
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }

  getTeamOfPlayer(id: string): MimicTeamId {
    return this.teamAssignments()[id] || 'A';
  }

  togglePlayerTeam(id: string): void {
    this.teamAssignments.update((prev) => ({
      ...prev,
      [id]: (prev[id] || 'A') === 'A' ? 'B' : 'A',
    }));
  }

  getProgressPercent(score: number): number {
    return Math.min(100, Math.round((score / this.targetScore()) * 100));
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  startTurn(): void {
    this.deckQueue = buildShuffledMimicDeck(this.selectedCategory(), this.usedCardIds);
    this.deckCursor = 0;
    this.turnCorrect.set(0);
    this.turnSkips.set(0);
    this.turnLog.set([]);
    this.isCardHidden.set(false);
    this.flashState.set('none');
    this.lastTickSecond = -1;

    const dur = this.roundSeconds();
    this.timeRemaining.set(dur);
    this.turnEndsAt = Date.now() + dur * 1000;
    this.drawNextCard();
    this.phase.set('playing');

    this.clearTimers();
    this.turnEndsAt = Date.now() + dur * 1000;
    this.timerInterval = setInterval(() => {
      if (!this.turnEndsAt) return;
      const rem = Math.max(0, Math.ceil((this.turnEndsAt - Date.now()) / 1000));
      this.timeRemaining.set(rem);
      if (rem > 0 && rem <= 5 && rem !== this.lastTickSecond) {
        this.lastTickSecond = rem;
        playMimicSound('tick', this.soundEnabled());
      }
      if (rem <= 0) {
        this.endTurn();
      }
    }, 200);
  }

  private drawNextCard(): void {
    if (this.deckCursor >= this.deckQueue.length) {
      this.deckQueue = buildShuffledMimicDeck(this.selectedCategory(), []);
      this.deckCursor = 0;
    }
    const card = this.deckQueue[this.deckCursor++];
    this.currentCard.set(card);
    if (card && !this.usedCardIds.includes(card.id)) {
      this.usedCardIds.push(card.id);
    }
  }

  onCorrect(): void {
    const card = this.currentCard();
    if (this.phase() !== 'playing' || !card) return;
    this.turnCorrect.update((v) => v + 1);
    this.turnLog.update((list) => [...list, { text: card.text, type: card.type, result: 'correct' }]);
    this.triggerFlash('correct');
    playMimicSound('correct', this.soundEnabled());
    this.isCardHidden.set(false);
    this.drawNextCard();
  }

  onSkip(): void {
    const card = this.currentCard();
    if (this.phase() !== 'playing' || !card || !this.canSkip()) return;
    this.turnSkips.update((v) => v + 1);
    this.turnLog.update((list) => [...list, { text: card.text, type: card.type, result: 'skip' }]);
    this.triggerFlash('skip');
    playMimicSound('skip', this.soundEnabled());
    this.isCardHidden.set(false);
    this.drawNextCard();
  }

  private triggerFlash(kind: 'correct' | 'skip'): void {
    this.flashState.set(kind);
    if (this.flashTimeout) clearTimeout(this.flashTimeout);
    this.flashTimeout = setTimeout(() => this.flashState.set('none'), 280);
  }

  async endTurn(): Promise<void> {
    if (this.phase() !== 'playing') return;
    this.clearTimers();
    this.flashState.set('none');
    playMimicSound('finish', this.soundEnabled());
    this.phase.set('round_summary');

    const m = this.effectiveMatch();
    try {
      localStorage.setItem('mimic_used_' + m.id, JSON.stringify(this.usedCardIds));
    } catch {}

    const activeTeam = this.activeTeamId();
    const roundInputs: Record<string, MimicRoundInput> = {};

    for (const p of m.players) {
      const pTeam = this.getTeamOfPlayer(p.id);
      const isTeamMember = pTeam === activeTeam;
      roundInputs[p.id] = {
        pointsEarned: isTeamMember ? this.turnCorrect() : 0,
        teamId: activeTeam,
        correctCount: this.turnCorrect(),
        skipsUsed: this.turnSkips(),
        log: p.id === m.players[0].id ? this.turnLog() : undefined,
      };
    }

    await this.matchManager.commitRound(roundInputs);
  }

  nextTurnOrFinish(): void {
    if (this.isMatchComplete()) {
      this.showFinalResultsModal.set(true);
      return;
    }
    this.phase.set('setup_turn');
    this.currentCard.set(null);
    this.turnLog.set([]);
  }

  private clearTimers(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
    if (this.flashTimeout) {
      clearTimeout(this.flashTimeout);
      this.flashTimeout = undefined;
    }
    this.turnEndsAt = null;
  }

  async askToAbandonMatch(): Promise<void> {
    if (!window.confirm('¿Seguro que quieres finalizar la partida?')) return;
    this.clearTimers();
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
