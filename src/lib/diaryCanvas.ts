import { DiaryPage, DiaryStroke, PageSide, PenType } from '../types/plurality';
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

export function renderDiaryPageToCanvas(
  canvas: HTMLCanvasElement,
  page: DiaryPage | null,
  side: PageSide,
  strokes: DiaryStroke[],
  activeLiveStroke?: { penType: PenType; inkColor: string; width: number; points: number[] } | null,
  mirrorPageNumber?: number,
  options?: {
    images?: DiaryPageImage[];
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

  // Warm matte archival paper (balanced luminance so dark & brass inks always read crisply)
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

  // Ruled ledger lines
  const marginX = 68 * scale;
  const topHeaderY = 128 * scale;
  const lineSpacing = 44 * scale;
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

    // Render Polaroid pasted images on this page side (behind ink strokes so users can annotate photos!)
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

    // Crisp, high-contrast typed prose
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

  // Draw freehand ink strokes
  const drawStroke = (s: { penType: PenType; inkColor: string; width: number; points: number[] }) => {
    const pts = s.points;
    if (pts.length < 2) return;
    const def = PEN_OPTIONS.find((p) => p.id === s.penType) || PEN_OPTIONS[0];
    ctx.save();
    ctx.strokeStyle = s.inkColor;
    ctx.lineWidth = s.width * 1.65 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = Math.max(0.85, def.opacity);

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

  for (let i = 0; i < strokes.length; i++) {
    if (strokes[i].pageSide === side) {
      drawStroke(strokes[i]);
    }
  }
  if (activeLiveStroke) {
    drawStroke(activeLiveStroke);
  }

  // Subtle circular eraser cursor when hovering or dragging in Erase mode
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
