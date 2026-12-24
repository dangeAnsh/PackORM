let offscreen;
let transferMap = new Map();

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'pack') {
    runPack(msg);
  }
};

async function runPack(msg) {
  const { resolution, channels, format } = msg;

  const offscreen = new OffscreenCanvas(resolution, resolution);
  const ctx = offscreen.getContext('2d', { willReadFrequently: false });
  const out = ctx.createImageData(resolution, resolution);
  const total = resolution * resolution;

  const inputs = {
    r: channels.r,
    g: channels.g,
    b: channels.b,
    a: channels.a
  };

  for (const ch of ['r', 'g', 'b', 'a']) {
    const inp = inputs[ch];
    if (inp.bitmap) {
      const src = await readBitmapPixels(inp.bitmap, resolution);
      inp._data = src;
    }
  }

  const outData = out.data;
  const rData = inputs.r._data;
  const gData = inputs.g._data;
  const bData = inputs.b._data;
  const aData = inputs.a._data;

  const fillR = inputs.r.fill;
  const fillG = inputs.g.fill;
  const fillB = inputs.b.fill;
  const fillA = inputs.a.fill;

  const invertR = inputs.r.invert;
  const invertG = inputs.g.invert;
  const invertB = inputs.b.invert;
  const invertA = inputs.a.invert;

  for (let i = 0, j = 0; i < total; i++, j++) {
    let r = rData ? rData[j] : fillR;
    let g = gData ? gData[j] : fillG;
    let b = bData ? bData[j] : fillB;
    let a = aData ? aData[j] : fillA;

    if (invertR) r = 255 - r;
    if (invertG) g = 255 - g;
    if (invertB) b = 255 - b;
    if (invertA) a = 255 - a;

    outData[i * 4] = r;
    outData[i * 4 + 1] = g;
    outData[i * 4 + 2] = b;
    outData[i * 4 + 3] = a;
  }

  ctx.putImageData(out, 0, 0);

  let blob;
  if (format === 'image/png') {
    blob = await offscreen.convertToBlob({ type: 'image/png' });
  } else {
    blob = await offscreen.convertToBlob({ type: 'image/webp' });
  }

  self.postMessage({ blob }, [blob]);
}

async function readBitmapPixels(bitmap, targetSize) {
  const offscreen = new OffscreenCanvas(targetSize, targetSize);
  const ctx = offscreen.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, targetSize, targetSize);
  const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
  const data = new Uint8ClampedArray(targetSize * targetSize);
  for (let i = 0, j = 0; i < imgData.data.length; i += 4, j++) {
    data[j] = Math.round(0.299 * imgData.data[i] + 0.587 * imgData.data[i + 1] + 0.114 * imgData.data[i + 2]);
  }
  return data;
}
