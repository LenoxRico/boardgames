import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  WAVELENGTH_BANDS,
  clampDialValue,
  dialValueToAngle,
} from '../wavelength.engine';

interface WedgeLabelPos {
  text: string;
  x: number;
  y: number;
}

@Component({
  selector: 'app-wavelength-dial',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="wavelength-dial-wrap" [class.is-revealed]="isRevealed" [class.is-interactive]="interactive">
      <!-- Etiquetas de los extremos opuestos -->
      <div class="spectrum-labels-row">
        <div class="spectrum-pill left-pill">
          <span class="arrow-icon">←</span>
          <span class="label-text">{{ leftLabel }}</span>
        </div>
        <div class="spectrum-pill right-pill">
          <span class="label-text">{{ rightLabel }}</span>
          <span class="arrow-icon">→</span>
        </div>
      </div>

      <!-- Semicírculo SVG interactivo -->
      <div class="dial-svg-stage">
        <svg
          #dialSvg
          viewBox="0 0 400 232"
          class="dial-svg"
          [class.draggable]="interactive"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp($event)"
          (pointercancel)="onPointerUp($event)"
          role="img"
          [attr.aria-label]="'Dial de ' + leftLabel + ' a ' + rightLabel"
        >
          <defs>
            <clipPath [attr.id]="clipId">
              <path d="M 25 202 A 175 175 0 0 1 375 202 Z" />
            </clipPath>

            <linearGradient [attr.id]="shutterGradId" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#1e3a8a" />
              <stop offset="50%" stop-color="#1e293b" />
              <stop offset="100%" stop-color="#312e81" />
            </linearGradient>

            <filter [attr.id]="glowId" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <!-- Anillo exterior decorativo -->
          <path
            d="M 17 202 A 183 183 0 0 1 383 202"
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            stroke-width="2"
            stroke-dasharray="6,6"
          />

          <!-- Fondo del semicírculo -->
          <path
            d="M 25 202 A 175 175 0 0 1 375 202 Z"
            fill="#f1f5f9"
            stroke="#334155"
            stroke-width="4"
          />

          <!-- Marcas sutiles de escala (cada 10%) -->
          @for (tick of scaleTicks; track tick.v) {
            <line
              [attr.x1]="tick.x1"
              [attr.y1]="tick.y1"
              [attr.x2]="tick.x2"
              [attr.y2]="tick.y2"
              stroke="rgba(15, 23, 42, 0.16)"
              stroke-width="1.5"
            />
          }

          <!-- CAPA INTERIOR: Zonas de puntuación (2 - 3 - 4 - 3 - 2) recortadas al semicírculo -->
          <g [attr.clip-path]="'url(#' + clipId + ')'">
            @if (targetValue !== null && (showTarget || isRevealed)) {
              <!-- Banda 2 puntos (Amarillo) -->
              <path
                [attr.d]="getWedgePath(targetValue - twoHalf, targetValue + twoHalf, 175)"
                fill="#facc15"
              />
              <!-- Banda 3 puntos (Naranja) -->
              <path
                [attr.d]="getWedgePath(targetValue - threeHalf, targetValue + threeHalf, 175)"
                fill="#fb923c"
              />
              <!-- Banda 4 puntos (Cian / Centro exacto) -->
              <path
                [attr.d]="getWedgePath(targetValue - fourHalf, targetValue + fourHalf, 175)"
                fill="#06b6d4"
                [attr.filter]="isRevealed && lastPoints === 4 ? 'url(#' + glowId + ')' : null"
              />

              <!-- Etiquetas numéricas 4 / 3 / 2 -->
              @for (lbl of wedgeLabels; track $index) {
                <text
                  [attr.x]="lbl.x"
                  [attr.y]="lbl.y"
                  text-anchor="middle"
                  dominant-baseline="middle"
                  font-family="system-ui, sans-serif"
                  font-size="15"
                  font-weight="900"
                  fill="#0f172a"
                >
                  {{ lbl.text }}
                </text>
              }
            }

            <!-- Cortina / Pantalla giratoria con animación al revelar -->
            <g
              class="dial-shutter"
              [class.shutter-open]="showTarget || isRevealed"
              [attr.fill]="'url(#' + shutterGradId + ')'"
            >
              <!-- Cubre todo el semicírculo con ligero margen -->
              <path d="M 15 202 A 185 185 0 0 1 385 202 L 200 202 Z" />
              <!-- Líneas de frecuencia decorativas en la cortina -->
              <path
                d="M 55 202 A 145 145 0 0 1 345 202"
                fill="none"
                stroke="#38bdf8"
                stroke-opacity="0.22"
                stroke-width="2"
                stroke-dasharray="8,6"
              />
              <path
                d="M 95 202 A 105 105 0 0 1 305 202"
                fill="none"
                stroke="#a78bfa"
                stroke-opacity="0.24"
                stroke-width="2"
              />
              <text
                x="200"
                y="112"
                text-anchor="middle"
                font-family="system-ui, sans-serif"
                font-size="16"
                font-weight="900"
                fill="#93c5fd"
                letter-spacing="2"
                opacity="0.8"
              >
                OBJETIVO OCULTO
              </text>
              <text
                x="200"
                y="140"
                text-anchor="middle"
                font-family="system-ui, sans-serif"
                font-size="24"
                font-weight="900"
                fill="#ffffff"
                opacity="0.65"
              >
                ? ? ?
              </text>
            </g>
          </g>

          <!-- Borde de la base -->
          <line x1="20" y1="202" x2="380" y2="202" stroke="#334155" stroke-width="5" stroke-linecap="round" />

          <!-- Indicador opcional de lados Izquierda / Derecha para contra-predicción -->
          @if (showLeftRightHint && !isRevealed) {
            <g class="lr-hint-badges">
              <text x="86" y="182" text-anchor="middle" font-size="13" font-weight="900" fill="#38bdf8">
                ← IZQ
              </text>
              <text x="314" y="182" text-anchor="middle" font-size="13" font-weight="900" fill="#fb923c">
                DER →
              </text>
            </g>
          }

          <!-- Aguja móvil roja -->
          @if (showNeedle) {
            <g
              class="dial-needle-group"
              [class.is-dragging]="isDragging"
              [style.transform]="'rotate(' + needleAngle + 'deg)'"
            >
              <line
                x1="200"
                y1="202"
                x2="200"
                y2="29"
                stroke="#ef4444"
                stroke-width="7"
                stroke-linecap="round"
              />
              <circle cx="200" cy="34" r="9" fill="#ef4444" stroke="#ffffff" stroke-width="2.5" />
            </g>
          }

          <!-- Eje central del dial -->
          <circle cx="200" cy="202" r="24" fill="#0f172a" stroke="#ef4444" stroke-width="5" />
          <circle cx="200" cy="202" r="8" fill="#ef4444" />
        </svg>

        <!-- Badge flotante de puntaje al revelar -->
        @if (isRevealed && lastPoints !== null) {
          <div
            class="reveal-score-badge"
            [class.pts-4]="lastPoints === 4"
            [class.pts-3]="lastPoints === 3"
            [class.pts-2]="lastPoints === 2"
            [class.pts-0]="lastPoints === 0"
          >
            {{ lastPoints === 0 ? '0 pts' : '+' + lastPoints + ' pts' }}
          </div>
        }
      </div>

      <!-- Slider táctil de precisión cuando el dial es interactivo -->
      @if (interactive) {
        <div class="dial-slider-control">
          <input
            type="range"
            min="0"
            max="100"
            step="0.5"
            class="dial-range-input"
            [value]="value"
            (input)="onSliderInput($event)"
            aria-label="Ajustar posición de la aguja"
          />
          <span class="drag-hint">Arrastra la aguja o usa la barra para afinar</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .wavelength-dial-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
    }

    .spectrum-labels-row {
      display: flex;
      align-items: stretch;
      justify-content: space-between;
      gap: 10px;
    }

    .spectrum-pill {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px 12px;
      border-radius: var(--radius-lg);
      font-size: 13px;
      font-weight: 800;
      line-height: 1.2;
      border: 1px solid var(--color-border-default);
    }

    .left-pill {
      background: linear-gradient(135deg, rgba(6, 182, 212, 0.22), rgba(59, 130, 246, 0.14));
      border-color: rgba(6, 182, 212, 0.5);
      color: var(--color-text-primary);
      justify-content: flex-start;
      text-align: left;
    }

    .right-pill {
      background: linear-gradient(135deg, rgba(249, 115, 22, 0.16), rgba(239, 68, 68, 0.22));
      border-color: rgba(249, 115, 22, 0.5);
      color: var(--color-text-primary);
      justify-content: flex-end;
      text-align: right;
    }

    .arrow-icon {
      font-size: 16px;
      font-weight: 900;
      opacity: 0.85;
      flex-shrink: 0;
    }

    .dial-svg-stage {
      position: relative;
      width: 100%;
      max-width: 440px;
      margin: 0 auto;
    }

    .dial-svg {
      width: 100%;
      height: auto;
      display: block;
      user-select: none;
      -webkit-user-select: none;
    }

    .dial-svg.draggable {
      touch-action: none;
      cursor: grab;
    }

    .dial-svg.draggable:active {
      cursor: grabbing;
    }

    .dial-shutter {
      transform-origin: 200px 202px;
      transform: rotate(0deg);
      transition: transform 0.85s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease;
    }

    .dial-shutter.shutter-open {
      transform: rotate(-182deg);
      opacity: 0;
      pointer-events: none;
    }

    .dial-needle-group {
      transform-origin: 200px 202px;
      transition: transform 0.12s ease-out;
    }

    .dial-needle-group.is-dragging {
      transition: none;
    }

    .reveal-score-badge {
      position: absolute;
      top: 6px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 16px;
      border-radius: var(--radius-full);
      font-size: 18px;
      font-weight: 900;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
      animation: popScore 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
      pointer-events: none;
    }

    .reveal-score-badge.pts-4 {
      background: #06b6d4;
      color: #082f49;
    }

    .reveal-score-badge.pts-3 {
      background: #fb923c;
      color: #431407;
    }

    .reveal-score-badge.pts-2 {
      background: #facc15;
      color: #422006;
    }

    .reveal-score-badge.pts-0 {
      background: #475569;
      color: #f8fafc;
    }

    @keyframes popScore {
      0% { transform: translateX(-50%) scale(0.4); opacity: 0; }
      100% { transform: translateX(-50%) scale(1); opacity: 1; }
    }

    .dial-slider-control {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 0 8px;
    }

    .dial-range-input {
      width: 100%;
      max-width: 380px;
      accent-color: #ef4444;
      height: 28px;
      cursor: pointer;
    }

    .drag-hint {
      font-size: 11px;
      color: var(--color-text-secondary);
      font-weight: 600;
    }
  `],
})
export class WavelengthDialComponent {
  @ViewChild('dialSvg') dialSvgRef?: ElementRef<SVGSVGElement>;

  @Input() leftLabel = 'Extremo A';
  @Input() rightLabel = 'Extremo B';
  @Input() value = 50;
  @Input() targetValue: number | null = null;
  @Input() showTarget = false;
  @Input() isRevealed = false;
  @Input() showNeedle = true;
  @Input() interactive = false;
  @Input() showLeftRightHint = false;
  @Input() lastPoints: number | null = null;

  @Output() valueChange = new EventEmitter<number>();
  @Output() dragEnd = new EventEmitter<number>();

  private readonly cx = 200;
  private readonly cy = 202;
  private readonly radius = 175;
  private static uidCounter = 0;

  readonly clipId = `wl-clip-${++WavelengthDialComponent.uidCounter}`;
  readonly shutterGradId = `wl-shutter-${WavelengthDialComponent.uidCounter}`;
  readonly glowId = `wl-glow-${WavelengthDialComponent.uidCounter}`;

  readonly fourHalf = WAVELENGTH_BANDS.FOUR_HALF_WIDTH;
  readonly threeHalf = WAVELENGTH_BANDS.THREE_HALF_WIDTH;
  readonly twoHalf = WAVELENGTH_BANDS.TWO_HALF_WIDTH;

  isDragging = false;

  readonly scaleTicks = [10, 20, 30, 40, 50, 60, 70, 80, 90].map((v) => {
    const p1 = this.polarToCartesian(v, 164);
    const p2 = this.polarToCartesian(v, 175);
    return { v, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  });

  get needleAngle(): number {
    return dialValueToAngle(this.value);
  }

  get wedgeLabels(): WedgeLabelPos[] {
    if (this.targetValue === null) return [];
    const t = this.targetValue;
    const candidates: { text: string; v: number }[] = [
      { text: '4', v: t },
      { text: '3', v: t - 7 },
      { text: '3', v: t + 7 },
      { text: '2', v: t - 14.2 },
      { text: '2', v: t + 14.2 },
    ];
    return candidates
      .filter((c) => c.v >= 2 && c.v <= 98)
      .map((c) => {
        const pt = this.polarToCartesian(c.v, 134);
        return { text: c.text, x: pt.x, y: pt.y };
      });
  }

  private polarToCartesian(val: number, r: number): { x: number; y: number } {
    const clamped = clampDialValue(val);
    const rad = ((100 - clamped) / 100) * Math.PI;
    return {
      x: Math.round((this.cx + r * Math.cos(rad)) * 100) / 100,
      y: Math.round((this.cy - r * Math.sin(rad)) * 100) / 100,
    };
  }

  getWedgePath(startVal: number, endVal: number, r: number = this.radius): string {
    const s = clampDialValue(startVal);
    const e = clampDialValue(endVal);
    if (e <= s) return '';
    const p1 = this.polarToCartesian(s, r);
    const p2 = this.polarToCartesian(e, r);
    return `M ${this.cx} ${this.cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y} Z`;
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.interactive) return;
    this.isDragging = true;
    const el = event.currentTarget as Element;
    try {
      el.setPointerCapture(event.pointerId);
    } catch {}
    this.updateFromPointer(event);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.interactive || !this.isDragging) return;
    this.updateFromPointer(event);
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.interactive || !this.isDragging) return;
    this.isDragging = false;
    const el = event.currentTarget as Element;
    try {
      el.releasePointerCapture(event.pointerId);
    } catch {}
    this.dragEnd.emit(this.value);
  }

  private updateFromPointer(event: PointerEvent): void {
    const svg = this.dialSvgRef?.nativeElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const svgX = ((event.clientX - rect.left) / rect.width) * 400;
    const svgY = ((event.clientY - rect.top) / rect.height) * 232;
    const dx = svgX - this.cx;
    const dy = this.cy - svgY; // positivo arriba

    let val: number;
    if (dy <= 0) {
      val = dx < 0 ? 0 : 100;
    } else {
      const rad = Math.atan2(dy, dx); // PI (izq) .. 0 (der)
      val = 100 - (rad / Math.PI) * 100;
    }

    const next = clampDialValue(val);
    if (next !== this.value) {
      this.value = next;
      this.valueChange.emit(next);
    }
  }

  onSliderInput(event: Event): void {
    const val = clampDialValue(parseFloat((event.target as HTMLInputElement).value));
    this.value = val;
    this.valueChange.emit(val);
    this.dragEnd.emit(val);
  }
}
