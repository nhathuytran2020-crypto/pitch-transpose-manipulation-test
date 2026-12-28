import { SoundTouch } from 'soundtouchjs';

const st = new SoundTouch();
st.pitch = 1.5;

for(let j=0; j<10; j++) {
  const input = new Float32Array(2048 * 2);
  st.inputBuffer.putSamples(input);
  st.process();
  console.log(`Iteration ${j}, Output frames:`, st.outputBuffer.frameCount);
  if (st.outputBuffer.frameCount > 0) {
    st.outputBuffer.receive(st.outputBuffer.frameCount); // consume
  }
}
