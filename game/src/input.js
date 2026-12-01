// Keyboard + mouse input. Returns a fresh input object each frame.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_CRAFT = 'craft';
export const ACTION_EAT = 'eat';
export const ACTION_SLEEP = 'sleep';
export const ACTION_RESTART = 'restart';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    x: 0, y: 0, gather: false, attack: false,
    consume(action) {
      if (pressed.has(action)) { pressed.delete(action); return true; }
      return false;
    },
  };
  const keyMap = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    Space: 'gather',
  };
  const actionMap = {
    Enter: ACTION_CONFIRM, KeyP: ACTION_PAUSE, Escape: ACTION_PAUSE,
    KeyC: ACTION_CRAFT, KeyE: ACTION_EAT, KeyZ: ACTION_SLEEP, KeyR: ACTION_RESTART,
    Digit1: 'craft1', Digit2: 'craft2', Digit3: 'craft3', Digit4: 'craft4', Digit5: 'craft5',
    Digit6: 'craft6', Digit7: 'craft7',
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (keyMap[e.code]) keys.add(keyMap[e.code]);
    if (actionMap[e.code] && !e.repeat) pressed.add(actionMap[e.code]);
  });
  window.addEventListener('keyup', (e) => { if (keyMap[e.code]) keys.delete(keyMap[e.code]); });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) pressed.add('attack-click');
  });
  window.addEventListener('blur', () => keys.clear());

  function poll() {
    input.x = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    input.y = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    input.gather = keys.has('gather');
    input.attack = pressed.has('attack-click');
    if (pressed.has('attack-click')) pressed.delete('attack-click');
    return input;
  }
  return { poll, consume: input.consume };
}
