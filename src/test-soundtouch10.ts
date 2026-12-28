import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitch = 1.5;

const input = new Float32Array(16384 * 2);
st.inputBuffer.putSamples(input);
st.process();

console.log('Output frames:', st.outputBuffer.frameCount);
