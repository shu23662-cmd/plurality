export interface LoadedPdfSummary {
  fileName: string;
  numPages: number;
  data: ArrayBuffer;
}

export interface RenderedPdfPage {
  dataUrl: string;
  textSnippet: string;
  pageNumber: number;
  totalPages: number;
  fileName: string;
}

let workerReady = false;

async function getPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerReady) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
    workerReady = true;
  }
  return pdfjs;
}

/** Read a user-chosen PDF file locally in the browser without sending it to any server. */
export async function loadPdfSummary(file: File): Promise<LoadedPdfSummary> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Please choose a valid PDF file.');
  }
  const buffer = await file.arrayBuffer();
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
  try {
    const doc = await loadingTask.promise;
    return {
      fileName: file.name.replace(/\.pdf$/i, ''),
      numPages: doc.numPages,
      data: buffer,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/** Render one page of a loaded PDF into a compressed JPEG image + optional text extract. */
export async function renderPdfPageToImage(
  pdf: LoadedPdfSummary,
  pageNumber: number,
  maxDim = 680,
): Promise<RenderedPdfPage> {
  const clamped = Math.max(1, Math.min(pdf.numPages, pageNumber));
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: pdf.data.slice(0) });
  try {
    const doc = await loadingTask.promise;
    const page = await doc.getPage(clamped);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2.0, maxDim / Math.max(baseViewport.width, baseViewport.height));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable for PDF rendering.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    let textSnippet = '';
    try {
      const textContent = await page.getTextContent();
      textSnippet = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);
    } catch {
      // Scanned PDFs simply have no embedded text layer
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    return {
      dataUrl,
      textSnippet,
      pageNumber: clamped,
      totalPages: pdf.numPages,
      fileName: pdf.fileName,
    };
  } finally {
    await loadingTask.destroy();
  }
}
