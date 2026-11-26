// Skybound Courier — boot and the frame loop. A staged scene (?shot=...) is set up
// once and held; otherwise the title waits for ENTER, the sortie runs on the
// world's fixed step, and the debrief waits for ENTER to fly it again.

import { VIEW } from './config.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { draw, resetCamera, snapCamera, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? '7') || 7;
const world = createWorld(seed);
const input = createInput();
input.attach(canvas);

let screen = SCREEN_TITLE;
let paused = false;
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyP' && screen === SCREEN_PLAY) paused = !paused;
});
const shotName = params.get('shot');
if (shotName) {
  screen = stageShot(shotName, world).screen;
  // A staged frame is drawn once: snap the camera onto the plane (left of the
  // panel on the title and debrief screens, centred in the chase view in play).
  resetCamera();
  snapCamera(world, shotName === 'start' || shotName === 'end' ? 0.13 : 0.34);
  draw(ctx, world, screen);
} else {
  let last = performance.now();
  let pending = 0;
  function frame(now) {
    const elapsed = Math.min(0.05, (now - last) / 1000);
    last = now;
    pending += elapsed;
    const pilot = input.read(elapsed);
    if (screen === SCREEN_TITLE) {
      world.advance(Math.min(pending, 0.05), () => ({ pitch: 0, throttle: 0, drop: false }));
      if (input.takeStart()) {
        world.reset();
        resetCamera();
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (!paused) {
        world.advance(pending, () => pilot);
        if (world.state.over) screen = SCREEN_OVER;
      }
    } else if (screen === SCREEN_OVER) {
      if (input.takeStart()) {
        world.reset();
        resetCamera();
        screen = SCREEN_PLAY;
      }
    }
    pending = 0;
    draw(ctx, world, screen);
    if (paused && screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(7,15,27,0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#f6f1e7';
      ctx.font = '700 40px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — P TO RESUME', VIEW.width / 2, VIEW.height / 2);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
