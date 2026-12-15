import { it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { extractAgreementDocument } from '@/lib/agreements/document-intelligence';

it.each([true, false])(
  'extracts dates and rent locally, scanned = %s',
  async (scanned) => {
    const lines = [
      'TENANCY AGREEMENT',
      'Annual rent: NGN 3600000',
      'Start date: 01/02/2027',
      'End date: 31/01/2028',
    ];
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 450]);
    if (scanned) {
      const canvas = createCanvas(1200, 900);
      const c = canvas.getContext('2d');
      c.fillStyle = 'white';
      c.fillRect(0, 0, 1200, 900);
      c.fillStyle = 'black';
      c.font = '48px Arial';
      lines.forEach((line, i) => c.fillText(line, 60, 120 + i * 100));
      page.drawImage(await doc.embedPng(canvas.toBuffer('image/png')), {
        x: 0,
        y: 0,
        width: 600,
        height: 450,
      });
    } else lines.forEach((line, i) => page.drawText(line, { x: 30, y: 390 - i * 50, size: 20 }));
    const file = new File([new Uint8Array(await doc.save())], 'lease.pdf', {
      type: 'application/pdf',
    });
    const external = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', external);
    try {
      const result = await extractAgreementDocument(file);
      expect(result.mode, JSON.stringify(result.fields)).toBe(scanned ? 'ocr' : 'text');
      expect(result.fields).toMatchObject({
        amount: '3600000',
        rentPeriod: 'annually',
        commencementDate: '2027-02-01',
        expirationDate: '2028-01-31',
      });
      expect(external).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  },
  35000
);
