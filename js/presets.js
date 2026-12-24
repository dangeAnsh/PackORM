const PRESETS = {
  orm: {
    name: 'glTF / UE ORM',
    channels: {
      r: { label: 'Ambient Occlusion', defaultFill: 255 },
      g: { label: 'Roughness', defaultFill: 128 },
      b: { label: 'Metallic', defaultFill: 0 },
      a: { label: 'Alpha / Unused', defaultFill: 255 }
    }
  },
  unity: {
    name: 'Unity Mask Map',
    channels: {
      r: { label: 'Metallic', defaultFill: 0 },
      g: { label: 'Ambient Occlusion', defaultFill: 255 },
      b: { label: 'Detail Mask', defaultFill: 0 },
      a: { label: 'Smoothness (inverted roughness)', defaultFill: 128 }
    }
  },
  custom: {
    name: 'Custom',
    channels: {
      r: { label: 'Channel R', defaultFill: 255 },
      g: { label: 'Channel G', defaultFill: 255 },
      b: { label: 'Channel B', defaultFill: 255 },
      a: { label: 'Channel A', defaultFill: 255 }
    }
  }
};

export function applyPreset(presetName, state) {
  const preset = PRESETS[presetName];
  if (!preset) return;
  state.preset = presetName;
  for (const ch of ['r', 'g', 'b', 'a']) {
    const slot = preset.channels[ch];
    state.channels[ch].label = slot.label;
    state.channels[ch].defaultFill = slot.defaultFill;
  }
}

export function getChannelLabel(presetName, channel) {
  const preset = PRESETS[presetName];
  if (!preset) return `Channel ${channel.toUpperCase()}`;
  return preset.channels[channel].label;
}

export function getDefaultFilename(presetName, resolution, format) {
  const map = { orm: 'ORM', unity: 'MaskMap', custom: 'Channels' };
  const base = map[presetName] || 'Channels';
  const ext = format === 'png' ? 'png' : 'webp';
  return `material_${base}_${resolution}.${ext}`;
}

export { PRESETS };
