/** Key reminder for playtests until the real HUD and tutorial arrive. */
export function ControlsHint() {
  return (
    <aside className="controls-hint" aria-label="Controls">
      <kbd>WASD</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> jump · <kbd>Click</kbd> look
      (<kbd>Esc</kbd> to release) · <kbd>Wheel</kbd> zoom
    </aside>
  );
}
