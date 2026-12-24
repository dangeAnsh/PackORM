import { applyPreset, getChannelLabel, getDefaultFilename } from './presets.js';
import {
  loadBitmap,
  readGrayscale,
  renderThumbnail,
  createPackedPreviewData,
  writePreviewToCanvas,
  splitBitmapToChannels,
  renderSplitThumb
} from './processor.js';
import { attach3D, setGeometry, setMaterialTexture, setAlbedo } from './preview3d.js';

const state = {
  mode: 'pack',
  preset: 'orm',
  exportResolution: 2048,
  exportFormat: 'png',
  channels: {
    r: { label: 'Channel R', defaultFill: 255, bitmap: null, previewData: null, fill: 255, invert: false },
    g: { label: 'Channel G', defaultFill: 255, bitmap: null, previewData: null, fill: 255, invert: false },
    b: { label: 'Channel B', defaultFill: 255, bitmap: null, previewData: null, fill: 255, invert: false },
    a: { label: 'Channel A', defaultFill: 255, bitmap: null, previewData: null, fill: 255, invert: false }
  },
  splitSource: { bitmap: null, width: 0, height: 0, imageData: null },
  preview3D: {
    geometry: 'sphere',
    albedoBitmap: null,
    albedoColor: '#888888'
  }
};

let preview3D = null;
const previewCanvas = document.getElementById('packed-preview');
const previewCtx = previewCanvas.getContext('2d');
let internalPreviewCanvas = null;

function init() {
  setupTabs();
  setupChannels();
  setupSplit();
  setupControls();
  setup3D();
  applyPreset('orm', state);
  refreshLabels();
  schedulePreview();
}

function setupTabs() {
  const packBtn = document.getElementById('tab-pack');
  const splitBtn = document.getElementById('tab-split');
  const packPanel = document.getElementById('pack-panel');
  const splitPanel = document.getElementById('split-panel');

  packBtn.addEventListener('click', () => {
    setMode('pack');
  });
  splitBtn.addEventListener('click', () => {
    setMode('split');
  });
}

function setMode(mode) {
  state.mode = mode;
  document.getElementById('tab-pack').classList.toggle('active', mode === 'pack');
  document.getElementById('tab-split').classList.toggle('active', mode === 'split');
  document.getElementById('pack-panel').classList.toggle('hidden', mode !== 'pack');
  document.getElementById('split-panel').classList.toggle('hidden', mode !== 'split');
}

function setupChannels() {
  for (const ch of ['r', 'g', 'b', 'a']) {
    const dropZone = document.querySelector(`.drop-zone[data-channel="${ch}"]`);
    const fileInput = document.querySelector(`input[data-channel="${ch}"][hidden]`);
    const slider = document.querySelector(`.fill-slider[data-channel="${ch}"]`);
    const fillVal = document.querySelector(`.fill-val`);
    const invToggle = document.querySelector(`.inv-toggle[data-channel="${ch}"]`);
    const clearBtn = document.querySelector(`.clear-btn[data-channel="${ch}"]`);
    const thumb = document.querySelector(`.ch-thumb[data-channel]`);

    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('drag-over');
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) handleChannelFile(ch, file);
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (file) handleChannelFile(ch, file);
    });

    slider.addEventListener('input', () => {
      state.channels[ch].fill = parseInt(slider.value, 10);
      fillVal.textContent = slider.value;
      document.getElementById(`ch-current-${ch}`).textContent = slider.value;
      schedulePreview();
    });

    invToggle.addEventListener('change', () => {
      state.channels[ch].invert = invToggle.checked;
      schedulePreview();
    });

    clearBtn.addEventListener('click', () => {
      clearChannel(ch);
    });
  }
}

async function handleChannelFile(ch, file) {
  clearChannelBitmap(ch);
  const bitmap = await loadBitmap(file);
  state.channels[ch].bitmap = bitmap;

  const slot = document.querySelector(`.drop-zone[data-channel="${ch}"]`);
  slot.classList.add('has-image');
  renderThumbnail(document.querySelector(`.ch-thumb[data-channel]`), bitmap);

  const preview = await readGrayscale(bitmap);
  state.channels[ch].previewData = preview.data;

  schedulePreview();
}

function clearChannel(ch) {
  const slot = document.querySelector(`.drop-zone[data-channel="${ch}"]`);
  slot.classList.remove('has-image');
  document.querySelector(`.ch-thumb[data-channel]`).getContext('2d').clearRect(0, 0, 80, 80);
  clearChannelBitmap(ch);
  schedulePreview();
}

function clearChannelBitmap(ch) {
  const slot = state.channels[ch];
  if (slot.bitmap) {
    slot.bitmap.close();
  }
  slot.bitmap = null;
  slot.previewData = null;
}

function setupControls() {
  const presetSelect = document.getElementById('preset-select');
  const resSelect = document.getElementById('res-select');
  const fmtSelect = document.getElementById('fmt-select');
  const exportBtn = document.getElementById('export-btn');

  presetSelect.addEventListener('change', () => {
    state.preset = presetSelect.value;
    applyPreset(state.preset, state);
    refreshLabels();
    schedulePreview();
  });

  resSelect.addEventListener('change', () => {
    state.exportResolution = resSelect.value === 'match' ? 'match' : parseInt(resSelect.value, 10);
    updateOutputInfo();
  });

  fmtSelect.addEventListener('change', () => {
    state.exportFormat = fmtSelect.value === 'webp' ? 'image/webp' : 'image/png';
    updateOutputInfo();
  });

  exportBtn.addEventListener('click', exportPacked);

  // Albedo / 3D controls
  const uvToggle = document.getElementById('uv-toggle');
  const albedoColor = document.getElementById('albedo-color');
  const albedoUploadBtn = document.getElementById('albedo-upload-btn');
  const albedoInput = document.getElementById('albedo-input');

  uvToggle.addEventListener('change', () => {
    // handled in 3D when mesh built
  });

  albedoColor.addEventListener('input', () => {
    state.preview3D.albedoColor = albedoColor.value;
    if (preview3D) setAlbedo(albedoColor.value, state.preview3D.albedoBitmap);
  });

  albedoUploadBtn.addEventListener('click', () => albedoInput.click());
  albedoInput.addEventListener('change', async () => {
    const file = albedoInput.files[0];
    if (!file) return;
    const bitmap = await loadBitmap(file);
    state.preview3D.albedoBitmap = bitmap;
    if (preview3D) setAlbedo(state.preview3D.albedoColor, bitmap);
  });
}

function refreshLabels() {
  document.getElementById('ch-label-r').textContent = state.channels.r.label;
  document.getElementById('ch-label-g').textContent = state.channels.g.label;
  document.getElementById('ch-label-b').textContent = state.channels.b.label;
  document.getElementById('ch-label-a').textContent = state.channels.a.label;
  document.getElementById('output-channels').textContent = `RGBA (${
    state.channels.r.label} / ${state.channels.g.label} / ${state.channels.b.label} / ${state.channels.a.label})`;
}

function updateOutputInfo() {
  const res = state.exportResolution === 'match' ? 'Match inputs' : `${state.exportResolution}×${state.exportResolution}`;
  document.getElementById('output-res').textContent = res;
  document.getElementById('output-fmt').textContent = state.exportFormat === 'image/png' ? 'PNG' : 'WebP';
}

function schedulePreview() {
  if (internalPreviewCanvas) {
    internalPreviewCanvas = null;
  }
  internalPreviewCanvas = new OffscreenCanvas(512, 512);
  requestAnimationFrame(() => {
    const pixelData = createPackedPreviewData(state);
    writePreviewToCanvas(previewCanvas, pixelData, 256);
    sync3DPackedTexture(pixelData);
  });
}

function sync3DPackedTexture(pixelData) {
  if (!preview3D) return;
  const size = PREVIEW_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = new ImageData(new Uint8ClampedArray(pixelData), size, size);
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  setMaterialTexture(tex, state.preset);
}

function setup3D() {
  const container = document.getElementById('three-container');
  preview3D = attach3D(container);

  document.querySelectorAll('.geo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.geo-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const type = btn.dataset.geo;
      state.preview3D.geometry = type;
      setGeometry(type);
    });
  });
}

async function exportPacked() {
  const res = state.exportResolution === 'match'
    ? await resolveMatchResolution()
    : state.exportResolution;

  if (res === 'match' && res === 0) return;

  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const ch = state.channels;

  worker.postMessage({
    type: 'pack',
    resolution: res,
    channels: {
      r: { fill: ch.r.fill, invert: ch.r.invert, bitmap: ch.r.bitmap },
      g: { fill: ch.g.fill, invert: ch.g.invert, bitmap: ch.g.bitmap },
      b: { fill: ch.b.fill, invert: ch.b.invert, bitmap: ch.b.bitmap },
      a: { fill: ch.a.fill, invert: ch.a.invert, bitmap: ch.a.bitmap }
    },
    format: state.exportFormat
  }, [ch.r.bitmap, ch.g.bitmap, ch.b.bitmap, ch.a.bitmap].filter(Boolean));

  worker.onmessage = (e) => {
    worker.terminate();
    if (e.data.error) {
      alert(e.data.error);
      return;
    }
    downloadBlob(e.data.blob, getDefaultFilename(state.preset, res, state.exportFormat === 'image/png' ? 'png' : 'webp'));
  };
}

async function resolveMatchResolution() {
  let max = 0;
  for (const ch of ['r', 'g', 'b', 'a']) {
    const bitmap = state.channels[ch].bitmap;
    if (bitmap) max = Math.max(max, bitmap.width, bitmap.height);
  }
  return max > 0 ? Math.min(max, 4096) : 2048;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setupSplit() {
  const splitZone = document.getElementById('split-zone');
  const splitInput = document.getElementById('split-input');
  const splitGrid = document.getElementById('split-grid');
  const zipBtn = document.getElementById('split-zip-btn');

  splitZone.addEventListener('click', () => splitInput.click());
  splitZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    splitZone.classList.add('drag-over');
  });
  splitZone.addEventListener('dragleave', () => splitZone.classList.remove('drag-over'));
  splitZone.addEventListener('drop', (e) => {
    e.preventDefault();
    splitZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleSplitSource(file);
  });
  splitInput.addEventListener('change', () => {
    const file = splitInput.files[0];
    if (file) handleSplitSource(file);
  });

  splitGrid.querySelectorAll('.split-download').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const ch = ['r', 'g', 'b', 'a'][idx];
      downloadSplitChannel(ch);
    });
  });

  zipBtn.addEventListener('click', downloadSplitZip);
}

async function handleSplitSource(file) {
  const bitmap = await loadBitmap(file);
  state.splitSource.bitmap = bitmap;
  state.splitSource.width = bitmap.width;
  state.splitSource.height = bitmap.height;

  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  state.splitSource.imageData = imageData;

  const channels = splitBitmapToChannels(bitmap, bitmap.width);
  const splitGrid = document.getElementById('split-grid');
  const chs = ['r', 'g', 'b', 'a'];
  chs.forEach((ch, idx) => {
    const canvasEl = splitGrid.querySelector(`.split-cell[data-channel="${ch}"] .split-thumb`);
    const btn = splitGrid.querySelector(`.split-cell[data-channel="${ch}"] .split-download`);
    canvasEl.getContext('2d').putImageData(channels[ch], 0, 0);
    btn.disabled = false;
  });

  document.getElementById('split-label-r').textContent = `${state.preset} · R channel`;
  document.getElementById('split-label-g').textContent = `${state.preset} · G channel`;
  document.getElementById('split-label-b').textContent = `${state.preset} · B channel`;
  document.getElementById('split-label-a').textContent = `${state.preset} · A channel`;

  document.getElementById('split-zip-btn').disabled = false;
}

function downloadSplitChannel(ch) {
  const bitmap = state.splitSource.bitmap;
  if (!bitmap) return;
  const channels = splitBitmapToChannels(bitmap, bitmap.width);
  const imgData = channels[ch];
  const canvas = document.createElement('canvas');
  canvas.width = imgData.width;
  canvas.height = imgData.height;
  canvas.getContext('2d').putImageData(imgData, 0, 0);
  canvas.toBlob((blob) => {
    const label = state.preset === 'orm'
      ? { r: 'AO', g: 'Roughness', b: 'Metallic', a: 'Alpha' }[ch]
      : { r: 'R', g: 'G', b: 'B', a: 'A' }[ch];
    downloadBlob(blob, `${label}_${state.splitSource.width}x${state.splitSource.height}.png`);
  }, 'image/png');
}

async function downloadSplitZip() {
  const bitmap = state.splitSource.bitmap;
  if (!bitmap) return;
  const channels = splitBitmapToChannels(bitmap, bitmap.width);
  const zip = new JSZip();

  const labels = state.preset === 'orm'
    ? { r: 'AO', g: 'Roughness', b: 'Metallic', a: 'Alpha' }
    : { r: 'R', g: 'G', b: 'B', a: 'A' };

  for (const ch of ['r', 'g', 'b', 'a']) {
    const imageData = channels[ch];
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    zip.file(`${labels[ch]}_${bitmap.width}x${bitmap.height}.png`, blob);
  }

  const content = await zip.generateAsync({ type: 'blob' });
  downloadBlob(content, `split_${bitmap.width}x${bitmap.height}.zip`);
}

init();
