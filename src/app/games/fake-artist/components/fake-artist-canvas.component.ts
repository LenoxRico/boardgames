import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FakeArtistPoint,
  FakeArtistStroke,
  compactStrokePoints,
} from '../fake-artist.engine';

@Component({
  selector: 'app-fake-artist-canvas',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      class="canvas-shell"
      [class.can-draw]="interactive && !lockedOut"
      [style.--active-color]="strokeColor"
    >
      <div class="canvas-aspect">
        <canvas
          #drawCanvas
          class="shared-canvas"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp($event)"
          (pointercancel)="onPointerUp($event)"
        ></canvas>

        @if (interactive && !lockedOut && !isDrawing && strokes.length === 0) {
          <div class="canvas-empty-hint">
            <span class="hint-dot" [style.background]="strokeColor"></span>
            <span>Dibuja tu 1er trazo continuo aquí</span>
          </div>
        }

        @if (badgeText) {
          <div class="canvas-corner-badge" [style.background]="strokeColor">
            {{ badgeText }}
          </div>
        }
      </div>

      @if (interactive && !lockedOut) {
        <div class="canvas-footer-hint">
          <span class="color-swatch" [style.background]="strokeColor"></span>
          <span>1 solo trazo continuo — al soltar, termina tu turno</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .canvas-shell {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 100%;
    }

    .canvas-aspect {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 3;
      max-height: 400px;
      border-radius: var(--radius-xl);
      overflow: hidden;
      background:
        radial-gradient(rgba(15, 23, 42, 0.06) 1px, transparent 1px),
        #fffdf9;
      background-size: 18px 18px;
      border: 3px solid var(--color-border-default);
      box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.06);
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    .canvas-shell.can-draw .canvas-aspect {
      border-color: var(--active-color, #a855f7);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--active-color, #a855f7) 28%, transparent);
    }

    .shared-canvas {
      width: 100%;
      height: 100%;
      display: block;
      touch-action: none;
      cursor: default;
    }

    .canvas-shell.can-draw .shared-canvas {
      cursor: crosshair;
    }

    .canvas-empty-hint {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 800;
      color: #64748b;
      pointer-events: none;
    }

    .hint-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }

    .canvas-corner-badge {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      pointer-events: none;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
    }

    .canvas-footer-hint {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
      color: var(--color-text-secondary);
    }

    .color-swatch {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
      flex-shrink: 0;
    }
  `],
})
export class FakeArtistCanvasComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('drawCanvas') canvasRef?: ElementRef<HTMLCanvasElement>;

  @Input() strokes: FakeArtistStroke[] = [];
  @Input() interactive = false;
  @Input() strokeColor = '#2563eb';
  @Input() badgeText = '';
  @Input() highlightPlayerId: string | null = null;

  @Output() strokeCompleted = new EventEmitter<FakeArtistPoint[]>();

  isDrawing = false;
  lockedOut = false;
  private activePoints: FakeArtistPoint[] = [];
  private resizeObserver?: ResizeObserver;
  private lastStrokeCount = 0;

  ngAfterViewInit(): void {
    this.setupCanvasSize();
    this.redrawAll();
    const el = this.canvasRef?.nativeElement;
    if (el && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.setupCanvasSize();
        this.redrawAll();
      });
      this.resizeObserver.observe(el);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['strokes']) {
      const nextCount = this.strokes?.length ?? 0;
      if (nextCount !== this.lastStrokeCount) {
        this.lastStrokeCount = nextCount;
      }
      this.redrawAll();
    }
    if (changes['interactive'] && this.interactive) {
      // Se libera el bloqueo cuando inicia un nuevo turno interactivo
      this.lockedOut = false;
    }
    if (changes['highlightPlayerId']) {
      this.redrawAll();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  /** Permite desbloquear manualmente (ej. al cambiar de jugador en el mismo dispositivo) */
  resetTurnLock(): void {
    this.lockedOut = false;
    this.isDrawing = false;
    this.activePoints = [];
  }

  private setupCanvasSize(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }

  private getNormalizedPoint(event: PointerEvent): FakeArtistPoint | null {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = ((event.clientX - rect.left) / rect.width) * 1000;
    const y = ((event.clientY - rect.top) / rect.height) * 1000;
    return {
      x: Math.max(0, Math.min(1000, x)),
      y: Math.max(0, Math.min(1000, y)),
    };
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.interactive || this.lockedOut || this.isDrawing) return;
    const pt = this.getNormalizedPoint(event);
    if (!pt) return;
    this.isDrawing = true;
    this.activePoints = [pt];
    const el = event.currentTarget as Element;
    try {
      el.setPointerCapture(event.pointerId);
    } catch {}
    this.redrawAll();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.isDrawing) return;
    const pt = this.getNormalizedPoint(event);
    if (!pt) return;
    const prev = this.activePoints[this.activePoints.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 4) return;
    this.activePoints.push(pt);
    this.redrawAll();
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    const el = event.currentTarget as Element;
    try {
      el.releasePointerCapture(event.pointerId);
    } catch {}

    const pts = compactStrokePoints(this.activePoints, 90);
    this.activePoints = [];

    if (pts.length > 0) {
      // Exactamente 1 trazo continuo por turno: bloqueamos hasta que pase el turno
      this.lockedOut = true;
      this.strokeCompleted.emit(pts);
    }
    this.redrawAll();
  }

  private redrawAll(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    if (w === 0 || h === 0) return;

    ctx.clearRect(0, 0, w, h);
    const lineWidth = Math.max(4, Math.min(w, h) * 0.014);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPolyline = (points: FakeArtistPoint[], color: string, alpha = 1, width = lineWidth) => {
      if (!points || points.length === 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;

      if (points.length === 1) {
        const px = (points[0].x / 1000) * w;
        const py = (points[0].y / 1000) * h;
        ctx.beginPath();
        ctx.arc(px, py, width / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      ctx.beginPath();
      ctx.moveTo((points[0].x / 1000) * w, (points[0].y / 1000) * h);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo((points[i].x / 1000) * w, (points[i].y / 1000) * h);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const s of this.strokes || []) {
      const isDimmed = !!this.highlightPlayerId && s.playerId !== this.highlightPlayerId;
      const isHighlighted = !!this.highlightPlayerId && s.playerId === this.highlightPlayerId;
      drawPolyline(
        s.points,
        s.color,
        isDimmed ? 0.25 : 1,
        isHighlighted ? lineWidth * 1.35 : lineWidth
      );
    }

    if (this.activePoints.length > 0) {
      drawPolyline(this.activePoints, this.strokeColor, 1, lineWidth);
    }
  }
}
