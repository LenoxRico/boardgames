import { Component, Type, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatchManagerService } from '../../core/services/match-manager.service';
import { GameRegistryService } from '../../core/services/game-registry.service';

@Component({
  selector: 'app-match-live',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="match-live-page">
      @if (match(); as m) {
        @if (gameDefinition(); as game) {
          @if (loadError()) {
            <div class="error-card">
              <span class="material-symbols-outlined error-icon">cloud_off</span>
              <h3>Error al cargar el juego</h3>
              <p>{{ loadError() }}</p>
              <button type="button" class="btn-back" (click)="retryLoad()">Reintentar</button>
            </div>
          } @else if (loadedScorer(); as scorerComp) {
            <!-- Dynamic Lazy-Loaded Game Scorer Injection -->
            <ng-container
              *ngComponentOutlet="scorerComp; inputs: { match: m }"
            ></ng-container>
          } @else {
            <div class="loading-card">
              <span class="loading-spinner"></span>
              <h3>Cargando {{ game.metadata.name }}...</h3>
              <p>Preparando el tablero y controles de partida.</p>
            </div>
          }
        } @else {
          <div class="error-card">
            <h3>Juego no reconocido</h3>
            <p>No se encontró el módulo para el juego "{{ m.gameId }}".</p>
            <a routerLink="/tabs/catalog" class="btn-back">Volver al Catálogo</a>
          </div>
        }
      } @else {
        <div class="error-card">
          <span class="material-symbols-outlined error-icon">search_off</span>
          <h3>Partida no encontrada</h3>
          <p>No se encontró ninguna partida activa o guardada con el ID proporcionado.</p>
          <a routerLink="/tabs/catalog" class="btn-back">Ir al Catálogo</a>
        </div>
      }
    </div>
  `,
  styles: [`
    .match-live-page {
      padding: var(--space-md);
      max-width: 900px;
      margin: 0 auto;
    }

    .error-card,
    .loading-card {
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
    }

    .error-icon {
      font-size: 48px;
      color: var(--color-warning);
    }

    .error-card h3,
    .loading-card h3 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: var(--color-text-primary);
    }

    .error-card p,
    .loading-card p {
      margin: 0;
      color: var(--color-text-secondary);
      font-size: 14px;
    }

    .btn-back {
      padding: 10px 20px;
      border: none;
      cursor: pointer;
      border-radius: var(--radius-md);
      background: var(--color-primary);
      color: var(--color-on-primary);
      text-decoration: none;
      font-weight: 700;
      font-size: 14px;
    }

    .loading-spinner {
      width: 36px;
      height: 36px;
      border: 3px solid rgba(148, 163, 184, 0.25);
      border-top-color: var(--color-primary);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `],
})
export class MatchLiveComponent {
  private route = inject(ActivatedRoute);
  private matchManager = inject(MatchManagerService);
  private registry = inject(GameRegistryService);

  readonly match = this.matchManager.currentMatch;
  readonly loadedScorer = signal<Type<any> | null>(null);
  readonly loadError = signal<string | null>(null);

  private loadedGameId: string | null = null;
  private activeLoadToken = 0;

  readonly gameDefinition = computed(() => {
    const m = this.match();
    if (!m) return null;
    return this.registry.getGame(m.gameId) || null;
  });

  constructor() {
    this.route.params.subscribe((params) => {
      const matchId = params['matchId'];
      if (matchId) {
        this.matchManager.loadMatch(matchId);
      }
    });

    effect(() => {
      const game = this.gameDefinition();
      if (!game) {
        this.loadedGameId = null;
        this.loadedScorer.set(null);
        this.loadError.set(null);
        return;
      }
      if (this.loadedGameId === game.metadata.id && this.loadedScorer()) {
        return;
      }
      this.resolveScorer(game.metadata.id, game.scorerComponent, game.loadScorerComponent);
    });
  }

  retryLoad(): void {
    const game = this.gameDefinition();
    if (!game) return;
    this.loadedGameId = null;
    this.resolveScorer(game.metadata.id, game.scorerComponent, game.loadScorerComponent);
  }

  private async resolveScorer(
    gameId: string,
    eagerComp?: Type<any>,
    loader?: () => Promise<Type<any>>
  ): Promise<void> {
    const token = ++this.activeLoadToken;
    this.loadError.set(null);

    if (eagerComp) {
      this.loadedGameId = gameId;
      this.loadedScorer.set(eagerComp);
      return;
    }

    if (!loader) {
      this.loadedScorer.set(null);
      this.loadError.set('No hay un marcador configurado para este juego.');
      return;
    }

    this.loadedScorer.set(null);
    try {
      const comp = await loader();
      if (token !== this.activeLoadToken) return;
      this.loadedGameId = gameId;
      this.loadedScorer.set(comp);
    } catch (err) {
      if (token !== this.activeLoadToken) return;
      console.error(`Error loading scorer for ${gameId}:`, err);
      this.loadError.set('No se pudo cargar el módulo del juego. Verifica tu conexión e intenta de nuevo.');
    }
  }
}
