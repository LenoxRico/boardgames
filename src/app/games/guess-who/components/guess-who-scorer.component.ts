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
  RemoteGuessWhoSecret,
  RemoteGuessWhoState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  GUESS_WHO_DECK_META,
  GUESS_WHO_QUICK_QUESTIONS,
  GuessWhoCharacter,
  GuessWhoDeckId,
  buildGuessWhoBoard,
} from '../guess-who.decks';
import {
  GuessWhoAnswer,
  GuessWhoConfig,
  GuessWhoProposal,
  GuessWhoRoundInput,
  pickDuelistsForRound,
  rankGuessWhoPlayers,
  resolveMutualGuessWinner,
} from '../guess-who.engine';

@Component({
  selector: 'app-guess-who-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="gw-scorer">
      <!-- BARRA SUPERIOR Y SCOREBOARD -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">Duelo {{ gwState()?.roundNumber || 1 }}</span>
            <span class="deck-pill">{{ deckMeta().emoji }} {{ deckMeta().label }}</span>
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
              <span>Crear Sala</span>
              <span class="beta-mini">BETA</span>
            }
          </button>
        </div>

        <div class="mini-scoreboard">
          @for (item of rankings(); track item.playerId; let i = $index) {
            @let p = getPlayerById(item.playerId);
            <div
              class="score-chip"
              [class.is-duelist]="item.playerId === gwState()?.duelistAId || item.playerId === gwState()?.duelistBId"
              [class.is-leader]="item.rank === 1 && item.totalPoints > 0"
            >
              <span class="chip-rank">{{ i === 0 && item.totalPoints > 0 ? '👑' : item.rank + 'º' }}</span>
              <span class="chip-name">{{ p?.name }}</span>
              <span class="chip-pts tabular-nums">{{ item.totalPoints }} vic.</span>
            </div>
          }
        </div>
      </div>

      <!-- SIN SALA CREADA -->
      @if (!remoteRoomId()) {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">🕵️‍♀️</div>
          <h2 class="phase-title">Adivina el Personaje</h2>
          <p class="phase-subtitle">
            Requiere una Sala Privada para mantener oculto el personaje secreto de cada duelista.
          </p>
          <button
            type="button"
            class="btn-primary-hero"
            [disabled]="isCreatingRoom() || !isFirebaseConfigured()"
            (click)="openRemoteRoomModal(true)"
          >
            <span class="material-symbols-outlined">cell_tower</span>
            <span>{{ isCreatingRoom() ? 'Creando Sala...' : 'Crear Sala y Mostrar QR' }}</span>
            <span class="beta-mini white">BETA</span>
          </button>
        </div>
      } @else if (phase() === 'lobby') {
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="phase-badge">Sala #{{ remoteRoomId() }}</span>
          <h2 class="phase-title">Esperando jugadores</h2>
          <p class="phase-subtitle">
            Conectados: <strong>{{ connectedCount() }} / {{ match().players.length }}</strong>.
            Si son más de 2, los duelos rotan automáticamente y los demás ven la partida en vivo.
          </p>
          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Ver Código / QR</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="startNextDuel()">
              <span class="material-symbols-outlined">play_arrow</span>
              <span>¡Iniciar Duelo 1!</span>
            </button>
          </div>
        </div>
      } @else if (gwState(); as st) {
        <!-- CABECERA DEL DUELO -->
        <div class="duel-card" [style.background-image]="gameTheme()?.gradient">
          <div class="duelist-box" [class.active]="st.activeTurnPlayerId === st.duelistAId && st.phase === 'playing'">
            <span class="db-role">Duelista A</span>
            <strong>{{ getPlayerName(st.duelistAId) }}</strong>
            <span class="db-rem tabular-nums">{{ st.remainingCountByPlayer[st.duelistAId] ?? st.board.length }} caras</span>
          </div>
          <div class="vs-badge">VS</div>
          <div class="duelist-box" [class.active]="st.activeTurnPlayerId === st.duelistBId && st.phase === 'playing'">
            <span class="db-role">Duelista B</span>
            <strong>{{ getPlayerName(st.duelistBId) }}</strong>
            <span class="db-rem tabular-nums">{{ st.remainingCountByPlayer[st.duelistBId] ?? st.board.length }} caras</span>
          </div>
        </div>

        <!-- MI PERSONAJE SECRETO (SI SOY DUELISTA) -->
        @if (amIDuelist() && mySecretCharacter(); as sec) {
          <div class="my-secret-banner" [style.background]="sec.accent">
            <span class="ms-emoji">{{ sec.emoji }}</span>
            <div class="ms-info">
              <span class="ms-label">TU PERSONAJE SECRETO (OCULTO AL RIVAL)</span>
              <strong class="ms-name">{{ sec.name }}</strong>
              <span class="ms-tag">{{ sec.tag }}</span>
            </div>
          </div>
        }

        <!-- CONFIRMACIÓN MUTUA DE ADIVINANZA -->
        @if (st.phase === 'confirm_guess' && st.proposal; as prop) {
          <div class="confirm-box">
            <span class="phase-badge gold">Confirmación Mutua</span>
            <h3>
              <strong>{{ prop.guesserName }}</strong> dice que tu personaje es:
              <span class="prop-name">{{ prop.characterName }}</span>
            </h3>
            @if (isMyTurnToConfirmProposal()) {
              <p class="phase-subtitle">
                Confirma mirando tu tarjeta secreta ({{ mySecretCharacter()?.name || 'secreto' }}):
              </p>
              <div class="confirm-btns">
                <button type="button" class="btn-confirm wrong" (click)="confirmProposal(false)">
                  ✕ No es ese (Punto para mí)
                </button>
                <button type="button" class="btn-confirm ok" (click)="confirmProposal(true)">
                  ✓ ¡Sí, acertó! (Gana {{ prop.guesserName }})
                </button>
              </div>
            } @else {
              <p class="phase-subtitle">
                Esperando confirmación mutua del rival...
              </p>
            }
          </div>
        }

        <!-- RESULTADO DE RONDA -->
        @if (st.phase === 'round_over') {
          <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
            <div class="hero-emoji">🏆</div>
            <h2 class="phase-title">¡Gana {{ getPlayerName(st.winnerPlayerId || '') }}!</h2>
            @if (st.revealedSecrets) {
              <div class="revealed-pair">
                <div class="rev-item">
                  <span>{{ getPlayerName(st.duelistAId) }}</span>
                  <strong>{{ st.revealedSecrets[st.duelistAId]?.characterName }}</strong>
                </div>
                <div class="rev-item">
                  <span>{{ getPlayerName(st.duelistBId) }}</span>
                  <strong>{{ st.revealedSecrets[st.duelistBId]?.characterName }}</strong>
                </div>
              </div>
            }
            @if (match().status === 'completed') {
              <button type="button" class="btn-primary-hero" (click)="showFinalModal.set(true)">
                Ver Podio Final
              </button>
            } @else {
              <button type="button" class="btn-primary-hero" (click)="startNextDuel()">
                Siguiente Duelo
              </button>
            }
          </div>
        }

        <!-- PANEL DE PREGUNTA SÍ/NO -->
        @if (st.phase === 'playing') {
          <div class="qa-card">
            @if (pendingQuestion(); as pq) {
              <div class="pending-q-box">
                <span class="pq-label">{{ pq.askedByName }} pregunta:</span>
                <strong class="pq-text">"{{ pq.question }}"</strong>
                @if (amIDuelist() && pq.askedById !== masterPlayerId()) {
                  <div class="answer-btns">
                    <button type="button" class="btn-ans yes" (click)="answerQuestion(pq.id, 'yes')">✅ Sí</button>
                    <button type="button" class="btn-ans no" (click)="answerQuestion(pq.id, 'no')">❌ No</button>
                    <button type="button" class="btn-ans unsure" (click)="answerQuestion(pq.id, 'unsure')">🤔 No sé</button>
                  </div>
                } @else {
                  <span class="pq-wait">Esperando respuesta Sí/No...</span>
                }
              </div>
            } @else if (amIDuelist() && st.activeTurnPlayerId === masterPlayerId()) {
              <div class="ask-box">
                <span class="section-label">Tu turno: haz una pregunta de Sí/No</span>
                <div class="quick-q-row">
                  @for (qq of quickQuestions; track qq) {
                    <button type="button" class="qq-chip" (click)="questionDraft.set(qq)">{{ qq }}</button>
                  }
                </div>
                <div class="ask-row">
                  <input
                    type="text"
                    class="ask-input"
                    [(ngModel)]="questionDraft"
                    placeholder="Ej. ¿Usa sombrero o gafas?"
                    maxlength="120"
                  />
                  <button
                    type="button"
                    class="btn-send-q"
                    [disabled]="!questionDraft().trim()"
                    (click)="sendQuestion()"
                  >
                    Preguntar
                  </button>
                </div>
              </div>
            } @else {
              <div class="pq-wait">
                Turno de <strong>{{ getPlayerName(st.activeTurnPlayerId) }}</strong> para preguntar.
              </div>
            }
          </div>
        }

        <!-- GRILLA INTERACTIVA DE DESCARTES -->
        @if (amIDuelist() && st.phase === 'playing') {
          <div class="grid-header-bar">
            <span class="section-label">
              Tu tablero • Quedan <strong>{{ remainingLocalCount() }}</strong> de {{ st.board.length }}
            </span>
            <div class="grid-tools">
              <button type="button" class="btn-mini" (click)="resetEliminated()">Restaurar</button>
              <button
                type="button"
                class="btn-mini guess-mode"
                [class.active]="guessMode()"
                (click)="guessMode.set(!guessMode())"
              >
                {{ guessMode() ? 'Cancelar Adivinanza' : '🎯 Adivinar Personaje' }}
              </button>
            </div>
          </div>
          @if (guessMode()) {
            <div class="guess-hint">Toca al personaje que crees que tiene tu rival para pedir confirmación mutua.</div>
          }
          <div class="faces-grid">
            @for (ch of st.board; track ch.id) {
              @let out = isEliminated(ch.id);
              <button
                type="button"
                class="face-card"
                [class.eliminated]="out && !guessMode()"
                [class.guess-pick]="guessMode()"
                (click)="onFaceTap(ch)"
              >
                <div class="fc-avatar" [style.background]="ch.accent">
                  <span>{{ ch.emoji }}</span>
                  @if (out && !guessMode()) {
                    <div class="fc-cross">✕</div>
                  }
                </div>
                <span class="fc-name">{{ ch.name }}</span>
                <span class="fc-tag">{{ ch.tag }}</span>
              </button>
            }
          </div>
        }

        <!-- HISTORIAL DE PREGUNTAS SÍ/NO -->
        <div class="history-card">
          <span class="section-label">Historial de preguntas ({{ st.questions.length }})</span>
          @if (st.questions.length === 0) {
            <span class="empty-hist">Aún no hay preguntas en este duelo.</span>
          } @else {
            <div class="hist-list">
              @for (q of reversedQuestions(); track q.id) {
                <div class="hist-row">
                  <span class="hr-num">#{{ q.number }}</span>
                  <div class="hr-body">
                    <span class="hr-who">{{ q.askedByName }}</span>
                    <span class="hr-q">{{ q.question }}</span>
                  </div>
                  <span class="hr-ans" [class]="'ans-' + (q.answer || 'pending')">
                    {{ q.answer === 'yes' ? 'SÍ' : q.answer === 'no' ? 'NO' : q.answer === 'unsure' ? '?' : '...' }}
                  </span>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- MODAL FINAL -->
      @if (showFinalModal() || match().status === 'completed') {
        <div class="modal-overlay">
          <div class="final-results-card" [style.background-image]="gameTheme()?.gradient">
            <div class="hero-emoji">🏆</div>
            <h2 class="final-title">¡Torneo Finalizado!</h2>
            <div class="results-list">
              @for (item of rankings(); track item.playerId; let i = $index) {
                <div class="result-row" [class.top]="i === 0">
                  <span>{{ i === 0 ? '👑' : item.rank + 'º' }} <strong>{{ getPlayerName(item.playerId) }}</strong></span>
                  <strong class="tabular-nums">{{ item.totalPoints }} vic.</strong>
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
            <button
              type="button"
              class="remote-room-close-btn"
              (click)="showRemoteModal.set(false)"
              aria-label="Cerrar"
            >
              <span class="material-symbols-outlined">close</span>
            </button>
            <div class="remote-modal-header">
              <div class="modal-icon-badge">
                <span class="material-symbols-outlined">cell_tower</span>
              </div>
              <div>
                <h3 class="modal-title">Sala Adivina el Personaje</h3>
                <span class="modal-subtitle">Tableros ocultos sincronizados</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <button
                type="button"
                class="btn-primary-hero"
                [disabled]="isCreatingRoom()"
                (click)="createRemoteRoom()"
              >
                {{ isCreatingRoom() ? 'Creando Sala...' : 'Crear Sala Remota Ahora' }}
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Guess Who" class="room-qr-img" />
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
                <button type="button" class="btn-primary-hero" (click)="startFromRoomModal()">
                  {{ phase() === 'lobby' ? '¡Iniciar Duelo!' : 'Volver al Juego' }}
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .gw-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .duel-card, .qa-card, .history-card, .confirm-box, .final-results-card, .remote-room-dialog {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 220px; height: 220px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.4; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-sm); }
    .status-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(20,184,166,0.22); color: #5eead4; }
    .deck-pill { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }
    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245,158,11,0.5); background: rgba(245,158,11,0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16,185,129,0.6); background: rgba(16,185,129,0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255,255,255,0.25); color: #fff; }

    .mini-scoreboard { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
    .score-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); font-size: 12px; white-space: nowrap; flex-shrink: 0; }
    .score-chip.is-duelist { border-color: rgba(20,184,166,0.65); }
    .score-chip.is-leader { background: rgba(245,158,11,0.15); }
    .chip-pts { font-weight: 800; color: #2dd4bf; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .hero-emoji { font-size: 50px; }
    .phase-badge { font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(20,184,166,0.22); color: #5eead4; }
    .phase-badge.gold { background: rgba(245,158,11,0.24); color: #fde047; }
    .phase-title { margin: 0; font-size: 22px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }
    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

    .duel-card { display: flex; align-items: center; gap: 8px; padding: 12px; }
    .duelist-box { flex: 1; padding: 10px; border-radius: 14px; background: var(--color-surface-container-high); border: 2px solid transparent; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; }
    .duelist-box.active { border-color: #14b8a6; background: rgba(20,184,166,0.16); }
    .db-role { font-size: 10px; font-weight: 800; color: var(--color-text-secondary); }
    .db-rem { font-size: 11px; color: #5eead4; font-weight: 700; }
    .vs-badge { font-weight: 900; font-size: 12px; color: var(--color-text-muted); }

    .my-secret-banner { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 18px; color: #fff; box-shadow: 0 8px 20px rgba(0,0,0,0.28); }
    .ms-emoji { font-size: 38px; }
    .ms-info { display: flex; flex-direction: column; gap: 1px; }
    .ms-label { font-size: 9px; font-weight: 800; letter-spacing: 0.7px; opacity: 0.9; }
    .ms-name { font-size: 20px; font-weight: 900; }
    .ms-tag { font-size: 11px; opacity: 0.9; }

    .confirm-box { border: 2px solid #f59e0b; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
    .prop-name { color: #fde047; }
    .confirm-btns { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: 100%; }
    .btn-confirm { flex: 1; min-width: 150px; min-height: 46px; padding: 8px 12px; border-radius: 12px; border: none; font-weight: 800; font-size: 13px; cursor: pointer; color: #fff; }
    .btn-confirm.ok { background: #10b981; }
    .btn-confirm.wrong { background: #ef4444; }
    .revealed-pair { display: flex; gap: 10px; width: 100%; }
    .rev-item { flex: 1; padding: 10px; border-radius: 12px; background: var(--color-surface-container-high); display: flex; flex-direction: column; gap: 2px; font-size: 12px; }

    .qa-card { display: flex; flex-direction: column; gap: 10px; }
    .section-label { font-size: 11px; font-weight: 800; text-transform: uppercase; color: var(--color-text-secondary); }
    .quick-q-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
    .qq-chip { padding: 5px 10px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 11px; font-weight: 700; white-space: nowrap; flex-shrink: 0; cursor: pointer; }
    .ask-row { display: flex; gap: 8px; }
    .ask-input { flex: 1; height: 42px; padding: 0 12px; border-radius: 12px; background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 14px; }
    .btn-send-q { height: 42px; padding: 0 16px; border-radius: 12px; border: none; background: #14b8a6; color: #0f172a; font-weight: 900; cursor: pointer; }
    .btn-send-q:disabled { opacity: 0.45; }
    .pending-q-box { display: flex; flex-direction: column; gap: 8px; align-items: center; text-align: center; }
    .pq-label { font-size: 11px; color: var(--color-text-secondary); }
    .pq-text { font-size: 17px; }
    .answer-btns { display: flex; gap: 8px; width: 100%; }
    .btn-ans { flex: 1; height: 44px; border-radius: 12px; border: none; font-weight: 900; font-size: 13px; cursor: pointer; color: #fff; }
    .btn-ans.yes { background: #10b981; }
    .btn-ans.no { background: #ef4444; }
    .btn-ans.unsure { background: #f59e0b; color: #0f172a; }
    .pq-wait { text-align: center; font-size: 13px; color: var(--color-text-secondary); }

    .grid-header-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .grid-tools { display: flex; gap: 6px; }
    .btn-mini { padding: 6px 10px; border-radius: 10px; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 11px; font-weight: 800; cursor: pointer; }
    .btn-mini.guess-mode.active { background: #f59e0b; border-color: #f59e0b; color: #0f172a; }
    .guess-hint { padding: 8px 12px; border-radius: 10px; background: rgba(245,158,11,0.18); border: 1px solid #f59e0b; color: #fde047; font-size: 12px; font-weight: 700; text-align: center; }

    .faces-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }
    .face-card { padding: 8px 6px; border-radius: 14px; background: var(--color-surface-container); border: 2px solid var(--color-border-default); color: var(--color-text-primary); display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer; transition: opacity 0.15s, transform 0.12s; }
    .face-card.eliminated { opacity: 0.34; filter: grayscale(0.9); }
    .face-card.guess-pick { border-color: #f59e0b; }
    .fc-avatar { position: relative; width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 26px; }
    .fc-cross { position: absolute; inset: 0; background: rgba(15,23,42,0.65); border-radius: 14px; display: flex; align-items: center; justify-content: center; color: #ef4444; font-size: 28px; font-weight: 900; }
    .fc-name { font-size: 11px; font-weight: 800; text-align: center; line-height: 1.15; }
    .fc-tag { font-size: 9px; color: var(--color-text-secondary); }

    .history-card { display: flex; flex-direction: column; gap: 8px; }
    .empty-hist { font-size: 12px; color: var(--color-text-secondary); }
    .hist-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
    .hist-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: var(--color-surface-container-high); font-size: 12px; }
    .hr-num { font-weight: 900; color: var(--color-text-muted); }
    .hr-body { flex: 1; display: flex; flex-direction: column; }
    .hr-who { font-size: 10px; color: var(--color-text-secondary); }
    .hr-q { font-weight: 700; }
    .hr-ans { padding: 3px 8px; border-radius: 8px; font-size: 10px; font-weight: 900; }
    .hr-ans.ans-yes { background: rgba(16,185,129,0.22); color: #34d399; }
    .hr-ans.ans-no { background: rgba(239,68,68,0.22); color: #fca5a5; }
    .hr-ans.ans-unsure { background: rgba(245,158,11,0.22); color: #fde047; }
    .hr-ans.ans-pending { background: rgba(148,163,184,0.22); color: #cbd5e1; }

    .btn-primary-hero { min-height: 48px; padding: 0 20px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#14b8a6,#3b82f6); color: #fff; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .btn-secondary-outline { min-height: 44px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; text-decoration: none; }

    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.84); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .remote-room-dialog, .final-results-card { width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .final-results-card { align-items: center; text-align: center; }
    .final-title { margin: 0; font-size: 24px; font-weight: 900; }
    .results-list { display: flex; flex-direction: column; gap: 8px; width: 100%; }
    .result-row { display: flex; justify-content: space-between; align-items: center; padding: 12px; border-radius: var(--radius-lg); background: var(--color-surface-container-high); }
    .result-row.top { border: 1px solid rgba(245,158,11,0.7); background: rgba(245,158,11,0.14); }
    .final-btns { display: flex; gap: 10px; width: 100%; justify-content: center; }
    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg,#14b8a6,#3b82f6); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .modal-title { margin: 0; font-size: 18px; font-weight: 900; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { display: flex; flex-direction: column; align-items: center; background: var(--color-surface-container-high); padding: 12px; border-radius: var(--radius-lg); }
    .code-label { font-size: 10px; font-weight: 800; letter-spacing: 1px; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; gap: 8px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #5eead4; }
    .btn-copy-code { background: transparent; border: none; color: var(--color-text-primary); cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 164px; height: 164px; border-radius: 14px; background: #fff; padding: 8px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; height: 38px; padding: 0 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 12px; }
    .btn-copy-link { padding: 0 14px; border-radius: var(--radius-md); border: none; background: #14b8a6; color: #0f172a; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #14b8a6; border-color: #14b8a6; color: #0f172a; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245,158,11,0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class GuessWhoScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<GuessWhoConfig, GuessWhoRoundInput>>();

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('guess-who')?.metadata.theme);
  readonly config = computed<GuessWhoConfig>(() => ({
    deck: (this.match().config?.deck || 'mix') as GuessWhoDeckId,
    boardSize: (Number(this.match().config?.boardSize) === 16 ? 16 : 12) as 12 | 16,
    targetWins: Number(this.match().config?.targetWins ?? 2),
  }));
  readonly deckMeta = computed(
    () => GUESS_WHO_DECK_META[this.config().deck] || GUESS_WHO_DECK_META.mix
  );
  readonly quickQuestions = GUESS_WHO_QUICK_QUESTIONS;

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);
  readonly showFinalModal = signal(false);

  readonly questionDraft = signal('');
  readonly eliminatedIds = signal<string[]>([]);
  readonly guessMode = signal(false);

  /** Secretos retenidos en memoria por el anfitrión para revelar al terminar el duelo */
  private roundSecretByPlayer: Record<string, { characterId: string; characterName: string }> = {};
  private roomUnsub?: Unsubscribe;
  private autoCreateTriggered = false;
  private lastResolvedRound = -1;

  readonly gwState = computed<RemoteGuessWhoState | null>(
    () => this.remoteRoomDoc()?.guessWhoState || null
  );
  readonly phase = computed(() => this.gwState()?.phase || 'lobby');

  readonly amIDuelist = computed(() => {
    const st = this.gwState();
    const mId = this.masterPlayerId();
    return !!st && !!mId && (mId === st.duelistAId || mId === st.duelistBId);
  });

  readonly mySecretCharacter = computed<GuessWhoCharacter | null>(() => {
    const st = this.gwState();
    const mId = this.masterPlayerId();
    if (!st || !mId) return null;
    const sec = this.roundSecretByPlayer[mId];
    if (!sec) return null;
    return st.board.find((c) => c.id === sec.characterId) || null;
  });

  readonly pendingQuestion = computed(() =>
    (this.gwState()?.questions || []).find((q) => q.answer === null) || null
  );
  readonly reversedQuestions = computed(() => [...(this.gwState()?.questions || [])].reverse());

  readonly remainingLocalCount = computed(() => {
    const total = this.gwState()?.board.length || 0;
    return Math.max(0, total - this.eliminatedIds().length);
  });

  readonly isMyTurnToConfirmProposal = computed(() => {
    const st = this.gwState();
    const mId = this.masterPlayerId();
    if (!st || !st.proposal || !mId) return false;
    return this.amIDuelist() && st.proposal.guesserId !== mId && !st.proposal.confirmedByOpponent;
  });

  readonly rankings = computed(() =>
    rankGuessWhoPlayers(
      this.match().players.map((p) => p.id),
      this.match().cumulativeScores || {}
    )
  );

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
    });

    effect(() => {
      const createFlag = this.route.snapshot.queryParamMap.get('createRoom');
      if (createFlag === 'true' && !this.autoCreateTriggered && !this.remoteRoomId()) {
        this.autoCreateTriggered = true;
        setTimeout(() => this.openRemoteRoomModal(true), 80);
      }
    });

    // Cuando el oponente remoto confirma una adivinanza mutua, el Master cierra la ronda y suma punto
    effect(() => {
      const st = this.gwState();
      if (!st || !this.remoteRoomId()) return;
      if (
        st.phase === 'confirm_guess' &&
        st.proposal?.confirmedByOpponent &&
        this.lastResolvedRound !== st.roundNumber
      ) {
        this.lastResolvedRound = st.roundNumber;
        this.finalizeDuelFromProposal(st.proposal);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.roomUnsub) this.roomUnsub();
  }

  getPlayerById(id: string) {
    return this.match().players.find((p) => p.id === id);
  }

  getPlayerName(id: string): string {
    return this.getPlayerById(id)?.name || 'Jugador';
  }

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  isEliminated(id: string): boolean {
    return this.eliminatedIds().includes(id);
  }

  private buildRemotePlayers(matchOverride?: MatchRecord<GuessWhoConfig, GuessWhoRoundInput>): RemotePlayerInfo[] {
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

      const initialState: RemoteGuessWhoState = {
        roundNumber: 0,
        phase: 'lobby',
        deck: this.config().deck,
        board: [],
        duelistAId: '',
        duelistBId: '',
        activeTurnPlayerId: '',
        questions: [],
        remainingCountByPlayer: {},
        proposal: null,
        winnerPlayerId: null,
        revealedSecrets: null,
      };

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateGuessWhoRoom(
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
      this.startNextDuel();
    }
  }

  async startNextDuel(): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) {
      this.openRemoteRoomModal(true);
      return;
    }

    const roundIdx = this.match().rounds?.length || 0;
    const nextRound = roundIdx + 1;
    const board = buildGuessWhoBoard(this.config().deck, this.config().boardSize);
    const { duelistAId, duelistBId } = pickDuelistsForRound(
      this.match().players.map((p) => p.id),
      roundIdx
    );

    const charA = board[Math.floor(Math.random() * board.length)];
    let charB = board[Math.floor(Math.random() * board.length)];
    if (board.length > 1) {
      while (charB.id === charA.id) {
        charB = board[Math.floor(Math.random() * board.length)];
      }
    }

    this.roundSecretByPlayer = {
      [duelistAId]: { characterId: charA.id, characterName: charA.name },
      [duelistBId]: { characterId: charB.id, characterName: charB.name },
    };
    this.eliminatedIds.set([]);
    this.guessMode.set(false);
    this.lastResolvedRound = -1;

    const nextState: RemoteGuessWhoState = {
      roundNumber: nextRound,
      phase: 'playing',
      deck: this.config().deck,
      board,
      duelistAId,
      duelistBId,
      activeTurnPlayerId: duelistAId,
      questions: [],
      remainingCountByPlayer: {
        [duelistAId]: board.length,
        [duelistBId]: board.length,
      },
      proposal: null,
      winnerPlayerId: null,
      revealedSecrets: null,
    };

    await this.remoteRoom.updateGuessWhoState(rId, nextState, this.buildRemotePlayers(), 'playing');

    // Escribir secretos privados de cada duelista en subcolección `player_secrets`
    const players = this.remoteRoomDoc()?.players || this.buildRemotePlayers();
    for (const pid of [duelistAId, duelistBId]) {
      const pInfo = players.find((p) => p.id === pid);
      const uid =
        pInfo?.claimedByUid ||
        (pid === this.masterPlayerId() ? this.remoteRoom.currentUserId() : null);
      if (!uid) continue;
      const secret: RemoteGuessWhoSecret = {
        roundNumber: nextRound,
        playerId: pid,
        uid,
        role: 'guess_who_duelist',
        word: this.roundSecretByPlayer[pid].characterName,
        category: this.roundSecretByPlayer[pid].characterId,
        updatedAt: Date.now(),
      };
      await this.remoteRoom.writeGuessWhoSecret(rId, uid, secret);
    }
  }

  async sendQuestion(): Promise<void> {
    const rId = this.remoteRoomId();
    const mId = this.masterPlayerId();
    const text = this.questionDraft().trim();
    if (!rId || !mId || !text) return;
    this.questionDraft.set('');
    await this.remoteRoom.askGuessWhoQuestion(rId, mId, this.getPlayerName(mId), text);
  }

  async answerQuestion(qId: string, answer: GuessWhoAnswer): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) return;
    await this.remoteRoom.answerGuessWhoQuestion(rId, qId, answer);
  }

  async onFaceTap(ch: GuessWhoCharacter): Promise<void> {
    const rId = this.remoteRoomId();
    const mId = this.masterPlayerId();
    if (!rId || !mId) return;

    if (this.guessMode()) {
      this.guessMode.set(false);
      await this.remoteRoom.proposeGuessWhoGuess(rId, {
        guesserId: mId,
        guesserName: this.getPlayerName(mId),
        characterId: ch.id,
        characterName: ch.name,
        status: 'pending',
        confirmedByOpponent: false,
      });
      return;
    }

    this.eliminatedIds.update((list) =>
      list.includes(ch.id) ? list.filter((id) => id !== ch.id) : [...list, ch.id]
    );
    await this.remoteRoom.updateGuessWhoRemainingCount(rId, mId, this.remainingLocalCount());
  }

  async resetEliminated(): Promise<void> {
    this.eliminatedIds.set([]);
    const rId = this.remoteRoomId();
    const mId = this.masterPlayerId();
    if (rId && mId) {
      await this.remoteRoom.updateGuessWhoRemainingCount(rId, mId, this.remainingLocalCount());
    }
  }

  async confirmProposal(isCorrect: boolean): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) return;
    await this.remoteRoom.confirmGuessWhoProposal(rId, isCorrect);
  }

  private async finalizeDuelFromProposal(proposal: GuessWhoProposal): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.gwState();
    if (!rId || !st) return;

    const { winnerId } = resolveMutualGuessWinner({
      guesserId: proposal.guesserId,
      duelistAId: st.duelistAId,
      duelistBId: st.duelistBId,
      isCorrect: proposal.status === 'confirmed_correct',
    });

    const roundInputs: Record<string, GuessWhoRoundInput> = {};
    for (const p of this.match().players) {
      roundInputs[p.id] = {
        pointsEarned: p.id === winnerId ? 1 : 0,
        wonDuel: p.id === winnerId,
      };
    }

    await this.matchManager.commitRound(roundInputs);
    const updatedMatch =
      (this.matchManager.currentMatch() as MatchRecord<GuessWhoConfig, GuessWhoRoundInput>) ||
      this.match();
    const isGameOver = updatedMatch.status === 'completed';

    const nextState: RemoteGuessWhoState = {
      ...st,
      phase: 'round_over',
      winnerPlayerId: winnerId,
      revealedSecrets: { ...this.roundSecretByPlayer },
    };

    await this.remoteRoom.updateGuessWhoState(
      rId,
      nextState,
      this.buildRemotePlayers(updatedMatch),
      isGameOver ? 'ended' : 'playing'
    );

    if (isGameOver) {
      await this.remoteRoom.endRoom(rId, winnerId);
      this.showFinalModal.set(true);
    }
  }

  getJoinRoomUrl(): string {
    const code = this.remoteRoomId() || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/match/join?room=${code}&game=guess-who`;
  }

  copyRoomCode(): void {
    const code = this.remoteRoomId();
    if (code && navigator?.clipboard) navigator.clipboard.writeText(code).catch(() => {});
  }

  copyJoinLink(): void {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(this.getJoinRoomUrl()).catch(() => {});
      this.copiedLinkNotice.set(true);
      setTimeout(() => this.copiedLinkNotice.set(false), 2000);
    }
  }

  playAgain(): void {
    this.router.navigate(['/match/new/guess-who']);
  }
}
