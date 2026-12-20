const maxCanvasEdge = 2048;

export async function readQrImage(file: File) {
  const { default: decodeQr } = await import('jsqr');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot read image pixels.');

    const scan = (
      x: number,
      y: number,
      width: number,
      height: number,
      scale = 1,
      smooth = true,
    ) => {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.imageSmoothingEnabled = smooth;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, x, y, width, height, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      return decodeQr(pixels.data, pixels.width, pixels.height)?.data;
    };

    const { width, height } = bitmap;
    const edge = Math.max(width, height);
    const result = scan(0, 0, width, height, Math.min(1, maxCanvasEdge / edge));
    if (result) return result;

    // Resample small QR images whose module edges do not line up with the pixel grid.
    if (edge <= maxCanvasEdge / 2) {
      return scan(0, 0, width, height, 2) ?? scan(0, 0, width, height, 0.75, false);
    }

    // In large screenshots, retry overlapping regions at their original resolution.
    if (edge > maxCanvasEdge) {
      const tileWidth = Math.min(width, maxCanvasEdge);
      const tileHeight = Math.min(height, maxCanvasEdge);
      const stride = maxCanvasEdge * 0.75;
      for (let y = 0; ; y = Math.min(y + stride, height - tileHeight)) {
        for (let x = 0; ; x = Math.min(x + stride, width - tileWidth)) {
          const tileResult = scan(x, y, tileWidth, tileHeight);
          if (tileResult) return tileResult;
          if (x + tileWidth === width) break;
        }
        if (y + tileHeight === height) break;
      }
    }
  } finally {
    bitmap.close();
  }
}
