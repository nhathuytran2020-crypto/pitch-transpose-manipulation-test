import * as Tone from 'tone';

const ctx = new AudioContext();
Tone.setContext(ctx);
const pitchShift = new Tone.PitchShift();
console.log(pitchShift.input, pitchShift.output);
