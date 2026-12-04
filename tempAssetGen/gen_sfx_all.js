const fs = require('fs');
const path = require('path');
const audio = require('/Users/bomoldenhauer/.claude/plugins/cache/ls-extensions/ls-clad/1.1.0/skills/build-sfx/tools');
const p = audio.sfx_presets;
const SR = audio.SAMPLE_RATE;
const PROJECT_ASSETS_SFX = '/Users/bomoldenhauer/Documents/Set up Lens Studio/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });

const isSt = (b) => b && b.left;
const toSt = (b) => (isSt(b) ? b : { left: Float32Array.from(b), right: Float32Array.from(b) });
const len = (b) => (isSt(b) ? b.left.length : b.length);
// layers: [buf, offsetSec, gain]
function layer(totalSec, layers) {
  const anySt = layers.some(([b]) => isSt(b));
  const n = Math.max(Math.floor(totalSec * SR), ...layers.map(([b, o]) => len(b) + Math.floor(o * SR)));
  if (!anySt) {
    const out = new Float32Array(n);
    for (const [b, o, g] of layers) audio.addInto(out, b, Math.floor(o * SR), g);
    return out;
  }
  const out = { left: new Float32Array(n), right: new Float32Array(n) };
  for (const [b, o, g] of layers) {
    const s = toSt(b); const off = Math.floor(o * SR);
    for (let i = 0; i < s.left.length && i + off < n; i++) { out.left[i + off] += s.left[i] * g; out.right[i + off] += s.right[i] * g; }
  }
  return out;
}
function trim(b, sec) {
  const n = Math.min(len(b), Math.floor(sec * SR));
  return isSt(b) ? { left: b.left.slice(0, n), right: b.right.slice(0, n) } : b.slice(0, n);
}
function fade(b, sec) { if (isSt(b)) { audio.fadeOut(b.left, sec); audio.fadeOut(b.right, sec); } else audio.fadeOut(b, sec); return b; }
function reverse(b) { if (isSt(b)) { b.left.reverse(); b.right.reverse(); } else b.reverse(); return b; }

const renders = {
  ButtonClick: () => audio.mix_bus.applyFx(p.uiClick({ character: 'soft', pitch: 2 }), { hpf: 120 }),
  DecorationPickup: () => {
    const pop = p.uiPop({ pitch: 7 });
    const glass = trim(p.impact({ material: 'glass', size: 0.5 }), 0.15);
    return audio.mix_bus.applyFx(trim(layer(0.15, [[pop, 0, 0.8], [glass, 0, 0.3]]), 0.15), { hpf: 300 });
  },
  SnapToBranch: () => {
    const a = audio.synth_voices.bell(84, 0.5, 100, 240); // C6
    const b = audio.synth_voices.bell(91, 0.5, 90, 240);  // G6
    const c = audio.synth_voices.bell(96, 0.4, 70, 240);  // C7
    const tick = trim(p.impact({ material: 'glass', size: 0.4 }), 0.08);
    const mix = layer(0.45, [[tick, 0, 0.25], [a, 0, 0.6], [b, 0.05, 0.45], [c, 0.1, 0.3]]);
    return trim(audio.mix_bus.applyFx(trim(mix, 0.45), { hpf: 200, lpf: 9000, reverb: 'smallRoom', gain: 0.9 }), 0.48);
  },
  ReturnWhoosh: () => {
    const w = reverse(p.whoosh({ duration: 0.6, size: 0.7, direction: 'by' }));
    return audio.mix_bus.applyFx(trim(w, 0.62), { hpf: 150, lpf: 7000, gain: 0.8 });
  },
  FinaleShimmer: () => {
    const rise = p.riser({ duration: 1.5 });
    const spark = p.sparkle({ duration: 2.4 });
    const chime = p.magicChime();
    const mix = layer(2.5, [[rise, 0, 0.35], [spark, 0.1, 0.6], [chime, 1.3, 0.7]]);
    const out = audio.mix_bus.applyFx(trim(mix, 2.5), { hpf: 120, reverb: 'plate', gain: 0.9 });
    const t = trim(out, 2.5);
    if (isSt(t)) { audio.humanize.ampWobble(t.left, 0.4, 0.08); audio.humanize.ampWobble(t.right, 0.4, 0.08); }
    return t;
  },
};

const results = [];
for (const [name, fn] of Object.entries(renders)) {
  let buf = fn();
  fade(buf, name === 'FinaleShimmer' ? 0.25 : name === 'SnapToBranch' ? 0.12 : name === 'ButtonClick' ? 0.005 : 0.01);
  audio.mix_bus.masterChain(buf, { normalize: 'peak' });
  const file = path.join(PROJECT_ASSETS_SFX, name + '.wav');
  audio.WavBuilder.write(buf, file);
  let peak = 0;
  for (const ch of isSt(buf) ? [buf.left, buf.right] : [buf]) for (const v of ch) peak = Math.max(peak, Math.abs(v));
  results.push({ name, path: file, duration_s: +(len(buf) / SR).toFixed(3), peak_db: +(20 * Math.log10(peak)).toFixed(2) });
}
console.log(JSON.stringify(results));
