export function createTapSound(context) {
  const length = Math.round(context.sampleRate * 0.075);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / context.sampleRate;
    const envelope = Math.min(1, t / 0.003, (length - 1 - i) / (context.sampleRate * 0.01));
    const phase = 2 * Math.PI * (135 * t + 1.5 * (1 - Math.exp(-55 * t)));
    data[i] = 0.32 * envelope * Math.exp(-45 * t) * (Math.sin(phase) + 0.2 * Math.sin(2 * phase));
  }

  const gain = context.createGain();
  gain.gain.value = 0.6;
  gain.connect(context.destination);

  return {
    hit(grade) {
      if (grade === 'miss' || context.state !== 'running') return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      source.onended = () => source.disconnect();
      source.start();
    },
    setVolume(volume) {
      if (Number.isFinite(volume)) gain.gain.value = Math.max(0, Math.min(1, volume));
    },
  };
}
