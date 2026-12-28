import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitchSemitones = 2; // pitch up, tempo 1.0

const input = new Float32Array(4096 * 2);
st.inputBuffer.putSamples(input, 0, 4096);
st.process();
console.log('Output frames after 4096:', st.outputBuffer.frameCount);

st.inputBuffer.putSamples(input, 0, 4096);
st.process();
console.log('Output frames after 8192:', st.outputBuffer.frameCount);

st.inputBuffer.putSamples(input, 0, 4096);
st.process();
console.log('Output frames after 12288:', st.outputBuffer.frameCount);
