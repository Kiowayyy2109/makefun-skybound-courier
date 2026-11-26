// Skybound Courier — the pilot's hands: keyboard first, mouse and touch after.
// Arrow keys pitch and work the throttle lever, SPACE lets the parcel go, ENTER
// starts or restarts a sortie. The module owns the throttle lever's position so
// the world only ever reads one steady input per step.

export function createInput() {
  const keys = new Set();
  let throttle = 0;
  let dropQueued = false;
  let startQueued = false;
  let pointerPitch = null;
  let pointerY = 0;
  let pointerDownAt = 0;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'Space' && !event.repeat) dropQueued = true;
    if (event.code === 'Enter' && !event.repeat) startQueued = true;
    keys.add(event.code);
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onWheel(event) {
    throttle = Math.max(0, Math.min(1, throttle - Math.sign(event.deltaY) * 0.09));
  }
  function onPointerDown(event) {
    pointerY = event.clientY;
    pointerPitch = 0;
    pointerDownAt = performance.now();
  }
  function onPointerMove(event) {
    if (pointerPitch === null) return;
    pointerPitch = Math.max(-1, Math.min(1, (pointerY - event.clientY) / 70));
  }
  function onPointerUp(event) {
    if (pointerPitch !== null && performance.now() - pointerDownAt < 220) dropQueued = true;
    pointerPitch = null;
    void event;
  }

  return {
    attach(target) {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      target.addEventListener('wheel', onWheel, { passive: true });
      target.addEventListener('pointerdown', onPointerDown);
      target.addEventListener('pointermove', onPointerMove);
      target.addEventListener('pointerup', onPointerUp);
    },
    /** Read the current input, advancing the throttle lever by dt seconds. */
    read(dt) {
      if (keys.has('ArrowRight') || keys.has('KeyD')) throttle = Math.min(1, throttle + dt * 0.65);
      if (keys.has('ArrowLeft') || keys.has('KeyA')) throttle = Math.max(0, throttle - dt * 0.65);
      let pitch = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
      if (pointerPitch !== null) pitch = pointerPitch;
      const input = { pitch, throttle, drop: dropQueued };
      dropQueued = false;
      return input;
    },
    /** True once per ENTER press. */
    takeStart() {
      const was = startQueued;
      startQueued = false;
      return was;
    },
    /** Park the lever (used when a staged scene hands control over). */
    setThrottle(value) {
      throttle = value;
    },
  };
}
