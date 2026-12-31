import { useRef, useState } from 'preact/hooks';
import { ConfigPanel } from './components/ConfigPanel';
import { FloatButton } from './components/FloatButton';
import { useDraggable } from './composables/useDraggable';

export function App() {
  const [open, setOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const { pos, dragging, ready, placement, onPointerDown, onMove, onUp, wasDragged } = useDraggable();

  function closePanel() {
    setOpen(false);
    launcherRef.current?.focus({ preventScroll: true });
  }

  function onTap(e: MouseEvent) {
    if (e.detail !== 0 && wasDragged()) return;
    if (open) closePanel();
    else setOpen(true);
  }

  return (
    <div class="fd-root">
      <div
        class={`fd-dock ${placement.vertical}`}
        hidden={!ready}
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      >
        {open && <ConfigPanel style={placement.style} onClose={closePanel} />}
        <FloatButton
          buttonRef={launcherRef}
          open={open}
          dragging={dragging}
          onToggle={onTap}
          onEscape={closePanel}
          onPointerDown={onPointerDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        />
      </div>
    </div>
  );
}
