// BackgroundMusic — cozy festive holiday bed, I-vi-IV-V in F major, swung, 32 s seamless loop.
const fs = require('fs');
const path = require('path');
const m = require('/Users/bomoldenhauer/.claude/plugins/cache/ls-extensions/ls-clad/1.1.0/skills/build-music/tools');

const PROJECT_ASSETS_SFX = '/Users/bomoldenhauer/Documents/Set up Lens Studio/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });

// 12 bars of 4/4 at 90 BPM = exactly 32.0 s (closest bar-aligned tempo to ~88 BPM for a 32 s loop).
const BPM = 90;
const BARS = 12;
const LOOP_SEC = BARS * 4 * 60 / BPM;   // 32.0
const SR = 44100;

const { chords, meta } = m.composeChords({
    genre: 'pop', key: 'F3', scale: 'major',
    progression: ['I', 'vi', 'IV', 'V'], voice: 'electricPiano',
});
console.log('harmony', JSON.stringify(meta), 'bpm', BPM);

// Tile the 4-chord progression across all 12 bars.
const allChords = [];
for (let b = 0; b < BARS; b++) allChords.push(chords[b % chords.length]);

const swing = { groove: 'swing', swingAmount: 0.17 };

// Warm EP pads with a soft strum.
const epEv = m.chordEvents(allChords, { voice: 'electricPiano', bars: BARS, velocity: 62, stagger: 0.12 });

// Celesta/glockenspiel arpeggios: musicBox (celesta-like) + bell accents (glock) in section B.
const styles = ['up-down', 'alberti', 'up'];
const arpStyle = styles[Math.floor(Math.random() * styles.length)];
const arpEv = m.composeArpeggio({ chords: allChords, style: arpStyle, density: 8, octave: 2, velocity: 58 });
const glockEv = m.composeArpeggio({ chords: allChords, style: 'pedal', density: 2, octave: 3, velocity: 40 })
    .filter(e => (e.time / 4) >= 4 && (e.time / 4) < 8);   // bars 5-8 only (lift in the middle)
console.log('arp style', arpStyle);

// Soft round bass.
const bassEv = m.composeBass({ chords: allChords, genre: 'pop', style: 'root-fifth', bars: BARS, variation: 0.25 });

// Sleigh-bell shaker on off-beat 8ths (+ ghost 16ths for jingle).
const shakerMidi = m.DRUM_MAP.shaker.midi;
const shakerEv = [];
for (let b = 0; b < BARS; b++) {
    for (let beat = 0; beat < 4; beat++) {
        const t = b * 4 + beat;
        shakerEv.push({ time: t + 0.5, beats: 0.25, value: shakerMidi, velocity: 72 });
        if (Math.random() < 0.35) shakerEv.push({ time: t + 0.75, beats: 0.2, value: shakerMidi, velocity: 40 });
    }
}

const tracks = [
    m.track('ep', 'electricPiano', epEv, {
        fx: { hpf: 160, lpf: 3200, reverb: 'mediumRoom', chorus: { voices: 2, mix: 0.25 }, gain: 0.42 }, humanize: swing,
    }),
    m.track('celesta', 'musicBox', arpEv, {
        fx: { hpf: 500, lpf: 7000, reverb: 'largeHall', gain: 0.26, pan: 0.2 }, humanize: swing,
    }),
    m.track('glock', 'bell', glockEv, {
        fx: { hpf: 800, lpf: 8000, reverb: 'largeHall', gain: 0.12, pan: -0.25 }, humanize: swing,
    }),
    m.track('bass', 'subBass', bassEv, { fx: { hpf: 40, lpf: 600, gain: 0.55 }, humanize: swing }),
    m.track('sleigh', 'shaker', shakerEv, {
        fx: { hpf: 5000, gain: 0.22, pan: -0.15, reverb: 'smallRoom' }, humanize: swing,
    }),
];

// Render with tail, then fold the tail past 32 s back onto the head for a seamless loop.
const out = m.render(tracks, { bpm: BPM, duration: LOOP_SEC + 6, master: { normalize: 'peak', glue: true, width: 1.15 } });
const N = Math.round(LOOP_SEC * SR);
const L = new Float32Array(N), R = new Float32Array(N);
for (let i = 0; i < out.left.length; i++) {
    L[i % N] += out.left[i];
    R[i % N] += out.right[i];
}
// Bed level: peak at -8 dBFS so SFX chimes/clicks stay on top.
let pk = 0;
for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
const target = Math.pow(10, -8 / 20);
const g = target / pk;
for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }

const outPath = path.join(PROJECT_ASSETS_SFX, 'BackgroundMusic.wav');
m.WavBuilder.write({ left: L, right: R }, outPath);
console.log('wrote', outPath, 'samples', N, 'sec', N / SR);
