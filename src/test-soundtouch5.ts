import { SoundTouch } from 'soundtouchjs';
const st = new SoundTouch();
console.log(st.inputBuffer.putSamples.toString());
console.log(st.outputBuffer.receiveSamples.toString());
