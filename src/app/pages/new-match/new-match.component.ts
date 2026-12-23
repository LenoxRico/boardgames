import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { GameRegistryService } from '../../core/services/game-registry.service';
import { StorageService } from '../../core/services/storage.service';
import { MatchManagerService } from '../../core/services/match-manager.service';
import { GameDefinition, GameConfigOption } from '../../core/models/game.interface';

@Component({
  selector: 'app-new-match',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  template: `
    <div class="new-match-page">
      @if (selectedGame(); as game) {
        <div
          class="match-setup-card"
          [style.background-image]="game.metadata.theme?.gradient"
        >
          @if (game.metadata.theme?.bgImageUrl; as bg) {
            <div
              class="card-thematic-art"
              [style.background-image]="'url(' + bg + ')'"
            ></div>
          }

          <!-- Encabezado de Juego -->
          <div class="game-header">
            <div class="game-badge-icon">
              <span class="game-emoji">{{ game.metadata.emoji }}</span>
            </div>
            <div>
              <span class="setup-tag">Configurar Partida</span>
              <h2 class="game-title">{{ game.metadata.name }}</h2>
              <span class="game-limits">
                {{ game.metadata.minPlayers }} a {{ game.metadata.maxPlayers }} jugadores •
                {{ game.metadata.victoryType === 'lowest_score' ? 'Menor puntaje gana' : 'Mayor puntaje gana' }}
              </span>
            </div>
          </div>

          <!-- Banner de Acceso a Sala Remota si el juego soporta salas -->
          @if (game.metadata.id === 'hitster' || game.metadata.id === 'impostor' || game.metadata.id === 'wavelength' || game.metadata.id === 'fake-artist' || game.metadata.id === 'big-lie' || game.metadata.id === 'twenty-questions' || game.metadata.id === 'stop' || game.metadata.id === 'quick-trivia' || game.metadata.id === 'codenames' || game.metadata.id === 'taboo' || game.metadata.id === 'broken-phone' || game.metadata.id === 'guess-who') {
            <div class="join-room-promo-card">
              <div class="promo-icon-badge">
                <span class="material-symbols-outlined">cell_tower</span>
              </div>
              <div class="promo-content">
                <h3 class="promo-title">¿Vas a unirte a una mesa en marcha?</h3>
                <p class="promo-subtitle">
                  Si otro jugador ya creó la sala en su dispositivo, entra aquí con tu móvil para participar.
                </p>
              </div>
              <a routerLink="/match/join" [queryParams]="{ game: game.metadata.id }" class="btn-join-promo">
                <span>Unirse a Sala</span>
                <span class="btn-beta-tag">BETA</span>
                <span class="material-symbols-outlined">arrow_forward</span>
              </a>
            </div>
          }

          <!-- SECCIÓN 1: Jugadores -->
          <div class="setup-section">
            <div class="section-title-row">
              <h3 class="section-title">
                <span class="material-symbols-outlined">group</span>
                Jugadores en Mesa ({{ players().length }})
              </h3>
              <span class="player-count-badge" [class.valid-count]="isPlayerCountValid()">
                Min {{ game.metadata.minPlayers }} - Max {{ game.metadata.maxPlayers }}
              </span>
            </div>

            <!-- Sugerencias de jugadores recientes -->
            @if (recentSuggestions().length > 0) {
              <div class="recent-players-bar">
                <span class="recent-label">Recientes:</span>
                <div class="recent-chips">
                  @for (name of recentSuggestions(); track name) {
                    <button
                      type="button"
                      class="recent-chip"
                      (click)="addPlayerName(name)"
                      [disabled]="hasPlayer(name) || players().length >= game.metadata.maxPlayers"
                    >
                      <span>+ {{ name }}</span>
                    </button>
                  }
                </div>
              </div>
            }

            <!-- Input para añadir jugador -->
            <div class="add-player-row">
              <input
                type="text"
                class="player-input"
                [(ngModel)]="newPlayerName"
                placeholder="Nombre del jugador..."
                (keyup.enter)="addCurrentPlayer()"
                [disabled]="players().length >= game.metadata.maxPlayers"
              />
              <button
                type="button"
                class="btn-add-player"
                (click)="addCurrentPlayer()"
                [disabled]="!newPlayerName.trim() || players().length >= game.metadata.maxPlayers"
              >
                <span class="material-symbols-outlined">add</span>
                <span>Añadir</span>
              </button>
            </div>

            <!-- Lista de jugadores añadidos -->
            <div class="players-grid">
              @for (player of players(); track player; let idx = $index) {
                <div class="player-item" [class.dealer-item]="dealerIndex() === idx">
                  <div class="player-left">
                    <button
                      type="button"
                      class="dealer-crown-btn"
                      [class.active-dealer]="dealerIndex() === idx"
                      (click)="setDealerIndex(idx)"
                      title="Asignar como repartidor inicial"
                    >
                      👑
                    </button>
                    <span class="player-order-badge">{{ idx + 1 }}</span>
                    <span class="player-list-name">{{ player }}</span>
                    @if (dealerIndex() === idx) {
                      <span class="dealer-label">Reparte 1º</span>
                    }
                  </div>

                  <button
                    type="button"
                    class="btn-remove-player"
                    (click)="removePlayer(idx)"
                    title="Eliminar jugador"
                  >
                    <span class="material-symbols-outlined">close</span>
                  </button>
                </div>
              }
            </div>
          </div>

          <!-- SECCIÓN 2: Opciones de Juego Dinámicas -->
          <div class="setup-section">
            <h3 class="section-title">
              <span class="material-symbols-outlined">tune</span>
              Opciones de Partida
            </h3>

            <div class="config-options-list">
              @for (opt of game.configOptions; track opt.key) {
                @if (isOptionVisible(opt)) {
                  <div class="config-item" [class.config-item-column]="opt.type === 'select'">
                    <div class="config-text">
                      <span class="config-label">{{ opt.label }}</span>
                      @if (opt.description) {
                        <span class="config-desc">{{ opt.description }}</span>
                      }
                    </div>

                    <div class="config-control" [class.config-control-full]="opt.type === 'select'">
                      @if (opt.type === 'boolean') {
                        <label class="switch">
                          <input
                            type="checkbox"
                            [checked]="configValues()[opt.key]"
                            (change)="setBooleanConfig(opt.key, $event)"
                          />
                          <span class="slider"></span>
                        </label>
                      } @else if (opt.type === 'number') {
                        <div class="number-input-stepper">
                          <button
                            type="button"
                            class="stepper-btn"
                            (click)="adjustNumberConfig(opt.key, -1, opt.min)"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            inputmode="numeric"
                            class="stepper-val tabular-nums"
                            [attr.min]="opt.min ?? null"
                            [attr.max]="opt.max ?? null"
                            [value]="configValues()[opt.key]"
                            (input)="onNumberConfigInput(opt.key, $event)"
                            (blur)="normalizeNumberConfig(opt.key, $event, opt.min, opt.max, opt.defaultValue)"
                            (keyup.enter)="onNumberConfigEnter($event)"
                            [attr.aria-label]="opt.label"
                          />
                          <button
                            type="button"
                            class="stepper-btn"
                            (click)="adjustNumberConfig(opt.key, 1, opt.max)"
                          >
                            +
                          </button>
                        </div>
                      } @else if (opt.type === 'select') {
                        <select
                          class="config-select-control"
                          [value]="configValues()[opt.key]"
                          (change)="setSelectConfig(opt.key, $event)"
                        >
                          @for (choice of opt.options; track choice.value) {
                            <option [value]="choice.value">
                              {{ choice.label }}
                            </option>
                          }
                        </select>
                      }
                    </div>
                  </div>
                }
              }
            </div>
          </div>

          <!-- Botón de Inicio de Partida -->
          <div class="actions-footer">
            @if (game.metadata.id === 'stop' || game.metadata.id === 'broken-phone' || game.metadata.id === 'guess-who') {
              <button
                type="button"
                class="btn-create-remote-room"
                [disabled]="!isPlayerCountValid()"
                (click)="startMatchWithRemoteRoom()"
              >
                <span class="material-symbols-outlined">cell_tower</span>
                <span>Crear Sala Privada ({{ players().length }} Jugadores)</span>
                <span class="btn-beta-tag">BETA</span>
              </button>
              <p class="room-only-note">
                {{
                  game.metadata.id === 'broken-phone'
                    ? '📞 Teléfono Descompuesto requiere cadenas privadas simultáneas: cada jugador necesita su móvil unido a la sala.'
                    : game.metadata.id === 'guess-who'
                      ? '🕵️‍♀️ Adivina el Personaje mantiene el tablero y personaje secreto oculto: requiere sala privada.'
                      : '🛑 Stop es simultáneo y contrarreloj: requiere que cada jugador se una desde su propio móvil mediante sala privada.'
                }}
              </p>
            } @else {
              <button
                type="button"
                class="btn-start-match"
                [disabled]="!isPlayerCountValid()"
                (click)="startMatch()"
              >
                <span class="material-symbols-outlined">play_circle</span>
                <span>Comenzar Partida ({{ players().length }} Jugadores)</span>
              </button>

              @if (game.metadata.id === 'hitster' || game.metadata.id === 'impostor' || game.metadata.id === 'wavelength' || game.metadata.id === 'fake-artist' || game.metadata.id === 'big-lie' || game.metadata.id === 'twenty-questions' || game.metadata.id === 'quick-trivia' || game.metadata.id === 'codenames' || game.metadata.id === 'taboo') {
                <div class="actions-separator">
                  <span>- o -</span>
                </div>

                <button
                  type="button"
                  class="btn-create-remote-room"
                  [disabled]="!isPlayerCountValid()"
                  (click)="startMatchWithRemoteRoom()"
                >
                  <span class="material-symbols-outlined">cell_tower</span>
                  <span>Crear Sala ({{ players().length }} Jugadores)</span>
                  <span class="btn-beta-tag">BETA</span>
                </button>
              }
            }
          </div>
        </div>
      } @else {
        <div class="not-found-card">
          <p>No se encontró el juego seleccionado.</p>
          <a routerLink="/tabs/catalog" class="btn-back">Volver al Catálogo</a>
        </div>
      }
    </div>
  `,
  styles: [`
    .new-match-page {
      padding: var(--space-md);
      max-width: 800px;
      margin: 0 auto;
      padding-bottom: 90px;
    }

    .match-setup-card {
      position: relative;
      overflow: hidden;
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      border-radius: var(--radius-xl);
      padding: var(--space-md);
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    .card-thematic-art {
      position: absolute;
      top: 0;
      right: 0;
      width: 260px;
      height: 260px;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: top right;
      opacity: 0.6;
      pointer-events: none;
      z-index: 0;
      mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      -webkit-mask-image: radial-gradient(circle at 100% 0%, rgba(0, 0, 0, 1) 0%, transparent 85%);
      transition: opacity 0.2s ease;
    }

    :host-context([data-theme="light"]) .card-thematic-art {
      opacity: 0.6;
    }

    .game-header,
    .setup-section,
    .start-match-bar {
      position: relative;
      z-index: 1;
    }

    .game-header {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding-bottom: var(--space-md);
      border-bottom: 1px solid var(--color-border-subtle);
    }

    .join-room-promo-card {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(239, 68, 68, 0.15));
      border: 1px solid rgba(245, 158, 11, 0.4);
      border-radius: var(--radius-lg);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
      flex-wrap: wrap;
    }

    .promo-icon-badge {
      width: 46px;
      height: 46px;
      border-radius: var(--radius-md);
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      flex-shrink: 0;
    }

    .promo-icon-badge .material-symbols-outlined {
      font-size: 24px;
    }

    .promo-content {
      flex: 1;
      min-width: 220px;
    }

    .promo-title {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .promo-subtitle {
      margin: 2px 0 0;
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .btn-join-promo {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 9px 18px;
      border-radius: var(--radius-md);
      background: #f59e0b;
      color: #0f172a;
      text-decoration: none;
      font-size: 13px;
      font-weight: 800;
      transition: transform 0.2s, background 0.2s;
    }

    .btn-join-promo:hover {
      background: #fbbf24;
      transform: translateY(-1px);
    }

    .game-badge-icon {
      width: 52px;
      height: 52px;
      border-radius: var(--radius-lg);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .game-emoji {
      font-size: 30px;
    }

    .setup-tag {
      font-size: 11px;
      font-weight: 700;
      color: var(--color-primary);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .game-title {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .game-limits {
      font-size: 13px;
      color: var(--color-text-secondary);
    }

    .setup-section {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .section-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .section-title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--color-text-primary);
    }

    .player-count-badge {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      color: var(--color-text-muted);
    }

    .player-count-badge.valid-count {
      background: var(--color-success-bg);
      color: var(--color-success);
    }

    .recent-players-bar {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      overflow-x: auto;
      padding: 4px 0;
    }

    .recent-label {
      font-size: 12px;
      color: var(--color-text-muted);
      white-space: nowrap;
    }

    .recent-chips {
      display: flex;
      gap: 6px;
    }

    .recent-chip {
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-subtle);
      color: var(--color-primary);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }

    .recent-chip:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .add-player-row {
      display: flex;
      gap: var(--space-sm);
    }

    .player-input {
      flex: 1;
      min-height: 44px;
      padding: 0 var(--space-md);
      border-radius: var(--radius-md);
      background: var(--color-surface-container-high);
      border: 1px solid var(--color-border-default);
      color: var(--color-text-primary);
      font-size: 15px;
      font-family: inherit;
    }

    .player-input:focus {
      outline: none;
      border-color: var(--color-primary);
    }

    .btn-add-player {
      min-height: 44px;
      padding: 0 16px;
      border-radius: var(--radius-md);
      background: var(--color-primary-container);
      color: var(--color-primary);
      border: 1px solid var(--color-border-strong);
      font-weight: 700;
      font-size: 14px;
      display: flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
    }

    .btn-add-player:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .players-grid {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 4px;
    }

    .player-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-subtle);
    }

    .player-item.dealer-item {
      border-color: rgba(163, 206, 241, 0.4);
      background: rgba(39, 76, 119, 0.2);
    }

    .player-left {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
    }

    .dealer-crown-btn {
      background: transparent;
      border: none;
      font-size: 18px;
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.15s ease;
    }

    .dealer-crown-btn.active-dealer {
      opacity: 1;
      transform: scale(1.1);
    }

    .player-order-badge {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--color-surface-container-highest);
      color: var(--color-text-secondary);
      font-size: 11px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .player-list-name {
      font-size: 15px;
      font-weight: 600;
      color: var(--color-text-primary);
    }

    .dealer-label {
      font-size: 11px;
      padding: 1px 6px;
      border-radius: var(--radius-full);
      background: rgba(163, 206, 241, 0.2);
      color: var(--color-primary);
      font-weight: 700;
    }

    .btn-remove-player {
      background: transparent;
      border: none;
      color: var(--color-text-muted);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .btn-remove-player:hover {
      color: var(--color-danger);
    }

    .config-options-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .config-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: var(--space-sm) var(--space-md);
      background: var(--color-surface-container-high);
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-subtle);
    }

    .config-item.config-item-column {
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-sm);
    }

    .config-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .config-control-full {
      width: 100%;
    }

    .config-control-full .config-select-control {
      width: 100%;
      max-width: 100%;
      min-height: 44px;
    }

    .config-label {
      font-size: 14px;
      font-weight: 700;
      color: var(--color-text-primary);
    }

    .config-desc {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    /* Switch Style */
    .switch {
      position: relative;
      display: inline-block;
      width: 48px;
      height: 26px;
    }

    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    .slider {
      position: absolute;
      cursor: pointer;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: var(--color-surface-container-highest);
      transition: 0.2s;
      border-radius: 34px;
      border: 1px solid var(--color-border-subtle);
    }

    .slider:before {
      position: absolute;
      content: "";
      height: 18px;
      width: 18px;
      left: 3px;
      bottom: 3px;
      background-color: #ffffff;
      transition: 0.2s;
      border-radius: 50%;
    }

    input:checked + .slider {
      background-color: var(--color-primary);
    }

    input:checked + .slider:before {
      transform: translateX(22px);
      background-color: var(--color-on-primary);
    }

    .number-input-stepper {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      background: var(--color-surface-container);
      padding: 4px;
      border-radius: var(--radius-md);
      border: 1px solid var(--color-border-default);
    }

    .stepper-btn {
      width: 32px;
      height: 32px;
      border-radius: var(--radius-sm);
      background: var(--color-surface-container-highest);
      border: none;
      color: var(--color-text-primary);
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
    }

    .stepper-val {
      font-size: 16px;
      font-weight: 800;
      width: 52px;
      min-width: 38px;
      height: 32px;
      padding: 0 4px;
      text-align: center;
      color: var(--color-primary);
      background: transparent;
      border: 1px solid transparent;
      border-radius: var(--radius-sm);
      font-family: inherit;
      outline: none;
      -moz-appearance: textfield;
      appearance: textfield;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .stepper-val::-webkit-outer-spin-button,
    .stepper-val::-webkit-inner-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    .stepper-val:focus {
      border-color: var(--color-primary);
      background: var(--color-surface-container-high);
    }

    .config-select-control {
      min-height: 40px;
      padding: 6px 12px;
      border-radius: var(--radius-md);
      background: var(--color-surface-container);
      border: 1px solid var(--color-border-default);
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      max-width: 260px;
      cursor: pointer;
    }

    .actions-footer {
      padding-top: var(--space-sm);
    }

    .room-only-note {
      margin: 10px 0 0;
      font-size: 12px;
      color: var(--color-text-secondary);
      text-align: center;
      line-height: 1.4;
    }

    .btn-start-match {
      width: 100%;
      min-height: 50px;
      border-radius: var(--radius-lg);
      background: var(--color-primary);
      color: var(--color-on-primary);
      font-size: 16px;
      font-weight: 800;
      border: none;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-sm);
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(163, 206, 241, 0.35);
      transition: transform 0.1s ease;
    }

    .btn-start-match:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-start-match:not(:disabled):active {
      transform: scale(0.98);
    }

    .actions-separator {
      margin: 12px 0;
      text-align: center;
      font-size: 13px;
      font-weight: 800;
      color: var(--color-text-secondary);
      letter-spacing: 2px;
    }

    .btn-create-remote-room {
      width: 100%;
      min-height: 50px;
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, #f59e0b, #ef4444);
      color: #ffffff;
      font-size: 16px;
      font-weight: 800;
      border: none;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-sm);
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(245, 158, 11, 0.35);
      transition: transform 0.1s ease, opacity 0.2s;
    }

    .btn-create-remote-room:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-create-remote-room:not(:disabled):active {
      transform: scale(0.98);
    }

    .btn-beta-tag {
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.5px;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.25);
      color: #ffffff;
      text-transform: uppercase;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      margin-left: 6px;
    }

    .btn-create-remote-room .btn-beta-tag {
      background: rgba(255, 255, 255, 0.25);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.4);
    }

    .btn-join-promo .btn-beta-tag {
      background: #0f172a;
      color: #fbbf24;
      font-size: 9px;
    }
  `],
})
export class NewMatchComponent {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private registry = inject(GameRegistryService);
  private storage = inject(StorageService);
  private matchManager = inject(MatchManagerService);

  gameId = signal<string>('skull-king');
  players = signal<string[]>(['Lenox', 'Alejo']);
  dealerIndex = signal<number>(0);
  newPlayerName = '';
  configValues = signal<Record<string, any>>({});

  selectedGame = computed<GameDefinition | undefined>(() => {
    return this.registry.getGame(this.gameId());
  });

  recentSuggestions = computed<string[]>(() => {
    const recent = this.storage.recentPlayers();
    return recent.filter((name) => !this.players().includes(name)).slice(0, 8);
  });

  isPlayerCountValid = computed(() => {
    const game = this.selectedGame();
    if (!game) return false;
    const count = this.players().length;
    return count >= game.metadata.minPlayers && count <= game.metadata.maxPlayers;
  });

  constructor() {
    this.route.params.subscribe((params) => {
      const id = params['gameId'] || 'skull-king';
      this.gameId.set(id);
      this.initDefaultConfig();
    });
  }

  private initDefaultConfig(): void {
    const game = this.selectedGame();
    if (!game) return;

    const initialConfig: Record<string, any> = {};
    game.configOptions.forEach((opt) => {
      initialConfig[opt.key] = opt.defaultValue;
    });
    this.configValues.set(initialConfig);
  }

  hasPlayer(name: string): boolean {
    return this.players().includes(name.trim());
  }

  addPlayerName(name: string): void {
    const clean = name.trim();
    if (!clean || this.hasPlayer(clean)) return;

    const game = this.selectedGame();
    if (game && this.players().length >= game.metadata.maxPlayers) return;

    this.players.update((list) => [...list, clean]);
  }

  addCurrentPlayer(): void {
    if (!this.newPlayerName.trim()) return;
    this.addPlayerName(this.newPlayerName);
    this.newPlayerName = '';
  }

  removePlayer(index: number): void {
    this.players.update((list) => list.filter((_, idx) => idx !== index));
    if (this.dealerIndex() >= this.players().length) {
      this.dealerIndex.set(0);
    }
  }

  setDealerIndex(idx: number): void {
    this.dealerIndex.set(idx);
  }

  setBooleanConfig(key: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.configValues.update((cfg) => ({ ...cfg, [key]: checked }));
  }

  setSelectConfig(key: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.configValues.update((cfg) => ({ ...cfg, [key]: value }));
  }

  adjustNumberConfig(key: string, delta: number, boundary?: number): void {
    this.configValues.update((cfg) => {
      const cur = Number(cfg[key]) || 0;
      const next = cur + delta;
      if (boundary !== undefined) {
        if (delta < 0 && next < boundary) return cfg;
        if (delta > 0 && next > boundary) return cfg;
      }
      return { ...cfg, [key]: next };
    });
  }

  onNumberConfigInput(key: string, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    if (raw.trim() === '') return;
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      this.configValues.update((cfg) => ({ ...cfg, [key]: parsed }));
    }
  }

  normalizeNumberConfig(
    key: string,
    event: Event,
    min?: number,
    max?: number,
    defaultValue?: any
  ): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value.trim();
    const fallback = Number(defaultValue ?? min ?? 0);
    let val = raw === '' ? fallback : parseInt(raw, 10);
    if (Number.isNaN(val)) {
      val = fallback;
    }
    if (min !== undefined && val < min) val = min;
    if (max !== undefined && val > max) val = max;
    input.value = String(val);
    this.configValues.update((cfg) => ({ ...cfg, [key]: val }));
  }

  onNumberConfigEnter(event: Event): void {
    (event.target as HTMLInputElement).blur();
  }

  isOptionVisible(opt: GameConfigOption): boolean {
    if (opt.showIf) {
      return opt.showIf(this.configValues());
    }
    if (opt.dependsOn) {
      return this.configValues()[opt.dependsOn.key] === opt.dependsOn.value;
    }
    return true;
  }

  async startMatchWithRemoteRoom(): Promise<void> {
    await this.startMatch(true);
  }

  async startMatch(withRemoteRoom = false): Promise<void> {
    const game = this.selectedGame();
    if (!game || !this.isPlayerCountValid()) return;

    const playersList = this.players();
    const dealerPlayerName = playersList[this.dealerIndex()];

    // Asegurar que cualquier opción numérica quede dentro de sus límites [min, max]
    const sanitizedConfig = { ...this.configValues() };
    for (const opt of game.configOptions) {
      if (opt.type === 'number') {
        let val = Number(sanitizedConfig[opt.key]);
        if (Number.isNaN(val)) val = Number(opt.defaultValue ?? opt.min ?? 0);
        if (opt.min !== undefined && val < opt.min) val = opt.min;
        if (opt.max !== undefined && val > opt.max) val = opt.max;
        sanitizedConfig[opt.key] = val;
      }
    }

    const match = await this.matchManager.startNewMatch(
      game.metadata.id,
      playersList,
      sanitizedConfig
    );

    // Navigate to live scorer
    this.router.navigate(['/match/live', match.id], {
      queryParams: withRemoteRoom ? { createRoom: 'true' } : undefined,
    });
  }
}
