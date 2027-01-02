const KEY = 'rhythm:settings';
const DEFAULTS = { offset: 0, tapVolume: 0.6, music: true };

function normalize(settings) {
  const { offset, tapVolume } = settings ?? {};
  if (!Number.isFinite(offset) || Math.abs(offset) > 0.4 ||
      !Number.isFinite(tapVolume) || tapVolume < 0 || tapVolume > 1) {
    return { ...DEFAULTS };
  }
  return { offset, tapVolume, music: settings.music !== false };
}

export function loadSettings(storage) {
  try {
    return normalize(JSON.parse(storage.getItem(KEY)));
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(storage, settings) {
  try {
    storage.setItem(KEY, JSON.stringify(normalize(settings)));
  } catch {
    // The current settings stay usable in memory.
  }
}
