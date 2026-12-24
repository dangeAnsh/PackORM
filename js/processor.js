const PREVIEW_SIZE = 512;

function toGrayscale(imageData) {
  const { data, width, height } = imageData;
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    out[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return out;
}

export async function loadBitmap(file) {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'none',
    premultiplyAlpha: 'none'
  });
  return bitmap;
}

export async function readGrayscale(bitmap, targetSize = PREVIEW_SIZE) {
  const canvas = new OffscreenCanvas(targetSize, targetSize);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, targetSize, targetSize);
  const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
  return { data: toGrayscale(imgData), width: targetSize, height: targetSize };
}

export function renderThumbnail(canvas, bitmap) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
}

export function createPackedPreviewData(state, size = PREVIEW_SIZE) {
  const total = size * size * 4;
  const out = new Uint8ClampedArray(total);

  const rData = state.channels.r.previewData;
  const gData = state.channels.g.previewData;
  const bData = state.channels.b.previewData;
  const aData = state.channels.a.previewData;

  const fillR = state.channels.r.fill;
  const fillG = state.channels.g.fill;
  const fillB = state.channels.b.fill;
  const fillA = state.channels.a.fill;

  const invertR = state.channels.r.invert;
  const invertG = state.channels.g.invert;
  const invertB = state.channels.b.invert;
  const invertA = state.channels.a.invert;

  const srcCount = size * size;
  for (let i = 0, j = 0; i < total; i += 4, j++) {
    let r = rData ? rData[j] : fillR;
    let g = gData ? gData[j] : fillG;
    let b = bData ? bData[j] : fillB;
    let a = aData ? aData[j] : fillA;

    if (invertR) r = 255 - r;
    if (invertG) g = 255 - g;
    if (invertB) b = 255 - b;
    if (invertA) a = 255 - a;

    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }

  return out;
}

export function writePreviewToCanvas(canvas, pixelData, size = PREVIEW_SIZE) {
  const ctx = canvas.getContext('2d');
  const imgData = new ImageData(new Uint8ClampedArray(pixelData), size, size);
  ctx.putImageData(imgData, 0, 0);
}

export function splitBitmapToChannels(bitmap, size) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  const full = imgData.data;

  const outR = new Uint8ClampedArray(size * size * 4);
  const outG = new Uint8ClampedArray(size * size * 4);
  const outB = new Uint8ClampedArray(size * size * 4);
  const outA = new Uint8ClampedArray(size * size * 4);

  for (let i = 0, j = 0, k = 0, l = 0, m = 0; i < full.length; i += 4, j += 4, k += 4, l += 4, m += 4) {
    const r = full[i];
    const g = full[i + 1];
    const b = full[i + 2];
    const a = full[i + 3];

    outR[j] = outR[j + 1] = outR[j + 2] = r; outR[j + 3] = 255;
    outG[k] = outG[k + 1] = outG[k + 2] = g; outG[k + 3] = 255;
    outB[l] = outB[l + 1] = outB[l + 2] = b; outB[l + 3] = 255;
    outA[m] = outA[m + 1] = outA[m + 2] = a; outA[m + 3] = 255;
  }

  return {
    r: new ImageData(outR, size, size),
    g: new ImageData(outG, size, size),
    b: new ImageData(outB, size, size),
    a: new ImageData(outA, size, size)
  };
}

export async function renderSplitThumb(canvas, imageData) {
  const ctx = canvas.getContext('2d');
  ctx.putImageData(imageData, 0, 0);
}
