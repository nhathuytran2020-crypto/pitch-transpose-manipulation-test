import * as Tone from 'tone';
const shift = new Tone.PitchShift();
console.log(typeof shift.pitch, (shift.pitch as any).rampTo ? 'has rampTo' : 'no rampTo');
