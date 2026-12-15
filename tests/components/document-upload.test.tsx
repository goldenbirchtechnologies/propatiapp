import { describe, expect, it } from 'vitest';
import { UploadProgress } from '@/components/verification/document-upload';
import { Progress } from '@/components/ui/progress';
import { renderToStaticMarkup } from './render-localized';

describe('Document progress', () => {
  it('leaves the value indeterminate when the file size is unknown', () => {
    const html = renderToStaticMarkup(<UploadProgress />);
    expect(html).toContain('Uploading');
    expect(html).toContain('data-state="indeterminate"');
    expect(html).not.toContain('aria-valuenow');
  });

  it('keeps the visible and accessible values in sync without rounding up to completion', () => {
    const html = renderToStaticMarkup(<UploadProgress fraction={0.999} />);
    expect(html).toContain('99%');
    expect(html).toContain('aria-valuenow="99"');
  });

  it('waits for the server after the browser sends the last byte', () => {
    const html = renderToStaticMarkup(<UploadProgress fraction={1} />);
    expect(html).toContain('Processing');
    expect(html).not.toContain('100%');
    expect(html).not.toContain('aria-valuenow');
  });

  it('reports completed document categories even before hydration', () => {
    const html = renderToStaticMarkup(<Progress value={3} max={3} aria-label="Documents" />);
    expect(html).toContain('aria-valuenow="3"');
    expect(html).toContain('aria-valuemax="3"');
    expect(html).toContain('data-state="complete"');
  });
});
