// Quiet music for the menus. The loop points are the bar lines found by art/music/menu.py.
const TRACK = { file: 'menu.mp3', from: .25, to: 35.1591 };
const LEVEL = .3;

export function createBgm(engine, { enabled = true, doc = globalThis.document } = {}) {
  let wanted = false;
  let current = null;
  let loading = null;
  let buffer = null;

  function load() {
    const { context } = engine;
    if (!context || loading) return;
    loading = fetch(new URL(`../assets/${TRACK.file}`, import.meta.url), { mode: 'same-origin' })
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then(data => context.decodeAudioData(data))
      .then(decoded => {
        buffer = decoded;
        update();
      })
      .catch(() => { loading = null; /* The menus also work without music. */ });
  }

  function begin() {
    const { context } = engine;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = TRACK.from;
    source.loopEnd = TRACK.to;
    source.connect(gain);
    gain.connect(context.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    const now = context.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(LEVEL, now + .8);
    source.start(now, TRACK.from);
    current = { source, gain, startedAt: now };
  }

  function end(fade) {
    const { source, gain, startedAt } = current;
    current = null;
    const now = engine.context.currentTime;
    const level = LEVEL * Math.min(1, (now - startedAt) / .8);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(level, now);
    gain.gain.linearRampToValueAtTime(0, now + fade);
    source.stop(now + fade);
  }

  function update(fade = .5) {
    const play = wanted && enabled && !doc?.hidden;
    if (play && !current) {
      if (buffer) begin();
      else load();
    } else if (!play && current) end(fade);
  }

  // Music must not go on after the phone is locked or another app is opened.
  doc?.addEventListener('visibilitychange', () => update(.05));
  return {
    play() { wanted = true; update(); },
    stop(fade) { wanted = false; update(fade); },
    get enabled() { return enabled; },
    setEnabled(value) { enabled = value; update(.2); },
  };
}
