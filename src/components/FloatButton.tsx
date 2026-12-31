import type { RefObject } from 'preact';

interface Props {
  buttonRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  dragging?: boolean;
  onToggle: (e: MouseEvent) => void;
  onEscape: () => void;
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
}

export function FloatButton({
  buttonRef,
  open,
  dragging,
  onToggle,
  onEscape,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: Props) {
  return (
    <button
      ref={buttonRef}
      type="button"
      class={`fd-fab${open ? ' open' : ''}${dragging ? ' dragging' : ''}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? 'fd-settings' : undefined}
      aria-label={open ? '关闭设置' : '打开抖音净化设置（可拖动）'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
        if (e.key === 'Escape' && open) onEscape();
      }}
    >
      <span class="fd-fab-mark">净</span>
    </button>
  );
}
