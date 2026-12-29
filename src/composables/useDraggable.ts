import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { loadValue, saveValue } from '@/config/storage';

const KEY = 'fd_fab_pos';
const SIZE = 40;
const MARGIN = 16;
const DEFAULT_GAP = 22;
const DRAG_THRESHOLD = 4;
const PANEL_MARGIN = 12;
const PANEL_GAP = 10;
const PANEL_WIDTH = 304;
const PANEL_HEIGHT = 468;

interface Pos {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The launcher may be anywhere, including in the middle of a short window. */
export function panelPlacement(pos: Pos, width: number, height: number) {
  const up = pos.y + SIZE / 2 > height / 2;
  const right = pos.x + SIZE / 2 > width / 2;
  const available = (up ? pos.y : height - pos.y - SIZE) - PANEL_GAP - PANEL_MARGIN;
  const panelWidth = Math.max(0, Math.min(PANEL_WIDTH, width - 2 * PANEL_MARGIN));
  // When neither side fits the controls, allow the panel to cover the launcher.
  const panelHeight = Math.max(0, Math.min(PANEL_HEIGHT,
    available >= 260 ? available : height - 2 * PANEL_MARGIN));
  const left = clamp(right ? pos.x + SIZE - panelWidth : pos.x,
    PANEL_MARGIN, width - PANEL_MARGIN - panelWidth);
  const top = clamp(up ? pos.y - PANEL_GAP - panelHeight : pos.y + SIZE + PANEL_GAP,
    PANEL_MARGIN, height - PANEL_MARGIN - panelHeight);

  return {
    vertical: up ? 'up' : 'down',
    style: {
      left: `${left - pos.x}px`,
      top: `${top - pos.y}px`,
      width: `${panelWidth}px`,
      height: `${panelHeight}px`,
      transformOrigin: `${pos.x - left + SIZE / 2}px ${up ? 'bottom' : 'top'}`,
    },
  };
}

export function useDraggable() {
  const pos = reactive<Pos>({ x: 0, y: 0 });
  const viewport = reactive({ width: 0, height: 0 });
  let pointer: number | null = null;
  const dragging = ref(false);
  const ready = ref(false);
  let origin = { px: 0, py: 0, x: 0, y: 0 };
  let moved = false;

  function constrain() {
    const xMargin = Math.max(0, Math.min(MARGIN, (viewport.width - SIZE) / 2));
    const yMargin = Math.max(0, Math.min(MARGIN, (viewport.height - SIZE) / 2));
    pos.x = clamp(pos.x, xMargin, viewport.width - SIZE - xMargin);
    pos.y = clamp(pos.y, yMargin, viewport.height - SIZE - yMargin);
  }

  function syncViewport() {
    viewport.width = document.documentElement.clientWidth || window.innerWidth;
    viewport.height = document.documentElement.clientHeight || window.innerHeight;
    constrain();
  }

  function onMove(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const dx = e.clientX - origin.px;
    const dy = e.clientY - origin.py;
    if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) <= DRAG_THRESHOLD) return;
    moved = true;
    dragging.value = true;
    pos.x = origin.x + dx;
    pos.y = origin.y + dy;
    constrain();
  }

  function onUp(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    dragging.value = false;
    if (moved) saveValue(KEY, { x: pos.x, y: pos.y });
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || pointer !== null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    moved = false;
    origin = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
  }

  function wasDragged() {
    return moved;
  }

  const placement = computed(() => panelPlacement(pos, viewport.width, viewport.height));

  onMounted(() => {
    syncViewport();
    const saved = loadValue<Pos | null>(KEY, null);
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      pos.x = saved.x;
      pos.y = saved.y;
    } else {
      pos.x = viewport.width - SIZE - DEFAULT_GAP;
      pos.y = viewport.height - SIZE - DEFAULT_GAP;
    }
    constrain();
    ready.value = true;
    window.addEventListener('resize', syncViewport);
  });

  onBeforeUnmount(() => window.removeEventListener('resize', syncViewport));

  return { pos, dragging, ready, placement, onPointerDown, onMove, onUp, wasDragged };
}
