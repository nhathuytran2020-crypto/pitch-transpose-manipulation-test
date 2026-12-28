import { SoundTouch } from 'soundtouchjs';
const st = new SoundTouch();
st.pitchSemitones = 2;
console.log(st.rate, st.tempo, st.virtualPitch, st.stretch.tempo, st.transposer.rate);
