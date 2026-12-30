const MAX_DRIFT = 0.03;
const SETTLE_SECONDS = 1;

export function createSmoothClock({ audioNow, perfNow }) {
  let lastAudio = audioNow();
  let lastPerf = perfNow();
  return {
    now() {
      const audio = audioNow();
      const perf = perfNow();
      const elapsed = Math.max(0, perf - lastPerf) / 1000;
      // Ease back toward the audio clock; a single audio stall must not leave us ahead for good.
      const lead = Math.min(MAX_DRIFT, Math.max(0, lastAudio + elapsed - audio));
      const predicted = lastAudio + elapsed - lead * Math.min(1, elapsed / SETTLE_SECONDS);
      lastPerf = perf;
      lastAudio = Math.max(lastAudio, audio, Math.min(predicted, audio + MAX_DRIFT));
      return lastAudio;
    },
  };
}

export function songTime({ clockNow, startAt, outputLatency, userOffset }) {
  return clockNow - startAt - outputLatency - userOffset;
}
