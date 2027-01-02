// Positions in assets/gacha/sfx.mp3 and music.mp3, printed by art/music/make.py.
const clips = {
  appear: [.1, 1.3], swish: [1.5, .36], rise1: [1.96, 1], rise2: [3.06, 1.3], rise3: [4.46, 1.7],
  eyes: [6.26, .65], large: [7.01, 1.25], dive: [8.36, .62], heart: [9.08, .42], crack: [9.6, .5],
  splitting: [10.2, .95], pop: [11.25, 1.4], burst: [12.75, 2.5], shine: [15.35, .9], glory: [16.35, 1.9],
};
const HIT = 7.68;
const songLength = { normal: 3.8, rare: 7.6, super: 11.4, song: 11.4, duplicate: 2.4 };
const risen = { rare: 'rise1', super: 'rise2', song: 'rise3' };
const loading = new WeakMap();

export function loadGachaAudio(context) {
  if (!context) return null;
  let assets = loading.get(context);
  if (assets) return assets;
  assets = { effects: null, music: null };
  loading.set(context, assets);
  for (const [key, file] of [['effects', 'sfx.mp3'], ['music', 'music.mp3']]) {
    fetch(new URL(`../assets/gacha/${file}`, import.meta.url), { mode: 'same-origin' })
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then(data => context.decodeAudioData(data))
      .then(buffer => { assets[key] = buffer; })
      .catch(() => { loading.delete(context); /* The synthesized sounds remain. */ });
  }
  return assets;
}

// The music's hit lands on the burst, so longer shows simply start it later.
export function gachaCues(show) {
  const at = name => show.beats.find(beat => beat.name === name).at;
  const burst = at('burst');
  const big = !show.duplicate && show.tier !== 'normal';
  const cues = [[at('gather'), 'appear']];
  for (let i = 1; i < show.shots.length; i++) {
    const shot = show.shots[i];
    const previous = show.shots[i - 1];
    if (shot.angle !== previous.angle && shot.at !== burst) {
      cues.push([shot.at, shot.angle === 'close' ? 'dive' : 'swish']);
      if (shot.angle === 'close') {
        for (let beat = shot.at + .16; beat + .3 < show.blackout.at; beat += .36) cues.push([beat, 'heart']);
      }
    }
    if (shot.color !== previous.color) cues.push([shot.at, risen[shot.color]]);
  }
  for (const [i, cut] of show.cutins.entries()) {
    if (!i || cut.at !== show.cutins[i - 1].at) cues.push([cut.at, cut.kind]);
  }
  cues.push([at('crack'), 'crack'], [burst, big ? 'burst' : 'pop'], [show.revealAt, big ? 'glory' : 'shine']);
  if (big) cues.push([Math.max(at('crack'), burst - clips.splitting[1]), 'splitting']);
  return {
    cues: cues.sort((a, b) => a[0] - b[0]),
    music: { start: Math.max(0, burst - HIT), from: Math.max(0, HIT - burst), burst,
      length: songLength[show.duplicate ? 'duplicate' : show.tier] },
  };
}

const chords = {
  normal: [48, 55],
  rare: [50, 54, 57],
  super: [45, 52, 56, 60],
  song: [48, 52, 55, 59, 62],
};
const fanfares = {
  normal: [[0, [72]], [.13, [79]]],
  rare: [[0, [60, 64, 67]], [.18, [65, 69, 72]], [.38, [67, 72, 76]]],
  super: [[0, [53, 60, 65]], [.22, [57, 64, 69]], [.45, [62, 69, 74, 77]],
    [.72, [65, 72, 77, 81]], [1.02, [70, 74, 77, 84]]],
  song: [[0, [57, 64, 69]], [.20, [60, 67, 72, 76]], [.42, [65, 72, 77, 81]],
    [.68, [67, 74, 79, 83]], [1, [72, 76, 79, 84, 86]]],
};
const frequency = note => 440 * 2 ** ((note - 69) / 12);
const rises = {
  rare: [64, 71, 76],
  super: [68, 75, 80, 84],
  song: [72, 79, 84, 88, 91],
};

export function createGachaSound(context, destination = context?.destination) {
  let output;
  let lead;
  let show;
  let fanfareAt = Infinity;
  let skipped = false;
  let disposed = false;
  const voices = new Set();
  const assets = loadGachaAudio(context);
  let score;

  function connect() {
    if (output) return;
    output = context.createDynamicsCompressor();
    output.threshold.value = -16;
    output.knee.value = 10;
    output.ratio.value = 5;
    output.attack.value = .002;
    output.release.value = .14;
    output.connect(destination);
    lead = context.createGain();
    lead.connect(output);
  }

  function voice(source, bus, at, length, volume, attack = .017) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length - .009);
    gain.gain.linearRampToValueAtTime(0, at + length);
    source.connect(gain);
    gain.connect(bus);
    const entry = { source, gain, end: at + length };
    voices.add(entry);
    source.onended = () => {
      voices.delete(entry);
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
    source.stop(entry.end);
  }

  function clip(buffer, bus, at, from, length, volume, fadeIn = 0, fadeOut = .01) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(fadeIn ? 0 : volume, at);
    if (fadeIn) gain.gain.linearRampToValueAtTime(volume, at + fadeIn);
    gain.gain.setValueAtTime(volume, at + length - fadeOut);
    gain.gain.linearRampToValueAtTime(0, at + length);
    source.connect(gain);
    gain.connect(bus);
    const entry = { source, gain, end: at + length };
    voices.add(entry);
    source.onended = () => {
      voices.delete(entry);
      source.disconnect();
      gain.disconnect();
    };
    source.start(at, from, length);
  }

  function effect(name, bus, at, volume = .62) {
    const [from, length] = clips[name];
    clip(assets.effects, bus, at, from, length, volume);
  }

  function chorus(at, length) {
    if (!assets.music) return;
    score = context.createGain();
    score.connect(output);
    clip(assets.music, score, at, HIT, length, .4, 0, 1.3);
  }

  function playRecorded(start) {
    const { cues, music } = gachaCues(show);
    for (const [at, name] of cues) {
      if (at < show.beats[6].at) effect(name, lead, start + at);
      else effect(name, output, start + at, name === 'burst' ? .8 : .62);
    }
    if (assets.music) {
      clip(assets.music, lead, start + music.start, music.from, music.burst - music.start, .95,
        music.from ? .25 : 0, .012);
      chorus(start + music.burst, music.length);
    }
    if (show.blackout) {
      lead.gain.setValueAtTime(1, start + show.blackout.at - .02);
      lead.gain.linearRampToValueAtTime(0, start + show.blackout.at);
      lead.gain.setValueAtTime(0, start + show.blackout.until - .005);
      lead.gain.linearRampToValueAtTime(1, start + show.blackout.until);
    }
    fanfareAt = start + music.burst;
  }

  function tone(bus, at, note, length, volume, { type = 'sine', glide = 0, attack } = {}) {
    const source = context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(frequency(note), at);
    if (glide) source.frequency.exponentialRampToValueAtTime(frequency(note + glide), at + length);
    voice(source, bus, at, length, volume, attack);
  }

  function noise(at, length, volume, smoothing = .72, attack = .004) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let low = 0;
    let seed = 25081;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      low = smoothing * low + (1 - smoothing) * (2 * seed / 2 ** 32 - 1);
      samples[i] = low;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    voice(source, lead, at, length, volume, attack);
  }

  function fanfare(at, short = false) {
    fanfareAt = at;
    if (short) {
      tone(output, at, 72, .15, .044);
      for (const note of chords[show.tier]) tone(output, at + .11, note + 24, .31, .021);
      return;
    }
    const phrases = fanfares[show.tier];
    for (const [index, [delay, notes]] of phrases.entries()) {
      const last = index === phrases.length - 1;
      const length = phrases.length > 3 ? (last ? .94 : .34) : (last ? .36 : .19);
      for (const note of notes) tone(output, at + delay, note, length,
        notes.length === 1 ? .066 : .026, { type: 'triangle' });
    }
  }

  return {
    play(next, { immediate = false } = {}) {
      if (disposed || show) return;
      show = next;
      if (context?.state !== 'running') return;
      connect();
      const start = context.currentTime + .008;
      if (immediate) {
        if (assets.effects) {
          fanfareAt = start;
          effect('shine', output, start);
        } else fanfare(start, true);
        return;
      }
      if (assets.effects) {
        playRecorded(start);
        return;
      }
      const [, lights, gather, tell, , split, burst, , reveal] = show.beats;
      const step = (gather.at - lights.at) / 4;
      for (let i = 0; i < 4; i++) tone(lead, start + lights.at + i * step, 53 + i * 3, .095, .034);
      tone(lead, start + gather.at, 40, tell.at - gather.at + .26, .076,
        { glide: 13, type: 'triangle', attack: .22 });
      for (let i = 1; i < show.shots.length; i++) {
        const shot = show.shots[i];
        const previous = show.shots[i - 1];
        const at = start + shot.at;
        if (shot.angle !== previous.angle && shot.at !== burst.at) {
          noise(at, .14, .091, .53, .024);
          tone(lead, at, 67, .15, .030, { glide: -16 });
          if (shot.angle === 'close') {
            for (let beat = .12; shot.at + beat + .18 < show.blackout.at; beat += .31) {
              tone(lead, at + beat, 35, .12, .084, { glide: -5, attack: .008 });
              tone(lead, at + beat + .10, 31, .10, .056, { glide: -3, attack: .007 });
            }
          }
        }
        if (shot.color !== previous.color) {
          const notes = rises[shot.color];
          for (let j = 0; j < notes.length; j++) {
            tone(lead, at + j * .029, notes[j], .44 + j * .065, .033, { type: 'triangle' });
          }
          if (shot.color === 'super' && shot.move === 'shake') {
            tone(lead, at, 29, .81, .096, { type: 'triangle', glide: -7, attack: .03 });
          }
        }
      }
      for (let i = 0; i < show.cutins.length; i++) {
        const cut = show.cutins[i];
        if (i && cut.at === show.cutins[i - 1].at) continue;
        const at = start + cut.at;
        noise(at, .16, .112, .67);
        tone(lead, at, cut.kind === 'large' ? 44 : 58, .23, .074, { glide: -10 });
      }
      if (show.blackout) {
        const at = start + show.blackout.at;
        lead.gain.setValueAtTime(1, at - .012);
        lead.gain.linearRampToValueAtTime(0, at);
        lead.gain.setValueAtTime(0, start + show.blackout.until - .008);
        lead.gain.linearRampToValueAtTime(1, start + show.blackout.until);
      }
      noise(start + split.at, .11, .075);
      if (show.blackout) noise(start + split.at + .13, .35, .088, .48);
      noise(start + burst.at, .39, .14, .83);
      tone(lead, start + burst.at, 42, .37, .088, { glide: -14 });
      fanfare(start + reveal.at, show.duplicate);
    },
    skip({ short = false } = {}) {
      if (disposed || (skipped && !short) || !show || context?.state !== 'running') return;
      skipped = true;
      connect();
      const now = context.currentTime;
      if (now >= fanfareAt && (!short || !voices.size)) return;
      if (typeof lead.gain.cancelAndHoldAtTime === 'function') lead.gain.cancelAndHoldAtTime(now);
      else lead.gain.cancelScheduledValues(now);
      lead.gain.linearRampToValueAtTime(0, now + .025);
      for (const { source, end } of voices) if (end > now + .025) source.stop(now + .025);
      if (!assets.effects) {
        fanfare(now + .027, short || show.duplicate);
        return;
      }
      const big = !show.duplicate && show.tier !== 'normal';
      effect(big ? 'glory' : 'shine', output, now + .03);
      if (!short) chorus(now + .03, songLength[show.duplicate ? 'duplicate' : show.tier]);
    },
    // Makes room for the preview of a newly won song.
    fadeMusic(seconds = .7) {
      if (disposed || !score) return;
      score.gain.setValueAtTime(1, context.currentTime);
      score.gain.linearRampToValueAtTime(0, context.currentTime + seconds);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (output && context.state === 'running') {
        // A short fade avoids a click when loud music is interrupted.
        const mute = context.createGain();
        const stopAt = context.currentTime + .09;
        output.disconnect();
        output.connect(mute);
        mute.connect(destination);
        mute.gain.setValueAtTime(1, context.currentTime);
        mute.gain.linearRampToValueAtTime(0, stopAt - .02);
        let left = voices.size;
        const release = () => {
          lead.disconnect();
          score?.disconnect();
          output.disconnect();
          mute.disconnect();
        };
        if (!left) release();
        for (const { source, gain } of voices) {
          source.onended = () => {
            source.disconnect();
            gain.disconnect();
            if (!--left) release();
          };
          source.stop(stopAt);
        }
        voices.clear();
        return;
      }
      for (const { source, gain, end } of voices) {
        source.onended = null;
        if (end > context.currentTime) source.stop();
        source.disconnect();
        gain.disconnect();
      }
      voices.clear();
      lead?.disconnect();
      score?.disconnect();
      output?.disconnect();
    },
  };
}
