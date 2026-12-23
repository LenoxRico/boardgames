import {
  Component,
  inject,
  signal,
  computed,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import jsQR from 'jsqr';
import {
  RemoteRoomService,
  RemoteRoomDoc,
  RemotePlayerInfo,
} from '../../core/services/remote-room.service';
import { GameRegistryService } from '../../core/services/game-registry.service';
import { Unsubscribe } from 'firebase/firestore';

@Component({
  selector: 'app-join-room',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="join-room-container">
      <div class="join-room-card" [style.background-image]="gameTheme()?.gradient">
        @if (gameTheme()?.bgImageUrl; as bg) {
          <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
        }
        <!-- Encabezado -->
        <div class="join-header">
          <div class="header-icon-box">
            <span class="material-symbols-outlined">cell_tower</span>
          </div>
          <div>
            <div class="join-title-row">
              <h2 class="join-title">Unirse a Sala Remota</h2>
              <span class="badge-beta-chip">BETA</span>
            </div>
            <p class="join-subtitle">
              {{
                selectedGameHint() === 'impostor'
                  ? 'Juega El Impostor desde tu dispositivo conectado al Master'
                  : selectedGameHint() === 'wavelength'
                    ? 'Juega Longitud de Onda en vivo desde tu móvil'
                    : selectedGameHint() === 'fake-artist'
                      ? 'Dibuja en el lienzo compartido de Falso Artista desde tu móvil'
                      : selectedGameHint() === 'big-lie'
                        ? 'Inventa tu mentira y vota la verdad desde tu móvil'
                        : selectedGameHint() === 'twenty-questions'
                          ? 'Haz preguntas de Sí/No o responde como Guardián en vivo'
                          : selectedGameHint() === 'stop'
                            ? 'Compite contrarreloj en Stop desde tu móvil y pulsa ¡STOP!'
                            : selectedGameHint() === 'quick-trivia'
                              ? 'Trivia rápida sincronizada con 50/50, x2, modo Año y Logo/Foto'
                              : selectedGameHint() === 'codenames'
                                ? 'Código Secreto: clave oculta para líderes y tablero para agentes'
                                : selectedGameHint() === 'taboo'
                                  ? 'Palabras Prohibidas: tarjeta privada y botones atómicos en vivo'
                                  : selectedGameHint() === 'broken-phone'
                                    ? 'Teléfono Descompuesto: escribe, dibuja, adivina y mira la historia'
                                    : selectedGameHint() === 'guess-who'
                                      ? 'Adivina el Personaje: duelo con tablero oculto y preguntas Sí/No'
                                      : 'Conéctate desde tu móvil a una sala multijugador'
              }}
            </p>
          </div>
        </div>

        <!-- Alerta si Firebase aún no está configurado -->
        @if (!isFirebaseConfigured()) {
          <div class="firebase-unconfigured-alert">
            <span class="material-symbols-outlined alert-icon">warning</span>
            <div class="alert-content">
              <strong>Firebase no está configurado aún</strong>
              <p>
                Para habilitar salas remotas, coloca las credenciales de tu proyecto Firebase en el archivo
                <code>src/environments/firebase.config.ts</code>.
              </p>
            </div>
          </div>
        }

        <!-- Paso 1: Ingreso de Código de Sala o Escaneo QR -->
        @if (!currentRoom()) {
          <div class="code-entry-section">
            <label class="input-label" for="roomCodeInput">Código de la Sala (6 caracteres):</label>
            
            <!-- Input del código -->
            <div class="code-input-wrapper">
              <input
                id="roomCodeInput"
                type="text"
                class="room-code-input"
                [(ngModel)]="roomCode"
                (input)="onCodeInput()"
                placeholder="Ej. H7K9X2"
                maxlength="6"
                autocomplete="off"
                autocapitalize="characters"
              />
            </div>

            <!-- Botón Conectar debajo del input -->
            <button
              type="button"
              class="btn-search-room-block"
              [disabled]="isLoading() || roomCode().trim().length < 4 || !isFirebaseConfigured()"
              (click)="searchRoom()"
            >
              @if (isLoading()) {
                <span class="loading-spinner"></span>
                <span>Buscando Sala...</span>
              } @else {
                <span class="material-symbols-outlined">login</span>
                <span>Conectar a la Sala</span>
                <span class="badge-beta-chip btn-inner">BETA</span>
              }
            </button>

            <!-- Separador visual -->
            <div class="or-separator">
              <span class="separator-line"></span>
              <span class="separator-text">O ESCANEA EL CÓDIGO</span>
              <span class="separator-line"></span>
            </div>

            <!-- Botón para abrir el Escáner QR de la cámara -->
            <button
              type="button"
              class="btn-scan-qr-hero"
              (click)="openQrScanner()"
              [disabled]="isLoading() || showScanner() || !isFirebaseConfigured()"
            >
              <span class="material-symbols-outlined">qr_code_scanner</span>
              <span>Escanear Código QR con la Cámara</span>
            </button>

            @if (errorMessage()) {
              <div class="error-banner">
                <span class="material-symbols-outlined">error</span>
                <span>{{ errorMessage() }}</span>
              </div>
            }

            <div class="how-it-works-box">
              <h4>¿Cómo funciona?</h4>
              <ul>
                <li>Pídele al anfitrión (Master) que pulse <strong>"📡 Sala Remota"</strong> en su pantalla.</li>
                <li>Escanea el código QR que aparece en su pantalla o escribe el código de 6 letras aquí.</li>
                <li>Podrás escuchar las canciones en tu teléfono y controlar tus apuestas en secreto.</li>
              </ul>
            </div>
          </div>
        } @else {
          <!-- Paso 2: Selección de Jugador en la Sala Encontrada -->
          <div class="room-lobby-section">
            <div class="room-meta-banner">
              <div class="meta-tag">
                <span class="meta-dot active"></span>
                <span>SALA: <strong>{{ currentRoom()?.roomId }}</strong></span>
              </div>
              <button type="button" class="btn-change-room" (click)="leaveRoomView()">
                <span class="material-symbols-outlined">swap_horiz</span>
                <span>Cambiar de sala</span>
              </button>
            </div>

            <h3 class="section-heading">¿Quién eres en esta partida?</h3>
            <p class="section-subheading">
              Toca tu nombre para tomar el control de tu dispositivo. Tu sesión quedará guardada si sales o recargas.
            </p>

            @if (errorMessage()) {
              <div class="error-banner">
                <span class="material-symbols-outlined">error</span>
                <span>{{ errorMessage() }}</span>
              </div>
            }

            <div class="players-grid">
              @for (player of currentRoom()?.players; track player.id) {
                @let isMyDevice = player.claimedByUid === currentUserId();
                @let isMasterSeat = !!player.isMaster;
                @let isLocalSeat = !!player.isLocalOnly;
                @let isOccupied = (!!player.claimedByUid && !isMyDevice) || isMasterSeat || isLocalSeat;

                <button
                  type="button"
                  class="player-seat-card"
                  [class.is-mine]="isMyDevice"
                  [class.is-occupied]="isOccupied"
                  [disabled]="isOccupied || isClaiming()"
                  (click)="claimPlayer(player)"
                >
                  <div class="seat-avatar">
                    <span class="material-symbols-outlined">
                      {{ isMyDevice ? 'verified_user' : isMasterSeat ? 'crown' : isLocalSeat ? 'desktop_windows' : isOccupied ? 'lock' : 'person' }}
                    </span>
                  </div>

                  <div class="seat-info">
                    <span class="seat-name">{{ player.name }}</span>
                    @if (currentRoom()?.gameId === 'impostor' || currentRoom()?.gameId === 'wavelength' || currentRoom()?.gameId === 'fake-artist' || currentRoom()?.gameId === 'big-lie' || currentRoom()?.gameId === 'twenty-questions' || currentRoom()?.gameId === 'stop' || currentRoom()?.gameId === 'quick-trivia' || currentRoom()?.gameId === 'codenames' || currentRoom()?.gameId === 'taboo' || currentRoom()?.gameId === 'broken-phone' || currentRoom()?.gameId === 'guess-who') {
                      <span class="seat-tokens">⭐ {{ player.score || 0 }} puntos</span>
                    } @else {
                      <span class="seat-tokens">🪙 {{ player.tokens }} fichas • {{ player.timeline?.length || 0 }} cartas</span>
                    }
                  </div>

                  <div class="seat-action">
                    @if (isMyDevice) {
                      <span class="badge-mine">¡Eres tú! ➔</span>
                    } @else if (isMasterSeat) {
                      <span class="badge-occupied badge-master">👑 Anfitrión</span>
                    } @else if (isLocalSeat) {
                      <span class="badge-occupied badge-local">💻 En Mesa</span>
                    } @else if (isOccupied) {
                      <span class="badge-occupied">Ocupado</span>
                    } @else {
                      <span class="btn-claim-pill">Tomar lugar</span>
                    }
                  </div>
                </button>
              }
            </div>
          </div>
        }

        <div class="back-footer">
          <a routerLink="/tabs/catalog" class="btn-back-link">
            <span class="material-symbols-outlined">arrow_back</span>
            <span>Volver al Catálogo</span>
          </a>
        </div>
      </div>

      <!-- MODAL DEL ESCÁNER QR DE CÁMARA -->
      @if (showScanner()) {
        <div class="modal-overlay" (click)="closeQrScanner()">
          <div class="scanner-dialog" [style.background-image]="gameTheme()?.gradient" (click)="$event.stopPropagation()">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="scanner-header">
              <div class="scanner-title-group">
                <span class="material-symbols-outlined">qr_code_scanner</span>
                <h4>Escanear QR de la Sala</h4>
              </div>
              <button
                type="button"
                class="btn-close-scanner"
                (click)="closeQrScanner()"
                aria-label="Cerrar escáner"
              >
                <span class="material-symbols-outlined">close</span>
              </button>
            </div>

            <div class="scanner-viewport">
              <video
                #qrVideo
                class="scanner-video"
                playsinline
                webkit-playsinline
                muted
                autoplay
              ></video>

              <!-- Marco guía para el escaneo -->
              <div class="scanner-target-frame">
                <div class="corner top-left"></div>
                <div class="corner top-right"></div>
                <div class="corner bottom-left"></div>
                <div class="corner bottom-right"></div>
                <div class="scan-laser-line"></div>
              </div>

              @if (cameraError()) {
                <div class="scanner-camera-error">
                  <span class="material-symbols-outlined">videocam_off</span>
                  <p>{{ cameraError() }}</p>
                </div>
              }
            </div>

            <div class="scanner-footer">
              <p>Apunta con la cámara al código QR que aparece en la pantalla del Master</p>
              <button type="button" class="btn-cancel-scanner" (click)="closeQrScanner()">
                Cancelar y escribir código
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .join-room-container {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--space-md);
      background: var(--color-background-default);
    }

    .join-room-card {
      position: relative;
      overflow: hidden;
      width: 100%;
      max-width: 580px;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-xl);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
    }

    .join-room-card > *,
    .scanner-dialog > * {
      position: relative;
      z-index: 1;
    }

    .card-thematic-art {
      position: absolute !important;
      top: 0;
      right: 0;
      width: 220px;
      height: 100%;
      max-height: 240px;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: top right;
      opacity: 0.6;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(
        circle at 100% 0%,
        rgba(0, 0, 0, 1) 0%,
        transparent 85%
      );
      transition: opacity 0.2s ease;
    }

    :host-context([data-theme='light']) .card-thematic-art {
      opacity: 0.6;
    }

    .join-header {
      display: flex;
      align-items: center;
      gap: var(--space-md);
    }

    .header-icon-box {
      width: 54px;
      height: 54px;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      flex-shrink: 0;
    }

    .header-icon-box .material-symbols-outlined {
      font-size: 32px;
    }

    .join-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .join-title {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .badge-beta-chip {
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.5px;
      padding: 2px 7px;
      border-radius: 6px;
      background: #f59e0b;
      color: #0f172a;
      text-transform: uppercase;
      line-height: 1.2;
    }

    .badge-beta-chip.btn-inner {
      background: rgba(255, 255, 255, 0.25);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.4);
      margin-left: 6px;
    }

    .join-subtitle {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .firebase-unconfigured-alert {
      display: flex;
      gap: var(--space-sm);
      background: rgba(245, 158, 11, 0.15);
      border: 1px solid #f59e0b;
      border-radius: var(--radius-md);
      padding: var(--space-md);
      color: #f59e0b;
    }

    .firebase-unconfigured-alert .alert-icon {
      font-size: 24px;
      flex-shrink: 0;
    }

    .firebase-unconfigured-alert .alert-content p {
      margin: 4px 0 0;
      font-size: 12px;
      color: var(--color-text-primary);
    }

    .firebase-unconfigured-alert code {
      background: rgba(0, 0, 0, 0.3);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: monospace;
    }

    .code-entry-section {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .input-label {
      font-size: 13px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .code-input-wrapper {
      width: 100%;
    }

    .room-code-input {
      width: 100%;
      height: 60px;
      padding: 0 var(--space-md);
      font-size: 28px;
      font-weight: 900;
      letter-spacing: 6px;
      text-transform: uppercase;
      text-align: center;
      background: var(--color-surface-container-high);
      border: 2px solid var(--color-border-default);
      border-radius: var(--radius-lg);
      color: var(--color-text-primary);
      outline: none;
      transition: border-color 0.2s, box-shadow 0.2s;
      box-sizing: border-box;
    }

    .room-code-input:focus {
      border-color: #f59e0b;
      box-shadow: 0 0 16px rgba(245, 158, 11, 0.25);
    }

    /* Botón Conectar colocado DEBAJO del input */
    .btn-search-room-block {
      width: 100%;
      height: 52px;
      border-radius: var(--radius-lg);
      border: none;
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      color: #ffffff;
      font-size: 16px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: opacity 0.2s, transform 0.2s;
    }

    .btn-search-room-block:hover:not(:disabled) {
      transform: translateY(-1px);
    }

    .btn-search-room-block:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Separador "O" */
    .or-separator {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      margin: var(--space-xs) 0;
    }

    .separator-line {
      flex: 1;
      height: 1px;
      background: var(--color-border-default);
    }

    .separator-text {
      font-size: 11px;
      font-weight: 800;
      color: var(--color-text-secondary);
      letter-spacing: 1px;
    }

    /* Botón para abrir el escáner QR */
    .btn-scan-qr-hero {
      width: 100%;
      height: 50px;
      border-radius: var(--radius-lg);
      border: 2px dashed #f59e0b;
      background: rgba(245, 158, 11, 0.1);
      color: #f59e0b;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: background 0.2s, transform 0.2s;
    }

    .btn-scan-qr-hero:hover:not(:disabled) {
      background: rgba(245, 158, 11, 0.18);
      transform: translateY(-1px);
    }

    .btn-scan-qr-hero:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .error-banner {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid #ef4444;
      border-radius: var(--radius-md);
      padding: var(--space-sm) var(--space-md);
      color: #ef4444;
      font-size: 13px;
    }

    .how-it-works-box {
      background: var(--color-surface-container-high);
      border-radius: var(--radius-lg);
      padding: var(--space-md);
      border: 1px dashed var(--color-border-default);
    }

    .how-it-works-box h4 {
      margin: 0 0 var(--space-xs);
      font-size: 13px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .how-it-works-box ul {
      margin: 0;
      padding-left: 20px;
      font-size: 12px;
      color: var(--color-text-secondary);
      line-height: 1.6;
    }

    .room-lobby-section {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .room-meta-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-sm) var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-md);
    }

    .meta-tag {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      color: var(--color-text-primary);
    }

    .meta-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }

    .btn-change-room {
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .section-heading {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .section-subheading {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .players-grid {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .player-seat-card {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-lg);
      cursor: pointer;
      text-align: left;
      transition: all 0.2s;
      color: inherit;
    }

    .player-seat-card:hover:not(:disabled) {
      border-color: #f59e0b;
      transform: translateY(-1px);
    }

    .player-seat-card.is-mine {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.1);
    }

    .player-seat-card.is-occupied {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .seat-avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--color-surface-container);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--color-text-primary);
      flex-shrink: 0;
    }

    .is-mine .seat-avatar {
      background: #10b981;
      color: #ffffff;
    }

    .seat-info {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    .seat-name {
      font-size: 16px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .seat-tokens {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .badge-mine {
      padding: 6px 12px;
      border-radius: 20px;
      background: #10b981;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
    }

    .badge-occupied {
      padding: 4px 10px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.1);
      color: var(--color-text-secondary);
      font-size: 11px;
    }

    .btn-claim-pill {
      padding: 6px 14px;
      border-radius: 20px;
      background: #f59e0b;
      color: #0f172a;
      font-size: 12px;
      font-weight: 800;
    }

    .back-footer {
      display: flex;
      justify-content: center;
      margin-top: var(--space-sm);
    }

    .btn-back-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--color-text-secondary);
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
    }

    .loading-spinner {
      width: 18px;
      height: 18px;
      border: 2px solid rgba(255, 255, 255, 0.3);
      border-top-color: #ffffff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* ESTILOS DEL MODAL DE ESCÁNER QR */
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.85);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: var(--space-md);
    }

    .scanner-dialog {
      position: relative;
      width: 100%;
      max-width: 480px;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      overflow: hidden;
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.5);
      display: flex;
      flex-direction: column;
    }

    .scanner-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-md);
      border-bottom: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
    }

    .scanner-title-group {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #f59e0b;
    }

    .scanner-title-group h4 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .btn-close-scanner {
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px;
    }

    .scanner-viewport {
      position: relative;
      width: 100%;
      height: 320px;
      background: #000000;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .scanner-video {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .scanner-target-frame {
      position: absolute;
      width: 220px;
      height: 220px;
      border: 2px solid rgba(245, 158, 11, 0.4);
      border-radius: 16px;
      box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5);
      pointer-events: none;
    }

    .corner {
      position: absolute;
      width: 24px;
      height: 24px;
      border-color: #f59e0b;
      border-style: solid;
    }

    .corner.top-left {
      top: -2px;
      left: -2px;
      border-width: 4px 0 0 4px;
      border-top-left-radius: 14px;
    }

    .corner.top-right {
      top: -2px;
      right: -2px;
      border-width: 4px 4px 0 0;
      border-top-right-radius: 14px;
    }

    .corner.bottom-left {
      bottom: -2px;
      left: -2px;
      border-width: 0 0 4px 4px;
      border-bottom-left-radius: 14px;
    }

    .corner.bottom-right {
      bottom: -2px;
      right: -2px;
      border-width: 0 4px 4px 0;
      border-bottom-right-radius: 14px;
    }

    .scan-laser-line {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: linear-gradient(90deg, transparent, #ef4444, #f59e0b, transparent);
      box-shadow: 0 0 8px #f59e0b;
      animation: scanLaser 2s linear infinite;
    }

    @keyframes scanLaser {
      0% { top: 0%; opacity: 0.8; }
      50% { top: 100%; opacity: 1; }
      100% { top: 0%; opacity: 0.8; }
    }

    .scanner-camera-error {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.8);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: var(--space-md);
      color: #ef4444;
      text-align: center;
      gap: var(--space-sm);
    }

    .scanner-camera-error .material-symbols-outlined {
      font-size: 40px;
    }

    .scanner-camera-error p {
      margin: 0;
      font-size: 13px;
    }

    .scanner-footer {
      padding: var(--space-md);
      background: var(--color-surface-container-high);
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .scanner-footer p {
      margin: 0;
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .btn-cancel-scanner {
      padding: 8px 16px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
  `],
})
export class JoinRoomComponent implements OnInit, OnDestroy {
  @ViewChild('qrVideo') videoRef?: ElementRef<HTMLVideoElement>;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly isFirebaseConfigured = this.remoteRoom.isConfigured;
  readonly currentUserId = this.remoteRoom.currentUserId;
  readonly selectedGameHint = signal<string>('hitster');
  readonly gameTheme = computed(() =>
    this.registry.getGame(this.currentRoom()?.gameId || this.selectedGameHint())?.metadata?.theme
  );

  roomCode = signal('');
  currentRoom = signal<RemoteRoomDoc | null>(null);
  isLoading = signal(false);
  isClaiming = signal(false);
  errorMessage = signal('');

  // Estado del Escáner QR
  showScanner = signal(false);
  isScanning = signal(false);
  cameraError = signal('');
  private cameraStream?: MediaStream;
  private scanAnimationId?: number;
  private scanCanvas: HTMLCanvasElement = document.createElement('canvas');

  private roomUnsub?: Unsubscribe;

  ngOnInit(): void {
    // Si viene por query param ?room=ABC123 o ?game=impostor
    this.route.queryParams.subscribe((params) => {
      if (params['game']) {
        this.selectedGameHint.set(String(params['game']).toLowerCase());
      }
      const code = params['room'] || params['code'];
      if (code) {
        this.roomCode.set(code.toUpperCase().trim());
        this.searchRoom();
      }
    });
  }

  ngOnDestroy(): void {
    this.stopCameraScanner();
    if (this.roomUnsub) {
      this.roomUnsub();
    }
  }

  onCodeInput(): void {
    this.errorMessage.set('');
    this.roomCode.set(this.roomCode().toUpperCase().replace(/[^A-Z0-9]/g, ''));
  }

  async searchRoom(): Promise<void> {
    const code = this.roomCode().toUpperCase().trim();
    if (code.length < 4) return;

    this.isLoading.set(true);
    this.errorMessage.set('');

    try {
      const room = await this.remoteRoom.getRoomData(code);
      if (!room) {
        this.errorMessage.set(`No se encontró ninguna sala con el código "${code}". Verifica con el anfitrión.`);
        this.isLoading.set(false);
        return;
      }

      if (room.status === 'ended') {
        this.errorMessage.set(`Esta partida ya ha finalizado. Solicita al anfitrión que cree una nueva sala.`);
        this.isLoading.set(false);
        return;
      }

      if (this.remoteRoom.isRoomExpired(room)) {
        this.errorMessage.set(`Esta sala ha expirado por inactividad (más de 30 minutos sin movimientos).`);
        this.isLoading.set(false);
        return;
      }

      this.currentRoom.set(room);
      this.subscribeToRoom(code);

      // Si este dispositivo ya tenía un jugador reclamado en esta sala, reconectar de inmediato
      const savedPlayerId = this.remoteRoom.getClaimedSession(code);
      if (savedPlayerId) {
        const matchingPlayer = room.players.find((p) => p.id === savedPlayerId);
        if (matchingPlayer && matchingPlayer.claimedByUid === this.currentUserId()) {
          this.navigateToRoom(room);
          return;
        }
      }
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Error al conectar con la sala');
    } finally {
      this.isLoading.set(false);
    }
  }

  private subscribeToRoom(roomId: string): void {
    if (this.roomUnsub) this.roomUnsub();
    try {
      this.roomUnsub = this.remoteRoom.listenToRoom(roomId, (updated) => {
        this.currentRoom.set(updated);
      });
    } catch (e) {
      console.warn('Could not listen to room in join view:', e);
    }
  }

  leaveRoomView(): void {
    if (this.roomUnsub) {
      this.roomUnsub();
      this.roomUnsub = undefined;
    }
    this.currentRoom.set(null);
    this.errorMessage.set('');
  }

  async claimPlayer(player: RemotePlayerInfo): Promise<void> {
    const room = this.currentRoom();
    if (!room) return;

    // Si ya es el mío, navegar directamente
    if (player.claimedByUid === this.currentUserId()) {
      this.navigateToRoom(room);
      return;
    }

    this.isClaiming.set(true);
    this.errorMessage.set('');

    const res = await this.remoteRoom.claimPlayerSeat(room.roomId, player.id, player.name);
    this.isClaiming.set(false);

    if (res.success) {
      this.navigateToRoom(room);
    } else {
      this.errorMessage.set(res.message || 'No se pudo seleccionar este jugador.');
    }
  }

  private navigateToRoom(room: RemoteRoomDoc): void {
    if (room.gameId === 'impostor') {
      this.router.navigate(['/match/room/impostor', room.roomId]);
    } else if (room.gameId === 'wavelength') {
      this.router.navigate(['/match/room/wavelength', room.roomId]);
    } else if (room.gameId === 'fake-artist') {
      this.router.navigate(['/match/room/fake-artist', room.roomId]);
    } else if (room.gameId === 'big-lie') {
      this.router.navigate(['/match/room/big-lie', room.roomId]);
    } else if (room.gameId === 'twenty-questions') {
      this.router.navigate(['/match/room/twenty-questions', room.roomId]);
    } else if (room.gameId === 'stop') {
      this.router.navigate(['/match/room/stop', room.roomId]);
    } else if (room.gameId === 'quick-trivia') {
      this.router.navigate(['/match/room/quick-trivia', room.roomId]);
    } else if (room.gameId === 'codenames') {
      this.router.navigate(['/match/room/codenames', room.roomId]);
    } else if (room.gameId === 'taboo') {
      this.router.navigate(['/match/room/taboo', room.roomId]);
    } else if (room.gameId === 'broken-phone') {
      this.router.navigate(['/match/room/broken-phone', room.roomId]);
    } else if (room.gameId === 'guess-who') {
      this.router.navigate(['/match/room/guess-who', room.roomId]);
    } else {
      this.router.navigate(['/match/room', room.roomId]);
    }
  }

  // ==========================================
  // ESCÁNER QR DE CÁMARA PARA LA SALA
  // ==========================================

  async openQrScanner(): Promise<void> {
    this.showScanner.set(true);
    this.cameraError.set('');
    await this.startCameraScanner();
  }

  closeQrScanner(): void {
    this.stopCameraScanner();
    this.showScanner.set(false);
  }

  private async startCameraScanner(): Promise<void> {
    this.stopCameraScanner();
    this.cameraError.set('');

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        this.cameraError.set('Acceso a la cámara no disponible en este dispositivo/navegador.');
        return;
      }

      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      this.isScanning.set(true);

      setTimeout(async () => {
        if (this.videoRef?.nativeElement && this.cameraStream) {
          const video = this.videoRef.nativeElement;
          video.srcObject = this.cameraStream;
          video.setAttribute('playsinline', 'true');
          video.setAttribute('webkit-playsinline', 'true');
          video.muted = true;
          video.autoplay = true;
          await video.play();
          this.startQrDetectionLoop();
        }
      }, 100);
    } catch (err: any) {
      this.isScanning.set(false);
      this.cameraError.set('No se pudo acceder a la cámara. Revisa los permisos de tu navegador.');
    }
  }

  private startQrDetectionLoop(): void {
    const video = this.videoRef?.nativeElement;
    if (!video) return;

    const tick = () => {
      if (!this.isScanning() || !this.showScanner()) return;

      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        this.scanCanvas.width = video.videoWidth;
        this.scanCanvas.height = video.videoHeight;
        const ctx = this.scanCanvas.getContext('2d', { willReadFrequently: true });

        if (ctx) {
          ctx.drawImage(video, 0, 0, this.scanCanvas.width, this.scanCanvas.height);
          const imageData = ctx.getImageData(0, 0, this.scanCanvas.width, this.scanCanvas.height);
          const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (qrCode && qrCode.data) {
            const raw = qrCode.data.trim();
            // Buscar código de sala (en query param, en path o texto suelto de 4-6 chars)
            let extracted = '';
            const urlMatch = raw.match(/(?:room=|code=|\/match\/room\/)([A-Za-z0-9]{4,6})/i);
            if (urlMatch) {
              extracted = urlMatch[1].toUpperCase();
            } else if (/^[A-Za-z0-9]{4,6}$/.test(raw)) {
              extracted = raw.toUpperCase();
            }

            if (extracted) {
              this.roomCode.set(extracted);
              this.closeQrScanner();
              this.searchRoom();
              return;
            }
          }
        }
      }

      this.scanAnimationId = requestAnimationFrame(tick);
    };

    this.scanAnimationId = requestAnimationFrame(tick);
  }

  private stopCameraScanner(): void {
    this.isScanning.set(false);
    if (this.scanAnimationId) {
      cancelAnimationFrame(this.scanAnimationId);
      this.scanAnimationId = undefined;
    }
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((track) => track.stop());
      this.cameraStream = undefined;
    }
  }
}
