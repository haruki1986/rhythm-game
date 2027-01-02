const analysisRate = 22050;
const markRadius = 1500;
const searchRadius = 150;
export const FADE_IN = 2;
export const FADE_OUT = 4;

function mono(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
    buffer.getChannelData(channel));
  if (channels.length === 1) return channels[0];

  const pcm = new Float32Array(buffer.length);
  for (const samples of channels) {
    for (let i = 0; i < pcm.length; i++) pcm[i] += samples[i];
  }
  for (let i = 0; i < pcm.length; i++) pcm[i] /= channels.length;
  return pcm;
}

export async function decodeForAnalysis(arrayBuffer) {
  const OfflineContext = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const context = new OfflineContext(1, 1, analysisRate);
  return mono(await context.decodeAudioData(arrayBuffer));
}

// The same one-millisecond time grid is used for every decoding sample rate.
function envelope(pcm, rate, start, length) {
  const smoothing = 9;
  const values = new Float32Array(length + smoothing - 1);
  const samplesPerMs = rate / 1000;
  for (let i = 0; i < values.length; i++) {
    const bin = start + i - (smoothing - 1) / 2;
    const from = Math.round(bin * samplesPerMs);
    const to = Math.round((bin + 1) * samplesPerMs);
    let sum = 0;
    const limit = Math.min(to, pcm.length);
    for (let sample = Math.max(0, from); sample < limit; sample++) {
      sum += pcm[sample] ** 2;
    }
    values[i] = sum / Math.max(1, to - from);
  }
  // Smooth over the carrier wave so that matching follows the attack shape.
  const smoothed = new Float32Array(length);
  let sum = values.subarray(0, smoothing).reduce((total, value) => total + value, 0);
  for (let i = 0; i < length; i++) {
    smoothed[i] = Math.sqrt(Math.max(0, sum) / smoothing);
    sum += (values[i + smoothing] ?? 0) - values[i];
  }
  return smoothed;
}

export function makeMark(pcm, rate) {
  const values = envelope(pcm, rate, 0, Math.ceil(pcm.length / rate * 1000));
  let peak = 0;
  let rise = 0;
  for (let i = 0; i < values.length; i++) {
    peak = Math.max(peak, values[i]);
    rise = Math.max(rise, values[i] - (values[i - 12] ?? 0));
  }
  if (peak <= 0.00001 || rise <= 0.00001) return null;

  const onset = values.findIndex((value, i) =>
    value >= peak * 0.08 && value - (values[i - 12] ?? 0) >= rise * 0.2);
  const start = Math.max(0, onset) - markRadius;
  const shape = new Float32Array(markRadius * 2 + 1);
  const from = Math.max(0, start);
  shape.set(values.subarray(from, Math.max(from, start + shape.length)), from - start);
  return { start, shape };
}

export function measureShift(mark, pcm, rate) {
  if (!mark || !Number.isInteger(mark.start) || mark.shape?.length !== markRadius * 2 + 1) return 0;
  const { start, shape } = mark;
  const observed = envelope(pcm, rate, start - searchRadius, shape.length + searchRadius * 2);
  const mean = shape.reduce((sum, value) => sum + value, 0) / shape.length;
  const centered = shape.map(value => value - mean);
  const energy = centered.reduce((sum, value) => sum + value ** 2, 0);
  if (energy <= 1e-12) return 0;

  const scores = new Float64Array(searchRadius * 2 + 1);
  let best = searchRadius;
  for (let offset = 0; offset < scores.length; offset++) {
    let sum = 0, squares = 0, product = 0;
    for (let i = 0; i < shape.length; i++) {
      const value = observed[offset + i];
      sum += value;
      squares += value ** 2;
      product += value * centered[i];
    }
    const variance = squares - sum ** 2 / shape.length;
    scores[offset] = variance > 1e-12 ? product / Math.sqrt(energy * variance) : 0;
    if (scores[offset] > scores[best]) best = offset;
  }
  if (scores[best] < 0.75) return 0;

  // Interpolate the peak to keep sub-millisecond precision.
  const before = scores[best - 1], after = scores[best + 1], center = scores[best];
  const curvature = 2 * (2 * center - before - after);
  const fraction = curvature > 0 ? (after - before) / curvature : 0;
  return (best - searchRadius + fraction) / 1000;
}

// Loudness follows the square, so the tail keeps fading instead of stopping suddenly.
export function fadeEdges(buffer, fadeIn, fadeOut) {
  const { length, sampleRate: rate } = buffer;
  const head = Math.min(length, Math.round(fadeIn * rate));
  const tail = Math.min(length, Math.round(fadeOut * rate));
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < head; i++) samples[i] *= (i / head) ** 2;
    for (let i = length - tail; i < length; i++) {
      samples[i] *= ((length - 1 - i) / Math.max(1, tail - 1)) ** 2;
    }
  }
  return buffer;
}

// The buffer also holds the music just before and after the played part, so that
// the fades happen outside the notes. `lead` is where song time 0 is in the buffer.
export async function prepareSong({ context, song, blob }) {
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const rate = decoded.sampleRate;
  const { title, charts, options } = song;
  const shift = measureShift(song.mark, mono(decoded), rate);
  const start = Math.round((options.start + shift) * rate);
  const frames = Math.round(charts.easy.duration * rate);
  const before = Math.max(0, Math.min(start, Math.round(FADE_IN * rate)));
  const after = Math.max(0, Math.min(decoded.length - start - frames, Math.round(FADE_OUT * rate)));
  const first = start - before;
  const buffer = context.createBuffer(decoded.numberOfChannels, before + frames + after, rate);
  const from = Math.max(0, first);
  const to = Math.min(decoded.length, first + buffer.length);

  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    if (to > from) {
      buffer.getChannelData(channel).set(decoded.getChannelData(channel).subarray(from, to), from - first);
    }
  }
  // A song played from its very beginning has no earlier music: keep that fade short.
  const lead = before / rate;
  fadeEdges(buffer, Math.max(1, lead), FADE_OUT);
  return { title, charts, buffer, lead };
}
