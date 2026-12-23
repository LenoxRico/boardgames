import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';

interface StrokePath {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

@Component({
  selector: 'app-broken-phone-canvas',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bp-canvas-shell">
      <div class="canvas-frame">
        <canvas
          #bpCanvas
          class="bp-canvas"
          width="320"
          height="240"
          (pointerdown)="onDown($event)"
          (pointermove)="onMove($event)"
          (pointerup)="onUp()"
          (pointercancel)="onUp()"
          (pointerleave)="onUp()"
        ></canvas>
      </div>

      @if (!disabled) {
        <div class="toolbar">
          <div class="palette">
            @for (c of colors; track c) {
              <button
                type="button"
                class="color-dot"
                [class.selected]="selectedColor === c"
                [class.eraser]="c === '#ffffff'"
                [style.background]="c"
                (click)="selectedColor = c"
                [attr.aria-label]="'Color ' + c"
              ></button>
            }
          </div>

          <div class="tool-actions">
            <button
              type="button"
              class="size-btn"
              [class.selected]="brushSize === 3"
              (click)="brushSize = 3"
              aria-label="Trazo fino"
            >
              <span class="dot sm"></span>
            </button>
            <button
              type="button"
              class="size-btn"
              [class.selected]="brushSize === 6"
              (click)="brushSize = 6"
              aria-label="Trazo medio"
            >
              <span class="dot md"></span>
            </button>
            <button
              type="button"
              class="size-btn"
              [class.selected]="brushSize === 12"
              (click)="brushSize = 12"
              aria-label="Trazo grueso"
            >
              <span class="dot lg"></span>
            </button>
            <button type="button" class="action-btn" (click)="undo()" aria-label="Deshacer">
              <span class="material-symbols-outlined">undo</span>
            </button>
            <button type="button" class="action-btn danger" (click)="clear()" aria-label="Borrar todo">
              <span class="material-symbols-outlined">delete</span>
            </button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .bp-canvas-shell { display: flex; flex-direction: column; gap: 10px; width: 100%; }
    .canvas-frame {
      width: 100%;
      aspect-ratio: 4 / 3;
      border-radius: 16px;
      overflow: hidden;
      background: #ffffff;
      border: 3px solid rgba(168, 85, 247, 0.55);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
    }
    .bp-canvas {
      width: 100%;
      height: 100%;
      display: block;
      touch-action: none;
      cursor: crosshair;
      background: #ffffff;
    }
    .toolbar { display: flex; flex-direction: column; gap: 8px; }
    .palette { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
    .color-dot {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.25);
      cursor: pointer;
      transition: transform 0.12s;
    }
    .color-dot.eraser { border-color: #94a3b8; }
    .color-dot.selected { transform: scale(1.2); border-color: #fbbf24; box-shadow: 0 0 0 2px #fbbf24; }
    .tool-actions { display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; }
    .size-btn, .action-btn {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--color-border-default);
      background: var(--color-surface-container-high);
      color: var(--color-text-primary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .size-btn.selected { border-color: #a855f7; background: rgba(168, 85, 247, 0.25); }
    .action-btn.danger { color: #fb7185; }
    .dot { border-radius: 50%; background: var(--color-text-primary); display: block; }
    .dot.sm { width: 6px; height: 6px; }
    .dot.md { width: 10px; height: 10px; }
    .dot.lg { width: 16px; height: 16px; }
  `],
})
export class BrokenPhoneCanvasComponent implements AfterViewInit {
  @ViewChild('bpCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @Input() disabled = false;
  @Output() drawingChanged = new EventEmitter<boolean>();

  readonly colors = [
    '#0f172a',
    '#ef4444',
    '#3b82f6',
    '#10b981',
    '#f59e0b',
    '#a855f7',
    '#92400e',
    '#ffffff',
  ];

  selectedColor = '#0f172a';
  brushSize = 6;

  private strokes: StrokePath[] = [];
  private activeStroke: StrokePath | null = null;
  private isDrawing = false;

  ngAfterViewInit(): void {
    this.redraw();
  }

  private getPoint(event: PointerEvent): { x: number; y: number } {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  onDown(event: PointerEvent): void {
    if (this.disabled) return;
    event.preventDefault();
    const canvas = this.canvasRef.nativeElement;
    canvas.setPointerCapture?.(event.pointerId);
    const pt = this.getPoint(event);
    this.isDrawing = true;
    this.activeStroke = {
      color: this.selectedColor,
      width: this.selectedColor === '#ffffff' ? Math.max(12, this.brushSize * 2) : this.brushSize,
      points: [pt],
    };
    this.strokes.push(this.activeStroke);
    this.redraw();
    this.drawingChanged.emit(true);
  }

  onMove(event: PointerEvent): void {
    if (!this.isDrawing || !this.activeStroke || this.disabled) return;
    event.preventDefault();
    const pt = this.getPoint(event);
    const last = this.activeStroke.points[this.activeStroke.points.length - 1];
    const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
    if (dist < 2) return;
    this.activeStroke.points.push(pt);
    this.redraw();
  }

  onUp(): void {
    this.isDrawing = false;
    this.activeStroke = null;
  }

  undo(): void {
    if (this.strokes.length === 0) return;
    this.strokes.pop();
    this.redraw();
    this.drawingChanged.emit(this.strokes.length > 0);
  }

  clear(): void {
    this.strokes = [];
    this.activeStroke = null;
    this.redraw();
    this.drawingChanged.emit(false);
  }

  hasDrawing(): boolean {
    return this.strokes.length > 0;
  }

  /**
   * Exporta una imagen JPEG ligera (320x240) ideal para sincronizar varias cadenas en Firestore.
   */
  exportDataUrl(): string {
    this.redraw();
    return this.canvasRef.nativeElement.toDataURL('image/jpeg', 0.45);
  }

  private redraw(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of this.strokes) {
      if (s.points.length === 0) continue;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      }
    }
  }
}
