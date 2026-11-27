// ALPINE LIFELINE — input: keyboard flight controls for human play.
// W/S throttle, arrow keys (or A/D) pitch + bank, Space drops the medicine,
// 1/2 answers the live decision, R restarts the sortie.
export function createInput() {
  const keys = {};
  const input = { throttle: 0.55, pitch: 0, bank: 0, drop: false, decide: 0 };
  const down = (e) => { keys[e.code] = true; };
  const up = (e) => { keys[e.code] = false; };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { input.drop = true; e.preventDefault(); }
    if (e.code === 'Digit1') input.decide = 1;
    if (e.code === 'Digit2') input.decide = 2;
  });

  // Read the current control state from the held keys.
  input.read = () => {
    const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    input.throttle = Math.max(0, Math.min(1, input.throttle + thr * 0.02));
    const pitch = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    // A positive bank input turns the heading down (right, in this flight
    // model), so Right/D is +1 and Left/A is -1.
    const bank = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    input.pitch = pitch;
    input.bank = bank;
    return { throttle: input.throttle, pitch: input.pitch, bank: input.bank };
  };
  input.consumeDrop = () => { const d = input.drop; input.drop = false; return d; };
  input.consumeDecide = () => { const d = input.decide; input.decide = 0; return d; };
  return input;
}
