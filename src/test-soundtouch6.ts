import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitch = 1.5;

const input = new Float32Array(2048 * 2); // 2048 frames, 2 channels
for (let i = 0; i < input.length; i++) input[i] = Math.random();

st.inputBuffer.putSamples(input);
st.process();

console.log('Output frames:', st.outputBuffer.frameCount);
