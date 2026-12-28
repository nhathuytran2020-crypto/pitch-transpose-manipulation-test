/*!
Minimal SoundTouch-like ESM (stereo) — WSOLA + rate transpose
API: export { SoundTouch, SimpleFilter, FifoSampleBuffer }
This code is provided as a lightweight, dependency-free implementation with an API
compatible with popular SoundTouchJS variants for the classes used by pitch worklets.
*/

const clamp = (x, min, max) => x < min ? min : (x > max ? max : x);

class FifoSampleBuffer {
  constructor() {
    this._vec = new Float32Array(0);
    this._pos = 0;
    this._frames = 0;
  }
  get vector() { return this._vec; }
  get position() { return this._pos; }
  get frameCount() { return this._frames; }
  get startIndex() { return this._pos * 2; }
  get endIndex() { return (this._pos + this._frames) * 2; }
  
  clear() {
    this._vec = new Float32Array(0);
    this._pos = 0;
    this._frames = 0;
  }
  
  ensureCapacity(frames = 0) {
    const need = frames * 2;
    const requiredTotalSpace = this.startIndex + need; 
    
    if (this._vec.length > Math.max(need * 2, 65536)) {
      // Shrink if oversized
      const nv = new Float32Array(Math.max(need * 2, 8192));
      if (this._frames > 0) nv.set(this._vec.subarray(this.startIndex, this.endIndex), 0);
      this._vec = nv;
      this._pos = 0;
    } else if (this._vec.length < need) {
      // Must allocate, use a factor to prevent reallocation every time it grows
      const nv = new Float32Array(Math.max(need * 2, 8192)); 
      if (this._frames > 0) nv.set(this._vec.subarray(this.startIndex, this.endIndex), 0);
      this._vec = nv;
      this._pos = 0;
    } else if (this._vec.length < requiredTotalSpace && this._pos > 0) {
      // Cannot fit at current position, but fits if shifted to start
      this._vec.copyWithin(0, this.startIndex, this.endIndex);
      this._pos = 0;
    }
  }
  
  ensureAdditionalCapacity(frames = 0) {
    this.ensureCapacity(this._frames + frames);
  }
  
  put(frames) {
    this._frames += frames;
  }
  
  putSamples(samples, sampleFramePos = 0, numFrames = 0) {
    const srcOff = sampleFramePos * 2;
    if (!(numFrames > 0)) numFrames = (samples.length - srcOff) / 2;
    const numSamples = numFrames * 2;
    this.ensureAdditionalCapacity(numFrames);
    const dstOff = this.endIndex;
    this._vec.set(samples.subarray(srcOff, srcOff + numSamples), dstOff);
    this._frames += numFrames;
  }
  
  putBuffer(buf, framePos = 0, numFrames = 0) {
    if (!(numFrames > 0)) numFrames = buf.frameCount - framePos;
    this.putSamples(buf.vector, buf.position + framePos, numFrames);
  }
  
  receive(frames) {
    if (!(frames >= 0) || frames > this._frames) frames = this._frames;
    this._frames -= frames;
    this._pos += frames;
  }
  
  receiveSamples(out, frames) {
    const n = frames * 2, off = this.startIndex;
    out.set(this._vec.subarray(off, off + n));
    this.receive(frames);
  }
  
  extract(out, framePos = 0, frames = 0) {
    const off = this.startIndex + framePos * 2, n = frames * 2;
    out.set(this._vec.subarray(off, off + n));
  }
}

class AbstractPipe {
  constructor(createBuffers) {
    this._in = createBuffers ? new FifoSampleBuffer() : null;
    this._out = createBuffers ? new FifoSampleBuffer() : null;
  }
  get inputBuffer() { return this._in; }
  set inputBuffer(b) { this._in = b; }
  get outputBuffer() { return this._out; }
  set outputBuffer(b) { this._out = b; }
  clear() {
    if (this._in) this._in.clear();
    if (this._out) this._out.clear();
  }
}

class RateTransposer extends AbstractPipe {
  constructor(createBuffers) {
    super(createBuffers);
    this.reset();
    this._rate = 1;
  }
  set rate(r) { this._rate = r; }
  reset() {
    this.slope = 0;
    this.prevL = 0;
    this.prevR = 0;
  }
  process() {
    const frames = this._in.frameCount;
    if (frames === 0) return;
    const inV = this._in.vector, inOff = this._in.startIndex;
    const outNeed = Math.floor(frames / this._rate) + 2;
    this._out.ensureAdditionalCapacity(outNeed);
    const outV = this._out.vector;
    let outOff = this._out.endIndex;
    let used = 0, i = 0;
    
    while (this.slope < 1) {
      outV[outOff++] = (1 - this.slope) * this.prevL + this.slope * inV[inOff];
      outV[outOff++] = (1 - this.slope) * this.prevR + this.slope * inV[inOff + 1];
      i++;
      this.slope += this._rate;
    }
    this.slope -= 1;
    
    if (frames > 1) {
      while (true) {
        while (this.slope > 1) {
          this.slope -= 1;
          used++;
          if (used >= frames - 1) {
            this.prevL = inV[inOff + 2 * frames - 2];
            this.prevR = inV[inOff + 2 * frames - 1];
            this._in.receive(frames);
            this._out.put(i);
            return;
          }
        }
        const idx = inOff + 2 * used;
        const nl = inV[idx], nr = inV[idx + 1], nl2 = inV[idx + 2], nr2 = inV[idx + 3];
        outV[outOff++] = (1 - this.slope) * nl + this.slope * nl2;
        outV[outOff++] = (1 - this.slope) * nr + this.slope * nr2;
        i++;
        this.slope += this._rate;
      }
    }
    this.prevL = inV[inOff + 2 * frames - 2];
    this.prevR = inV[inOff + 2 * frames - 1];
    this._in.receive(frames);
    this._out.put(i);
  }
}

const STRETCH_SCANS = [
  [124, 186, 248, 310, 372, 434, 496, 558, 620, 682, 744, 806, 868, 930, 992, 1054, 1116, 1178, 1240, 1302, 1364, 1426, 1488, 0],
  [-100, -75, -50, -25, 25, 50, 75, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-20, -15, -10, -5, 5, 10, 15, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-4, -3, -2, -1, 1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
];

class Stretch extends AbstractPipe {
  constructor(createBuffers) {
    super(createBuffers);
    this.quick = true;
    this.midDirty = false;
    this.mid = null;
    this.needsMidInitialisation = true;
    this.overlapLen = 0;
    this.autoSeq = true;
    this.autoSeek = true;
    this._tempo = 1;
    this.setParameters(44100, 0, 0, 8);
  }
  clear() {
    super.clear();
    this.needsMidInitialisation = true;
    this.midDirty = false;
  }
  setParameters(sr, seqMs, seekMs, ovlMs) {
    if (sr > 0) this.sr = sr;
    if (ovlMs > 0) this.ovlMs = ovlMs;
    if (seqMs > 0) {
      this.seqMs = seqMs;
      this.autoSeq = false;
    } else this.autoSeq = true;
    if (seekMs > 0) {
      this.seekMs = seekMs;
      this.autoSeek = false;
    } else this.autoSeek = true;
    this._calcSeq();
    this._calcOverlap(this.ovlMs);
    this.tempo = this._tempo;
  }
  set tempo(t) {
    this._tempo = t;
    this._calcSeq();
    this.nominalSkip = this._tempo * (this.seekLen - this.overlapLen);
    this.skipFr = 0;
    const intskip = Math.floor(this.nominalSkip + 0.5);
    this.sampleReq = Math.max(intskip + this.overlapLen, this.seekLen) + this.seekLen;
  }
  get tempo() { return this._tempo; }
  get inputChunkSize() { return this.sampleReq; }
  get outputChunkSize() { return this.overlapLen + Math.max(0, this.seekLen - 2 * this.overlapLen); }
  
  _calcOverlap(ms) {
    let ov = this.sr * ms / 1000;
    ov = ov < 16 ? 16 : ov;
    ov -= ov % 8;
    this.overlapLen = ov | 0;
    this.refMid = new Float32Array(this.overlapLen * 2);
    this.mid = new Float32Array(this.overlapLen * 2);
  }
  
  _calcSeq() {
    if (this.autoSeq) {
      const k = (50 - 125) / (4 - 0.25), c = 125 - k * 0.25;
      let seq = c + k * this._tempo;
      seq = clamp(seq, 50, 125);
      this.seqMs = seq | 0;
    }
    if (this.autoSeek) {
      const k = (15 - 25) / (4 - 0.25), c = 25 - k * 0.25;
      let seek = c + k * this._tempo;
      seek = clamp(seek, 15, 25);
      this.seekMs = seek | 0;
    }
    this.seekLen = (this.sr * this.seqMs / 1000) | 0;
    this.seekWin = (this.sr * this.seekMs / 1000) | 0;
  }
  
  _precalcRef() {
    for (let i = 0; i < this.overlapLen; i++) {
      const t = i * (this.overlapLen - i), k = i * 2;
      this.refMid[k] = this.mid[k] * t;
      this.refMid[k + 1] = this.mid[k + 1] * t;
    }
  }
  
  _xcorrStereo(mixPos, compare) {
    const mix = this._in.vector;
    mixPos += this._in.startIndex;
    let corr = 0;
    const len = this.overlapLen * 2;
    for (let i = 2; i < len; i += 2) {
      const off = i + mixPos;
      corr += mix[off] * compare[i] + mix[off + 1] * compare[i + 1];
    }
    return corr;
  }
  
  _seekBest() {
    this._precalcRef();
    let best = 0, bestC = -1e20;
    if (!this.quick) {
      for (let i = 0; i < this.seekWin; i++) {
        const c = this._xcorrStereo(2 * i, this.refMid);
        if (c > bestC) {
          bestC = c;
          best = i;
        }
      }
      return best;
    }
    let corrOff = 0;
    for (let s = 0; s < 4; s++) {
      let tmp = 0;
      for (let j = 0; STRETCH_SCANS[s][j]; j++) {
        tmp = corrOff + STRETCH_SCANS[s][j];
        if (tmp >= this.seekWin) break;
        const c = this._xcorrStereo(2 * tmp, this.refMid);
        if (c > bestC) {
          bestC = c;
          best = tmp;
        }
      }
      corrOff = best;
    }
    return best;
  }
  
  _overlap(pos) {
    const input = this._in.vector, inPos = this._in.startIndex + pos * 2;
    const out = this._out.vector, outPos = this._out.endIndex;
    const len = this.overlapLen, invLen = 1 / len;
    for (let i = 0; i < len; i++) {
      const t = (len - i) * invLen, f = i * invLen, k = 2 * i, io = k + inPos, oo = k + outPos;
      out[oo] = input[io] * f + this.mid[k] * t;
      out[oo + 1] = input[io + 1] * f + this.mid[k + 1] * t;
    }
  }
  
  process() {
    if (this.needsMidInitialisation) {
      if (this._in.frameCount < this.overlapLen) return;
      if (!this.mid) this.mid = new Float32Array(this.overlapLen * 2);
      this._in.receiveSamples(this.mid, this.overlapLen);
      this.needsMidInitialisation = false;
    }
    while (this._in.frameCount >= this.sampleReq) {
      const off = this._seekBest();
      this._out.ensureAdditionalCapacity(this.overlapLen);
      this._overlap(off);
      this._out.put(this.overlapLen);
      const temp = this.seekLen - 2 * this.overlapLen;
      if (temp > 0) this._out.putBuffer(this._in, off + this.overlapLen, temp);
      const start = this._in.startIndex + 2 * (off + this.seekLen - this.overlapLen);
      this.mid.set(this._in.vector.subarray(start, start + 2 * this.overlapLen));
      this.skipFr += this.nominalSkip;
      const skip = Math.floor(this.skipFr);
      this.skipFr -= skip;
      this._in.receive(skip);
    }
  }
}

class SoundTouch {
  constructor(sr = 44100) {
    this.transposer = new RateTransposer(false);
    this.stretch = new Stretch(false);
    this._in = new FifoSampleBuffer();
    this._mid = new FifoSampleBuffer();
    this._out = new FifoSampleBuffer();
    this._rate = 1;
    this._tempo = 1;
    this.virtualPitch = 1;
    this.virtualRate = 1;
    this.virtualTempo = 1;
    this.stretch.setParameters(sr, 0, 0, 8);
    this._wire();
  }
  
  _wire() {
    if (this._rate > 1) {
      this.stretch.inputBuffer = this._in;
      this.stretch.outputBuffer = this._mid;
      this.transposer.inputBuffer = this._mid;
      this.transposer.outputBuffer = this._out;
    } else {
      this.transposer.inputBuffer = this._in;
      this.transposer.outputBuffer = this._mid;
      this.stretch.inputBuffer = this._mid;
      this.stretch.outputBuffer = this._out;
    }
  }
  
  clear() {
    this.transposer.clear();
    this.stretch.clear();
    this._in.clear();
    this._mid.clear();
    this._out.clear();
  }
  
  clone() {
    const c = new SoundTouch();
    c.rate = this.rate;
    c.tempo = this.tempo;
    return c;
  }
  
  get inputBuffer() { return this._in; }
  get outputBuffer() { return this._out; }
  
  get rate() { return this._rate; }
  set rate(r) {
    this.virtualRate = r;
    this._calc();
  }
  set rateChange(pct) { this.rate = 1 + 0.01 * pct; }
  
  get tempo() { return this._tempo; }
  set tempo(t) {
    this.virtualTempo = t;
    this._calc();
  }
  set tempoChange(pct) { this.tempo = 1 + 0.01 * pct; }
  
  set pitch(p) {
    this.virtualPitch = p;
    this._calc();
  }
  set pitchOctaves(o) { this.pitch = Math.exp(0.69314718056 * o); }
  set pitchSemitones(st) { this.pitchOctaves = st / 12; }
  
  _calc() {
    const prevT = this._tempo, prevR = this._rate;
    this._tempo = this.virtualTempo / this.virtualPitch;
    this._rate = this.virtualRate * this.virtualPitch;
    if (this._tempo !== prevT) this.stretch.tempo = this._tempo;
    if (this._rate !== prevR) this.transposer.rate = this._rate;
    this._wire();
  }
  
  process() {
    if (this._rate > 1) {
      this.stretch.process();
      this.transposer.process();
    } else {
      this.transposer.process();
      this.stretch.process();
    }
  }
}

const noop = () => {};

class SimpleFilter {
  constructor(source, pipe, onEnd = noop) {
    this.source = source;
    this.pipe = pipe;
    this.onEnd = onEnd;
    this.history = 22050;
    this.srcPos = 0;
    this.outPos = 0;
    this.pos = 0;
    this.input = pipe.inputBuffer;
    this.output = pipe.outputBuffer;
  }
  get position() { return this.pos; }
  set position(p) {
    if (p > this.pos) throw new RangeError('New position may not be greater than current position');
    const newOutPos = this.outPos - (this.pos - p);
    if (newOutPos < 0) throw new RangeError('New position outside history');
    this.outPos = newOutPos;
    this.pos = p;
  }
  get sourcePosition() { return this.srcPos; }
  set sourcePosition(p) {
    this.clear();
    this.srcPos = p;
  }
  clear() {
    this.pipe.clear();
    this.outPos = 0;
  }
  _fillInput(nFrames) {
    const samples = new Float32Array(nFrames * 2);
    const got = this.source.extract(samples, nFrames, this.srcPos);
    this.srcPos += got;
    this.input.putSamples(samples, 0, got);
  }
  _fillOutput(minFrames) {
    while (this.output.frameCount < minFrames) {
      const need = 8192 * 2 - this.input.frameCount;
      this._fillInput(need);
      if (this.input.frameCount < 8192 * 2) break;
      this.pipe.process();
    }
  }
  extract(target, nFrames = 0) {
    this._fillOutput(this.outPos + nFrames);
    const pull = Math.min(nFrames, this.output.frameCount - this.outPos);
    this.output.extract(target, this.outPos, pull);
    const cur = this.outPos + pull;
    this.outPos = Math.min(this.history, cur);
    this.output.receive(Math.max(cur - this.history, 0));
    this.pos += pull;
    if (pull === 0 && this.onEnd) this.onEnd();
    return pull;
  }
}



class SoundTouchWorklet extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rate', defaultValue: 1.0, minValue: 0.25, maxValue: 4.0 },
      { name: 'tempo', defaultValue: 1.0, minValue: 0.25, maxValue: 4.0 },
      { name: 'pitch', defaultValue: 1.0, minValue: 0.25, maxValue: 4.0 },
      { name: 'pitchSemitones', defaultValue: 0, minValue: -24, maxValue: 24 },
    ];
  }

  constructor() {
    super();
    this.bufferSize = 128;
    this._samples = new Float32Array(this.bufferSize * 2);
    this._outSamples = new Float32Array(this.bufferSize * 2);
    
    // Initialisation du moteur SoundTouch
    this._pipe = new SoundTouch(sampleRate);
    
    // 🎚️ Réglages qualité : moins d’artefacts et transitions plus fluides
    if (this._pipe.stretch) {
      this._pipe.stretch.setParameters(sampleRate, 0, 0, 20); // overlap 20 ms (au lieu de 8)
      this._pipe.stretch.quick = false; // recherche plus précise des points d’alignement
    }
    
    // ⚖️ Facteur de compensation de pitch pour limiter la robotisation aux extrêmes
    this._compFactor = 0.9;
    
    // State to handle buffering delay
    this._isBuffering = true;
    this._bufferDelay = 2048; // Prévient la distorsion et les trous de son
    
    this.port.onmessage = (e) => {
      if (e.data.type === 'CLEAR') {
        this._pipe.clear();
        this._isBuffering = true;
      }
    };
  }

  process(inputs, outputs, parameters) {
    if (!inputs[0].length) return true;
    
    const leftInput = inputs[0][0];
    const rightInput = inputs[0].length > 1 ? inputs[0][1] : inputs[0][0];
    const leftOutput = outputs[0][0];
    const rightOutput = outputs[0].length > 1 ? outputs[0][1] : outputs[0][0];
    const samples = this._samples;
    
    if (!leftOutput || !leftOutput.length) return false;
    
    // Paramètres
    const rate = parameters.rate[0] ?? parameters.rate;
    const tempo = parameters.tempo[0] ?? parameters.tempo;
    const pitch = parameters.pitch[0] ?? parameters.pitch;
    const pitchSemitones = parameters.pitchSemitones[0] ?? parameters.pitchSemitones;
    
    this._pipe.rate = rate;
    this._pipe.tempo = tempo;
    
    // Application du pitch avec compensation douce
    const compensatedSemitones = pitchSemitones * this._compFactor;
    this._pipe.pitch = pitch * Math.pow(2, compensatedSemitones / 12);
    
    // Memory leak prevention: if bypassed or pitch is 0, just pass through and clear buffers to free memory
    if (Math.abs(compensatedSemitones) < 0.001 && rate === 1.0 && tempo === 1.0) {
      if (this._pipe.inputBuffer.frameCount > 0) {
        this._pipe.clear();
      }
      this._isBuffering = true;
      for (let i = 0; i < leftInput.length; i++) {
        leftOutput[i] = leftInput[i];
        rightOutput[i] = rightInput[i];
      }
      return true;
    }
    
    // Injection du signal d’entrée
    if (this._samples.length < leftInput.length * 2) {
      this._samples = new Float32Array(leftInput.length * 2);
    }
    for (let i = 0; i < leftInput.length; i++) {
      this._samples[i * 2] = leftInput[i];
      this._samples[i * 2 + 1] = rightInput[i];
    }
    this._pipe.inputBuffer.putSamples(this._samples, 0, leftInput.length);
    this._pipe.process();
    
    // Ensure size is correct (use leftOutput.length as the target block size)
    if (this._outSamples.length < leftOutput.length * 2) {
      this._outSamples = new Float32Array(leftOutput.length * 2);
    }
    // Critical: Zero-fill to prevent repeating old audio chunks on underflow
    this._outSamples.fill(0);
    
    // Récupération du signal traité avec gestion de buffering d'au moins 2048 frames
    if (this._isBuffering) {
      if (this._pipe.outputBuffer.frameCount >= this._bufferDelay) {
        this._isBuffering = false;
      }
    }
    
    if (!this._isBuffering) {
      if (this._pipe.outputBuffer.frameCount >= leftOutput.length) {
        this._pipe.outputBuffer.receiveSamples(this._outSamples, leftOutput.length);
      } else {
        // Underflow: rebuffer instead of reading invalid or duplicate frames
        this._isBuffering = true;
      }
    }
    
    // Pruning to prevent unbounded memory growth in long sessions if rates mismatch
    const maxFrames = 12000;
    const targetFrames = 4096;
    
    const pruneBuffer = (buf) => {
      if (buf && buf.frameCount > maxFrames) {
        buf.receive(buf.frameCount - targetFrames);
      }
    };
    
    pruneBuffer(this._pipe.inputBuffer);
    pruneBuffer(this._pipe.outputBuffer);
    if (this._pipe._mid) pruneBuffer(this._pipe._mid);
    if (this._pipe.stretch && this._pipe.stretch.outputBuffer) pruneBuffer(this._pipe.stretch.outputBuffer);
    if (this._pipe.transposer && this._pipe.transposer.outputBuffer) pruneBuffer(this._pipe.transposer.outputBuffer);
    
    // Sortie audio : mix traité ou pass-through si pas encore prêt
    for (let i = 0; i < leftInput.length; i++) {
      let L = this._outSamples[i * 2];
      let R = this._outSamples[i * 2 + 1];
      
      // Si le buffer n’a encore rien produit, on laisse passer le son original
      if (isNaN(L) || isNaN(R)) {
        L = leftInput[i];
        R = rightInput[i];
      }
      
      leftOutput[i] = L;
      rightOutput[i] = R;
    }
    
    return true;
  }
}

registerProcessor('soundtouch-processor', SoundTouchWorklet);
