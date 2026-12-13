export interface GamepadInputState {
  connected: boolean;
  controllerName: string | null;
  moveX: number;
  moveY: number;
  justPressedConfirm: boolean; // A / Cross
  justPressedBack: boolean; // B / Circle
  justPressedPause: boolean; // Start / Options / Menu
  justPressedToggleMode: boolean; // Y / Triangle
}

const STICK_DEADZONE = 0.22;

export class GamepadController {
  private prevConfirm = false;
  private prevBack = false;
  private prevPause = false;
  private prevMode = false;

  public poll(): GamepadInputState {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return {
        connected: false,
        controllerName: null,
        moveX: 0,
        moveY: 0,
        justPressedConfirm: false,
        justPressedBack: false,
        justPressedPause: false,
        justPressedToggleMode: false,
      };
    }

    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) {
        activePad = p;
        break;
      }
    }

    if (!activePad) {
      this.prevConfirm = false;
      this.prevBack = false;
      this.prevPause = false;
      this.prevMode = false;
      return {
        connected: false,
        controllerName: null,
        moveX: 0,
        moveY: 0,
        justPressedConfirm: false,
        justPressedBack: false,
        justPressedPause: false,
        justPressedToggleMode: false,
      };
    }

    // Analog left stick with radial deadzone
    const rawX = activePad.axes[0] ?? 0;
    const rawY = activePad.axes[1] ?? 0;
    const mag = Math.hypot(rawX, rawY);

    let moveX = 0;
    let moveY = 0;

    if (mag > STICK_DEADZONE) {
      const scaled = Math.min(1, (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE));
      moveX = (rawX / mag) * scaled;
      moveY = (rawY / mag) * scaled;
    }

    // Standard mapping D-pad buttons (12: Up, 13: Down, 14: Left, 15: Right)
    const dUp = activePad.buttons[12]?.pressed ?? false;
    const dDown = activePad.buttons[13]?.pressed ?? false;
    const dLeft = activePad.buttons[14]?.pressed ?? false;
    const dRight = activePad.buttons[15]?.pressed ?? false;

    if (dLeft) moveX = -1;
    if (dRight) moveX = 1;
    if (dUp) moveY = -1;
    if (dDown) moveY = 1;

    // Edge-triggered face & menu buttons
    const confirmNow = Boolean(activePad.buttons[0]?.pressed);
    const backNow = Boolean(activePad.buttons[1]?.pressed);
    const modeNow = Boolean(activePad.buttons[3]?.pressed);
    const pauseNow = Boolean(
      activePad.buttons[9]?.pressed || activePad.buttons[8]?.pressed
    );

    const justPressedConfirm = confirmNow && !this.prevConfirm;
    const justPressedBack = backNow && !this.prevBack;
    const justPressedPause = pauseNow && !this.prevPause;
    const justPressedToggleMode = modeNow && !this.prevMode;

    this.prevConfirm = confirmNow;
    this.prevBack = backNow;
    this.prevPause = pauseNow;
    this.prevMode = modeNow;

    return {
      connected: true,
      controllerName: activePad.id || 'Controller',
      moveX,
      moveY,
      justPressedConfirm,
      justPressedBack,
      justPressedPause,
      justPressedToggleMode,
    };
  }

  public rumble(durationMs: number, weakMagnitude: number, strongMagnitude: number): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i] as (Gamepad & {
        vibrationActuator?: {
          playEffect?: (
            type: string,
            params: {
              startDelay: number;
              duration: number;
              weakMagnitude: number;
              strongMagnitude: number;
            }
          ) => Promise<void>;
        };
      }) | null;
      if (pad?.connected && pad.vibrationActuator?.playEffect) {
        pad.vibrationActuator
          .playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude,
            strongMagnitude,
          })
          .catch(() => {});
        break;
      }
    }
  }
}

export const gamepadController = new GamepadController();
