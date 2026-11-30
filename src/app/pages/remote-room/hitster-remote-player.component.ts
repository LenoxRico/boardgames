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
import {
  RemoteRoomService,
  RemoteRoomDoc,
  RemotePlayerInfo,
  SecretTurnData,
} from '../../core/services/remote-room.service';
import { GameRegistryService } from '../../core/services/game-registry.service';
import { HitsterTimelineCard, getValidSlotsForYear } from '../../games/hitster/hitster.engine';
import { Unsubscribe } from 'firebase/firestore';

@Component({
  selector: 'app-hitster-remote-player',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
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
                      <div class="no-tokens-notice">
                        <span>🪙 Sin fichas Hitster disponibles para desafiar en este turno.</span>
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

        <!-- VISTA DE LÍNEA DE TIEMPO DEL RIVAL (MODO DESAFÍO) -->
        @if (showRivalView() && !isMyTurn()) {
          <div class="dj-modal-timeline-box rival-timeline-box" [style.background-image]="gameTheme()?.gradient">
            @if (gameTheme()?.bgImageUrl; as bg) {
              <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
            }
            <div class="dj-timeline-meta-row">
              <div class="dj-timeline-title-left">
                <span class="material-symbols-outlined timeline-mini-icon">crisis_alert</span>
                <span class="dj-timeline-title">
                  Línea de <strong>{{ activePlayer()?.name }}</strong> (Desafío)
                </span>
              </div>
              <div class="dj-timeline-meta-right">
                <span class="dj-timeline-count-badge">
                  {{ (activePlayer()?.timeline || []).length }} / {{ targetCards() }} cartas
                </span>
                <button
                  type="button"
                  class="btn-close-rival-view"
                  (click)="toggleRivalTimelineView()"
                  title="Cerrar vista de rival"
                >
                  <span class="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <!-- Carrusel Horizontal de Cartas del Rival con Ranuras -->
            <div class="timeline-cards-track dj-timeline-cards-track">
              @let rCards = activePlayer()?.timeline || [];
              @let rSlots = getRemainingSlotsForPlayer(rCards.length);

              <div class="timeline-cards-scroll">
                @if (rCards.length === 0) {
                  <!-- Ranura 0 inicial si el rival no tiene cartas aún -->
                  <div
                    class="timeline-slot-interstice"
                    [class.slot-active-chosen]="activePlayerSlot() === 0"
                    [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(0, rCards)"
                  >
                    @if (activePlayerSlot() === 0) {
                      <div class="btn-slot-place-song active-placement" title="Posición elegida por el rival">
                        <span class="material-symbols-outlined">lock</span>
                        <span class="slot-btn-label">🔒 {{ activePlayer()?.name }}</span>
                      </div>
                    } @else if (myChallengedSlot() === 0) {
                      <button
                        type="button"
                        class="btn-slot-challenged"
                        (click)="cancelMyChallenge()"
                        title="Tu desafío activo (Toca para retirar)"
                      >
                        <span class="challenger-coin">🪙</span>
                        <span class="challenger-name">Mi Desafío</span>
                        @if (!isRevealed()) {
                          <span class="material-symbols-outlined remove-icon">close</span>
                        }
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn-slot-challenge"
                        [disabled]="isSlotChallengedByOther(0) || isRevealed() || (myPlayer()?.tokens || 0) < 1"
                        (click)="placeChallengeAtSlot(0)"
                        [title]="getSlotRangeDescription(0, rCards)"
                      >
                        <span class="material-symbols-outlined">crisis_alert</span>
                        <span class="slot-btn-label">🪙 Desafiar</span>
                      </button>
                    }
                    @if (isRevealed()) {
                      @if (isSlotCorrect(0, rCards)) {
                        <span class="slot-result-badge correct-badge">✓ Correcto</span>
                      } @else if (myChallengedSlot() === 0) {
                        <span class="slot-result-badge fail-badge">✗ Falló</span>
                      }
                    }
                  </div>
                }

                @for (card of rCards; track card.id; let idx = $index) {
                  <!-- Ranura 0 antes de la primera carta -->
                  @if (idx === 0) {
                    <div
                      class="timeline-slot-interstice"
                      [class.slot-active-chosen]="activePlayerSlot() === 0"
                      [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(0, rCards)"
                    >
                      @if (activePlayerSlot() === 0) {
                        <div class="btn-slot-place-song active-placement" title="Posición elegida por el rival">
                          <span class="material-symbols-outlined">lock</span>
                          <span class="slot-btn-label">🔒 {{ activePlayer()?.name }}</span>
                        </div>
                      } @else if (myChallengedSlot() === 0) {
                        <button
                          type="button"
                          class="btn-slot-challenged"
                          (click)="cancelMyChallenge()"
                          title="Tu desafío activo (Toca para retirar)"
                        >
                          <span class="challenger-coin">🪙</span>
                          <span class="challenger-name">Mi Desafío</span>
                          @if (!isRevealed()) {
                            <span class="material-symbols-outlined remove-icon">close</span>
                          }
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="btn-slot-challenge"
                          [disabled]="isSlotChallengedByOther(0) || isRevealed() || (myPlayer()?.tokens || 0) < 1"
                          (click)="placeChallengeAtSlot(0)"
                          [title]="getSlotRangeDescription(0, rCards)"
                        >
                          <span class="material-symbols-outlined">crisis_alert</span>
                          <span class="slot-btn-label">🪙 Desafiar</span>
                        </button>
                      }
                      @if (isRevealed()) {
                        @if (isSlotCorrect(0, rCards)) {
                          <span class="slot-result-badge correct-badge">✓ Correcto</span>
                        } @else if (myChallengedSlot() === 0) {
                          <span class="slot-result-badge fail-badge">✗ Falló</span>
                        }
                      }
                    </div>
                  }

                  <!-- Carta Hitster del rival -->
                  <div class="hitster-card-item">
                    <div class="card-vinyl-rim"></div>
                    <div class="card-content-wrap">
                      <div class="card-badge-row">
                        <span class="card-num-pill">
                          {{ card.cardId ? '#' + card.cardId : (idx + 1) + 'ª' }}
                        </span>
                        @if (card.appleMusicUrl || card.spotifyUrl) {
                          <span class="card-has-audio-dot" title="Audio disponible">▶</span>
                        }
                      </div>
                      <div class="card-year-highlight">
                        {{ card.year }}
                      </div>
                      @if (card.title || card.artist) {
                        <div class="card-text-group">
                          @if (card.title) {
                            <strong class="card-song-title" [title]="card.title">{{ card.title }}</strong>
                          }
                          @if (card.artist) {
                            <span class="card-song-artist" [title]="card.artist">{{ card.artist }}</span>
                          }
                        </div>
                      }
                    </div>
                  </div>

                  <!-- Ranura posterior (idx + 1) -->
                  @let sIdx = idx + 1;
                  <div
                    class="timeline-slot-interstice"
                    [class.slot-active-chosen]="activePlayerSlot() === sIdx"
                    [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(sIdx, rCards)"
                  >
                    @if (activePlayerSlot() === sIdx) {
                      <div class="btn-slot-place-song active-placement" title="Posición elegida por el rival">
                        <span class="material-symbols-outlined">lock</span>
                        <span class="slot-btn-label">🔒 {{ activePlayer()?.name }}</span>
                      </div>
                    } @else if (myChallengedSlot() === sIdx) {
                      <button
                        type="button"
                        class="btn-slot-challenged"
                        (click)="cancelMyChallenge()"
                        title="Tu desafío activo (Toca para retirar)"
                      >
                        <span class="challenger-coin">🪙</span>
                        <span class="challenger-name">Mi Desafío</span>
                        @if (!isRevealed()) {
                          <span class="material-symbols-outlined remove-icon">close</span>
                        }
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn-slot-challenge"
                        [disabled]="isSlotChallengedByOther(sIdx) || isRevealed() || (myPlayer()?.tokens || 0) < 1"
                        (click)="placeChallengeAtSlot(sIdx)"
                        [title]="getSlotRangeDescription(sIdx, rCards)"
                      >
                        <span class="material-symbols-outlined">crisis_alert</span>
                        <span class="slot-btn-label">🪙 Desafiar</span>
                      </button>
                    }
                    @if (isRevealed()) {
                      @if (isSlotCorrect(sIdx, rCards)) {
                        <span class="slot-result-badge correct-badge">✓ Correcto</span>
                      } @else if (myChallengedSlot() === sIdx) {
                        <span class="slot-result-badge fail-badge">✗ Falló</span>
                      }
                    }
                  </div>
                }

                @for (slot of rSlots; track slot) {
                  <div class="hitster-card-slot-placeholder" title="Ranura {{ slot }}ª pendiente">
                    <span class="slot-badge">{{ slot }}ª</span>
                    <span class="slot-add-icon material-symbols-outlined">music_note</span>
                    <span class="slot-hint">Pendiente</span>
                  </div>
                }
              </div>
            </div>
          </div>
        }

        <!-- MI LÍNEA DE TIEMPO (VISTA PRINCIPAL CON ESTILO DEL MODAL DJ) -->
        <section class="dj-modal-timeline-box" [style.background-image]="gameTheme()?.gradient">
          @if (gameTheme()?.bgImageUrl; as bg) {
            <div class="card-thematic-art" [style.background-image]="'url(' + bg + ')'"></div>
          }
          <div class="dj-timeline-meta-row">
            <div class="dj-timeline-title-left">
              <span class="material-symbols-outlined timeline-mini-icon">view_timeline</span>
              <span class="dj-timeline-title">
                Mi Línea de Tiempo (<strong>{{ myPlayer()?.name }}</strong>)
              </span>
            </div>
            <div class="dj-timeline-meta-right">
              <span class="dj-timeline-count-badge">
                {{ myTimeline().length }} / {{ targetCards() }} cartas
              </span>
            </div>
          </div>

          <!-- Carrusel / Riel Horizontal de Cartas de Hitster -->
          <div class="timeline-cards-track dj-timeline-cards-track">
            @let myCards = myTimeline();
            @let mySlots = getRemainingSlotsForPlayer(myCards.length);

            <div class="timeline-cards-scroll">
              @if (myCards.length === 0) {
                <!-- Ranura 0 inicial si no hay cartas aún -->
                <div
                  class="timeline-slot-interstice"
                  [class.slot-active-chosen]="selectedSlot() === 0"
                  [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(0, myCards)"
                >
                  @if (isMyTurn() && !isRevealed()) {
                    <button
                      type="button"
                      class="btn-slot-place-song"
                      [class.active-placement]="selectedSlot() === 0"
                      (click)="selectMySlot(0)"
                      [title]="getSlotRangeDescription(0, myCards)"
                    >
                      <span class="material-symbols-outlined">
                        {{ selectedSlot() === 0 ? 'check_circle' : 'playlist_add' }}
                      </span>
                      <span class="slot-btn-label">
                        {{ selectedSlot() === 0 ? '✓ Mi Posición' : 'Colocar' }}
                      </span>
                    </button>
                  }
                  @if (isRevealed() && isMyTurn()) {
                    @if (isSlotCorrect(0, myCards)) {
                      <span class="slot-result-badge correct-badge">✓ Correcto</span>
                    } @else if (selectedSlot() === 0) {
                      <span class="slot-result-badge fail-badge">✗ Falló</span>
                    }
                  }
                </div>
              }

              @for (card of myCards; track card.id; let cIdx = $index) {
                <!-- RANURA 0: Antes de la primera carta -->
                @if (cIdx === 0) {
                  <div
                    class="timeline-slot-interstice"
                    [class.slot-active-chosen]="selectedSlot() === 0"
                    [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(0, myCards)"
                  >
                    @if (isMyTurn() && !isRevealed()) {
                      <button
                        type="button"
                        class="btn-slot-place-song"
                        [class.active-placement]="selectedSlot() === 0"
                        (click)="selectMySlot(0)"
                        [title]="getSlotRangeDescription(0, myCards)"
                      >
                        <span class="material-symbols-outlined">
                          {{ selectedSlot() === 0 ? 'check_circle' : 'playlist_add' }}
                        </span>
                        <span class="slot-btn-label">
                          {{ selectedSlot() === 0 ? '✓ Mi Posición' : 'Colocar' }}
                        </span>
                      </button>
                    }
                    @if (isRevealed() && isMyTurn()) {
                      @if (isSlotCorrect(0, myCards)) {
                        <span class="slot-result-badge correct-badge">✓ Correcto</span>
                      } @else if (selectedSlot() === 0) {
                        <span class="slot-result-badge fail-badge">✗ Falló</span>
                      }
                    }
                  </div>
                }

                <!-- Carta Hitster de mi línea de tiempo -->
                <div
                  class="hitster-card-item"
                  [title]="(card.title || 'Canción') + ' - ' + (card.artist || '') + ' (' + card.year + ')'"
                >
                  <div class="card-vinyl-rim"></div>
                  <div class="card-content-wrap">
                    <div class="card-badge-row">
                      <span class="card-num-pill">
                        {{ card.cardId ? '#' + card.cardId : (cIdx + 1) + 'ª' }}
                      </span>
                      @if (card.appleMusicUrl || card.spotifyUrl) {
                        <span class="card-has-audio-dot" title="Audio disponible">▶</span>
                      }
                    </div>
                    <div class="card-year-highlight">
                      {{ card.year }}
                    </div>
                    @if (card.title || card.artist) {
                      <div class="card-text-group">
                        @if (card.title) {
                          <strong class="card-song-title" [title]="card.title">{{ card.title }}</strong>
                        }
                        @if (card.artist) {
                          <span class="card-song-artist" [title]="card.artist">{{ card.artist }}</span>
                        }
                      </div>
                    }
                  </div>
                </div>

                <!-- RANURA cIdx + 1: Entre cartas o después de la última carta -->
                <div
                  class="timeline-slot-interstice"
                  [class.slot-active-chosen]="selectedSlot() === cIdx + 1"
                  [class.slot-revealed-correct]="isRevealed() && isSlotCorrect(cIdx + 1, myCards)"
                >
                  @if (isMyTurn() && !isRevealed()) {
                    <button
                      type="button"
                      class="btn-slot-place-song"
                      [class.active-placement]="selectedSlot() === cIdx + 1"
                      (click)="selectMySlot(cIdx + 1)"
                      [title]="getSlotRangeDescription(cIdx + 1, myCards)"
                    >
                      <span class="material-symbols-outlined">
                        {{ selectedSlot() === cIdx + 1 ? 'check_circle' : 'playlist_add' }}
                      </span>
                      <span class="slot-btn-label">
                        {{ selectedSlot() === cIdx + 1 ? '✓ Mi Posición' : 'Colocar' }}
                      </span>
                    </button>
                  }
                  @if (isRevealed() && isMyTurn()) {
                    @if (isSlotCorrect(cIdx + 1, myCards)) {
                      <span class="slot-result-badge correct-badge">✓ Correcto</span>
                    } @else if (selectedSlot() === cIdx + 1) {
                      <span class="slot-result-badge fail-badge">✗ Falló</span>
                    }
                  }
                </div>
              }

              <!-- Ranuras pendientes para completar la meta de cartas -->
              @for (slot of mySlots; track slot) {
                <div
                  class="hitster-card-slot-placeholder"
                  title="Ranura {{ slot }}ª pendiente"
                >
                  <span class="slot-badge">{{ slot }}ª</span>
                  <span class="slot-add-icon material-symbols-outlined">music_note</span>
                  <span class="slot-hint">Pendiente</span>
                </div>
              }
            </div>
          </div>
        </section>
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

    /* DJ Modal Timeline Box */
    .dj-modal-timeline-box {
      background: var(--color-surface);
      border: 1px solid rgba(236, 72, 153, 0.35);
      border-radius: var(--radius-lg);
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    :host-context([data-theme='light']) .dj-modal-timeline-box {
      background: #fdf2f8;
      border-color: rgba(236, 72, 153, 0.4);
    }

    .dj-modal-timeline-box.rival-timeline-box {
      border-color: rgba(239, 68, 68, 0.4);
    }

    .dj-timeline-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }

    .dj-timeline-title-left {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .timeline-mini-icon {
      font-size: 20px;
      color: #ec4899;
    }

    .dj-timeline-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--color-text-primary);
    }

    .dj-timeline-title strong {
      color: #ec4899;
    }

    .dj-timeline-meta-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .dj-timeline-count-badge {
      font-size: 11px;
      font-weight: 700;
      color: var(--color-text-secondary);
      background: var(--color-surface-container);
      padding: 3px 10px;
      border-radius: var(--radius-full);
      border: 1px solid var(--color-border-subtle);
    }

    .btn-close-rival-view {
      background: transparent;
      border: none;
      color: var(--color-text-secondary);
      cursor: pointer;
      display: flex;
      align-items: center;
      padding: 2px;
      border-radius: var(--radius-sm);
    }

    .btn-close-rival-view:hover {
      color: var(--color-text-primary);
    }

    /* Riel horizontal con scroll suave */
    .dj-timeline-cards-track {
      width: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      padding-top: 4px;
      padding-bottom: 8px;
      -webkit-overflow-scrolling: touch;
    }

    .timeline-cards-scroll {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: max-content;
      padding: 4px 2px;
    }

    /* Ranura Intersticial */
    .timeline-slot-interstice {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-width: 90px;
      max-width: 96px;
      min-height: 136px;
      height: 136px;
      padding: 6px 4px;
      border-radius: var(--radius-md);
      background: rgba(255, 255, 255, 0.04);
      border: 1px dashed rgba(255, 255, 255, 0.15);
      transition: all 0.2s ease;
      flex-shrink: 0;
      box-sizing: border-box;
    }

    :host-context([data-theme='light']) .timeline-slot-interstice {
      background: rgba(0, 0, 0, 0.02);
      border-color: rgba(0, 0, 0, 0.12);
    }

    .timeline-slot-interstice.slot-active-chosen {
      background: rgba(6, 182, 212, 0.12);
      border: 2px solid #06b6d4;
      box-shadow: 0 0 12px rgba(6, 182, 212, 0.35);
    }

    .timeline-slot-interstice.slot-revealed-correct {
      background: rgba(16, 185, 129, 0.15);
      border: 2px solid #10b981;
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.45);
    }

    /* Botón Colocar Canción */
    .btn-slot-place-song {
      width: 100%;
      min-height: 42px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--color-border-subtle);
      background: var(--color-surface);
      color: var(--color-text-primary);
      font-size: 11px;
      font-weight: 700;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      transition: all 0.2s ease;
      padding: 4px 2px;
    }

    .btn-slot-place-song .material-symbols-outlined {
      font-size: 18px;
      color: #06b6d4;
    }

    .btn-slot-place-song:hover:not(:disabled) {
      border-color: #06b6d4;
      transform: translateY(-1px);
    }

    .btn-slot-place-song.active-placement {
      background: #06b6d4;
      border-color: #06b6d4;
      color: #ffffff;
      box-shadow: 0 2px 8px rgba(6, 182, 212, 0.4);
      font-weight: 800;
    }

    .btn-slot-place-song.active-placement .material-symbols-outlined {
      color: #ffffff;
    }

    /* Botones de Desafío */
    .btn-slot-challenge {
      width: 100%;
      min-height: 36px;
      border-radius: var(--radius-sm);
      border: 1px solid rgba(245, 158, 11, 0.35);
      background: rgba(245, 158, 11, 0.12);
      color: #f59e0b;
      font-size: 10px;
      font-weight: 800;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      transition: all 0.2s ease;
      padding: 4px 2px;
    }

    .btn-slot-challenge .material-symbols-outlined {
      font-size: 16px;
    }

    .btn-slot-challenge:hover:not(:disabled) {
      background: rgba(245, 158, 11, 0.25);
      border-color: #f59e0b;
      transform: translateY(-1px);
    }

    .btn-slot-challenge:disabled {
      opacity: 0.3;
      cursor: not-allowed;
      border-color: transparent;
      background: transparent;
      color: var(--color-text-secondary);
    }

    .btn-slot-challenged {
      width: 100%;
      min-height: 36px;
      border-radius: var(--radius-sm);
      border: 1px solid #f59e0b;
      background: #f59e0b;
      color: #000000;
      font-size: 10px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
      cursor: pointer;
      padding: 2px 4px;
      box-shadow: 0 2px 6px rgba(245, 158, 11, 0.35);
    }

    .btn-slot-challenged .remove-icon {
      font-size: 12px;
      opacity: 0.7;
    }

    .challenger-coin {
      font-size: 12px;
    }

    .challenger-name {
      max-width: 54px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Badges de resultado */
    .slot-result-badge {
      font-size: 9px;
      font-weight: 800;
      padding: 2px 4px;
      border-radius: var(--radius-sm);
      text-align: center;
      width: 100%;
    }

    .slot-result-badge.correct-badge {
      background: #10b981;
      color: #ffffff;
    }

    .slot-result-badge.fail-badge {
      background: #ef4444;
      color: #ffffff;
    }

    /* Tarjeta Hitster (hitster-card-item) */
    .hitster-card-item {
      width: 130px;
      min-width: 130px;
      min-height: 136px;
      height: 136px;
      background: radial-gradient(circle at 50% 0%, #1f1f2e 0%, #12121a 100%);
      border: 2px solid #ec4899;
      border-radius: var(--radius-lg);
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(236, 72, 153, 0.25);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
      flex-shrink: 0;
      box-sizing: border-box;
    }

    :host-context([data-theme='light']) .hitster-card-item {
      background: radial-gradient(circle at 50% 0%, #ffffff 0%, #f4f4f8 100%);
      border-color: #ec4899;
      box-shadow: 0 4px 12px rgba(236, 72, 153, 0.15);
    }

    .card-vinyl-rim {
      position: absolute;
      top: -24px;
      right: -24px;
      width: 60px;
      height: 60px;
      border-radius: 50%;
      border: 1px dashed rgba(236, 72, 153, 0.25);
      pointer-events: none;
    }

    .card-content-wrap {
      display: flex;
      flex-direction: column;
      height: 100%;
      justify-content: space-between;
      gap: 2px;
      position: relative;
      z-index: 1;
      box-sizing: border-box;
    }

    .card-badge-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }

    .card-num-pill {
      font-size: 9px;
      font-weight: 800;
      color: #8b5cf6;
      background: rgba(139, 92, 246, 0.15);
      padding: 1px 5px;
      border-radius: var(--radius-sm);
    }

    .card-has-audio-dot {
      font-size: 8px;
      color: #10b981;
    }

    .card-year-highlight {
      font-size: 24px;
      font-weight: 900;
      line-height: 1;
      color: #ffffff;
      text-shadow: 0 2px 8px rgba(236, 72, 153, 0.6);
      text-align: center;
      margin: 2px 0;
      letter-spacing: -0.5px;
    }

    :host-context([data-theme='light']) .card-year-highlight {
      color: #ec4899;
      text-shadow: none;
    }

    .card-text-group {
      display: flex;
      flex-direction: column;
      gap: 2px;
      text-align: center;
      width: 100%;
    }

    .card-song-title {
      font-size: 11px;
      font-weight: 800;
      color: var(--color-text-primary);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.25;
      text-align: center;
      word-break: break-word;
    }

    .card-song-artist {
      font-size: 10px;
      color: var(--color-text-secondary);
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
      text-align: center;
      word-break: break-word;
    }

    /* Ranura pendiente (hitster-card-slot-placeholder) */
    .hitster-card-slot-placeholder {
      width: 90px;
      min-width: 90px;
      height: 136px;
      border: 2px dashed rgba(236, 72, 153, 0.35);
      border-radius: var(--radius-lg);
      background: rgba(236, 72, 153, 0.04);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      flex-shrink: 0;
      box-sizing: border-box;
      transition: all 0.15s ease;
      padding: 6px;
    }

    :host-context([data-theme='light']) .hitster-card-slot-placeholder {
      border-color: rgba(236, 72, 153, 0.4);
      background: rgba(236, 72, 153, 0.05);
    }

    .slot-badge {
      font-size: 10px;
      font-weight: 800;
      color: #8b5cf6;
      background: rgba(139, 92, 246, 0.15);
      padding: 2px 6px;
      border-radius: var(--radius-sm);
    }

    .slot-add-icon {
      font-size: 22px;
      color: rgba(236, 72, 153, 0.5);
    }

    .slot-hint {
      font-size: 10px;
      color: var(--color-text-secondary);
      font-weight: 600;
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
    this.showRivalView.update((v) => !v);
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
