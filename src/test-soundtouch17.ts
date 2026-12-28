import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitchSemitones = 2;

console.log(st.stretch.inputBuffer === st.inputBuffer);
console.log(st.stretch.outputBuffer === st._intermediateBuffer);
console.log(st.transposer.inputBuffer === st._intermediateBuffer);
console.log(st.transposer.outputBuffer === st.outputBuffer);
