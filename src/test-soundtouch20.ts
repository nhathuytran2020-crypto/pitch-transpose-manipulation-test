import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitchSemitones = 2;

const input = new Float32Array(16384 * 2);
st.inputBuffer.putSamples(input, 0, 16384);

console.log('Input frames:', st.inputBuffer.frameCount);
st.process();
console.log('Input frames after:', st.inputBuffer.frameCount);
console.log('Intermediate frames:', st._intermediateBuffer.frameCount);
console.log('Output frames:', st.outputBuffer.frameCount);
