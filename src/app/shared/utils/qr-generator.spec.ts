import { describe, it, expect } from 'vitest';
import { generateQrDataUrl, generateQrSvg } from './qr-generator';

describe('QR Generator Utility', () => {
  it('generates a valid data URL for a room URL', async () => {
    const url = 'https://tabletop-companion.web.app/match/join?room=H7K9X2';
    const dataUrl = await generateQrDataUrl(url);

    expect(dataUrl).toBeDefined();
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(dataUrl.length).toBeGreaterThan(100);
  });

  it('generates a valid SVG string', async () => {
    const url = 'https://tabletop-companion.web.app/match/join?room=H7K9X2';
    const svg = await generateQrSvg(url);

    expect(svg).toBeDefined();
    expect(svg.includes('<svg')).toBe(true);
    expect(svg.includes('</svg>')).toBe(true);
  });
});
