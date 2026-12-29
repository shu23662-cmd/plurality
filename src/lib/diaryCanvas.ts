import {
  DiaryPage,
  DiaryStroke,
  DiaryWashiTape,
  PageSide,
  PageTemplate,
  PenType,
} from '../types/plurality';
import { DiaryPageImage } from '../types/diaryCustomization';
import { PEN_OPTIONS } from './constants';

export const PAGE_TEX_WIDTH = 1024;
export const PAGE_TEX_HEIGHT = 1365;

// In-memory decoded image cache so WebGL page redraws never flicker or stall
const imageCache = new Map<string, HTMLImageElement>();

function getLoadedImage(dataUrl: string, onReady?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(dataUrl);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.onload = () => {
    onReady?.();
  };
  img.onerror = () => {
    imageCache.delete(dataUrl);
  };
  img.src = dataUrl;
  imageCache.set(dataUrl, img);
  return null;
}

function penStyle(penType: PenType, scale: number): { width: number; font: string } {
  const def = PEN_OPTIONS.find((p) => p.id === penType) || PEN_OPTIONS[0];
  if (penType === 'fineliner') {
    return {
      width: def.width * scale,
      font: `500 ${Math.round(30 * scale)}px "Plus Jakarta Sans", system-ui, sans-serif`,
    };
  }
  if (penType === 'brush') {
    return {
      width: def.width * scale,
      font: `700 ${Math.round(38 * scale)}px "Cormorant Garamond", Georgia, serif`,
    };
  }
  if (penType === 'dip') {
    return {
      width: def.width * scale,
      font: `italic 700 ${Math.round(37 * scale)}px "Cormorant Garamond", Georgia, serif`,
    };
  }
  return {
    width: def.width * scale,
    font: `600 ${Math.round(36 * scale)}px "Cormorant Garamond", Georgia, serif`,
  };
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxY: number,
) {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  let y = startY;

  for (let p = 0; p < paragraphs.length; p++) {
    const para = paragraphs[p];
    if (para.trim() === '') {
      y += lineHeight;
      if (y > maxY) return;
      continue;
    }

    const words = para.split(/\s+/);
    let line = '';
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const testLine = line ? `${line} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && line) {
        ctx.fillText(line, startX, y);
        y += lineHeight;
        if (y > maxY) return;
        line = word;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, startX, y);
      y += lineHeight;
      if (y > maxY) return;
    }
  }
}

function drawPageTemplate(
  ctx: CanvasRenderingContext2D,
  template: PageTemplate,
  W: number,
  H: number,
  scale: number,
  marginX: number,
  topHeaderY: number,
  lineSpacing: number,
) {
  if (template === 'blank') return;

  ctx.save();
  if (template === 'lined') {
    ctx.strokeStyle = 'rgba(130, 108, 76, 0.25)';
    ctx.lineWidth = Math.max(1, scale);
    for (let y = topHeaderY + 26 * scale; y <= H - 80 * scale; y += lineSpacing) {
      ctx.beginPath();
      ctx.moveTo(marginX, y);
      ctx.lineTo(W - marginX, y);
      ctx.stroke();
    }
    // Vertical margin rule
    ctx.strokeStyle = 'rgba(148, 86, 68, 0.24)';
    ctx.beginPath();
    ctx.moveTo(marginX + 6 * scale, 92 * scale);
    ctx.lineTo(marginX + 6 * scale, H - 74 * scale);
    ctx.stroke();
  } else if (template === 'dotted') {
    const step = 34 * scale;
    const startX = marginX + 10 * scale;
    const endX = W - marginX - 6 * scale;
    const startY = topHeaderY + 10 * scale;
    const endY = H - 78 * scale;
    ctx.fillStyle = 'rgba(116, 94, 66, 0.34)';
    for (let y = startY; y <= endY; y += step) {
      for (let x = startX; x <= endX; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.3, 1.8 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (template === 'grid') {
    const step = 34 * scale;
    const left = marginX;
    const right = W - marginX;
    const top = topHeaderY - 4 * scale;
    const bottom = H - 74 * scale;
    ctx.strokeStyle = 'rgba(122, 102, 74, 0.19)';
    ctx.lineWidth = Math.max(1, 0.9 * scale);
    for (let x = left; x <= right; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.stroke();
    }
    for (let y = top; y <= bottom; y += step) {
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }
    // Crisp outer border
    ctx.strokeStyle = 'rgba(122, 102, 74, 0.28)';
    ctx.strokeRect(left, top, right - left, bottom - top);
  } else if (template === 'planner') {
    const innerLeft = marginX;
    const innerRight = W - marginX;
    const innerW = innerRight - innerLeft;
    const colGap = 24 * scale;
    const colW = (innerW - colGap) * 0.5;
    const topY = topHeaderY - 4 * scale;

    // Top Focus section
    ctx.fillStyle = 'rgba(92, 70, 44, 0.72)';
    ctx.font = `600 ${Math.round(14 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.fillText('TODAY\'S FOCUS', innerLeft + 4 * scale, topY + 14 * scale);

    ctx.strokeStyle = 'rgba(130, 108, 76, 0.34)';
    ctx.lineWidth = Math.max(1, scale);
    for (let i = 0; i < 3; i++) {
      const cy = topY + 34 * scale + i * 38 * scale;
      ctx.strokeRect(innerLeft + 4 * scale, cy - 10 * scale, 16 * scale, 16 * scale);
      ctx.beginPath();
      ctx.moveTo(innerLeft + 30 * scale, cy + 7 * scale);
      ctx.lineTo(innerRight - 4 * scale, cy + 7 * scale);
      ctx.stroke();
    }

    // Two-column Schedule + Priorities / Gratitude
    const midTop = topY + 162 * scale;
    const bottomY = H - 84 * scale;

    // Schedule left column
    ctx.fillStyle = 'rgba(92, 70, 44, 0.72)';
    ctx.fillText('SCHEDULE', innerLeft + 4 * scale, midTop);
    const hours = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
    const rowStep = (bottomY - (midTop + 26 * scale)) / hours.length;
    ctx.font = `500 ${Math.round(13 * scale)}px "JetBrains Mono", monospace`;
    hours.forEach((hr, idx) => {
      const ry = midTop + 44 * scale + idx * rowStep;
      ctx.fillStyle = 'rgba(116, 94, 66, 0.65)';
      ctx.fillText(hr, innerLeft + 4 * scale, ry - 4 * scale);
      ctx.strokeStyle = 'rgba(130, 108, 76, 0.25)';
      ctx.beginPath();
      ctx.moveTo(innerLeft + 56 * scale, ry);
      ctx.lineTo(innerLeft + colW, ry);
      ctx.stroke();
    });

    // Vertical divider
    const divX = innerLeft + colW + colGap * 0.5;
    ctx.strokeStyle = 'rgba(142, 110, 52, 0.28)';
    ctx.beginPath();
    ctx.moveTo(divX, midTop - 10 * scale);
    ctx.lineTo(divX, bottomY);
    ctx.stroke();

    // Right column: Notes & Reflection box
    const rx = innerLeft + colW + colGap;
    ctx.fillStyle = 'rgba(92, 70, 44, 0.72)';
    ctx.font = `600 ${Math.round(14 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillText('NOTES & REFLECTION', rx + 4 * scale, midTop);

    ctx.strokeStyle = 'rgba(130, 108, 76, 0.24)';
    for (let ry = midTop + 34 * scale; ry <= bottomY - 12 * scale; ry += 38 * scale) {
      ctx.beginPath();
      ctx.moveTo(rx + 4 * scale, ry);
      ctx.lineTo(innerRight - 4 * scale, ry);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWashiTapeStrip(
  ctx: CanvasRenderingContext2D,
  tape: DiaryWashiTape,
  W: number,
  H: number,
  scale: number,
  selected: boolean,
) {
  const len = tape.length * W;
  const thick = tape.width * W;
  const halfL = len * 0.5;
  const halfT = thick * 0.5;

  ctx.save();
  ctx.translate(tape.x * W, tape.y * H);
  ctx.rotate(tape.rotation);

  // Subtle torn-edge path helper
  const buildPath = () => {
    ctx.beginPath();
    // Top edge
    ctx.moveTo(-halfL, -halfT);
    ctx.lineTo(halfL, -halfT);
    // Right jagged torn edge
    const teeth = 6;
    for (let i = 1; i < teeth; i++) {
      const py = -halfT + (i / teeth) * thick;
      const jitter = ((i * 37) % 3 === 0 ? 4.5 : -2.5) * scale;
      ctx.lineTo(halfL + jitter, py);
    }
    ctx.lineTo(halfL, halfT);
    // Bottom edge
    ctx.lineTo(-halfL, halfT);
    // Left jagged torn edge
    for (let i = teeth - 1; i >= 1; i--) {
      const py = -halfT + (i / teeth) * thick;
      const jitter = ((i * 29) % 3 === 0 ? -4.5 : 2.5) * scale;
      ctx.lineTo(-halfL + jitter, py);
    }
    ctx.closePath();
  };

  // Gentle paper lift shadow
  ctx.save();
  ctx.shadowColor = 'rgba(30, 22, 14, 0.22)';
  ctx.shadowBlur = 7 * scale;
  ctx.shadowOffsetY = 2.5 * scale;
  buildPath();
  ctx.fillStyle = tape.color;
  ctx.globalAlpha = 0.82;
  ctx.fill();
  ctx.restore();

  // Clip interior for procedural washi pattern
  ctx.save();
  buildPath();
  ctx.clip();

  // Translucent rice-paper sheen
  ctx.fillStyle = 'rgba(255, 250, 240, 0.14)';
  ctx.fillRect(-halfL - 6 * scale, -halfT, len + 12 * scale, thick * 0.45);

  if (tape.pattern === 'stripe') {
    ctx.strokeStyle = 'rgba(255, 250, 238, 0.46)';
    ctx.lineWidth = 4 * scale;
    for (let sx = -halfL - thick; sx < halfL + thick; sx += 14 * scale) {
      ctx.beginPath();
      ctx.moveTo(sx, -halfT - 4 * scale);
      ctx.lineTo(sx + thick * 0.7, halfT + 4 * scale);
      ctx.stroke();
    }
  } else if (tape.pattern === 'plaid') {
    ctx.fillStyle = 'rgba(255, 248, 234, 0.22)';
    for (let sx = -halfL; sx < halfL; sx += 22 * scale) {
      ctx.fillRect(sx, -halfT, 6 * scale, thick);
    }
    ctx.fillRect(-halfL, -halfT + thick * 0.28, len, 5 * scale);
    ctx.fillRect(-halfL, -halfT + thick * 0.66, len, 4 * scale);
  } else if (tape.pattern === 'dots') {
    ctx.fillStyle = 'rgba(255, 250, 238, 0.58)';
    const step = 16 * scale;
    for (let dx = -halfL + 6 * scale; dx < halfL; dx += step) {
      ctx.beginPath();
      ctx.arc(dx, -thick * 0.18, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(dx + step * 0.5, thick * 0.2, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tape.pattern === 'botanical') {
    ctx.strokeStyle = 'rgba(248, 246, 235, 0.62)';
    ctx.fillStyle = 'rgba(248, 246, 235, 0.42)';
    ctx.lineWidth = 1.6 * scale;
    for (let bx = -halfL + 14 * scale; bx < halfL; bx += 36 * scale) {
      ctx.beginPath();
      ctx.moveTo(bx - 12 * scale, thick * 0.14);
      ctx.quadraticCurveTo(bx, -thick * 0.08, bx + 14 * scale, -thick * 0.16);
      ctx.stroke();
      for (const lx of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.ellipse(bx + lx * scale, (lx % 2 === 0 ? -4 : 4) * scale, 4.5 * scale, 2.1 * scale, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (tape.pattern === 'stars') {
    ctx.fillStyle = '#EED492';
    for (let sx = -halfL + 16 * scale; sx < halfL - 8 * scale; sx += 28 * scale) {
      const sy = ((Math.round(sx) % 2 === 0 ? -1 : 1) * thick * 0.16);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5 * scale);
      ctx.lineTo(sx + 1.8 * scale, sy - 1.5 * scale);
      ctx.lineTo(sx + 5 * scale, sy);
      ctx.lineTo(sx + 1.8 * scale, sy + 1.5 * scale);
      ctx.lineTo(sx, sy + 5 * scale);
      ctx.lineTo(sx - 1.8 * scale, sy + 1.5 * scale);
      ctx.lineTo(sx - 5 * scale, sy);
      ctx.lineTo(sx - 1.8 * scale, sy - 1.5 * scale);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();

  // Selection highlight in Washi Tape edit mode
  if (selected) {
    ctx.save();
    buildPath();
    ctx.strokeStyle = '#C9A45C';
    ctx.lineWidth = Math.max(2, 2.5 * scale);
    ctx.setLineDash([6 * scale, 4 * scale]);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function renderDiaryPageToCanvas(
  canvas: HTMLCanvasElement,
  page: DiaryPage | null,
  side: PageSide,
  strokes: DiaryStroke[],
  activeLiveStroke?: { penType: PenType; inkColor: string; width: number; points: number[] } | null,
  mirrorPageNumber?: number,
  options?: {
    images?: DiaryPageImage[];
    washiTapes?: DiaryWashiTape[];
    selectedTapeId?: string | null;
    resolution?: 'high' | 'smooth';
    onImageReady?: () => void;
    eraserCursor?: { x: number; y: number; radius: number } | null;
  },
) {
  const W = options?.resolution === 'smooth' ? 768 : PAGE_TEX_WIDTH;
  const H = options?.resolution === 'smooth' ? 1024 : PAGE_TEX_HEIGHT;
  const scale = W / 768;

  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 1. Warm matte archival paper base
  const grad = ctx.createLinearGradient(side === 'left' ? W : 0, 0, side === 'left' ? 0 : W, 0);
  grad.addColorStop(0, '#D6CAB3'); // spine gutter shadow
  grad.addColorStop(0.08, '#EAE0CC');
  grad.addColorStop(0.84, '#EFE7D6');
  grad.addColorStop(1, '#E2D7C1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle paper fiber grain
  ctx.fillStyle = 'rgba(110, 88, 56, 0.032)';
  for (let i = 0; i < 720; i++) {
    const x = (i * 197 * scale) % W;
    const y = (i * 353 * scale) % H;
    ctx.fillRect(x, y, (2 + (i % 3)) * scale, Math.max(1, scale));
  }

  // 2. Selected Page Template (Lined, Blank, Dotted, Grid, Daily Planner)
  const marginX = 68 * scale;
  const topHeaderY = 128 * scale;
  const lineSpacing = 44 * scale;
  const template: PageTemplate = page
    ? (side === 'left' ? page.leftTemplate : page.rightTemplate) || 'lined'
    : 'lined';
  drawPageTemplate(ctx, template, W, H, scale, marginX, topHeaderY, lineSpacing);

  // Stroke helper
  const drawStroke = (s: { penType: PenType; inkColor: string; width: number; points: number[] }) => {
    const pts = s.points;
    if (pts.length < 2) return;
    const isHL = s.penType === 'highlighter';
    const def = PEN_OPTIONS.find((p) => p.id === s.penType) || PEN_OPTIONS[0];

    ctx.save();
    ctx.strokeStyle = s.inkColor;
    if (isHL) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.56;
      ctx.lineWidth = s.width * 1.45 * scale;
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
    } else {
      ctx.globalAlpha = Math.max(0.85, def.opacity);
      ctx.lineWidth = s.width * 1.65 * scale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    ctx.beginPath();
    ctx.moveTo(pts[0] * W, pts[1] * H);
    if (pts.length === 2) {
      ctx.lineTo(pts[0] * W + 0.5, pts[1] * H + 0.5);
    } else {
      for (let i = 2; i < pts.length - 2; i += 2) {
        const xc = ((pts[i] + pts[i + 2]) * 0.5) * W;
        const yc = ((pts[i + 1] + pts[i + 3]) * 0.5) * H;
        ctx.quadraticCurveTo(pts[i] * W, pts[i + 1] * H, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 2] * W, pts[pts.length - 1] * H);
    }
    ctx.stroke();
    ctx.restore();
  };

  // 3. Translucent Highlighter Pass (underneath typed prose & photos so ink stays razor-sharp!)
  for (let i = 0; i < strokes.length; i++) {
    if (strokes[i].pageSide === side && strokes[i].penType === 'highlighter') {
      drawStroke(strokes[i]);
    }
  }
  if (activeLiveStroke && activeLiveStroke.penType === 'highlighter') {
    drawStroke(activeLiveStroke);
  }

  if (page) {
    // Header metadata
    ctx.save();
    ctx.fillStyle = 'rgba(72, 56, 38, 0.92)';
    ctx.font = `600 ${Math.round(21 * scale)}px "JetBrains Mono", monospace`;
    const displayNum =
      mirrorPageNumber ?? (side === 'left' ? page.pageNumber * 2 - 1 : page.pageNumber * 2);
    if (side === 'left') {
      ctx.textAlign = 'left';
      ctx.fillText(page.dateLabel || `Spread ${page.pageNumber}`, marginX + 12 * scale, 84 * scale);
      ctx.textAlign = 'right';
      ctx.fillText(String(displayNum), W - marginX, 84 * scale);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(page.title || 'Journal Entry', marginX + 12 * scale, 84 * scale);
      ctx.textAlign = 'right';
      ctx.fillText(String(displayNum), W - marginX, 84 * scale);
    }

    // Brass header rule
    ctx.strokeStyle = 'rgba(142, 110, 52, 0.65)';
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(marginX, 100 * scale);
    ctx.lineTo(W - marginX, 100 * scale);
    ctx.stroke();

    // 4. Polaroid pasted photos / PDFs (behind pen ink so users can annotate photos!)
    const pageImages = (options?.images || []).filter(
      (img) => img.pageId === page.id && img.side === side,
    );
    pageImages.forEach((pImg) => {
      const el = getLoadedImage(pImg.dataUrl, options?.onImageReady);
      if (!el) return;
      const drawW = pImg.width * W;
      const aspect = el.naturalHeight / Math.max(1, el.naturalWidth);
      const drawH = Math.min(H * 0.56, drawW * aspect);
      const pad = 12 * scale;
      const bottomPad = pImg.caption ? 34 * scale : 18 * scale;
      ctx.save();
      ctx.translate(pImg.x * W, pImg.y * H);
      ctx.rotate(pImg.rotation);

      // Soft lifted Polaroid shadow
      ctx.shadowColor = 'rgba(32, 24, 16, 0.28)';
      ctx.shadowBlur = 14 * scale;
      ctx.shadowOffsetY = 6 * scale;
      ctx.fillStyle = '#FAF6EE';
      ctx.fillRect(-drawW / 2 - pad, -drawH / 2 - pad, drawW + pad * 2, drawH + pad + bottomPad);

      ctx.shadowColor = 'transparent';
      ctx.drawImage(el, -drawW / 2, -drawH / 2, drawW, drawH);

      // Subtle translucent masking tape strip at top
      ctx.fillStyle = 'rgba(232, 214, 174, 0.68)';
      ctx.fillRect(-drawW * 0.22, -drawH / 2 - pad - 8 * scale, drawW * 0.44, 16 * scale);

      if (pImg.caption) {
        ctx.fillStyle = 'rgba(62, 48, 36, 0.9)';
        ctx.font = `italic 500 ${Math.round(18 * scale)}px "Cormorant Garamond", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText(pImg.caption.slice(0, 34), 0, drawH / 2 + 22 * scale);
      }
      ctx.restore();
    });

    // 5. Crisp, high-contrast typed prose
    const bodyText = side === 'left' ? page.leftText : page.rightText;
    const inkColor = side === 'left' ? page.leftInkColor : page.rightInkColor;
    const penType = side === 'left' ? page.leftPenType : page.rightPenType;
    const style = penStyle(penType, scale);

    ctx.fillStyle = inkColor || '#1B1D22';
    ctx.globalAlpha = 0.98;
    ctx.font = style.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    drawWrappedText(
      ctx,
      bodyText,
      marginX + 18 * scale,
      topHeaderY + 18 * scale,
      W - marginX * 2 - 24 * scale,
      lineSpacing,
      H - 86 * scale,
    );

    // Subtle linked strings footer on right page
    if (side === 'right' && page.linkedNoteIds.length > 0) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#7A591B';
      ctx.font = `600 ${Math.round(17 * scale)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(
        `${page.linkedNoteIds.length} linked ${page.linkedNoteIds.length === 1 ? 'string' : 'strings'}`,
        marginX + 18 * scale,
        H - 42 * scale,
      );
    }
    ctx.restore();
  }

  // 6. Standard freehand pen ink strokes (above text & highlighter)
  for (let i = 0; i < strokes.length; i++) {
    if (strokes[i].pageSide === side && strokes[i].penType !== 'highlighter') {
      drawStroke(strokes[i]);
    }
  }
  if (activeLiveStroke && activeLiveStroke.penType !== 'highlighter') {
    drawStroke(activeLiveStroke);
  }

  // 7. Decorative Washi Tape Strips (layered on top of paper & photos)
  const tapes = options?.washiTapes || [];
  for (let i = 0; i < tapes.length; i++) {
    if (tapes[i].pageSide === side) {
      drawWashiTapeStrip(
        ctx,
        tapes[i],
        W,
        H,
        scale,
        Boolean(options?.selectedTapeId && tapes[i].id === options.selectedTapeId),
      );
    }
  }

  // 8. Subtle circular eraser cursor when hovering or dragging in Erase mode
  const cursor = options?.eraserCursor;
  if (cursor) {
    const cx = cursor.x * W;
    const cy = cursor.y * H;
    const r = cursor.radius * W;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.34)';
    ctx.strokeStyle = 'rgba(186, 56, 68, 0.88)';
    ctx.lineWidth = Math.max(2, 2.2 * scale);
    ctx.setLineDash([6 * scale, 4 * scale]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
