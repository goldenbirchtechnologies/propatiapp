import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PDFDocument, PDFDict, PDFName, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { Parser } from 'htmlparser2';
import sharp from 'sharp';
import { SigningError, type SigningField, type Placement, type SignMethod } from './signing';

const fonts = new Map<string, Buffer>();
function fontFile(family: string, subset = 'latin') {
  const filename = path.join(
    process.cwd(),
    'node_modules',
    '@fontsource',
    family,
    'files',
    family + '-' + subset + '-400-normal.woff'
  );
  if (!fonts.has(filename)) fonts.set(filename, readFileSync(filename));
  return fonts.get(filename)!;
}
const ink = rgb(0.1, 0.16, 0.21),
  green = rgb(0.02, 0.37, 0.27);
const size: [number, number] = [595, 842];
async function documentFonts(doc: PDFDocument, script = false) {
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fontFile('noto-sans'), { subset: true });
  const extended = await doc.embedFont(fontFile('noto-sans', 'latin-ext'), { subset: true });
  const options = script
    ? [await doc.embedFont(fontFile('dancing-script'), { subset: true }), regular, extended]
    : [regular, extended];
  const tables = options.map((f) => new Set(f.getCharacterSet()));
  function runs(text: string) {
    const out: { font: PDFFont; text: string }[] = [];
    for (const c of text.normalize('NFC')) {
      const idx = tables.findIndex((set) => set.has(c.codePointAt(0)!));
      if (idx < 0)
        throw new SigningError(
          'The PDF font cannot display “' + c + '”. Use an uploaded PDF for this text.'
        );
      const font = options[idx],
        last = out[out.length - 1];
      if (last?.font === font) last.text += c;
      else out.push({ font, text: c });
    }
    return out;
  }
  const width = (text: string, pt: number) =>
    runs(text).reduce((n, r) => n + r.font.widthOfTextAtSize(r.text, pt), 0);
  function draw(
    page: PDFPage,
    text: string,
    x: number,
    y: number,
    pt: number,
    max: number,
    color = ink
  ) {
    const s = Math.min(pt, (pt * max) / Math.max(1, width(text, pt)));
    for (const r of runs(text)) {
      page.drawText(r.text, { font: r.font, x, y, size: s, color });
      x += r.font.widthOfTextAtSize(r.text, s);
    }
  }
  return { draw, width };
}

// Render text from the approved template, never execute HTML or load its resources.
export async function generatedPdf(html: string) {
  const doc = await PDFDocument.create();
  const { draw, width } = await documentFonts(doc);
  let page = doc.addPage(size),
    y = 786,
    line = '',
    heading = 0,
    skip = 0;
  function flush() {
    const text = line.trim().replace(/\s+/g, ' ');
    line = '';
    if (!text) return;
    const pt = heading === 1 ? 18 : heading ? 13 : 11;
    if (heading) y -= 10;
    let row = '';
    function write() {
      if (y < 54) {
        page = doc.addPage(size);
        y = 786;
      }
      draw(page, row, 48, y, pt, 499, heading ? green : ink);
      y -= pt + 6;
    }
    for (const word of text.split(' ')) {
      const longer = row ? row + ' ' + word : word;
      if (row && width(longer, pt) > 499) {
        write();
        row = word;
      } else row = longer;
    }
    if (row) write();
    y -= 4;
  }
  const blocks = [
    'h1',
    'h2',
    'h3',
    'p',
    'li',
    'div',
    'br',
    'tr',
    'section',
    'article',
    'hr',
    'ol',
    'ul',
  ];
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (
        skip ||
        ['head', 'script', 'style'].includes(tag) ||
        attrs.class === 'signature-block' ||
        attrs.class === 'footer'
      ) {
        skip++;
        return;
      }
      if (blocks.includes(tag)) flush();
      if (/^h[123]$/.test(tag)) heading = Number(tag[1]);
      if (tag === 'li') line = '• ';
      if (tag === 'td' || tag === 'th' || tag === 'span') line += ' ';
    },
    ontext(value) {
      if (!skip) line += value;
    },
    onclosetag(tag) {
      if (skip) {
        skip--;
        return;
      }
      if (blocks.includes(tag)) flush();
      if (/^h[123]$/.test(tag)) heading = 0;
    },
  });
  parser.end(html);
  flush();
  return Buffer.from(await doc.save());
}

export async function loadSource(bytes: Buffer, certificate = false) {
  try {
    if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error();
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    if (!doc.getPageCount() || doc.getPageCount() > 250) throw new Error();
    // A signed PDF must not be rewritten or carry interactive content into another signing session.
    if (
      doc.catalog.has(PDFName.of('OpenAction')) ||
      doc.catalog.has(PDFName.of('AA')) ||
      /\/(?:JavaScript|Launch)\b/.test(bytes.toString('latin1')) ||
      (!certificate && /\/ByteRange\b/.test(bytes.toString('latin1')))
    )
      throw new Error();
    for (const [, object] of doc.context.enumerateIndirectObjects()) {
      if (
        object instanceof PDFDict &&
        (object.has(PDFName.of('JS')) ||
          object.has(PDFName.of('AA')) ||
          (!certificate && object.has(PDFName.of('ByteRange'))) ||
          object.has(PDFName.of('XFA')) ||
          ['/Launch', '/JavaScript', '/SubmitForm', '/ImportData', '/GoToR'].includes(
            String(object.get(PDFName.of('S')))
          ))
      )
        throw new Error();
    }
    if (doc.catalog.has(PDFName.of('AcroForm'))) doc.getForm().flatten();
    return doc;
  } catch {
    throw new SigningError(
      certificate
        ? 'Choose a readable PDF certificate without interactive actions.'
        : 'Choose an unsigned, unencrypted PDF with 1–250 pages and no interactive actions.'
    );
  }
}

export async function convertUpload(file: File, original: Buffer) {
  if (/\.pdf$/i.test(file.name)) {
    await loadSource(original);
    return null;
  }
  if (!/\.docx?$/i.test(file.name)) throw new SigningError('Choose a PDF, DOC or DOCX file.');
  const host = process.env.AGREEMENT_CONVERTER_URL;
  if (!host)
    throw new SigningError(
      'Word conversion is unavailable. Export this document to PDF and upload the PDF.',
      422
    );
  const form = new FormData();
  form.append('files', file);
  const result = await fetch(new URL('/forms/libreoffice/convert', host), {
    method: 'POST',
    body: form,
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!result.ok)
    throw new SigningError('Word conversion failed. Upload an exported PDF instead.', 422);
  const converted = Buffer.from(await result.arrayBuffer());
  if (converted.length > 20 * 1024 * 1024) throw new SigningError('Converted PDF exceeds 20 MB.');
  await loadSource(converted);
  return converted;
}

export async function preparePdf(
  source: Buffer,
  id: string,
  parties: { name: string; role: string }[],
  positions: (Placement | null)[] = []
) {
  const doc = await loadSource(source);
  const { draw } = await documentFonts(doc);
  const fields: SigningField[] = [];
  const originalPages = doc.getPageCount();
  let page: PDFPage;
  parties.forEach(({ name, role }, i) => {
    if (i % 8 === 0) {
      page = doc.addPage(size);
      draw(page, 'PropatiBox   /   Signatures', 44, 786, 18, 507, green);
      draw(page, 'Agreement ' + id, 44, 760, 10, 507);
      draw(
        page,
        'By signing below, each party agrees to the terms of the preceding ' +
          originalPages +
          (originalPages === 1 ? ' page.' : ' pages.') +
          '',
        44,
        732,
        10,
        507
      );
    }
    const x = 44 + (i % 2) * 265,
      y = 605 - Math.floor((i % 8) / 2) * 156;
    page.drawLine({ start: { x, y }, end: { x: x + 233, y }, color: green, thickness: 0.8 });
    draw(page, name, x, y - 18, 12, 231);
    draw(page, role, x, y - 34, 10, 231, green);
    const field: SigningField = {
      page: doc.getPageCount(),
      x: x / 595,
      y: (842 - y - 72) / 842,
      width: 233 / 595,
      height: 72 / 842,
    };
    const pos = positions[i];
    if (pos) {
      if (
        pos.page > originalPages ||
        pos.page < 1 ||
        !Number.isInteger(pos.page) ||
        pos.x < 0 ||
        pos.y < 0 ||
        pos.width < 0.05 ||
        pos.height < 0.02 ||
        pos.x + pos.width > 1 ||
        pos.y + pos.height > 1
      )
        throw new SigningError('Place each signature within an agreement page.');
      const target = doc.getPage(pos.page - 1);
      if (target.getRotation().angle % 360)
        throw new SigningError('Use the signature sheet for rotated pages.');
      if (
        fields.some(
          (f) =>
            f.extra &&
            f.extra.page === pos.page &&
            f.extra.x < pos.x + pos.width &&
            pos.x < f.extra.x + f.extra.width &&
            pos.y < f.extra.y + f.extra.height &&
            f.extra.y < pos.y + pos.height
        )
      )
        throw new SigningError('Signature fields must not overlap.');
      field.extra = pos;
    }
    fields.push(field);
  });
  return { bytes: Buffer.from(await doc.save()), fields };
}

async function imageBytes(data: string) {
  if (!/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(data) || data.length > 2800000)
    throw new SigningError('Choose a PNG or JPEG up to 2 MB.');
  try {
    const src = sharp(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'), {
      limitInputPixels: 16000000,
    });
    const meta = await src.metadata();
    if (!['jpeg', 'png'].includes(meta.format || '')) throw new Error();
    const raster = await src
      .rotate()
      .resize(1000, 400, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: 'white' })
      .png()
      .toBuffer();
    const stats = await sharp(raster).stats();
    if (!stats.channels.some((c) => c.max - c.min > 25)) throw new Error();
    // Leave the paper transparent, including when a mark is placed above a printed line.
    const { data: pixels, info } = await sharp(raster)
      .trim({ background: 'white', threshold: 15 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 0; i < pixels.length; i += 4)
      pixels[i + 3] = Math.min(255, (255 - Math.min(pixels[i], pixels[i + 1], pixels[i + 2])) * 2);
    return await sharp(pixels, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png()
      .toBuffer();
  } catch {
    throw new SigningError('Use a legible signature on a white or transparent background.');
  }
}

export async function stampPdf(
  bytes: Buffer,
  field: SigningField,
  method: SignMethod,
  signature: string,
  date: Date
) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const print = await documentFonts(doc);
  const script = method === 'type' ? await documentFonts(doc, true) : null;
  const image = script ? null : await doc.embedPng(await imageBytes(signature));
  for (const pos of [field, field.extra]) {
    if (!pos) continue;
    const page = doc.getPage(pos.page - 1);
    const crop = page.getCropBox();
    const w = pos.width * crop.width,
      h = pos.height * crop.height;
    const x = crop.x + pos.x * crop.width,
      y = crop.y + crop.height * (1 - pos.y - pos.height);
    if (image) {
      const fit = image.scaleToFit(w, h);
      page.drawImage(image, { x: x + (w - fit.width) / 2, y: y + (h - fit.height) / 2, ...fit });
    } else if (script) {
      const pt = Math.min(34, h * 0.55, (w * 30) / Math.max(1, script.width(signature, 30)));
      script.draw(
        page,
        signature,
        x + (w - script.width(signature, pt)) / 2,
        y + h * 0.38,
        pt,
        w,
        rgb(0.07, 0.21, 0.47)
      );
    }
    if (pos === field)
      print.draw(
        page,
        { type: 'Typed', upload: 'Uploaded', draw: 'Drawn' }[method] +
          '   /   ' +
          date.toISOString().slice(0, 19).replace('T', ' ') +
          ' UTC',
        x,
        y - 49,
        8,
        w
      );
  }
  return Buffer.from(await doc.save());
}
