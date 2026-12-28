import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitchSemitones = 2;

const input = new Float32Array(16384 * 2);
st.inputBuffer.putSamples(input);
st.process();

console.log('Intermediate frames:', st._intermediateBuffer.frameCount);
console.log('Output frames:', st.outputBuffer.frameCount);
