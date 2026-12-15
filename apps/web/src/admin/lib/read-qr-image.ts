const maxCanvasEdge = 2048;

export async function readQrImage(file: File) {
  const bitmap = await createImageBitmap(file);
  let pixels: ImageData;
  try {
    const scale = Math.min(1, maxCanvasEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot read image pixels.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  const { default: decodeQr } = await import('jsqr');
  return decodeQr(pixels.data, pixels.width, pixels.height)?.data;
}
