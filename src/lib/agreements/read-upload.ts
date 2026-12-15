import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker, OEM, type Worker } from 'tesseract.js';

// Read native text first. OCR is deliberately bounded and produces suggestions only.
export async function readUpload(file: File) {
  // Resolve the Node build separately from the browser viewer's webpack worker.
  const moduleUrl = pathToFileURL(
    path.join(process.cwd(), 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')
  ).href;
  const pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs') = await import(
    /* webpackIgnore: true */ /* @vite-ignore */ moduleUrl
  );
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    maxImageSize: 16000000,
    useSystemFonts: true,
  });
  const pages: string[] = [];
  let worker: Worker | undefined;
  let scanned = 0;
  const deadline = Date.now() + 20000;
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= Math.min(pdf.numPages, 15) && Date.now() < deadline; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('');
      if (text.trim().length < 45 && scanned < 3 && process.env.AGREEMENT_OCR !== 'disabled') {
        const dim = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2.5, 1850 / Math.max(dim.width, dim.height)),
        });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        await page.render({
          viewport,
          canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D,
        }).promise;
        worker ??= await createWorker('eng', OEM.LSTM_ONLY, {
          langPath: path.join(
            process.cwd(),
            'node_modules',
            '@tesseract.js-data',
            'eng',
            '4.0.0_best_int'
          ),
          cacheMethod: 'none',
          gzip: true,
          errorHandler: () => {},
        });
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([
            worker.recognize(canvas.toBuffer('image/png')),
            new Promise<never>((_, reject) => {
              timer = setTimeout(
                () => reject(new Error('OCR timeout')),
                Math.max(1, deadline - Date.now())
              );
            }),
          ]);
          text = result.data.text || text;
          scanned++;
        } finally {
          clearTimeout(timer);
        }
      }
      pages.push(text.slice(0, 16000));
      page.cleanup();
    }
    return {
      text: pages.join('\n'),
      scanned,
      partial: pages.length < pdf.numPages || scanned >= 3,
    };
  } finally {
    await worker?.terminate();
    await task.destroy();
  }
}
