import { createSmoothClock, songTime } from '../logic/clock.js';

const UNLOCK_TIMEOUT = 2000;

export function createEngine() {
  let context = null;
  let clock;
  let track = null;
  let userOffset = 0;
  let hasRun = false;
  const interrupted = new Set();
  const fading = new Set();

  function getContext() {
    if (context) return context;
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) throw new Error('Web Audio is unavailable');
    context = new AudioContext();
    clock = createSmoothClock({ audioNow: () => context.currentTime, perfNow: () => performance.now() });
    hasRun = context.state === 'running';
    context.addEventListener('statechange', () => {
      const wasRunning = hasRun;
      hasRun = context.state === 'running';
      if (wasRunning && !hasRun) {
        for (const callback of interrupted) callback();
      }
    });
    return context;
  }

  async function unlock() {
    try {
      const audioSession = globalThis.navigator?.audioSession;
      if (audioSession) audioSession.type = 'playback';
    } catch {
      // Older and restricted browsers can still attempt to start Web Audio.
    }
    let audio;
    try {
      audio = getContext();
    } catch {
      return false;
    }
    if (audio.state === 'running') return true;
    if (audio.state === 'closed') return false;

    return new Promise(resolve => {
      const finish = ok => {
        clearTimeout(timer);
        audio.removeEventListener('statechange', check);
        resolve(ok);
      };
      const check = () => {
        if (audio.state === 'running') finish(true);
        else if (audio.state === 'closed') finish(false);
      };
      const timer = setTimeout(() => finish(audio.state === 'running'), UNLOCK_TIMEOUT);
      audio.addEventListener('statechange', check);
      try {
        Promise.resolve(audio.resume()).then(check, () => finish(false));
      } catch {
        finish(false);
      }
    });
  }

  async function load(url) {
    const audio = getContext();
    const response = await fetch(url, { mode: 'same-origin', redirect: 'error' });
    if (!response.ok) throw new Error(`Could not load audio (HTTP ${response.status})`);
    return audio.decodeAudioData(await response.arrayBuffer());
  }

  // Positions are in song time. The buffer starts `lead` seconds before song time 0.
  function schedule(buffer, lead, position, leadIn) {
    const audio = getContext();
    const when = audio.currentTime + Math.max(0, leadIn);
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    const node = { source, gain };
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(audio.destination);
    track = { buffer, lead, position, when, node, pausedAt: null };
    const scheduled = track;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      fading.delete(node);
      scheduled.node = null;
    };
    source.start(when, position + lead);
  }

  function outputLatency() {
    return context.outputLatency ?? context.baseLatency ?? 0;
  }

  function positionAt(clockNow) {
    const latency = outputLatency();
    const corrected = songTime({ clockNow, startAt: track.when - track.position, outputLatency: latency, userOffset });
    // A negative calibration value must not make a count-in hittable before the source starts.
    if (context.currentTime < track.when) {
      const limit = track.position - Math.max(0, latency + userOffset);
      return Math.min(corrected, limit - 1e-9);
    }
    return corrected;
  }

  function time() {
    if (!track) return 0;
    if (track.pausedAt !== null) return track.pausedAt;
    return positionAt(context.state === 'running' ? clock.now() : context.currentTime);
  }

  function eventTime(event) {
    const now = time();
    if (!track || track.pausedAt !== null || !Number.isFinite(event?.timeStamp)) return now;
    const stamp = event.timeStamp > 1e12 ? event.timeStamp - performance.timeOrigin : event.timeStamp;
    return now - Math.max(0, performance.now() - stamp) / 1000;
  }

  function stop({ fade = 0 } = {}) {
    const node = track?.node;
    track = null;
    if (!node) return;
    const now = context.currentTime;
    if (fade > 0) {
      node.gain.gain.setValueAtTime(node.gain.gain.value, now);
      node.gain.gain.linearRampToValueAtTime(0, now + fade);
      node.source.stop(now + fade);
      fading.add(node);
    } else {
      node.source.stop(now);
    }
  }

  // Song time 0 comes after `leadIn`; the `lead` part of the buffer sounds during it.
  function play(buffer, { leadIn = 0, lead = 0 } = {}) {
    stop();
    for (const node of fading) node.source.stop(context.currentTime);
    fading.clear();
    schedule(buffer, lead, -lead, leadIn - lead);
  }

  function pause() {
    if (!track || track.pausedAt !== null) return;
    const now = context.currentTime;
    track.pausedAt = positionAt(now);
    track.position = Math.min(track.buffer.duration - track.lead, track.position + Math.max(0, now - track.when));
    const node = track.node;
    track.node = null;
    if (node) node.source.stop(now);
  }

  function resume({ leadIn = 0 } = {}) {
    if (track && track.pausedAt !== null) schedule(track.buffer, track.lead, track.position, leadIn);
  }

  function onInterrupted(fn) {
    interrupted.add(fn);
    return () => interrupted.delete(fn);
  }

  function setOffset(sec) {
    if (Number.isFinite(sec)) userOffset = Math.max(-0.4, Math.min(0.4, sec));
  }

  return { unlock, load, play, pause, resume, stop, time, eventTime, onInterrupted, setOffset,
    get context() { return context; } };
}
