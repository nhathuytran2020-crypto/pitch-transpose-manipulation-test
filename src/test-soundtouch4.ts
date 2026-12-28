import { SoundTouch } from 'soundtouchjs';
const st = new SoundTouch();
console.log(Object.getOwnPropertyNames(Object.getPrototypeOf(st.inputBuffer)));
console.log(Object.getOwnPropertyNames(Object.getPrototypeOf(st.outputBuffer)));
