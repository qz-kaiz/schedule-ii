import { KEY_BINDINGS, type InputAction } from '@schedule-ii/game-data';

/** What the player is asking for this frame, independent of keys, camera or physics. */
export interface MoveIntent {
  /** -1 (left) to 1 (right). */
  x: number;
  /** -1 (back) to 1 (forward). */
  z: number;
  sprint: boolean;
}

const ACTION_BY_CODE = new Map<string, InputAction>(
  (Object.entries(KEY_BINDINGS) as [InputAction, readonly string[]][]).flatMap(([action, codes]) =>
    codes.map((code) => [code, action] as const),
  ),
);

/** The action a physical key is bound to, if any. */
export function actionForCode(code: string): InputAction | undefined {
  return ACTION_BY_CODE.get(code);
}

/**
 * Turns the set of held actions into a movement intent. Opposite keys cancel out, and diagonals
 * are normalized so moving diagonally is no faster than moving straight.
 */
export function moveIntent(held: ReadonlySet<InputAction>): MoveIntent {
  let x = 0;
  let z = 0;
  if (held.has('moveForward')) z += 1;
  if (held.has('moveBack')) z -= 1;
  if (held.has('moveRight')) x += 1;
  if (held.has('moveLeft')) x -= 1;
  const length = Math.hypot(x, z);
  if (length > 1) {
    x /= length;
    z /= length;
  }
  return { x, z, sprint: held.has('sprint') };
}

/** Elements where key presses belong to the element, not the game. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Keys the game owns, whose browser defaults (scrolling, focus moves) would get in the way. */
const PREVENT_DEFAULT: ReadonlySet<InputAction> = new Set([
  'moveForward',
  'moveBack',
  'moveLeft',
  'moveRight',
  'jump',
  'inventory',
]);

/**
 * Tracks held keys as game actions. Single presses (jump, interact…) are queued so a tap shorter
 * than a frame is never lost; read them with `consumePress`.
 */
export class KeyboardInput {
  private readonly held = new Set<InputAction>();
  private readonly heldCodes = new Set<string>();
  private readonly pressed = new Set<InputAction>();

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    // Keys released while the window is unfocused never send keyup; drop them so the character
    // doesn't keep walking after an alt-tab.
    target.addEventListener('blur', this.clear);
    target.document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  get intent(): MoveIntent {
    return moveIntent(this.held);
  }

  isHeld(action: InputAction): boolean {
    return this.held.has(action);
  }

  /** True once per press of `action`, then false until it is pressed again. */
  consumePress(action: InputAction): boolean {
    return this.pressed.delete(action);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.clear);
    this.target.document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (isTyping(event.target)) return;
    const action = actionForCode(event.code);
    if (!action) return;
    if (PREVENT_DEFAULT.has(action)) event.preventDefault();
    this.heldCodes.add(event.code);
    if (!event.repeat && !this.held.has(action)) this.pressed.add(action);
    this.held.add(action);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const action = actionForCode(event.code);
    if (!action) return;
    this.heldCodes.delete(event.code);
    // W and ArrowUp both move forward: releasing one must not stop the other.
    const stillHeld = [...this.heldCodes].some((code) => actionForCode(code) === action);
    if (!stillHeld) this.held.delete(action);
  };

  private readonly clear = (): void => {
    this.held.clear();
    this.heldCodes.clear();
    this.pressed.clear();
  };

  private readonly onVisibilityChange = (): void => {
    if (this.target.document.hidden) this.clear();
  };
}
