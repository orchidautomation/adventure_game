export class Input {
  constructor(target = window) {
    this.target = target;
    this.down = new Set();
    this.pressed = new Set();
    this._handled = new Set([
      'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter','KeyF','Escape','KeyR','Digit1','Digit2','KeyE','KeyH'
    ]);

    // Touch control state
    this.joystick = null;
    this.touchButtons = new Map(); // buttonId -> isPressed

    // Gamepad state
    this.gamepadEnabled = true;
    this._prevGamepadButtons = new Map(); // track previous frame button states
    this._gamepadAxisThreshold = 0.3; // deadzone for analog sticks

    const isEditable = (el) => {
      if (!el) return false;
      const tag = (el.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    this._onKeyDown = (e) => {
      if (isEditable(e.target)) return; // don't intercept typing in inputs
      if (this._handled.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) {
        this.pressed.add(e.code);
      }
      this.down.add(e.code);
    };
    this._onKeyUp = (e) => {
      if (isEditable(e.target)) return; // don't intercept typing in inputs
      if (this._handled.has(e.code)) e.preventDefault();
      this.down.delete(e.code);
    };

    target.addEventListener('keydown', this._onKeyDown, { passive: false });
    target.addEventListener('keyup', this._onKeyUp, { passive: false });
  }

  setJoystick(joystick) {
    this.joystick = joystick;
  }

  registerTouchButton(buttonId, element) {
    this.touchButtons.set(buttonId, false);

    const onStart = (e) => {
      e.preventDefault();
      if (!this.touchButtons.has(buttonId)) return;

      // Trigger pressed event (edge-triggered)
      if (!this.touchButtons.get(buttonId)) {
        this.pressed.add(buttonId);
      }
      this.touchButtons.set(buttonId, true);
      this.down.add(buttonId);
      element.style.opacity = '0.8';
    };

    const onEnd = (e) => {
      e.preventDefault();
      this.touchButtons.set(buttonId, false);
      this.down.delete(buttonId);
      element.style.opacity = '1';
    };

    element.addEventListener('touchstart', onStart, { passive: false });
    element.addEventListener('touchend', onEnd, { passive: false });
    element.addEventListener('touchcancel', onEnd, { passive: false });
    element.addEventListener('mousedown', onStart);
    element.addEventListener('mouseup', onEnd);

    // Store cleanup
    element._inputCleanup = () => {
      element.removeEventListener('touchstart', onStart, { passive: false });
      element.removeEventListener('touchend', onEnd, { passive: false });
      element.removeEventListener('touchcancel', onEnd, { passive: false });
      element.removeEventListener('mousedown', onStart);
      element.removeEventListener('mouseup', onEnd);
    };
  }

  beginFrame() {
    // Handle joystick input (convert to arrow key equivalents)
    if (this.joystick) {
      const dx = this.joystick.deltaX();
      const threshold = 0.3;

      // Simulate ArrowLeft/ArrowRight based on joystick
      if (dx < -threshold) {
        this.down.add('ArrowLeft');
        this.down.delete('ArrowRight');
      } else if (dx > threshold) {
        this.down.add('ArrowRight');
        this.down.delete('ArrowLeft');
      } else {
        this.down.delete('ArrowLeft');
        this.down.delete('ArrowRight');
      }
    }

    // Handle gamepad input
    this._pollGamepads();

    // Clear edge-triggered presses each frame after being observed
    this.pressed.clear();
  }

  _pollGamepads() {
    if (!this.gamepadEnabled || !navigator.getGamepads) return;

    const gamepads = navigator.getGamepads();
    for (const gp of gamepads) {
      if (!gp) continue;

      // Map gamepad buttons to game actions
      // Standard mapping: https://w3c.github.io/gamepad/#remapping
      // Button 0: A (bottom) - Jump
      // Button 1: B (right) - Shoot
      // Button 2: X (left) - Shoot (alt)
      // Button 3: Y (top) - unused
      // Button 8: Select/Back - unused
      // Button 9: Start - Pause (Escape)
      // Button 12: D-pad Up
      // Button 13: D-pad Down
      // Button 14: D-pad Left
      // Button 15: D-pad Right

      const buttonMap = [
        { index: 0, action: 'Space' },      // A = Jump
        { index: 1, action: 'KeyF' },       // B = Shoot
        { index: 2, action: 'KeyF' },       // X = Shoot (alt)
        { index: 9, action: 'Escape' },     // Start = Pause
        { index: 12, action: 'ArrowUp' },   // D-pad Up
        { index: 13, action: 'ArrowDown' }, // D-pad Down
        { index: 14, action: 'ArrowLeft' }, // D-pad Left
        { index: 15, action: 'ArrowRight' },// D-pad Right
      ];

      for (const { index, action } of buttonMap) {
        if (index >= gp.buttons.length) continue;
        const btn = gp.buttons[index];
        const isPressed = btn.pressed || btn.value > 0.5;
        const wasPressed = this._prevGamepadButtons.get(`${gp.index}-${index}`) || false;

        if (isPressed && !wasPressed) {
          // Button just pressed - trigger edge event
          this.pressed.add(action);
          this.down.add(action);
        } else if (isPressed) {
          // Button held
          this.down.add(action);
        } else if (!isPressed && wasPressed) {
          // Button released
          this.down.delete(action);
        }

        this._prevGamepadButtons.set(`${gp.index}-${index}`, isPressed);
      }

      // Handle analog sticks (axes)
      // Axis 0: Left stick X (-1 = left, +1 = right)
      // Axis 1: Left stick Y (-1 = up, +1 = down)
      if (gp.axes.length >= 2) {
        const lx = gp.axes[0];
        const ly = gp.axes[1];
        const threshold = this._gamepadAxisThreshold;

        // Left/Right from left stick
        if (lx < -threshold) {
          this.down.add('ArrowLeft');
        } else if (lx > threshold) {
          this.down.add('ArrowRight');
        }
        // Note: Don't delete here as keyboard/dpad might still be held
      }
    }
  }

  isDown(code) {
    return this.down.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onKeyDown);
    this.target.removeEventListener('keyup', this._onKeyUp);

    // Cleanup joystick
    if (this.joystick) {
      this.joystick.destroy();
      this.joystick = null;
    }

    // Cleanup touch buttons
    this.touchButtons.clear();
  }
}
