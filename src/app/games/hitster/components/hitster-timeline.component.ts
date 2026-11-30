import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HitsterTimelineCard, getValidSlotsForYear } from '../hitster.engine';

export type HitsterTimelineMode = 'dj-modal' | 'my-timeline' | 'challenge-rival';

@Component({
  selector: 'app-hitster-timeline',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="dj-modal-timeline-box"
      [class.rival-timeline-box]="mode === 'challenge-rival'"
      [style.background-image]="themeGradient || null"
    >
      @if (themeBgUrl) {
        <div class="card-thematic-art" [style.background-image]="'url(' + themeBgUrl + ')'"></div>
      }

      <!-- Encabezado de la Línea de Tiempo -->
      <div class="dj-timeline-meta-row">
        <div class="dj-timeline-title-left">
          <span class="material-symbols-outlined timeline-mini-icon">
            {{ titleIcon || 'view_timeline' }}
          </span>
          <span class="dj-timeline-title">
            @if (title) {
              {{ title }}
              @if (playerName) {
                (<strong>{{ playerName }}</strong
                >)
              }
            } @else {
              Línea de Tiempo de <strong>{{ playerName || 'Jugador' }}</strong>
            }
          </span>
        </div>

        <div class="dj-timeline-meta-right">
          <span class="dj-timeline-count-badge">
            {{ cards.length }} / {{ targetCards }} cartas
          </span>

          @if (allowManualAdd && !isRevealed) {
            <button
              type="button"
              class="btn-quick-add-card"
              (click)="addCard.emit()"
              [title]="'Añadir carta manualmente a la línea de tiempo de ' + playerName"
            >
              <span class="material-symbols-outlined">add</span>
              <span>Añadir</span>
            </button>
          }

          @if (showCloseButton) {
            <button
              type="button"
              class="btn-close-timeline-view"
              (click)="close.emit()"
              title="Cerrar vista"
              aria-label="Cerrar"
            >
              <span class="material-symbols-outlined">close</span>
            </button>
          }
        </div>
      </div>

      <!-- Carrusel / Riel Horizontal de Cartas de Hitster -->
      <div class="timeline-cards-track dj-timeline-cards-track">
        <div class="timeline-cards-scroll">
          <!-- CASO 0 CARTAS: Ranura inicial 0 -->
          @if (cards.length === 0) {
            <ng-container
              *ngTemplateOutlet="intersticeSlot; context: { slotIdx: 0 }"
            ></ng-container>
          }

          <!-- BUCLE DE CARTAS CON RANURAS INTERSTICIALES -->
          @for (card of cards; track card.id; let cIdx = $index) {
            <!-- Ranura 0 antes de la primera carta -->
            @if (cIdx === 0) {
              <ng-container
                *ngTemplateOutlet="intersticeSlot; context: { slotIdx: 0 }"
              ></ng-container>
            }

            <!-- Carta Revelada de Hitster -->
            <div
              class="hitster-card-item"
              [class.is-clickable]="allowCardEdit"
              (click)="onCardClick(card)"
              [title]="
                (card.title || 'Canción') +
                ' - ' +
                (card.artist || '') +
                ' (' +
                card.year +
                ')' +
                (allowCardEdit ? ' • Toca para editar' : '')
              "
            >
              <div class="card-vinyl-rim"></div>
              <div class="card-content-wrap">
                <div class="card-badge-row">
                  <span class="card-num-pill">
                    {{ card.cardId ? '#' + card.cardId : cIdx + 1 + 'ª' }}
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

            <!-- Ranura cIdx + 1 posterior a cada carta -->
            <ng-container
              *ngTemplateOutlet="intersticeSlot; context: { slotIdx: cIdx + 1 }"
            ></ng-container>
          }

          <!-- Ranuras pendientes para completar la meta de cartas -->
          @for (slot of remainingSlots; track slot) {
            <div
              class="hitster-card-slot-placeholder"
              [class.is-clickable]="allowManualAdd"
              (click)="allowManualAdd ? addCard.emit() : null"
              [title]="
                'Ranura ' +
                slot +
                'ª pendiente' +
                (allowManualAdd ? ' • Toca para añadir carta' : '')
              "
            >
              <span class="slot-badge">{{ slot }}ª</span>
              <span class="slot-add-icon material-symbols-outlined">
                {{ allowManualAdd ? 'add' : 'music_note' }}
              </span>
              <span class="slot-hint">{{ allowManualAdd ? 'Vacía' : 'Pendiente' }}</span>
            </div>
          }
        </div>
      </div>
    </div>

    <!-- PLANTILLA REUTILIZABLE PARA RANURA INTERSTICIAL -->
    <ng-template #intersticeSlot let-slotIdx="slotIdx">
      <div
        class="timeline-slot-interstice"
        [class.slot-active-chosen]="activeSlot === slotIdx"
        [class.slot-revealed-correct]="isRevealed && isSlotCorrect(slotIdx)"
      >
        <!-- MODO 1: DJ MODAL (Master Scorer) -->
        @if (mode === 'dj-modal') {
          <!-- Botón Colocar Canción (Jugador Activo) -->
          <button
            type="button"
            class="btn-slot-place-song"
            [class.active-placement]="activeSlot === slotIdx"
            [disabled]="isRevealed"
            (click)="selectSlot.emit(slotIdx)"
            [title]="getSlotRangeDescription(slotIdx)"
          >
            <span class="material-symbols-outlined">
              {{ activeSlot === slotIdx ? 'check_circle' : 'playlist_add' }}
            </span>
            <span class="slot-btn-label">
              {{ activeSlot === slotIdx ? '✓ Mi Posición' : 'Colocar' }}
            </span>
          </button>

          <!-- Botón Desafío Hitster (Rivales) -->
          @if (slotChallenges[slotIdx]; as challengerName) {
            <button
              type="button"
              class="btn-slot-challenged"
              [disabled]="isRevealed"
              (click)="cancelChallenge.emit(slotIdx)"
              [title]="'Desafío de ' + challengerName + ' (Toca para retirar)'"
            >
              <span class="challenger-coin">🪙</span>
              <span class="challenger-name">{{ challengerName }}</span>
              @if (!isRevealed) {
                <span class="material-symbols-outlined remove-icon">close</span>
              }
            </button>
          } @else {
            <button
              type="button"
              class="btn-slot-challenge"
              [disabled]="
                isRevealed || activeSlot === null || activeSlot === slotIdx || !canChallenge
              "
              (click)="challengeSlot.emit(slotIdx)"
              [title]="getDjChallengeTooltip(slotIdx)"
            >
              <span class="material-symbols-outlined">crisis_alert</span>
              <span class="slot-btn-label">🪙 Desafiar</span>
            </button>
          }
        }

        <!-- MODO 2: MI LÍNEA DE TIEMPO (Remote Player Móvil) -->
        @else if (mode === 'my-timeline') {
          @if (isMyTurn && !isRevealed) {
            <button
              type="button"
              class="btn-slot-place-song"
              [class.active-placement]="activeSlot === slotIdx"
              (click)="selectSlot.emit(slotIdx)"
              [title]="getSlotRangeDescription(slotIdx)"
            >
              <span class="material-symbols-outlined">
                {{ activeSlot === slotIdx ? 'check_circle' : 'playlist_add' }}
              </span>
              <span class="slot-btn-label">
                {{ activeSlot === slotIdx ? '✓ Mi Posición' : 'Colocar' }}
              </span>
            </button>
          }
        }

        <!-- MODO 3: DESAFIAR AL RIVAL EN TURNO (Remote Player Móvil) -->
        @else if (mode === 'challenge-rival') {
          <!-- Si el rival activo eligió esta ranura, está bloqueada -->
          @if (activeSlot === slotIdx) {
            <div
              class="btn-slot-place-song active-placement"
              title="Posición elegida por el jugador en turno"
            >
              <span class="material-symbols-outlined">lock</span>
              <span class="slot-btn-label">🔒 {{ playerName }}</span>
            </div>
          }
          <!-- Si YO ya desafié aquí -->
          @else if (myChallengedSlot === slotIdx) {
            <button
              type="button"
              class="btn-slot-challenged"
              [disabled]="isRevealed"
              (click)="cancelChallenge.emit(slotIdx)"
              title="Tu desafío activo (Toca para retirar)"
            >
              <span class="challenger-coin">🪙</span>
              <span class="challenger-name">Mi Desafío</span>
              @if (!isRevealed) {
                <span class="material-symbols-outlined remove-icon">close</span>
              }
            </button>
          }
          <!-- Si OTRO rival ya desafió aquí -->
          @else if (slotChallenges[slotIdx]; as otherChallenger) {
            <div class="btn-slot-challenged other-rival" title="Ranura desafiada por otro rival">
              <span class="challenger-coin">🪙</span>
              <span class="challenger-name">{{ otherChallenger }}</span>
            </div>
          }
          <!-- Ranura libre para desafiar -->
          @else {
            <button
              type="button"
              class="btn-slot-challenge"
              [disabled]="isRevealed || !canChallenge || activeSlot === null"
              (click)="challengeSlot.emit(slotIdx)"
              [title]="getSlotRangeDescription(slotIdx)"
            >
              <span class="material-symbols-outlined">crisis_alert</span>
              <span class="slot-btn-label">🪙 Desafiar</span>
            </button>
          }
        }

        <!-- BADGES DE RESULTADO TRAS REVELAR LA CANCIÓN -->
        @if (isRevealed) {
          @if (isSlotCorrect(slotIdx)) {
            <span class="slot-result-badge correct-badge">✓ Correcto</span>
          } @else if (
            (mode === 'dj-modal' && activeSlot === slotIdx) ||
            (mode === 'my-timeline' && activeSlot === slotIdx) ||
            (mode === 'challenge-rival' && myChallengedSlot === slotIdx)
          ) {
            <span class="slot-result-badge fail-badge">✗ Falló</span>
          }
        }
      </div>
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
      }

      .dj-modal-timeline-box {
        position: relative;
        overflow: hidden;
        background: var(--color-surface);
        border: 1px solid rgba(236, 72, 153, 0.35);
        border-radius: var(--radius-lg);
        padding: 10px 14px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
        max-width: 100%;
        min-width: 0;
        box-sizing: border-box;
      }

      .dj-modal-timeline-box > * {
        position: relative;
        z-index: 1;
      }

      :host-context([data-theme='light']) .dj-modal-timeline-box {
        background: #fdf2f8;
        border-color: rgba(236, 72, 153, 0.4);
      }

      .dj-modal-timeline-box.rival-timeline-box {
        border-color: rgba(239, 68, 68, 0.45);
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

      /* Meta fila */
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

      .dj-modal-timeline-box.rival-timeline-box .timeline-mini-icon {
        color: #ef4444;
      }

      .dj-timeline-title {
        font-size: 13px;
        font-weight: 700;
        color: var(--color-text-primary);
      }

      .dj-timeline-title strong {
        color: #ec4899;
      }

      .dj-modal-timeline-box.rival-timeline-box .dj-timeline-title strong {
        color: #ef4444;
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

      .btn-quick-add-card {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 10px;
        border-radius: var(--radius-full);
        background: rgba(236, 72, 153, 0.15);
        border: 1px solid rgba(236, 72, 153, 0.4);
        color: #ec4899;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.2s ease;
      }

      .btn-quick-add-card:hover {
        background: rgba(236, 72, 153, 0.25);
        transform: translateY(-1px);
      }

      .btn-quick-add-card .material-symbols-outlined {
        font-size: 14px;
      }

      .btn-close-timeline-view {
        background: transparent;
        border: none;
        color: var(--color-text-secondary);
        cursor: pointer;
        display: flex;
        align-items: center;
        padding: 2px;
        border-radius: var(--radius-sm);
        transition: color 0.15s ease;
      }

      .btn-close-timeline-view:hover {
        color: var(--color-text-primary);
      }

      /* Riel horizontal */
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
        cursor: default;
      }

      .btn-slot-place-song.active-placement .material-symbols-outlined {
        color: #ffffff;
      }

      .slot-btn-label {
        font-size: 10px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 86px;
        text-align: center;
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

      .btn-slot-challenged.other-rival {
        cursor: default;
        opacity: 0.85;
        background: rgba(245, 158, 11, 0.3);
        color: #f59e0b;
        border-color: rgba(245, 158, 11, 0.5);
      }

      .btn-slot-challenged .remove-icon {
        font-size: 12px;
        opacity: 0.7;
      }

      .challenger-coin {
        font-size: 12px;
      }

      .challenger-name {
        max-width: 52px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      /* Badges de resultado tras revelar */
      .slot-result-badge {
        font-size: 9px;
        font-weight: 800;
        padding: 2px 4px;
        border-radius: var(--radius-sm);
        text-align: center;
        width: 100%;
        box-sizing: border-box;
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
        transition:
          transform 0.15s ease,
          box-shadow 0.15s ease;
        flex-shrink: 0;
        box-sizing: border-box;
      }

      .hitster-card-item.is-clickable {
        cursor: pointer;
      }

      :host-context([data-theme='light']) .hitster-card-item {
        background: radial-gradient(circle at 50% 0%, #ffffff 0%, #f4f4f8 100%);
        border-color: #ec4899;
        box-shadow: 0 4px 12px rgba(236, 72, 153, 0.15);
      }

      .hitster-card-item.is-clickable:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 16px rgba(236, 72, 153, 0.45);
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

      .hitster-card-slot-placeholder.is-clickable {
        cursor: pointer;
      }

      :host-context([data-theme='light']) .hitster-card-slot-placeholder {
        border-color: rgba(236, 72, 153, 0.4);
        background: rgba(236, 72, 153, 0.05);
      }

      .hitster-card-slot-placeholder.is-clickable:hover {
        border-color: #ec4899;
        background: rgba(236, 72, 153, 0.12);
        transform: translateY(-2px);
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
    `,
  ],
})
export class HitsterTimelineComponent {
  @Input({ required: true }) cards: HitsterTimelineCard[] = [];
  @Input() targetCards: number = 10;
  @Input() playerName: string = '';
  @Input() title: string = '';
  @Input() titleIcon: string = 'view_timeline';
  @Input() mode: HitsterTimelineMode = 'dj-modal';

  @Input() activeSlot: number | null = null;
  @Input() myChallengedSlot: number | null = null;
  @Input() slotChallenges: Record<number, string> = {};
  @Input() canChallenge: boolean = true;

  @Input() isRevealed: boolean = false;
  @Input() revealedYear: number | string | null = null;
  @Input() isMyTurn: boolean = true;

  @Input() allowManualAdd: boolean = false;
  @Input() allowCardEdit: boolean = false;
  @Input() showCloseButton: boolean = false;

  @Input() themeGradient?: string;
  @Input() themeBgUrl?: string;

  @Output() selectSlot = new EventEmitter<number>();
  @Output() challengeSlot = new EventEmitter<number>();
  @Output() cancelChallenge = new EventEmitter<number>();
  @Output() cardClick = new EventEmitter<HitsterTimelineCard>();
  @Output() addCard = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();

  get remainingSlots(): number[] {
    const remaining = Math.max(0, this.targetCards - this.cards.length);
    return Array.from({ length: remaining }, (_, i) => this.cards.length + i + 1);
  }

  getSlotRangeDescription(slotIndex: number): string {
    const n = this.cards.length;
    if (n === 0) return 'Única posición disponible';
    if (slotIndex === 0) {
      return `Antes de ${this.cards[0].year} (≤ ${this.cards[0].year})`;
    }
    if (slotIndex === n) {
      return `Después de ${this.cards[n - 1].year} (≥ ${this.cards[n - 1].year})`;
    }
    return `Entre ${this.cards[slotIndex - 1].year} y ${this.cards[slotIndex].year}`;
  }

  getDjChallengeTooltip(slotIndex: number): string {
    if (this.activeSlot === null) {
      return 'El jugador en turno debe colocar su carta primero';
    }
    if (this.activeSlot === slotIndex) {
      return 'No puedes desafiar en la posición elegida por el jugador en turno';
    }
    if (!this.canChallenge) {
      return 'Ningún rival tiene fichas disponibles para desafiar';
    }
    return 'Desafiar: apostar 1 ficha a que la canción pertenece aquí';
  }

  isSlotCorrect(slotIndex: number): boolean {
    if (!this.revealedYear) return false;
    let yearNum = 0;
    if (typeof this.revealedYear === 'number') {
      yearNum = this.revealedYear;
    } else {
      const match = String(this.revealedYear).match(/\b(19\d\d|20\d\d)\b/);
      if (match) yearNum = parseInt(match[1], 10);
    }
    if (!yearNum) return false;
    const valid = getValidSlotsForYear(this.cards, yearNum);
    return valid.has(slotIndex);
  }

  onCardClick(card: HitsterTimelineCard): void {
    if (this.allowCardEdit) {
      this.cardClick.emit(card);
    }
  }
}
