import {
  Component,
  inject,
  signal,
  computed,
  effect,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  RemoteRoomService,
  RemoteRoomDoc,
  RemotePlayerInfo,
  SecretTurnData,
} from '../../core/services/remote-room.service';
import { GameRegistryService } from '../../core/services/game-registry.service';
import { HitsterTimelineCard, getValidSlotsForYear } from '../../games/hitster/hitster.engine';
import { HitsterTimelineComponent } from '../../games/hitster/components/hitster-timeline.component';
import { Unsubscribe } from 'firebase/firestore';

@Component({
  selector: 'app-hitster-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HitsterTimelineComponent],
  template: `
    <div class="remote-player-page">
      <!-- Elemento de audio invisible para reproducción de audio seguro en el móvil -->
      <audio
        #playerAudio
        playsinline
        preload="auto"
        (ended)="onAudioEnded()"
        (error)="onAudioError()"
      ></audio>

      @if (isLoading()) {
        <div class="loading-state-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="loading-spinner-lg"></div>
          <p>Conectando con la sala remota...</p>
        </div>
      } @else if (!room()) {
        <div class="not-found-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="material-symbols-outlined error-icon">cloud_off</span>
          <h3>Sala no disponible</h3>
          <p>No se pudo sincronizar la sala "{{ roomId() }}".</p>
          <a routerLink="/match/join" class="btn-primary-pill">Ir al Lobby</a>
        </div>
      } @else if (isRoomExpired()) {
        <div class="not-found-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="material-symbols-outlined expired-icon">timer_off</span>
          <h3>Sala Expirada por Inactividad</h3>
          <p>Esta sala superó los 30 minutos sin actividad y fue finalizada automáticamente.</p>
          <a routerLink="/match/join" class="btn-primary-pill">Volver al Inicio</a>
        </div>
      } @else if (room()?.status === 'ended') {
        <div class="not-found-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="material-symbols-outlined trophy-icon">emoji_events</span>
          <h3>¡Partida Finalizada!</h3>
          @if (winnerPlayer(); as winner) {
            <p class="winner-congrats">
              🏆 <strong>{{ winner.name }}</strong> ha ganado la partida de Hitster.
            </p>
          } @else {
            <p class="winner-congrats">La partida ha sido concluida por el anfitrión.</p>
          }
          <div class="final-stats-pill">
            <span>Conseguiste <strong>{{ myPlayer()?.timeline?.length || 0 }}</strong> cartas y <strong>{{ myPlayer()?.tokens || 0 }}</strong> fichas.</span>
          </div>
          <a routerLink="/match/join" class="btn-primary-pill">Salir de la Sala</a>
        </div>
      } @else if (!myPlayer()) {
        <div class="not-found-card" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <span class="material-symbols-outlined error-icon">person_alert</span>
          <h3>Sin jugador asignado</h3>
          <p>No tienes un asiento reclamado en esta sala.</p>
          <a [routerLink]="['/match/join']" [queryParams]="{ room: roomId() }" class="btn-primary-pill">
            Seleccionar Jugador
          </a>
        </div>
      } @else {
        <!-- HEADER FIJO DEL JUGADOR -->
        <header class="player-top-header" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="header-left">
            <span class="room-pill">SALA #{{ room()?.roomId }}</span>
            <div class="player-profile">
              <span class="player-avatar-circle">👤</span>
              <div class="profile-meta">
                <span class="player-name">{{ myPlayer()?.name }}</span>
                <span class="player-tokens-badge">
                  🪙 <strong>{{ myPlayer()?.tokens }}</strong>
                  {{ myPlayer()?.tokens === 1 ? 'ficha' : 'fichas' }}
                </span>
              </div>
            </div>
          </div>

          <div class="header-right">
            <button
              type="button"
              class="btn-exit-seat"
              (click)="leaveSeat()"
              title="Liberar asiento o cambiar de jugador"
            >
              <span class="material-symbols-outlined">logout</span>
            </button>
          </div>
        </header>

        <!-- BANNER DE TURNO Y ACCIONES -->
        <div class="turn-status-card" [class.is-my-turn]="isMyTurn()" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          @if (isMyTurn()) {
            <!-- MODO: ES MI TURNO DE ADIVINAR -->
            <div class="my-turn-content">
              <div class="turn-headline">
                <span class="headline-badge my-turn">🎧 ¡ES TU TURNO!</span>
                <h3 class="turn-title">Escucha la canción y ordénala en tu línea de tiempo</h3>
              </div>

              <!-- Reproductor de Audio Protegido -->
              @if (secretTurn()?.previewUrl; as audioUrl) {
                <div class="audio-player-box">
                  <div class="audio-controls-row">
                    <button
                      type="button"
                      class="btn-audio-hero"
                      [class.is-playing]="isPlayingAudio()"
                      (click)="toggleAudio(audioUrl)"
                    >
                      <span class="material-symbols-outlined">
                        {{ isPlayingAudio() ? 'pause_circle' : 'play_circle' }}
                      </span>
                      <span>{{ isPlayingAudio() ? 'Pausar Audio' : 'Reproducir Canción (30s)' }}</span>
                    </button>

                    <div class="audio-timer-badge">
                      <span class="material-symbols-outlined">timer</span>
                      <span>{{ audioCountdown() }}s</span>
                    </div>
                  </div>

                  @if (audioError()) {
                    <p class="audio-error-text">{{ audioError() }}</p>
                  }
                </div>
              } @else if (room()?.turn?.status === 'revealed') {
                <!-- Ya fue revelada por el Master -->
              } @else {
                <div class="audio-waiting-box">
                  <span class="material-symbols-outlined spin-icon">hourglass_top</span>
                  <span>El Master está seleccionando la canción para tu turno...</span>
                </div>
              }

              <!-- Indicador de Selección de Ranura -->
              <div class="placement-prompt-row">
                @if (selectedSlot() === null) {
                  <span class="prompt-alert pending">
                    👇 Toca un botón <strong>"Colocar aquí"</strong> en tu línea de tiempo
                  </span>
                } @else {
                  <span class="prompt-alert ready">
                    ✓ Canción colocada. Esperando a que el Master revele el año...
                  </span>
                }
              </div>
            </div>
          } @else {
            <!-- MODO: ES TURNO DE UN RIVAL -->
            <div class="rival-turn-content">
              <div class="turn-headline">
                <span class="headline-badge rival-turn">
                  Turno de {{ activePlayer()?.name || 'Rival' }}
                </span>
                <h3 class="turn-title">
                  {{
                    room()?.turn?.status === 'revealed'
                      ? 'Canción revelada'
                      : activePlayerSlot() !== null
                      ? activePlayer()?.name + ' ya colocó su carta'
                      : activePlayer()?.name + ' está escuchando la canción...'
                  }}
                </h3>
              </div>

              @if (room()?.turn?.status !== 'revealed') {
                @if (activePlayerSlot() === null) {
                  <div class="waiting-rival-pulse">
                    <span class="pulse-dot"></span>
                    <span>Esperando a que {{ activePlayer()?.name }} seleccione su posición...</span>
                  </div>
                } @else {
                  <!-- El activo ya colocó su carta: ¡Se habilitan desafíos! -->
                  <div class="challenge-cta-box">
                    @if (myTokens() > 0) {
                      @if (myChallengedSlot() !== null) {
                        <div class="already-challenging-banner">
                          <span class="material-symbols-outlined">crisis_alert</span>
                          <div>
                            <strong>¡Has apostado una ficha Hitster!</strong>
                            <p>Desafiaste la colocación de {{ activePlayer()?.name }}.</p>
                          </div>
                          <button
                            type="button"
                            class="btn-cancel-challenge"
                            (click)="cancelMyChallenge()"
                          >
                            Retirar
                          </button>
                        </div>
                      } @else {
                        <button
                          type="button"
                          class="btn-open-challenge-hero"
                          (click)="toggleRivalTimelineView()"
                        >
                          <span class="material-symbols-outlined">crisis_alert</span>
                          <div>
                            <strong>{{ showRivalView() ? 'Volver a mi Timeline' : '¿Crees que se equivocó? ¡Desafiar!' }}</strong>
                            <span>Apuesta 1 ficha Hitster para robarle la carta</span>
                          </div>
                        </button>
                      }
                    } @else {
                      <div class="no-tokens-challenge-banner">
                        <span class="material-symbols-outlined token-ban-icon">toll</span>
                        <div class="banner-texts">
                          <strong>Sin fichas Hitster para desafiar</strong>
                          <p>No tienes fichas disponibles para apostar ni ver la línea de tiempo de tus rivales.</p>
                        </div>
                      </div>
                    }
                  </div>
                }
              }
            </div>
          }

          <!-- RESOLUCIÓN DEL TURNO CUANDO EL MASTER REVELA -->
          @if (room()?.turn?.status === 'revealed') {
            <div class="turn-revealed-hero">
              <div class="revealed-tag">REVELACIÓN OFICIAL</div>

              <div class="revealed-track-showcase">
                @if (room()?.turn?.publicTrackInfo?.albumArt; as art) {
                  <img [src]="art" alt="Portada" class="revealed-art" />
                } @else {
                  <div class="revealed-art-placeholder">🎵</div>
                }

                <div class="revealed-meta">
                  <span class="revealed-year">{{ room()?.turn?.publicTrackInfo?.year || 'Año' }}</span>
                  <h4 class="revealed-title">{{ room()?.turn?.publicTrackInfo?.title || 'Canción' }}</h4>
                  <p class="revealed-artist">{{ room()?.turn?.publicTrackInfo?.artist || 'Artista' }}</p>
                </div>
              </div>

              <!-- Resultado específico para mí -->
              @if (isMyTurn()) {
                <div
                  class="resolution-personal-badge"
                  [class.success]="room()?.turn?.resolutionSummary?.activePlayerSuccess"
                  [class.fail]="!room()?.turn?.resolutionSummary?.activePlayerSuccess"
                >
                  <span class="material-symbols-outlined">
                    {{ room()?.turn?.resolutionSummary?.activePlayerSuccess ? 'check_circle' : 'cancel' }}
                  </span>
                  <span>
                    {{
                      room()?.turn?.resolutionSummary?.activePlayerSuccess
                        ? '¡Acertaste! La carta se agregó a tu línea de tiempo.'
                        : '¡Fallaste! La carta no encajaba en ese rango de años.'
                    }}
                  </span>
                </div>
              } @else if (myChallengedSlot() !== null) {
                @let didIWin = room()?.turn?.resolutionSummary?.winnerRivalId === myPlayer()?.id;
                <div
                  class="resolution-personal-badge"
                  [class.success]="didIWin"
                  [class.fail]="!didIWin"
                >
                  <span class="material-symbols-outlined">
                    {{ didIWin ? 'emoji_events' : 'sentiment_dissatisfied' }}
                  </span>
                  <span>
                    {{
                      didIWin
                        ? '¡Ganaste el desafío! Robaste la carta para tu línea de tiempo (-1 ficha gastada).'
                        : 'Desafío fallido. Perdiste 1 ficha Hitster.'
                    }}
                  </span>
                </div>
              }
            </div>
          }
        </div>

        <!-- VISTA DE LÍNEA DE TIEMPO DEL RIVAL (MODO DESAFÍO - SOLO SI TIENE FICHAS) -->
        @if (showRivalView() && !isMyTurn() && myTokens() > 0) {
          <app-hitster-timeline
            [cards]="activePlayer()?.timeline || []"
            [targetCards]="targetCards()"
            [playerName]="activePlayer()?.name || ''"
            title="Desafío Hitster"
            titleIcon="crisis_alert"
            mode="challenge-rival"
            [activeSlot]="activePlayerSlot()"
            [myChallengedSlot]="myChallengedSlot()"
            [slotChallenges]="getMappedRivalChallenges()"
            [canChallenge]="myTokens() > 0"
            [isRevealed]="isRevealed()"
            [revealedYear]="room()?.turn?.publicTrackInfo?.year || null"
            [showCloseButton]="true"
            [themeGradient]="gameTheme()?.gradient"
            [themeBgUrl]="gameTheme()?.bgImageUrl"
            (challengeSlot)="placeChallengeAtSlot($event)"
            (cancelChallenge)="cancelMyChallenge()"
            (close)="toggleRivalTimelineView()"
          />
        }

        <!-- MI LÍNEA DE TIEMPO (VISTA PRINCIPAL CON COMPONENTE UNIFICADO) -->
        <app-hitster-timeline
          [cards]="myTimeline()"
          [targetCards]="targetCards()"
          [playerName]="myPlayer()?.name || ''"
          mode="my-timeline"
          [isMyTurn]="isMyTurn()"
          [activeSlot]="selectedSlot()"
          [isRevealed]="isRevealed()"
          [revealedYear]="room()?.turn?.publicTrackInfo?.year || null"
          [themeGradient]="gameTheme()?.gradient"
          [themeBgUrl]="gameTheme()?.bgImageUrl"
          (selectSlot)="selectMySlot($event)"
        />
      }
    </div>
  `,
  styles: [`
    .remote-player-page {
      min-height: 100vh;
      background: var(--color-background-default);
      padding: var(--space-md);
      max-width: 680px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      padding-bottom: 80px;
    }

    .player-top-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-sm) var(--space-md);
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-lg);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }

    .header-left {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .room-pill {
      font-size: 11px;
      font-weight: 800;
      color: var(--color-text-secondary);
      letter-spacing: 1px;
    }

    .player-profile {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
    }

    .player-avatar-circle {
      font-size: 20px;
    }

    .profile-meta {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }

    .player-name {
      font-size: 16px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .player-tokens-badge {
      font-size: 12px;
      background: rgba(245, 158, 11, 0.2);
      color: #f59e0b;
      padding: 2px 8px;
      border-radius: 12px;
      border: 1px solid rgba(245, 158, 11, 0.4);
    }

    .btn-exit-seat {
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      font-size: 20px;
      cursor: pointer;
      padding: 6px;
      border-radius: var(--radius-md);
    }

    .turn-status-card {
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .turn-status-card.is-my-turn {
      border-color: #f59e0b;
      box-shadow: 0 0 20px rgba(245, 158, 11, 0.2);
    }

    .turn-headline {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .headline-badge {
      display: inline-block;
      align-self: flex-start;
      padding: 3px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
    }

    .headline-badge.my-turn {
      background: #f59e0b;
      color: #0f172a;
    }

    .headline-badge.rival-turn {
      background: rgba(255, 255, 255, 0.1);
      color: var(--color-text-secondary);
    }

    .turn-title {
      margin: 0;
      font-size: 17px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .audio-player-box {
      background: var(--color-surface-container-high);
      border-radius: var(--radius-lg);
      padding: var(--space-md);
      border: 1px solid rgba(245, 158, 11, 0.3);
    }

    .audio-controls-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
    }

    .btn-audio-hero {
      flex: 1;
      height: 48px;
      border-radius: var(--radius-lg);
      border: none;
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      color: #ffffff;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .btn-audio-hero.is-playing {
      background: #10b981;
    }

    .audio-timer-badge {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 14px;
      font-weight: 800;
      color: var(--color-text-primary);
      padding: 6px 12px;
      background: var(--color-surface-container);
      border-radius: var(--radius-md);
    }

    .audio-waiting-box {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      padding: var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-md);
      color: var(--color-text-secondary);
      font-size: 13px;
    }

    .spin-icon {
      animation: spin 2s linear infinite;
    }

    .prompt-alert {
      display: block;
      padding: 8px 12px;
      border-radius: var(--radius-md);
      font-size: 13px;
      text-align: center;
    }

    .prompt-alert.pending {
      background: rgba(245, 158, 11, 0.15);
      color: #f59e0b;
      border: 1px dashed #f59e0b;
    }

    .prompt-alert.ready {
      background: rgba(16, 185, 129, 0.15);
      color: #10b981;
      border: 1px solid #10b981;
    }

    .waiting-rival-pulse {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      padding: var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-md);
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .pulse-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #f59e0b;
      animation: pulse 1.5s ease-in-out infinite;
    }

    @keyframes pulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.4); opacity: 0.5; }
    }

    .challenge-cta-box {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .btn-open-challenge-hero {
      width: 100%;
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      border: 2px solid #ef4444;
      background: rgba(239, 68, 68, 0.1);
      color: #ef4444;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: var(--space-md);
      text-align: left;
    }

    .btn-open-challenge-hero .material-symbols-outlined {
      font-size: 32px;
    }

    .btn-open-challenge-hero strong {
      display: block;
      font-size: 15px;
    }

    .btn-open-challenge-hero span {
      font-size: 12px;
      opacity: 0.9;
    }

    .already-challenging-banner {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid #10b981;
      border-radius: var(--radius-lg);
      color: #10b981;
    }

    .already-challenging-banner div {
      flex: 1;
    }

    .already-challenging-banner p {
      margin: 2px 0 0;
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .btn-cancel-challenge {
      background: #ef4444;
      color: #ffffff;
      border: none;
      padding: 6px 12px;
      border-radius: 14px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }

    .no-tokens-notice {
      padding: var(--space-sm);
      font-size: 12px;
      color: var(--color-text-secondary);
      text-align: center;
    }

    .turn-revealed-hero {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
      padding: var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-lg);
      border: 1px solid var(--color-border-default);
    }

    .revealed-tag {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1px;
      color: #f59e0b;
    }

    .revealed-track-showcase {
      display: flex;
      align-items: center;
      gap: var(--space-md);
    }

    .revealed-art {
      width: 56px;
      height: 56px;
      border-radius: var(--radius-md);
      object-fit: cover;
    }

    .revealed-art-placeholder {
      width: 56px;
      height: 56px;
      border-radius: var(--radius-md);
      background: rgba(255, 255, 255, 0.1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
    }

    .revealed-meta {
      flex: 1;
    }

    .revealed-year {
      font-size: 22px;
      font-weight: 900;
      color: #f59e0b;
    }

    .revealed-title {
      margin: 2px 0 0;
      font-size: 15px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .revealed-artist {
      margin: 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .resolution-personal-badge {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      padding: 8px 12px;
      border-radius: var(--radius-md);
      font-size: 13px;
      font-weight: 700;
    }

    .resolution-personal-badge.success {
      background: rgba(16, 185, 129, 0.2);
      color: #10b981;
    }

    .resolution-personal-badge.fail {
      background: rgba(239, 68, 68, 0.2);
      color: #ef4444;
    }

    .loading-state-card,
    .not-found-card,
    .player-top-header,
    .turn-status-card,
    .dj-modal-timeline-box {
      position: relative;
      overflow: hidden;
    }

    .loading-state-card > *,
    .not-found-card > *,
    .player-top-header > *,
    .turn-status-card > *,
    .dj-modal-timeline-box > * {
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

    .no-tokens-challenge-banner {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      border-radius: var(--radius-lg);
      background: rgba(239, 68, 68, 0.08);
      border: 1px dashed rgba(239, 68, 68, 0.35);
      color: var(--color-text-primary);
      box-sizing: border-box;
      width: 100%;
    }

    .token-ban-icon {
      font-size: 32px;
      color: #ef4444;
      flex-shrink: 0;
    }

    .banner-texts {
      display: flex;
      flex-direction: column;
      gap: 2px;
      text-align: left;
    }

    .banner-texts strong {
      font-size: 13px;
      color: #ef4444;
      font-weight: 800;
    }

    .banner-texts p {
      margin: 0;
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .loading-state-card, .not-found-card {
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-xl);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-md);
      margin-top: var(--space-xl);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
    }

    .error-icon {
      font-size: 48px;
      color: #ef4444;
    }

    .trophy-icon {
      font-size: 56px;
      color: #f59e0b;
    }

    .expired-icon {
      font-size: 56px;
      color: var(--color-text-secondary);
    }

    .winner-congrats {
      font-size: 15px;
      color: var(--color-text-primary);
      margin: 0;
    }

    .final-stats-pill {
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-default);
      padding: 8px 16px;
      border-radius: 9999px;
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .btn-primary-pill {
      padding: 10px 24px;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      color: #ffffff;
      text-decoration: none;
      font-weight: 800;
      font-size: 14px;
    }

    .loading-spinner-lg {
      width: 36px;
      height: 36px;
      border: 3px solid rgba(255, 255, 255, 0.2);
      border-top-color: #f59e0b;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class HitsterRemotePlayerComponent implements OnInit, OnDestroy {
  @ViewChild('playerAudio') playerAudioRef?: ElementRef<HTMLAudioElement>;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private remoteRoom = inject(RemoteRoomService);
  private registry = inject(GameRegistryService);

  readonly roomId = signal<string>('');
  readonly room = signal<RemoteRoomDoc | null>(null);
  readonly secretTurn = signal<SecretTurnData | null>(null);
  readonly isLoading = signal(true);

  readonly currentUserId = this.remoteRoom.currentUserId;
  readonly gameTheme = computed(() => this.registry.getGame(this.room()?.gameId || 'hitster')?.metadata?.theme);

  // Estado del jugador
  readonly myPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    const uid = this.currentUserId();
    if (!r || !uid) return null;
    return r.players.find((p) => p.claimedByUid === uid) || null;
  });

  readonly isRoomExpired = computed(() => {
    return this.remoteRoom.isRoomExpired(this.room());
  });

  readonly winnerPlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    if (!r) return null;
    if (r.winnerPlayerId) {
      return r.players?.find((p) => p.id === r.winnerPlayerId) || null;
    }
    const sorted = [...(r.players || [])].sort(
      (a, b) => (b.timeline?.length || 0) - (a.timeline?.length || 0)
    );
    return sorted[0] || null;
  });

  readonly isMyTurn = computed(() => {
    const r = this.room();
    const p = this.myPlayer();
    if (!r || !p) return false;
    return r.turn?.activePlayerId === p.id;
  });

  readonly activePlayer = computed<RemotePlayerInfo | null>(() => {
    const r = this.room();
    if (!r) return null;
    return r.players.find((p) => p.id === r.turn?.activePlayerId) || null;
  });

  readonly activePlayerSlot = computed<number | null>(() => {
    return this.room()?.turn?.activeGuesserSlot ?? null;
  });

  readonly selectedSlot = computed<number | null>(() => {
    if (this.isMyTurn()) {
      return this.room()?.turn?.activeGuesserSlot ?? null;
    }
    return null;
  });

  readonly isRevealed = computed(() => this.room()?.turn?.status === 'revealed');

  readonly myTokens = computed(() => this.myPlayer()?.tokens ?? 0);
  readonly myTimeline = computed(() => this.myPlayer()?.timeline ?? []);
  readonly targetCards = computed(() => this.room()?.config?.targetCards ?? 10);

  // Mi desafío en este turno
  readonly myChallengedSlot = computed<number | null>(() => {
    const p = this.myPlayer();
    const challenges = this.room()?.turn?.slotChallenges || {};
    if (!p) return null;
    for (const [slot, rivalId] of Object.entries(challenges)) {
      if (rivalId === p.id) return Number(slot);
    }
    return null;
  });

  // Audio state
  isPlayingAudio = signal(false);
  audioCountdown = signal(30);
  audioError = signal('');
  private timerInterval?: any;

  // Vista de timeline del rival
  showRivalView = signal(false);

  private roomUnsub?: Unsubscribe;
  private secretUnsub?: Unsubscribe;

  constructor() {
    effect(() => {
      // Si el jugador se queda sin fichas, cerrar automáticamente la vista de rival
      if (this.myTokens() <= 0 && this.showRivalView()) {
        this.showRivalView.set(false);
      }
    });
  }

  ngOnInit(): void {
    this.route.params.subscribe((params) => {
      const code = params['roomId'];
      if (code) {
        this.roomId.set(code.toUpperCase().trim());
        this.connectToRoom(this.roomId());
      }
    });
  }

  ngOnDestroy(): void {
    this.stopAudio();
    if (this.roomUnsub) this.roomUnsub();
    if (this.secretUnsub) this.secretUnsub();
  }

  private async connectToRoom(roomId: string): Promise<void> {
    this.isLoading.set(true);
    try {
      await this.remoteRoom.ensureAuth();
      const initial = await this.remoteRoom.getRoomData(roomId);
      if (!initial) {
        this.isLoading.set(false);
        return;
      }

      this.room.set(initial);

      // Suscripción a la sala
      this.roomUnsub = this.remoteRoom.listenToRoom(roomId, (updated) => {
        this.room.set(updated);
      });

      // Suscripción a los datos de audio privado
      this.secretUnsub = this.remoteRoom.listenToSecretTurn(roomId, (secret) => {
        this.secretTurn.set(secret);
      });
    } catch (err) {
      console.error('Error connecting to remote room:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  // Reproducción de audio en móvil
  toggleAudio(url: string): void {
    const audio = this.playerAudioRef?.nativeElement;
    if (!audio) return;

    if (this.isPlayingAudio()) {
      this.stopAudio();
    } else {
      audio.src = url;
      audio.currentTime = 0;
      audio
        .play()
        .then(() => {
          this.isPlayingAudio.set(true);
          this.audioError.set('');
          this.startAudioCountdown();
        })
        .catch((err) => {
          console.warn('Audio playback error:', err);
          this.audioError.set('Toca de nuevo para permitir la reproducción.');
        });
    }
  }

  private startAudioCountdown(): void {
    this.stopCountdown();
    this.audioCountdown.set(30);
    this.timerInterval = setInterval(() => {
      const current = this.audioCountdown();
      if (current <= 1) {
        this.stopAudio();
      } else {
        this.audioCountdown.set(current - 1);
      }
    }, 1000);
  }

  private stopCountdown(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = undefined;
    }
  }

  stopAudio(): void {
    const audio = this.playerAudioRef?.nativeElement;
    if (audio) {
      audio.pause();
    }
    this.isPlayingAudio.set(false);
    this.stopCountdown();
  }

  onAudioEnded(): void {
    this.stopAudio();
  }

  onAudioError(): void {
    this.stopAudio();
    this.audioError.set('No se pudo cargar el audio.');
  }

  // Selección de ranura por el jugador activo
  async selectMySlot(slotIdx: number): Promise<void> {
    if (!this.isMyTurn()) return;
    const current = this.selectedSlot();
    const newSlot = current === slotIdx ? null : slotIdx;
    await this.remoteRoom.submitActiveGuesserSlot(this.roomId(), newSlot);
  }

  // Desafíos
  toggleRivalTimelineView(): void {
    if (this.myTokens() <= 0) {
      this.showRivalView.set(false);
      return;
    }
    this.showRivalView.update((v) => !v);
  }

  getMappedRivalChallenges(): Record<number, string> {
    const r = this.room();
    if (!r || !r.turn?.slotChallenges) return {};
    const result: Record<number, string> = {};
    for (const [slotStr, rivalId] of Object.entries(r.turn.slotChallenges)) {
      if (rivalId !== this.myPlayer()?.id) {
        const rivalPlayer = r.players.find((p) => p.id === rivalId);
        result[Number(slotStr)] = rivalPlayer?.name || 'Rival';
      }
    }
    return result;
  }

  isSlotChallengedByOther(slotIdx: number): boolean {
    const challenges = this.room()?.turn?.slotChallenges || {};
    const rival = challenges[slotIdx];
    return Boolean(rival && rival !== this.myPlayer()?.id);
  }

  async placeChallengeAtSlot(slotIdx: number): Promise<void> {
    const p = this.myPlayer();
    if (!p || this.myTokens() <= 0) return;
    await this.remoteRoom.submitSlotChallenge(this.roomId(), slotIdx, p.id);
  }

  async cancelMyChallenge(): Promise<void> {
    const slot = this.myChallengedSlot();
    if (slot !== null) {
      await this.remoteRoom.removeSlotChallenge(this.roomId(), slot);
    }
  }

  getRemainingSlotsForPlayer(cardsCount: number): number[] {
    const target = this.targetCards();
    const remaining = Math.max(0, target - cardsCount);
    return Array.from({ length: remaining }, (_, i) => cardsCount + i + 1);
  }

  getSlotRangeDescription(slotIndex: number, cards: HitsterTimelineCard[]): string {
    const n = cards.length;
    if (n === 0) return 'Única posición disponible';
    if (slotIndex === 0) {
      return `Antes de ${cards[0].year} (≤ ${cards[0].year})`;
    }
    if (slotIndex === n) {
      return `Después de ${cards[n - 1].year} (≥ ${cards[n - 1].year})`;
    }
    return `Entre ${cards[slotIndex - 1].year} y ${cards[slotIndex].year}`;
  }

  isSlotCorrect(slotIndex: number, cards: HitsterTimelineCard[]): boolean {
    const revealedYear = this.room()?.turn?.publicTrackInfo?.year;
    if (!revealedYear) return false;
    let yearNum = 0;
    if (typeof revealedYear === 'number') {
      yearNum = revealedYear;
    } else {
      const match = String(revealedYear).match(/\b(19\d\d|20\d\d)\b/);
      if (match) yearNum = parseInt(match[1], 10);
    }
    if (!yearNum) return false;
    const valid = getValidSlotsForYear(cards, yearNum);
    return valid.has(slotIndex);
  }

  async leaveSeat(): Promise<void> {
    const p = this.myPlayer();
    if (p) {
      await this.remoteRoom.releasePlayerSeat(this.roomId(), p.id);
    }
    this.router.navigate(['/match/join'], { queryParams: { room: this.roomId() } });
  }
}
