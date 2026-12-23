import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Unsubscribe } from 'firebase/firestore';
import { GameRegistryService } from '../../core/services/game-registry.service';
import {
  RemoteImpostorPlayerSecret,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../core/services/remote-room.service';
import { ImpostorClueEntry } from '../../games/impostor/impostor.engine';

@Component({
  selector: 'app-impostor-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="remote-player-page">
      @if (isLoading()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="loading-spinner large"></span>
          <h3>Conectando a la sala...</h3>
        </div>
      } @else if (!room()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="status-emoji">🔍</span>
          <h3>Sala no encontrada</h3>
          <p>Verifica el código con el anfitrión o vuelve a unirte.</p>
          <a routerLink="/match/join" class="btn-primary-pill">Unirse a otra sala</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="status-card ended-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="status-emoji">🏆</span>
          <h2>¡Partida Finalizada!</h2>
          @if (room()?.winnerPlayerId) {
            <p class="winner-line">
              Ganador: <strong>{{ getPlayerName(room()?.winnerPlayerId) }}</strong>
            </p>
          }
          <div class="final-standings">
            @for (p of sortedPlayersByScore(); track p.id; let i = $index) {
              <div class="standing-row" [class.top]="i === 0">
                <span>{{ i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1 + 'º' }} {{ p.name }}</span>
                <strong class="tabular-nums">{{ p.score || 0 }} pts</strong>
              </div>
            }
          </div>
          <a routerLink="/match/join" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="status-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="status-emoji">🪑</span>
          <h3>No tienes un asiento asignado</h3>
          <p>Elige tu nombre para unirte a la sala #{{ room()?.roomId }}.</p>
          <a [routerLink]="['/match/join']" [queryParams]="{ room: room()?.roomId }" class="btn-primary-pill">
            Elegir Jugador
          </a>
        </div>
      } @else {
        <!-- CABECERA DEL JUGADOR -->
        <div class="player-header-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-left">
            <span class="room-pill">SALA #{{ room()?.roomId }}</span>
            <div class="player-profile">
              <span class="avatar-badge">🕵️</span>
              <div>
                <div class="p-name">{{ myPlayer()?.name }}</div>
                <div class="p-score">
                  ⭐ <strong>{{ myPlayer()?.score || 0 }}</strong> pts • Ronda {{ impostorState()?.roundNumber || 1 }}
                </div>
              </div>
            </div>
          </div>

          <button type="button" class="btn-exit-seat" (click)="leaveSeat()" title="Salir">
            <span class="material-symbols-outlined">logout</span>
          </button>
        </div>

        <!-- FASE LOBBY / ESPERA -->
        @if (!impostorState() || impostorState()?.phase === 'lobby') {
          <div class="phase-card waiting-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="status-emoji">⏳</span>
            <h3>Esperando al anfitrión</h3>
            <p>
              Cuando el Master reparta los roles, tu palabra secreta (o alerta de impostor) aparecerá aquí en privado.
            </p>
            <div class="lobby-players-chips">
              @for (p of room()?.players; track p.id) {
                <span class="lobby-chip" [class.ready]="p.isMaster || p.isLocalOnly || !!p.claimedByUid">
                  {{ p.isMaster ? '👑' : p.claimedByUid ? '🟢' : p.isLocalOnly ? '💻' : '⏳' }} {{ p.name }}
                </span>
              }
            </div>
          </div>
        }

        <!-- TARJETA SECRETA DEL JUGADOR (VISIBLE EN CLUES / VOTING / LAST_CHANCE) -->
        @if (impostorState()?.phase === 'clues' || impostorState()?.phase === 'voting' || impostorState()?.phase === 'last_chance') {
          <div class="secret-card-wrapper">
            @if (!mySecret() || mySecret()?.roundNumber !== impostorState()?.roundNumber) {
              <div class="secret-loading-box">
                <span class="loading-spinner"></span>
                <span>Recibiendo tu rol secreto...</span>
              </div>
            } @else if (!isSecretVisible()) {
              <button
                type="button"
                class="secret-hidden-toggle"
                (click)="isSecretVisible.set(true)"
              >
                <span class="material-symbols-outlined">visibility</span>
                <span>Toca para ver tu tarjeta secreta (en privado)</span>
              </button>
            } @else {
              @let sec = mySecret()!;
              <div
                class="secret-role-card"
                [class.is-impostor]="sec.visibleRole === 'impostor'"
                [class.is-civilian]="sec.visibleRole === 'civilian'"
                [class.is-unknown]="sec.visibleRole === 'unknown'"
                (click)="isSecretVisible.set(false)"
              >
                <span class="hide-hint">Toca para ocultar</span>
                @if (sec.visibleRole === 'impostor') {
                  <span class="role-emoji">🕵️</span>
                  <span class="role-tag impostor-tag">ERES EL IMPOSTOR</span>
                  <p class="role-desc">Finge conocer la palabra y descubre de qué hablan los demás.</p>
                  <div class="hints-row">
                    @if (sec.hintCategory) {
                      <span class="hint-chip">{{ sec.categoryEmoji }} Categoría: <strong>{{ sec.hintCategory }}</strong></span>
                    }
                    @if (sec.hintLetter) {
                      <span class="hint-chip">🔤 Empieza por: <strong>{{ sec.hintLetter }}</strong></span>
                    }
                    @if (!sec.hintCategory && !sec.hintLetter) {
                      <span class="hint-chip">Sin ayudas activas</span>
                    }
                  </div>
                } @else {
                  <span class="role-emoji">{{ sec.categoryEmoji }}</span>
                  <span class="role-tag" [class.civilian-tag]="sec.visibleRole === 'civilian'">
                    {{ sec.visibleRole === 'unknown' ? 'TU PALABRA SECRETA' : 'ERES CIVIL' }}
                  </span>
                  <div class="secret-word">{{ sec.displayWord }}</div>
                  <span class="secret-cat">Categoría: {{ sec.categoryLabel }}</span>
                }
              </div>
            }
          </div>
        }

        <!-- FASE PISTAS -->
        @if (impostorState()?.phase === 'clues') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="phase-header-row">
              <span class="phase-pill">
                Vuelta {{ impostorState()?.currentClueRound }} / {{ impostorState()?.maxClueRounds }}
              </span>
              <span class="timer-pill" [class.low]="displayTimerSeconds() <= 15 && !!impostorState()?.debateEndsAt">
                ⏱ {{ formatTime(displayTimerSeconds()) }}
              </span>
            </div>

            <h3 class="phase-title">
              {{ clueMode() === 'written' ? 'Ronda de Pistas Escritas' : 'Ronda de Pistas en Voz Alta' }}
            </h3>

            @if (impostorState()?.activeCluePlayerId) {
              <p class="phase-sub">
                @if (isMyClueTurn()) {
                  <strong class="highlight-turn">¡Es tu turno de dar una pista!</strong>
                } @else {
                  Turno de <strong>{{ getPlayerName(impostorState()?.activeCluePlayerId) }}</strong>
                }
              </p>
            } @else {
              <p class="phase-sub">¡Pistas completadas! Esperando que el anfitrión abra la votación.</p>
            }

            <!-- Input para enviar pista escrita en mi turno -->
            @if (clueMode() === 'written' && isMyClueTurn()) {
              <div class="clue-input-row">
                <input
                  type="text"
                  class="clue-input"
                  [(ngModel)]="clueText"
                  placeholder="Tu pista (una palabra)..."
                  maxlength="40"
                  (keyup.enter)="sendClue()"
                />
                <button
                  type="button"
                  class="btn-send"
                  [disabled]="!clueText.trim() || isSubmitting()"
                  (click)="sendClue()"
                >
                  Enviar
                </button>
              </div>
            }

            @if ((impostorState()?.clues || []).length > 0) {
              <div class="clues-list">
                @for (entry of impostorState()?.clues || []; track entry.id) {
                  <div class="clue-row">
                    <span class="clue-who">{{ entry.playerName }} <small>V{{ entry.clueRound }}</small></span>
                    <span class="clue-val">"{{ entry.text }}"</span>
                  </div>
                }
              </div>
            }
          </div>
        }

        <!-- FASE VOTACIÓN -->
        @if (impostorState()?.phase === 'voting') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="phase-header-row">
              <span class="phase-pill">🗳️ Votación Secreta</span>
              <span class="timer-pill">
                {{ (impostorState()?.votedPlayerIds || []).length }} / {{ (room()?.players || []).length }} votos
              </span>
            </div>

            @if (myVoteTargetId()) {
              <div class="vote-confirmed-box">
                <span class="check-icon">✅</span>
                <h4>¡Tu voto fue registrado en secreto!</h4>
                <p>Votaste por <strong>{{ getPlayerName(myVoteTargetId()) }}</strong>. Esperando al resto del grupo...</p>
                <button type="button" class="btn-change-vote" (click)="allowChangeVote.set(true)">
                  Cambiar voto
                </button>
              </div>
            }

            @if (!myVoteTargetId() || allowChangeVote()) {
              <h3 class="phase-title">¿Quién crees que es el Impostor?</h3>
              <div class="vote-grid">
                @for (p of otherPlayers(); track p.id) {
                  <button
                    type="button"
                    class="btn-vote-option"
                    [class.selected]="myVoteTargetId() === p.id"
                    [disabled]="isSubmitting()"
                    (click)="castVote(p.id)"
                  >
                    <span>{{ p.name }}</span>
                  </button>
                }
              </div>
            }

            @if ((impostorState()?.clues || []).length > 0) {
              <div class="clues-recap">
                @for (entry of impostorState()?.clues || []; track entry.id) {
                  <span class="recap-chip"><strong>{{ entry.playerName }}:</strong> {{ entry.text }}</span>
                }
              </div>
            }
          </div>
        }

        <!-- FASE ÚLTIMA OPORTUNIDAD -->
        @if (impostorState()?.phase === 'last_chance') {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <span class="phase-pill danger">⚡ Última Oportunidad</span>
            @if (isCaughtImpostor()) {
              <h3 class="phase-title">¡Te descubrieron!</h3>
              <p class="phase-sub">Adivina la palabra secreta para robar la ronda (+3 pts).</p>

              @if (impostorState()?.lastChanceSubmitted) {
                <div class="vote-confirmed-box">
                  <h4>Respuesta enviada: "{{ impostorState()?.lastChanceGuess }}"</h4>
                  <p>Esperando verificación del anfitrión...</p>
                </div>
              } @else {
                <div class="clue-input-row">
                  <input
                    type="text"
                    class="clue-input"
                    [(ngModel)]="lastChanceText"
                    placeholder="Escribe la palabra secreta..."
                    (keyup.enter)="sendLastChanceGuess()"
                  />
                  <button
                    type="button"
                    class="btn-send"
                    [disabled]="!lastChanceText.trim() || isSubmitting()"
                    (click)="sendLastChanceGuess()"
                  >
                    Enviar
                  </button>
                </div>
              }
            } @else {
              <h3 class="phase-title">¡Atraparon a {{ getPlayerName(impostorState()?.accusedPlayerId) }}!</h3>
              <p class="phase-sub">
                El impostor tiene un último intento para adivinar la palabra secreta.
              </p>
            }
          </div>
        }

        <!-- FASE RESULTADO DE RONDA -->
        @if (impostorState()?.phase === 'round_result' && impostorState()?.revealedSummary; as summary) {
          <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="result-banner" [class.civilians]="summary.winnerSide === 'civilians'">
              <span class="result-emoji">
                {{ summary.winnerSide === 'civilians' ? '🛡️' : summary.winnerSide === 'impostor_guessed' ? '🔥' : '🕵️' }}
              </span>
              <h2>
                {{
                  summary.winnerSide === 'civilians'
                    ? '¡Ganan los Civiles!'
                    : summary.winnerSide === 'impostor_guessed'
                      ? '¡Robo del Impostor!'
                      : '¡Gana el Impostor!'
                }}
              </h2>
              <p>{{ summary.reason }}</p>
            </div>

            <div class="words-summary">
              <div class="word-box">
                <small>Palabra Secreta</small>
                <strong>{{ summary.secretWord }}</strong>
              </div>
              @if (summary.infiltrateWord) {
                <div class="word-box alt">
                  <small>Palabra del Infiltrado</small>
                  <strong>{{ summary.infiltrateWord }}</strong>
                </div>
              }
            </div>

            <div class="my-pts-pill">
              Tu puntaje esta ronda:
              <strong>+{{ summary.pointsByPlayer[myPlayer()!.id] || 0 }} pts</strong>
            </div>

            <div class="breakdown-list">
              @for (p of room()?.players || []; track p.id) {
                @let isImp = summary.impostorIds.includes(p.id);
                <div class="breakdown-item" [class.imp]="isImp">
                  <span>{{ isImp ? '🕵️' : '🛡️' }} {{ p.name }} ({{ isImp ? 'Impostor' : 'Civil' }})</span>
                  <strong class="pts-gain">+{{ summary.pointsByPlayer[p.id] || 0 }} pts</strong>
                </div>
              }
            </div>

            <p class="waiting-next">Esperando que el anfitrión inicie la siguiente ronda...</p>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .remote-player-page {
      min-height: 100vh;
      background: var(--color-background-default);
      padding: var(--space-md);
      max-width: 640px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 60px;
    }

    .status-card,
    .player-header-card,
    .phase-card {
      position: relative;
      overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    .status-card > *:not(.card-thematic-art),
    .player-header-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art) {
      position: relative;
      z-index: 1;
    }

    .card-thematic-art {
      position: absolute;
      top: 0;
      right: 0;
      width: 220px;
      height: 220px;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: top right;
      opacity: 0.55;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
    }

    .status-card {
      text-align: center;
      padding: var(--space-xl);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-sm);
    }

    .status-emoji {
      font-size: 44px;
    }

    .btn-primary-pill {
      display: inline-flex;
      padding: 10px 20px;
      border-radius: var(--radius-full);
      background: linear-gradient(135deg, #f43f5e, #8b5cf6);
      color: #ffffff;
      text-decoration: none;
      font-weight: 800;
      font-size: 14px;
      margin-top: var(--space-sm);
    }

    .player-header-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
    }

    .room-pill {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      background: rgba(244, 63, 94, 0.22);
      color: #fb7185;
      display: inline-block;
      margin-bottom: 6px;
    }

    .player-profile {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .avatar-badge {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: rgba(244, 63, 94, 0.2);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    }

    .p-name {
      font-size: 17px;
      font-weight: 800;
    }

    .p-score {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .btn-exit-seat {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .phase-card {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .waiting-card {
      text-align: center;
      align-items: center;
      padding: var(--space-xl);
    }

    .lobby-players-chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      margin-top: var(--space-sm);
    }

    .lobby-chip {
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .lobby-chip.ready {
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }

    .secret-loading-box,
    .secret-hidden-toggle {
      width: 100%;
      min-height: 64px;
      border-radius: var(--radius-xl);
      border: 2px dashed rgba(244, 63, 94, 0.5);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      padding: var(--space-md);
      box-sizing: border-box;
    }

    .secret-role-card {
      position: relative;
      border-radius: var(--radius-xl);
      padding: var(--space-lg);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      border: 2px solid var(--color-border-default);
      cursor: pointer;
    }

    .secret-role-card.is-impostor {
      background: linear-gradient(135deg, rgba(239, 68, 68, 0.28), rgba(127, 29, 29, 0.4));
      border-color: #ef4444;
    }

    .secret-role-card.is-civilian {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(6, 78, 59, 0.32));
      border-color: #10b981;
    }

    .secret-role-card.is-unknown {
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.25), rgba(30, 27, 75, 0.4));
      border-color: #8b5cf6;
    }

    .hide-hint {
      position: absolute;
      top: 8px;
      right: 12px;
      font-size: 10px;
      color: var(--color-text-secondary);
      opacity: 0.8;
    }

    .role-emoji {
      font-size: 40px;
    }

    .role-tag {
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.08em;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(139, 92, 246, 0.35);
      color: #ede9fe;
    }

    .role-tag.impostor-tag {
      background: #ef4444;
      color: #ffffff;
    }

    .role-tag.civilian-tag {
      background: #10b981;
      color: #052e16;
    }

    .secret-word {
      font-size: 30px;
      font-weight: 900;
    }

    .secret-cat,
    .role-desc {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .hints-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      margin-top: 4px;
    }

    .hint-chip {
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: rgba(0, 0, 0, 0.3);
      font-size: 12px;
    }

    .phase-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .phase-pill {
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: rgba(244, 63, 94, 0.2);
      color: #fb7185;
    }

    .phase-pill.danger {
      background: rgba(245, 158, 11, 0.25);
      color: #fbbf24;
    }

    .timer-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
    }

    .timer-pill.low {
      color: #ef4444;
    }

    .phase-title {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
    }

    .phase-sub {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .highlight-turn {
      color: #34d399;
    }

    .clue-input-row {
      display: flex;
      gap: 8px;
    }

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
      background: #f43f5e;
      color: #ffffff;
      font-weight: 800;
      cursor: pointer;
    }

    .btn-send:disabled {
      opacity: 0.5;
    }

    .clues-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .clue-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
    }

    .clue-who {
      font-size: 13px;
      font-weight: 700;
    }

    .clue-who small {
      color: var(--color-text-muted);
      margin-left: 4px;
    }

    .clue-val {
      font-size: 14px;
      font-weight: 800;
      color: #fb7185;
    }

    .vote-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: 8px;
    }

    .btn-vote-option {
      padding: 14px 10px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
    }

    .btn-vote-option.selected {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.2);
    }

    .vote-confirmed-box {
      text-align: center;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .vote-confirmed-box h4 {
      margin: 4px 0;
    }

    .vote-confirmed-box p {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .btn-change-vote {
      margin-top: 8px;
      padding: 5px 12px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-default);
      background: transparent;
      color: var(--color-text-primary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .clues-recap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 4px;
    }

    .recap-chip {
      font-size: 11px;
      padding: 3px 8px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-secondary);
    }

    .result-banner {
      text-align: center;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid rgba(239, 68, 68, 0.4);
    }

    .result-banner.civilians {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.4);
    }

    .result-banner h2 {
      margin: 4px 0;
    }

    .result-banner p {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .result-emoji {
      font-size: 40px;
    }

    .words-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 8px;
    }

    .word-box {
      text-align: center;
      padding: 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .word-box.alt {
      border: 1px solid rgba(244, 63, 94, 0.4);
    }

    .word-box strong {
      font-size: 20px;
    }

    .my-pts-pill {
      text-align: center;
      padding: 10px;
      border-radius: var(--radius-md);
      background: rgba(245, 158, 11, 0.18);
      font-size: 14px;
    }

    .breakdown-list,
    .final-standings {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
    }

    .breakdown-item,
    .standing-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      font-size: 13px;
    }

    .breakdown-item.imp {
      border: 1px solid rgba(239, 68, 68, 0.4);
    }

    .standing-row.top {
      border: 1px solid rgba(245, 158, 11, 0.5);
      background: rgba(245, 158, 11, 0.16);
    }

    .pts-gain {
      color: #10b981;
    }

    .waiting-next {
      margin: 4px 0 0;
      text-align: center;
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .loading-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.25);
      border-top-color: #f43f5e;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    .loading-spinner.large {
      width: 32px;
      height: 32px;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class ImpostorRemotePlayerComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly gameTheme = computed(() => this.registry.getGame('impostor')?.metadata?.theme);

  roomId = signal<string>('');
  room = signal<RemoteRoomDoc | null>(null);
  mySecret = signal<RemoteImpostorPlayerSecret | null>(null);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  isSecretVisible = signal<boolean>(false);
  allowChangeVote = signal<boolean>(false);
  displayTimerSeconds = signal<number>(0);

  clueText = '';
  lastChanceText = '';

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;
  private timerInterval?: any;
  private lastRoundNumberSeen = 0;

  readonly impostorState = computed(() => this.room()?.impostorState || null);

  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.remoteRoom.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly clueMode = computed<'spoken' | 'written'>(
    () => this.room()?.config?.clueMode || 'spoken'
  );

  readonly isMyClueTurn = computed(() => {
    const me = this.myPlayer();
    return !!me && this.impostorState()?.activeCluePlayerId === me.id;
  });

  readonly myVoteTargetId = computed<string | null>(() => {
    const me = this.myPlayer();
    if (!me) return null;
    return this.impostorState()?.votes?.[me.id] || null;
  });

  readonly otherPlayers = computed(() => {
    const me = this.myPlayer();
    return (this.room()?.players || []).filter((p) => p.id !== me?.id);
  });

  readonly isCaughtImpostor = computed(() => {
    const me = this.myPlayer();
    return !!me && this.impostorState()?.accusedPlayerId === me.id;
  });

  readonly sortedPlayersByScore = computed(() => {
    return [...(this.room()?.players || [])].sort((a, b) => (b.score || 0) - (a.score || 0));
  });

  ngOnInit(): void {
    this.route.params.subscribe(async (params) => {
      const code = (params['roomId'] || '').toUpperCase().trim();
      if (!code) return;
      this.roomId.set(code);
      try {
        const user = await this.remoteRoom.ensureAuth();
        this.subscribeToRoom(code);
        this.subscribeToMySecret(code, user.uid);
      } catch {
        this.isLoading.set(false);
      }
    });

    this.timerInterval = setInterval(() => {
      const st = this.impostorState();
      if (!st) return;
      if (st.debateEndsAt) {
        this.displayTimerSeconds.set(Math.max(0, Math.round((st.debateEndsAt - Date.now()) / 1000)));
      } else {
        this.displayTimerSeconds.set(st.debateSecondsRemaining || 0);
      }
    }, 500);
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
    if (this.timerInterval) clearInterval(this.timerInterval);
  }

  private subscribeToRoom(code: string): void {
    if (this.roomUnsub) this.roomUnsub();
    this.roomUnsub = this.remoteRoom.listenToRoom(code, (doc) => {
      this.room.set(doc);
      this.isLoading.set(false);
      const rNum = doc.impostorState?.roundNumber || 0;
      if (rNum !== this.lastRoundNumberSeen) {
        this.lastRoundNumberSeen = rNum;
        this.isSecretVisible.set(false);
        this.allowChangeVote.set(false);
      }
      if (doc.impostorState?.debateEndsAt) {
        this.displayTimerSeconds.set(
          Math.max(0, Math.round((doc.impostorState.debateEndsAt - Date.now()) / 1000))
        );
      } else {
        this.displayTimerSeconds.set(doc.impostorState?.debateSecondsRemaining || 0);
      }
    });
  }

  private subscribeToMySecret(code: string, uid: string): void {
    if (this.secretUnsub) this.secretUnsub();
    this.secretUnsub = this.remoteRoom.listenToMyImpostorSecret(code, uid, (secret) => {
      this.mySecret.set(secret);
    });
  }

  getPlayerName(id: string | null | undefined): string {
    if (!id) return '';
    return this.room()?.players?.find((p) => p.id === id)?.name || 'Jugador';
  }

  formatTime(sec: number): string {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  async sendClue(): Promise<void> {
    const me = this.myPlayer();
    const st = this.impostorState();
    const text = this.clueText.trim();
    if (!me || !st || !text) return;

    this.isSubmitting.set(true);
    const entry: ImpostorClueEntry = {
      id: 'clue_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      playerId: me.id,
      playerName: me.name,
      text,
      clueRound: st.currentClueRound || 1,
      timestamp: Date.now(),
    };

    const res = await this.remoteRoom.submitImpostorClue(this.roomId(), entry);
    this.isSubmitting.set(false);
    if (res.success) {
      this.clueText = '';
    }
  }

  async castVote(targetId: string): Promise<void> {
    const me = this.myPlayer();
    if (!me) return;
    this.isSubmitting.set(true);
    const res = await this.remoteRoom.submitImpostorVote(this.roomId(), me.id, targetId);
    this.isSubmitting.set(false);
    if (res.success) {
      this.allowChangeVote.set(false);
    }
  }

  async sendLastChanceGuess(): Promise<void> {
    const guess = this.lastChanceText.trim();
    if (!guess) return;
    this.isSubmitting.set(true);
    const res = await this.remoteRoom.submitImpostorLastChanceGuess(this.roomId(), guess);
    this.isSubmitting.set(false);
    if (res.success) {
      this.lastChanceText = '';
    }
  }

  async leaveSeat(): Promise<void> {
    const me = this.myPlayer();
    if (me) {
      await this.remoteRoom.releasePlayerSeat(this.roomId(), me.id);
    }
    this.router.navigate(['/match/join']);
  }
}
