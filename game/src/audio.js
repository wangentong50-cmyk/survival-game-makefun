// Tiny procedural sound: WebAudio bleeps, no assets. Silent until the
// player first interacts (browser autoplay rule).
export function createAudio() {
  let ctx = null;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
    const ac = ensure();
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  }
  return {
    unlock: ensure,
    gather() { tone(520, 0.09, 'triangle', 0.06, 180); },
    craft() { tone(330, 0.12, 'triangle', 0.07, 220); tone(660, 0.14, 'sine', 0.05, 0); },
    hurt() { tone(140, 0.18, 'sawtooth', 0.09, -60); },
    wolfDown() { tone(220, 0.15, 'square', 0.05, -120); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sine', 0.08), i * 130)); },
    over() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.07), i * 160)); },
    // A wolf howl: a long note that rises, then falls away.
    howl() { tone(620, 0.9, 'sawtooth', 0.04, 160); setTimeout(() => tone(520, 0.8, 'sawtooth', 0.035, -220), 250); },
    // Distant thunder: a low rumble that slides down.
    thunder() { tone(95, 1.1, 'sawtooth', 0.07, -55); setTimeout(() => tone(70, 0.9, 'sine', 0.06, -25), 120); },
    // Eating: two quick soft munches.
    eat() { tone(300, 0.07, 'triangle', 0.07, -60); setTimeout(() => tone(260, 0.08, 'triangle', 0.06, -40), 110); },
    // Snare snapping shut: a sharp crack, then a low thud.
    trap() { tone(1400, 0.05, 'square', 0.06, -900); setTimeout(() => tone(120, 0.12, 'sine', 0.08, -40), 60); },
  };
}
