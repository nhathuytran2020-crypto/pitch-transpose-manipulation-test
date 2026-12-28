import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitchSemitones = 2;

let isBuffering = true;
const BUFFER_DELAY = 8192;
let underruns = 0;

for (let i = 0; i < 100; i++) {
  const input = new Float32Array(4096 * 2);
  st.inputBuffer.putSamples(input, 0, 4096);
  st.process();

  if (isBuffering) {
    if (st.outputBuffer.frameCount >= BUFFER_DELAY) {
      isBuffering = false;
      console.log(`Finished buffering at iteration ${i}, output frames: ${st.outputBuffer.frameCount}`);
    }
  }

  if (!isBuffering) {
    if (st.outputBuffer.frameCount >= 4096) {
      const out = new Float32Array(4096 * 2);
      st.outputBuffer.receiveSamples(out, 4096);
    } else {
      underruns++;
      isBuffering = true;
      console.log(`Underrun at iteration ${i}, output frames: ${st.outputBuffer.frameCount}`);
    }
  }
}
console.log('Total underruns:', underruns);
