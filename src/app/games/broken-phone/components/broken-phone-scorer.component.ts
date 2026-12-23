import {
  Component,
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
  RemoteBrokenPhoneState,
  RemotePlayerInfo,
  RemoteRoomDoc,
  RemoteRoomService,
} from '../../../core/services/remote-room.service';
import { generateQrDataUrl } from '../../../shared/utils/qr-generator';
import {
  BrokenPhoneChainEvolution,
  BrokenPhoneConfig,
  BrokenPhoneEntry,
  BrokenPhoneRoundInput,
  buildBrokenPhoneEvolutions,
  computeTotalBrokenPhoneSteps,
  getAssignedChainIndex,
  getBrokenPhoneStepKind,
  makeBrokenPhoneEntryKey,
  pickRandomPromptIdea,
} from '../broken-phone.engine';
import { BrokenPhoneCanvasComponent } from './broken-phone-canvas.component';

@Component({
  selector: 'app-broken-phone-scorer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, BrokenPhoneCanvasComponent],
  template: `
    <div class="bp-scorer">
      <!-- BARRA SUPERIOR Y PROGRESO -->
      <div class="top-status-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <div class="status-row">
          <div class="status-left">
            <span class="round-pill">
              {{
                phase() === 'reveal'
                  ? '📖 Carrusel Final'
                  : 'Paso ' + ((bpState()?.currentStep ?? 0) + 1) + '/' + totalSteps()
              }}
            </span>
            <span class="mode-pill">🌐 Sala Privada</span>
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

        @if (remoteRoomId() && phase() === 'playing') {
          <div class="progress-wrapper">
            <div class="progress-header">
              <span>Progreso de la sala</span>
              <strong class="tabular-nums">{{ submittedCount() }} / {{ match().players.length }} listos</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" [style.width.%]="progressPercent()"></div>
            </div>
            <div class="progress-dots">
              @for (p of match().players; track p.id) {
                @let done = isPlayerSubmitted(p.id);
                <span class="p-dot-chip" [class.done]="done">
                  {{ done ? '✓' : '○' }} {{ p.name }}
                </span>
              }
            </div>
          </div>
        }
      </div>

      <!-- SIN SALA CREADA -->
      @if (!remoteRoomId()) {
        <div class="phase-card centered" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="hero-emoji">📞</div>
          <h2 class="phase-title">Teléfono Descompuesto</h2>
          <p class="phase-subtitle">
            Requiere una Sala Privada para mantener cadenas simultáneas anónimas en cada móvil.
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
        <!-- LOBBY -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="phase-header">
            <span class="phase-badge">Sala #{{ remoteRoomId() }}</span>
            <h2 class="phase-title">Esperando jugadores</h2>
            <p class="phase-subtitle">
              Conectados: <strong>{{ connectedCount() }} / {{ match().players.length }}</strong> •
              Cada cadena tendrá <strong>{{ totalSteps() }} pasos</strong>.
            </p>
          </div>
          <div class="lobby-grid">
            @for (p of match().players; track p.id) {
              @let rInfo = getRemotePlayerInfo(p.id);
              @let isMaster = p.id === masterPlayerId();
              <div class="lobby-pill" [class.ok]="isMaster || !!rInfo?.claimedByUid">
                <span>{{ isMaster ? '👑' : rInfo?.claimedByUid ? '🟢' : '⏳' }}</span>
                <strong>{{ p.name }}</strong>
              </div>
            }
          </div>
          <div class="lobby-actions">
            <button type="button" class="btn-secondary-outline" (click)="openRemoteRoomModal()">
              <span class="material-symbols-outlined">qr_code_2</span>
              <span>Ver Código / QR</span>
            </button>
            <button type="button" class="btn-primary-hero" (click)="startGame()">
              <span class="material-symbols-outlined">play_arrow</span>
              <span>¡Comenzar Ronda 1!</span>
            </button>
          </div>
        </div>
      } @else if (phase() === 'playing') {
        <!-- FASE ACTIVA (ESCRIBIR / DIBUJAR / ADIVINAR) -->
        <div class="phase-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <div class="step-header">
            <div>
              <span class="phase-badge">
                {{
                  stepKind() === 'write'
                    ? '✍️ Escribe una frase'
                    : stepKind() === 'draw'
                      ? '🎨 Dibuja la frase'
                      : '🔎 Adivina el dibujo'
                }}
              </span>
              <h2 class="phase-title">
                {{
                  stepKind() === 'write'
                    ? 'Inventa algo divertido y visual'
                    : stepKind() === 'draw'
                      ? 'Dibuja lo que te llegó (anónimo)'
                      : '¿Qué crees que representa?'
                }}
              </h2>
            </div>
            @if (hasTimer()) {
              <div class="timer-pill" [class.urgent]="remainingSeconds() <= 10">
                <span class="material-symbols-outlined">timer</span>
                <span class="tabular-nums">{{ remainingSeconds() }}s</span>
              </div>
            }
          </div>

          @if (mySubmitted()) {
            <div class="waiting-panel">
              <span class="hero-emoji">✅</span>
              <h3>¡Listo! Esperando al resto...</h3>
              <p class="phase-subtitle">
                {{ submittedCount() }} / {{ match().players.length }} ya entregaron este paso.
              </p>
              <button type="button" class="btn-secondary-outline" (click)="advanceStepOrReveal()">
                <span>{{ isLastStep() ? 'Revelar Historias Ahora' : 'Siguiente Paso (Forzar)' }}</span>
              </button>
            </div>
          } @else {
            <!-- Contenido anónimo del paso previo -->
            @if (stepKind() === 'draw' && incomingEntry(); as inc) {
              <div class="incoming-anon-box">
                <span class="anon-label">📩 Mensaje anónimo recibido:</span>
                <strong class="anon-phrase">"{{ inc.value }}"</strong>
              </div>
            } @else if (stepKind() === 'guess' && incomingEntry(); as inc) {
              <div class="incoming-anon-box">
                <span class="anon-label">🎨 Dibujo anónimo recibido:</span>
                <img [src]="inc.value" alt="Dibujo recibido" class="anon-drawing-img" />
              </div>
            }

            <!-- Input de escritura / adivinanza -->
            @if (stepKind() === 'write' || stepKind() === 'guess') {
              <div class="text-submit-box">
                <textarea
                  class="phrase-textarea"
                  rows="3"
                  maxlength="120"
                  [(ngModel)]="textDraft"
                  [placeholder]="
                    stepKind() === 'write'
                      ? 'Ej. Un pingüino tomando café en Marte'
                      : 'Escribe lo que ves en el dibujo...'
                  "
                ></textarea>
                <div class="text-actions">
                  @if (stepKind() === 'write') {
                    <button type="button" class="btn-idea" (click)="fillRandomIdea()">
                      💡 Idea aleatoria
                    </button>
                  }
                  <button
                    type="button"
                    class="btn-primary-hero"
                    [disabled]="!textDraft().trim() || isSubmitting()"
                    (click)="submitMyText()"
                  >
                    {{ isSubmitting() ? 'Enviando...' : 'Entregar Frase' }}
                  </button>
                </div>
              </div>
            } @else {
              <!-- Lienzo de dibujo -->
              <app-broken-phone-canvas #bpCanvas (drawingChanged)="hasCanvasInk.set($event)"></app-broken-phone-canvas>
              <button
                type="button"
                class="btn-primary-hero"
                [disabled]="!hasCanvasInk() || isSubmitting()"
                (click)="submitMyDrawing()"
              >
                {{ isSubmitting() ? 'Enviando dibujo...' : 'Entregar Dibujo' }}
              </button>
            }
          }
        </div>
      } @else if (phase() === 'reveal') {
        <!-- ============================================================ -->
        <!-- CARRUSEL FINAL TIPO HISTORIA                                 -->
        <!-- ============================================================ -->
        <div class="phase-card story-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }

          <!-- Selector de cadenas -->
          <div class="chain-tabs">
            @for (ch of evolutions(); track ch.chainIndex) {
              <button
                type="button"
                class="chain-tab"
                [class.active]="revealChainIdx() === ch.chainIndex"
                (click)="setRevealCursor(ch.chainIndex, 0)"
              >
                📖 {{ ch.ownerName }}
              </button>
            }
          </div>

          @if (activeEvolution(); as evo) {
            <!-- Barra de segmentos estilo Story -->
            <div class="story-segments">
              @for (e of evo.entries; track e.step; let idx = $index) {
                <button
                  type="button"
                  class="segment-bar"
                  [class.done]="idx < revealStepIdx()"
                  [class.active]="idx === revealStepIdx()"
                  (click)="setRevealCursor(evo.chainIndex, idx)"
                  [attr.aria-label]="'Paso ' + (idx + 1)"
                ></button>
              }
            </div>

            @if (activeRevealEntry(); as slide) {
              <div class="story-slide">
                <div class="slide-meta">
                  <span class="slide-badge">
                    {{
                      slide.kind === 'write'
                        ? '1. Frase Inicial'
                        : slide.kind === 'draw'
                          ? (slide.step + 1) + '. Dibujo'
                          : (slide.step + 1) + '. Adivinanza'
                    }}
                  </span>
                  <span class="slide-author">Por <strong>{{ slide.authorName }}</strong></span>
                </div>

                @if (slide.kind === 'draw') {
                  <img [src]="slide.value" alt="Dibujo de la cadena" class="story-drawing-img" />
                } @else {
                  <div class="story-phrase-box">
                    "{{ slide.value }}"
                  </div>
                }
              </div>
            }

            <div class="story-nav">
              <button
                type="button"
                class="btn-secondary-outline"
                [disabled]="revealStepIdx() <= 0"
                (click)="setRevealCursor(evo.chainIndex, revealStepIdx() - 1)"
              >
                ← Anterior
              </button>
              <button
                type="button"
                class="btn-primary-hero"
                (click)="nextStorySlide()"
              >
                {{
                  revealStepIdx() < evo.entries.length - 1
                    ? 'Siguiente Paso →'
                    : revealChainIdx() < evolutions().length - 1
                      ? 'Siguiente Cadena →'
                      : '🔄 Nueva Partida'
                }}
              </button>
            </div>
          }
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
                <h3 class="modal-title">Sala Teléfono Descompuesto</h3>
                <span class="modal-subtitle">Cadenas anónimas sincronizadas</span>
              </div>
            </div>

            @if (!isFirebaseConfigured()) {
              <div class="firebase-warning-box">
                Configura <code>src/environments/firebase.config.ts</code> para habilitar salas.
              </div>
            } @else if (!remoteRoomId()) {
              <ul class="room-features-list">
                <li><strong>✍️ → 🎨 → 🔎:</strong> alterna frases y dibujos simultáneos.</li>
                <li><strong>🙈 Entrega anónima:</strong> nunca ves el autor hasta el final.</li>
                <li><strong>📖 Carrusel historia:</strong> toda la sala ve la evolución junta.</li>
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
                    <img [src]="qrCodeDataUrl()" alt="QR Sala Teléfono" class="room-qr-img" />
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
                  <span class="material-symbols-outlined">play_arrow</span>
                  <span>{{ phase() === 'lobby' ? 'Comenzar' : 'Volver al Juego' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .bp-scorer { display: flex; flex-direction: column; gap: var(--space-md); padding-bottom: 90px; }

    .top-status-card, .phase-card, .remote-room-dialog {
      position: relative; overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      box-shadow: 0 4px 16px rgba(0,0,0,0.22);
    }

    .top-status-card > *:not(.card-thematic-art),
    .phase-card > *:not(.card-thematic-art),
    .remote-room-dialog > *:not(.card-thematic-art) { position: relative; z-index: 1; }

    .card-thematic-art {
      position: absolute; top: 0; right: 0; width: 220px; height: 220px;
      background-size: contain; background-repeat: no-repeat; background-position: top right;
      opacity: 0.4; pointer-events: none; z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0,0,0,1) 0%, transparent 85%);
    }

    .status-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .status-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .round-pill { font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(168,85,247,0.22); color: #d8b4fe; }
    .mode-pill { font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }
    .btn-remote-room { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid rgba(245,158,11,0.5); background: rgba(245,158,11,0.15); color: #fbbf24; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-remote-room.room-active { border-color: rgba(16,185,129,0.6); background: rgba(16,185,129,0.18); color: #34d399; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
    .beta-mini { font-size: 9px; font-weight: 900; padding: 2px 5px; border-radius: 4px; background: #f59e0b; color: #0f172a; }
    .beta-mini.white { background: rgba(255,255,255,0.25); color: #fff; }

    /* Progress bar */
    .progress-wrapper { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
    .progress-header { display: flex; justify-content: space-between; font-size: 12px; color: var(--color-text-secondary); }
    .progress-track { width: 100%; height: 10px; border-radius: 99px; background: var(--color-surface-container-high); overflow: hidden; }
    .progress-fill { height: 100%; background: linear-gradient(90deg,#a855f7,#06b6d4); border-radius: 99px; transition: width 0.35s ease; }
    .progress-dots { display: flex; gap: 6px; flex-wrap: wrap; }
    .p-dot-chip { font-size: 11px; padding: 3px 8px; border-radius: var(--radius-full); background: var(--color-surface-container-high); color: var(--color-text-secondary); }
    .p-dot-chip.done { background: rgba(16,185,129,0.2); color: #34d399; font-weight: 700; }

    .phase-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .phase-card.centered { align-items: center; text-align: center; }
    .hero-emoji { font-size: 50px; }
    .phase-badge { display: inline-flex; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: var(--radius-full); background: rgba(168,85,247,0.22); color: #d8b4fe; }
    .phase-title { margin: 4px 0 0; font-size: 21px; font-weight: 900; }
    .phase-subtitle { margin: 0; font-size: 13px; color: var(--color-text-secondary); }

    .lobby-grid { display: flex; flex-wrap: wrap; gap: 8px; }
    .lobby-pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: var(--radius-md); background: var(--color-surface-container-high); font-size: 13px; }
    .lobby-pill.ok { border: 1px solid rgba(16,185,129,0.55); background: rgba(16,185,129,0.12); }
    .lobby-actions { display: flex; gap: 10px; flex-wrap: wrap; }

    .step-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .timer-pill { display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: var(--radius-full); background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); font-size: 18px; font-weight: 900; flex-shrink: 0; }
    .timer-pill.urgent { background: rgba(239,68,68,0.22); border-color: #ef4444; color: #fca5a5; }

    .incoming-anon-box { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px; border-radius: 16px; background: var(--color-surface-container-high); border: 1px dashed rgba(6,182,212,0.55); text-align: center; }
    .anon-label { font-size: 11px; font-weight: 800; color: #67e8f9; text-transform: uppercase; }
    .anon-phrase { font-size: 20px; font-weight: 900; }
    .anon-drawing-img { width: 100%; max-width: 340px; border-radius: 12px; background: #fff; border: 2px solid var(--color-border-default); }

    .text-submit-box { display: flex; flex-direction: column; gap: 10px; }
    .phrase-textarea { width: 100%; padding: 12px; border-radius: 14px; background: var(--color-surface-container-high); border: 1px solid var(--color-border-default); color: var(--color-text-primary); font-size: 16px; font-weight: 600; font-family: inherit; resize: none; box-sizing: border-box; }
    .text-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; justify-content: flex-end; }
    .btn-idea { padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(168,85,247,0.5); background: rgba(168,85,247,0.16); color: #d8b4fe; font-size: 13px; font-weight: 800; cursor: pointer; }
    .waiting-panel { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 18px 0; }

    /* Carrusel tipo historia */
    .story-card { gap: 12px; }
    .chain-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
    .chain-tab { padding: 7px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 800; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
    .chain-tab.active { background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; border-color: transparent; }

    .story-segments { display: flex; gap: 4px; width: 100%; }
    .segment-bar { flex: 1; height: 6px; border-radius: 99px; border: none; background: rgba(148,163,184,0.3); cursor: pointer; padding: 0; }
    .segment-bar.done { background: #a855f7; }
    .segment-bar.active { background: #22d3ee; }

    .story-slide { min-height: 220px; padding: 18px; border-radius: 20px; background: var(--color-surface-container-high); border: 1px solid rgba(168,85,247,0.4); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; }
    .slide-meta { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .slide-badge { padding: 4px 10px; border-radius: 99px; background: rgba(168,85,247,0.25); color: #d8b4fe; font-size: 11px; font-weight: 800; }
    .slide-author { font-size: 13px; color: var(--color-text-secondary); }
    .story-drawing-img { width: 100%; max-width: 360px; border-radius: 14px; background: #fff; box-shadow: 0 8px 20px rgba(0,0,0,0.28); }
    .story-phrase-box { font-size: 24px; font-weight: 900; line-height: 1.3; padding: 16px 8px; }
    .story-nav { display: flex; justify-content: space-between; gap: 10px; }

    .btn-primary-hero { min-height: 48px; padding: 0 20px; border-radius: var(--radius-lg); border: none; background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .btn-primary-hero:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-secondary-outline { min-height: 44px; padding: 0 16px; border-radius: var(--radius-lg); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .btn-secondary-outline:disabled { opacity: 0.4; cursor: not-allowed; }

    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.84); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: var(--space-md); z-index: 1000; overflow-y: auto; }
    .remote-room-dialog { width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-lg); }
    .remote-room-close-btn { position: absolute !important; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 5 !important; }
    .remote-modal-header { display: flex; align-items: center; gap: 12px; padding-right: 36px; }
    .modal-icon-badge { width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg,#a855f7,#06b6d4); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .modal-title { margin: 0; font-size: 18px; font-weight: 900; }
    .modal-subtitle { font-size: 12px; color: var(--color-text-secondary); }
    .room-features-list { margin: 0; padding-left: 18px; font-size: 13px; color: var(--color-text-secondary); line-height: 1.7; }
    .active-room-panel { display: flex; flex-direction: column; gap: 12px; }
    .room-code-showcase { display: flex; flex-direction: column; align-items: center; background: var(--color-surface-container-high); padding: 12px; border-radius: var(--radius-lg); }
    .code-label { font-size: 10px; font-weight: 800; letter-spacing: 1px; color: var(--color-text-secondary); }
    .code-display { display: flex; align-items: center; gap: 8px; }
    .code-text { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #22d3ee; }
    .btn-copy-code { background: transparent; border: none; color: var(--color-text-primary); cursor: pointer; }
    .qr-showcase-box { display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .room-qr-img { width: 164px; height: 164px; border-radius: 14px; background: #fff; padding: 8px; }
    .qr-hint { font-size: 12px; color: var(--color-text-secondary); }
    .direct-link-row { display: flex; gap: 6px; }
    .direct-link-input { flex: 1; height: 38px; padding: 0 10px; border-radius: var(--radius-md); background: var(--color-surface-container-high); border: 1px solid var(--color-border-subtle); color: var(--color-text-primary); font-size: 12px; }
    .btn-copy-link { padding: 0 14px; border-radius: var(--radius-md); border: none; background: #a855f7; color: #fff; font-weight: 800; cursor: pointer; }
    .master-selection-box { display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 12px; font-weight: 800; color: var(--color-text-secondary); }
    .master-chips-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .master-chip-btn { padding: 6px 12px; border-radius: var(--radius-full); border: 1px solid var(--color-border-default); background: var(--color-surface-container-high); color: var(--color-text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
    .master-chip-btn.selected { background: #a855f7; border-color: #a855f7; color: #fff; }
    .firebase-warning-box { padding: 12px; border-radius: var(--radius-md); background: rgba(245,158,11,0.16); border: 1px solid #f59e0b; font-size: 13px; }
  `],
})
export class BrokenPhoneScorerComponent implements OnDestroy {
  readonly match = input.required<MatchRecord<BrokenPhoneConfig, BrokenPhoneRoundInput>>();
  @ViewChild('bpCanvas') bpCanvas?: BrokenPhoneCanvasComponent;

  private readonly matchManager = inject(MatchManagerService);
  private readonly registry = inject(GameRegistryService);
  private readonly remoteRoom = inject(RemoteRoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly gameTheme = computed(() => this.registry.getGame('broken-phone')?.metadata.theme);
  readonly config = computed<BrokenPhoneConfig>(() => ({
    maxSteps: Number(this.match().config?.maxSteps ?? 0),
    writeTimerSeconds: Number(this.match().config?.writeTimerSeconds ?? 45),
    drawTimerSeconds: Number(this.match().config?.drawTimerSeconds ?? 75),
  }));

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly remoteRoomId = signal<string | null>(null);
  readonly remoteRoomDoc = signal<RemoteRoomDoc | null>(null);
  readonly showRemoteModal = signal(false);
  readonly isCreatingRoom = signal(false);
  readonly qrCodeDataUrl = signal<string | null>(null);
  readonly copiedLinkNotice = signal(false);
  readonly masterPlayerId = signal<string | null>(null);

  readonly textDraft = signal('');
  readonly hasCanvasInk = signal(false);
  readonly isSubmitting = signal(false);
  readonly remainingSeconds = signal(0);

  private roomUnsub?: Unsubscribe;
  private timerInterval?: any;
  private autoCreateTriggered = false;
  private lastResetStep = -1;
  private advancingStep = false;

  readonly bpState = computed<RemoteBrokenPhoneState | null>(
    () => this.remoteRoomDoc()?.brokenPhoneState || null
  );
  readonly phase = computed(() => this.bpState()?.phase || 'lobby');
  readonly stepKind = computed(() => this.bpState()?.stepKind || 'write');
  readonly totalSteps = computed(() =>
    this.bpState()?.totalSteps ||
    computeTotalBrokenPhoneSteps(this.match().players.length, this.config().maxSteps)
  );
  readonly hasTimer = computed(() => (this.bpState()?.timerSeconds || 0) > 0);
  readonly isLastStep = computed(
    () => (this.bpState()?.currentStep ?? 0) + 1 >= this.totalSteps()
  );

  readonly submittedCount = computed(() => (this.bpState()?.submittedPlayerIds || []).length);
  readonly progressPercent = computed(() => {
    const total = this.match().players.length || 1;
    return Math.min(100, Math.round((this.submittedCount() / total) * 100));
  });

  readonly connectedCount = computed(() => {
    const mId = this.masterPlayerId();
    return this.match().players.filter(
      (p) => p.id === mId || !!this.getRemotePlayerInfo(p.id)?.claimedByUid
    ).length;
  });

  readonly myIndex = computed(() => {
    const mId = this.masterPlayerId();
    const idx = this.match().players.findIndex((p) => p.id === mId);
    return idx >= 0 ? idx : 0;
  });

  readonly myAssignedChainIndex = computed(() =>
    getAssignedChainIndex(
      this.myIndex(),
      this.bpState()?.currentStep ?? 0,
      this.match().players.length
    )
  );

  readonly mySubmitted = computed(() => {
    const mId = this.masterPlayerId();
    return !!mId && (this.bpState()?.submittedPlayerIds || []).includes(mId);
  });

  readonly incomingEntry = computed<BrokenPhoneEntry | null>(() => {
    const st = this.bpState();
    if (!st || st.currentStep <= 0) return null;
    const key = makeBrokenPhoneEntryKey(st.currentStep - 1, this.myAssignedChainIndex());
    return st.entries?.[key] || null;
  });

  readonly evolutions = computed<BrokenPhoneChainEvolution[]>(() => {
    const st = this.bpState();
    if (!st) return [];
    return buildBrokenPhoneEvolutions(
      this.match().players,
      st.entries || {},
      st.totalSteps
    );
  });

  readonly revealChainIdx = computed(() => this.bpState()?.revealChainIndex ?? 0);
  readonly revealStepIdx = computed(() => this.bpState()?.revealStepIndex ?? 0);

  readonly activeEvolution = computed<BrokenPhoneChainEvolution | null>(() => {
    const list = this.evolutions();
    if (list.length === 0) return null;
    const idx = Math.max(0, Math.min(list.length - 1, this.revealChainIdx()));
    return list[idx];
  });

  readonly activeRevealEntry = computed<BrokenPhoneEntry | null>(() => {
    const evo = this.activeEvolution();
    if (!evo || evo.entries.length === 0) return null;
    const idx = Math.max(0, Math.min(evo.entries.length - 1, this.revealStepIdx()));
    return evo.entries[idx];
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

    effect(() => {
      const st = this.bpState();
      if (!st || !this.remoteRoomId()) return;

      if (st.phase === 'playing') {
        if (this.lastResetStep !== st.currentStep) {
          this.lastResetStep = st.currentStep;
          this.textDraft.set('');
          this.hasCanvasInk.set(false);
          this.advancingStep = false;
        }
        if (st.timerEndsAt) {
          this.setupCountdown(st.timerEndsAt, () => this.advanceStepOrReveal());
        } else {
          this.clearCountdown();
        }

        // Si TODOS los jugadores entregaron, avanzar automáticamente
        if (
          st.submittedPlayerIds.length >= this.match().players.length &&
          this.match().players.length > 0 &&
          !this.advancingStep
        ) {
          this.advancingStep = true;
          setTimeout(() => this.advanceStepOrReveal(), 500);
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

  getRemotePlayerInfo(id: string): RemotePlayerInfo | undefined {
    return this.remoteRoomDoc()?.players?.find((p) => p.id === id);
  }

  isPlayerSubmitted(id: string): boolean {
    return (this.bpState()?.submittedPlayerIds || []).includes(id);
  }

  fillRandomIdea(): void {
    this.textDraft.set(pickRandomPromptIdea());
  }

  private buildRemotePlayers(): RemotePlayerInfo[] {
    const mId = this.masterPlayerId() || this.match().players[0]?.id;
    const existing = this.remoteRoomDoc()?.players || [];
    return this.match().players.map((p) => {
      const prev = existing.find((e) => e.id === p.id);
      const isMaster = p.id === mId;
      return {
        id: p.id,
        name: p.name,
        claimedByUid: isMaster ? this.remoteRoom.currentUserId() : prev?.claimedByUid || null,
        claimedByName: isMaster ? p.name : prev?.claimedByName || null,
        tokens: 0,
        timeline: [],
        score: 0,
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

      const initialState: RemoteBrokenPhoneState = {
        phase: 'lobby',
        currentStep: 0,
        totalSteps: computeTotalBrokenPhoneSteps(this.match().players.length, this.config().maxSteps),
        stepKind: 'write',
        timerEndsAt: null,
        timerSeconds: this.config().writeTimerSeconds,
        submittedPlayerIds: [],
        entries: {},
        revealChainIndex: 0,
        revealStepIndex: 0,
      };

      const playersData = this.buildRemotePlayers().map((p) =>
        p.isMaster ? { ...p, claimedByUid: user.uid, claimedByName: p.name } : p
      );

      await this.remoteRoom.createOrUpdateBrokenPhoneRoom(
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
      this.startGame();
    }
  }

  async startGame(): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) {
      this.openRemoteRoomModal(true);
      return;
    }
    const timerSec = this.config().writeTimerSeconds;
    const nextState: RemoteBrokenPhoneState = {
      phase: 'playing',
      currentStep: 0,
      totalSteps: computeTotalBrokenPhoneSteps(this.match().players.length, this.config().maxSteps),
      stepKind: 'write',
      timerEndsAt: timerSec > 0 ? Date.now() + timerSec * 1000 : null,
      timerSeconds: timerSec,
      submittedPlayerIds: [],
      entries: {},
      revealChainIndex: 0,
      revealStepIndex: 0,
    };
    await this.remoteRoom.updateBrokenPhoneState(rId, nextState, this.buildRemotePlayers(), 'playing');
  }

  async submitMyText(): Promise<void> {
    const val = this.textDraft().trim();
    const rId = this.remoteRoomId();
    const st = this.bpState();
    const mId = this.masterPlayerId();
    if (!val || !rId || !st || !mId || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    try {
      const me = this.match().players.find((p) => p.id === mId);
      const entry: BrokenPhoneEntry = {
        step: st.currentStep,
        chainIndex: this.myAssignedChainIndex(),
        kind: st.stepKind,
        value: val,
        authorId: mId,
        authorName: me?.name || 'Anfitrión',
        submittedAt: Date.now(),
      };
      await this.remoteRoom.submitBrokenPhoneEntry(rId, entry);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async submitMyDrawing(): Promise<void> {
    if (!this.bpCanvas || !this.bpCanvas.hasDrawing() || this.isSubmitting()) return;
    const rId = this.remoteRoomId();
    const st = this.bpState();
    const mId = this.masterPlayerId();
    if (!rId || !st || !mId) return;

    this.isSubmitting.set(true);
    try {
      const dataUrl = this.bpCanvas.exportDataUrl();
      const me = this.match().players.find((p) => p.id === mId);
      const entry: BrokenPhoneEntry = {
        step: st.currentStep,
        chainIndex: this.myAssignedChainIndex(),
        kind: 'draw',
        value: dataUrl,
        authorId: mId,
        authorName: me?.name || 'Anfitrión',
        submittedAt: Date.now(),
      };
      await this.remoteRoom.submitBrokenPhoneEntry(rId, entry);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async advanceStepOrReveal(): Promise<void> {
    const rId = this.remoteRoomId();
    const st = this.bpState();
    if (!rId || !st || st.phase !== 'playing') return;

    const nextStep = st.currentStep + 1;
    if (nextStep >= st.totalSteps) {
      // Finalizar y abrir carrusel tipo historia
      const nextState: RemoteBrokenPhoneState = {
        ...st,
        phase: 'reveal',
        timerEndsAt: null,
        revealChainIndex: 0,
        revealStepIndex: 0,
      };
      await this.remoteRoom.updateBrokenPhoneState(rId, nextState, this.buildRemotePlayers(), 'playing');

      const inputs: Record<string, BrokenPhoneRoundInput> = {};
      for (const p of this.match().players) {
        inputs[p.id] = { pointsEarned: 1 };
      }
      await this.matchManager.commitRound(inputs);
      return;
    }

    const nextKind = getBrokenPhoneStepKind(nextStep);
    const timerSec = nextKind === 'draw' ? this.config().drawTimerSeconds : this.config().writeTimerSeconds;
    const nextState: RemoteBrokenPhoneState = {
      ...st,
      currentStep: nextStep,
      stepKind: nextKind,
      timerEndsAt: timerSec > 0 ? Date.now() + timerSec * 1000 : null,
      timerSeconds: timerSec,
      submittedPlayerIds: [],
    };
    await this.remoteRoom.updateBrokenPhoneState(rId, nextState);
  }

  async setRevealCursor(chainIndex: number, stepIndex: number): Promise<void> {
    const rId = this.remoteRoomId();
    if (!rId) return;
    await this.remoteRoom.setBrokenPhoneRevealCursor(rId, chainIndex, stepIndex);
  }

  async nextStorySlide(): Promise<void> {
    const evo = this.activeEvolution();
    if (!evo) return;
    if (this.revealStepIdx() < evo.entries.length - 1) {
      await this.setRevealCursor(evo.chainIndex, this.revealStepIdx() + 1);
    } else if (this.revealChainIdx() < this.evolutions().length - 1) {
      await this.setRevealCursor(this.revealChainIdx() + 1, 0);
    } else {
      this.playAgain();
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
    this.timerInterval = setInterval(tick, 400);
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
    return `${origin}/match/join?room=${code}&game=broken-phone`;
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
    this.router.navigate(['/match/new/broken-phone']);
  }
}
