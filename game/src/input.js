// Unified keyboard + mouse input manager with clickable HUD hitboxes, optional mouse-steer
// assist (toggle via T or HUD pill; auto-steers toward cursor while dragging), and bot override.

export const ACT_CONFIRM = 1;
export const ACT_PAUSE = 2;
export const ACT_RESTART = 4;
export const ACT_MUTE = 8;
export const ACT_MOUSE_TOGGLE = 16;
export const ACT_TRACK_0 = 32;
export const ACT_TRACK_1 = 64;
export const ACT_TRACK_2 = 128;

export function createInput(canvas, onFirstGesture) {
  const keys = new Set();
  let actions = 0;
  let itemClickPending = false;
  let mouseSteer = false;
  let mouseDownLeft = false;
  let mouseDownRight = false;
  let mouseX = 640;
  let mouseY = 360;
  let pointerActive = false;
  let uiButtons = [];
  let pendingButtonId = null;

  function triggerGesture() {
    if (onFirstGesture) onFirstGesture();
  }

  function toCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = rect.width > 0 ? 1280 / rect.width : 1;
    const sy = rect.height > 0 ? 720 / rect.height : 1;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  }

  function onKeyDown(e) {
    triggerGesture();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    const wasDown = keys.has(code);
    keys.add(code);
    if (wasDown) return;

    if (code === 'KeyP' || code === 'Escape') actions |= ACT_PAUSE;
    else if (code === 'KeyR') actions |= ACT_RESTART;
    else if (code === 'KeyM') actions |= ACT_MUTE;
    else if (code === 'KeyT') {
      mouseSteer = !mouseSteer;
      actions |= ACT_MOUSE_TOGGLE;
    } else if (code === 'Enter') actions |= ACT_CONFIRM;
    else if (code === 'Digit1') actions |= ACT_TRACK_0;
    else if (code === 'Digit2') actions |= ACT_TRACK_1;
    else if (code === 'Digit3') actions |= ACT_TRACK_2;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    triggerGesture();
    const p = toCanvasCoords(e);
    mouseX = p.x;
    mouseY = p.y;
    pointerActive = true;

    if (e.button === 1) {
      itemClickPending = true;
      e.preventDefault();
      return;
    }
    if (e.button === 2) {
      mouseDownRight = true;
      return;
    }

    // Check clickable HUD buttons first
    for (let i = uiButtons.length - 1; i >= 0; i -= 1) {
      const b = uiButtons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        pendingButtonId = b.id;
        return;
      }
    }
    mouseDownLeft = true;
  }

  function onPointerMove(e) {
    const p = toCanvasCoords(e);
    mouseX = p.x;
    mouseY = p.y;
    pointerActive = true;
  }

  function onPointerUp(e) {
    if (e.button === 2) mouseDownRight = false;
    else mouseDownLeft = false;
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function onBlur() {
    keys.clear();
    mouseDownLeft = false;
    mouseDownRight = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    get mouseSteer() {
      return mouseSteer;
    },
    setMouseSteer(v) {
      mouseSteer = Boolean(v);
    },
    toggleMouseSteer() {
      mouseSteer = !mouseSteer;
      return mouseSteer;
    },
    setButtons(list) {
      uiButtons = list || [];
    },
    takeButton() {
      const id = pendingButtonId;
      pendingButtonId = null;
      return id;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    isConfirmPressed() {
      return keys.has('Space') || keys.has('Enter');
    },
    triggerItemUse() {
      itemClickPending = true;
    },
    getControl(world, player) {
      let throttle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
      let brake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
      let steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let drift = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space');
      let useItem = keys.has('KeyE') || keys.has('KeyF') || keys.has('Enter') || itemClickPending;
      itemClickPending = false;

      // Optional mouse-steer assist (active when toggled ON or while holding left mouse on track)
      if ((mouseSteer && pointerActive) || mouseDownLeft) {
        const cam = world.camera;
        const wx = cam.x + (mouseX - cam.w * 0.5) / cam.zoom;
        const wy = cam.y + (mouseY - cam.h * 0.5) / cam.zoom;
        const dx = wx - player.x;
        const dy = wy - player.y;
        if (Math.hypot(dx, dy) > 22 && steer === 0) {
          let err = Math.atan2(dy, dx) - player.angle;
          while (err > Math.PI) err -= Math.PI * 2;
          while (err < -Math.PI) err += Math.PI * 2;
          steer = Math.max(-1, Math.min(1, err * 2.3));
        }
        if (mouseDownLeft) throttle = 1;
        if (mouseDownRight) drift = true;
      }

      return { throttle, brake, steer, drift, useItem };
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
