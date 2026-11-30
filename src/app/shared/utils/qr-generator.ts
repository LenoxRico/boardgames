import QRCode from 'qrcode';

/**
 * Genera una imagen Data URL (PNG base64) a partir de un texto o URL.
 */
export async function generateQrDataUrl(
  text: string,
  options: {
    width?: number;
    margin?: number;
    color?: { dark?: string; light?: string };
  } = {}
): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width: options.width ?? 280,
      margin: options.margin ?? 2,
      color: {
        dark: options.color?.dark ?? '#0f172a',
        light: options.color?.light ?? '#ffffff',
      },
      errorCorrectionLevel: 'M',
    });
  } catch (err) {
    console.error('Error generating QR code data URL:', err);
    return '';
  }
}

/**
 * Genera un string SVG con el código QR.
 */
export async function generateQrSvg(
  text: string,
  options: {
    width?: number;
    margin?: number;
  } = {}
): Promise<string> {
  try {
    return await QRCode.toString(text, {
      type: 'svg',
      width: options.width ?? 280,
      margin: options.margin ?? 2,
      errorCorrectionLevel: 'M',
    });
  } catch (err) {
    console.error('Error generating QR code SVG:', err);
    return '';
  }
}
