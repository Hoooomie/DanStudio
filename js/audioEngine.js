// ============================================================================
// REAL-TIME WEB AUDIO AMBIENT SYNTH & FFT ANALYSER
// Synthesizes a Dreamcore / Neo-Soul Pad + Rhodes Chord + Tape Grain
// Zero external audio files required -> 100% reliable on GitHub Pages.
// ============================================================================

export class AmbientDawEngine {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.masterGain = null;
    this.filterNode = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.noiseGain = null;
    this.analyser = null;

    this.padOscs = [];
    this.lfo = null;
    this.modGain = null;
    this.noiseSource = null;

    this.params = {
      reverb: 68,
      cutoff: 1450,
      noise: 32,
      gain: 65
    };

    this.currentChord = [185.0, 220.0, 277.18, 329.63, 415.3]; // F#m9 default
  }

  initContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    // Analyser for Canvas Spectrum + Waveform
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.84;

    // Master Gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = (this.params.gain / 100) * 0.35;

    // Lowpass Filter (WARMTH)
    this.filterNode = this.ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = this.params.cutoff;
    this.filterNode.Q.value = 1.2;

    // Dry / Wet Reverb (SPACE)
    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();
    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = this._createAmbientImpulse(3.4, 2.4);

    this._applyReverbMix();

    // Routing: filter -> dry -> master -> analyser -> destination
    //          filter -> convolver -> wet -> master
    this.filterNode.connect(this.dryGain);
    this.filterNode.connect(this.convolver);
    this.convolver.connect(this.wetGain);

    this.dryGain.connect(this.masterGain);
    this.wetGain.connect(this.masterGain);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Tape Grain Noise Channel
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = (this.params.noise / 100) * 0.05;
    this.noiseGain.connect(this.filterNode);
  }

  _createAmbientImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  _startVoices() {
    this._stopVoices();

    const now = this.ctx.currentTime;

    // Breathing LFO modulating filter cutoff gently
    this.lfo = this.ctx.createOscillator();
    const lfoGain = this.modGain = this.ctx.createGain();
    this.lfo.frequency.value = this.breathRate;
    lfoGain.gain.value = 260;
    this.lfo.connect(lfoGain);
    lfoGain.connect(this.filterNode.frequency);
    this.lfo.start(now);

    // Warm Dreamcore Pad Voices (sine + triangle detuned pairs)
    this.padOscs = this.currentChord.map((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 5.5, now);

      oscGain.gain.setValueAtTime(0, now);
      oscGain.gain.setTargetAtTime(this.voiceLevel(idx), now, 0.08);

      osc.connect(oscGain);
      oscGain.connect(this.filterNode);
      osc.start(now);
      return { osc, oscGain };
    });

    // Subtle Tape Grain Noise
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.03 * white) / 1.03; // Brown/warm tape noise
      lastOut = output[i];
    }

    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;
    this.noiseSource.connect(this.noiseGain);
    this.noiseSource.start(now);
  }

  _stopVoices() {
    if (this.padOscs.length) {
      this.padOscs.forEach(({ osc, oscGain }) => {
        try { osc.stop(); osc.disconnect(); oscGain.disconnect(); } catch (_) {}
      });
      this.padOscs = [];
    }
    if (this.lfo) {
      try { this.lfo.stop(); this.lfo.disconnect(); } catch (_) {}
      this.lfo = null;
      this.modGain?.disconnect();
      this.modGain = null;
    }
    if (this.noiseSource) {
      try { this.noiseSource.stop(); this.noiseSource.disconnect(); } catch (_) {}
      this.noiseSource = null;
    }
  }

  async toggle() {
    this.initContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(0,this.ctx.currentTime,.012);
      this._stopVoices();
      this.isPlaying = false;
    } else {
      this.masterGain.gain.setTargetAtTime((this.params.gain/100)*.35,this.ctx.currentTime,.02);
      this._startVoices();
      this.isPlaying = true;
    }
    return this.isPlaying;
  }

  // Distribute the ambient synth voices across the visible mixer channels.
  voiceLevel(index) {
    const value = this.levels[index % this.levels.length];
    return value ? 0.14 / this.currentChord.length * 10 ** ((value - 85) / 50) : 0;
  }

  setScene(key, freqs, variant, levels) {
    const changed = this.sceneKey !== key;
    this.sceneKey = key;
    this.levels = levels;
    this.breathRate = 0.09 + (variant % 5) * 0.055;
    // Vary the register of the existing ambient chord, independent of the recording.
    this.currentChord = freqs.map((freq, i) =>
      freq * (i === variant % freqs.length ? 0.5 : (variant >> i) & 1 ? 2 : 1)
    );
    if (!this.isPlaying) return;
    const now = this.ctx.currentTime;
    this.lfo.frequency.setTargetAtTime(this.breathRate, now, 0.1);
    this.padOscs.forEach(({ osc, oscGain }, i) => {
      oscGain.gain.cancelScheduledValues(now);
      if (changed) {
        oscGain.gain.setTargetAtTime(0, now, 0.012);
        osc.frequency.setTargetAtTime(this.currentChord[i], now, 0.04);
      }
      oscGain.gain.setTargetAtTime(this.voiceLevel(i), now + (changed ? 0.06 : 0), 0.035);
    });
  }

  setParam(name, value) {
    this.params[name] = value;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (name === 'cutoff' && this.filterNode) {
      this.filterNode.frequency.setTargetAtTime(value, now, 0.05);
    } else if (name === 'reverb') {
      this._applyReverbMix();
    } else if (name === 'noise' && this.noiseGain) {
      this.noiseGain.gain.setTargetAtTime((value / 100) * 0.05, now, 0.05);
    } else if (name === 'gain' && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.isPlaying ? (value / 100) * 0.35 : 0, now, 0.05);
    }
  }

  _applyReverbMix() {
    if (!this.dryGain || !this.wetGain || !this.ctx) return;
    const wet = this.params.reverb / 100;
    const dry = 1 - wet * 0.45;
    this.wetGain.gain.setTargetAtTime(wet * 0.85, this.ctx.currentTime, 0.05);
    this.dryGain.gain.setTargetAtTime(dry, this.ctx.currentTime, 0.05);
  }

  getAnalyserData() {
    if (!this.analyser || !this.isPlaying) return null;
    const freq = new Uint8Array(this.analyser.frequencyBinCount);
    const wave = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freq);
    this.analyser.getByteTimeDomainData(wave);
    return { freq, wave };
  }
}

// ============================================================================
// CANVAS SPECTRUM & OSCILLOSCOPE RENDERER
// ============================================================================
export function startSpectrumVisualizer(canvas, engine) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let phase = 0;

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle DAW Grid lines
    ctx.strokeStyle = 'rgba(124, 68, 29, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    const data = engine.getAnalyserData();
    const bars = 48;
    const barW = w / bars;

    if (data) {
      // Live FFT Bars
      for (let i = 0; i < bars; i++) {
        const val = data.freq[i] / 255;
        const barH = Math.max(2, val * (h - 6));
        const x = i * barW + 1;
        const y = h - barH;
        const grad = ctx.createLinearGradient(0, y, 0, h);
        grad.addColorStop(0, '#9b4c25');
        grad.addColorStop(0.5, '#dc873a');
        grad.addColorStop(1, '#efbf72');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, Math.max(2, barW - 2.5), barH);
      }

      // Live Oscilloscope Overlay
      ctx.beginPath();
      ctx.strokeStyle = '#693b24';
      ctx.lineWidth = 1.4;
      const slice = w / data.wave.length;
      for (let i = 0; i < data.wave.length; i++) {
        const v = data.wave[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();
    } else {
      // Ambient Idle Breathing Sine + Soft Ghost Bars
      if (!reduceMotion.matches) phase += 0.024;
      for (let i = 0; i < bars; i++) {
        const norm = i / bars;
        const breath = (Math.sin(phase + norm * 6) * 0.5 + 0.5) * 0.28 + 0.08;
        const barH = breath * h;
        ctx.fillStyle = 'rgba(190, 115, 43, 0.35)';
        ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2.5), barH);
      }

      ctx.beginPath();
      ctx.strokeStyle = '#a85c2c';
      ctx.lineWidth = 1.7;
      for (let x = 0; x < w; x += 3) {
        const y =
          h / 2 +
          Math.sin(x * 0.032 + phase) * 8 * Math.sin(phase * 0.4 + x * 0.008);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    requestAnimationFrame(draw);
  }

  requestAnimationFrame(draw);
}
