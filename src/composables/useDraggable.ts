import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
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

function clampPos(pos: Pos, width: number, height: number): Pos {
  const xMargin = Math.max(0, Math.min(MARGIN, (width - SIZE) / 2));
  const yMargin = Math.max(0, Math.min(MARGIN, (height - SIZE) / 2));
  return {
    x: clamp(pos.x, xMargin, width - SIZE - xMargin),
    y: clamp(pos.y, yMargin, height - SIZE - yMargin),
  };
}

export function useDraggable() {
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);

  const posRef = useRef(pos);
  posRef.current = pos;
  const vpRef = useRef(viewport);
  vpRef.current = viewport;
  const pointerRef = useRef<number | null>(null);
  const originRef = useRef({ px: 0, py: 0, x: 0, y: 0 });
  const movedRef = useRef(false);

  useEffect(() => {
    const readViewport = () => ({
      width: document.documentElement.clientWidth || window.innerWidth,
      height: document.documentElement.clientHeight || window.innerHeight,
    });
    const vp = readViewport();
    vpRef.current = vp;
    setViewport(vp);

    const saved = loadValue<Pos | null>(KEY, null);
    const initial = saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      ? saved
      : { x: vp.width - SIZE - DEFAULT_GAP, y: vp.height - SIZE - DEFAULT_GAP };
    const clamped = clampPos(initial, vp.width, vp.height);
    posRef.current = clamped;
    setPos(clamped);
    setReady(true);

    const onResize = () => {
      const nextVp = readViewport();
      vpRef.current = nextVp;
      setViewport(nextVp);
      const nextPos = clampPos(posRef.current, nextVp.width, nextVp.height);
      posRef.current = nextPos;
      setPos(nextPos);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || pointerRef.current !== null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointerRef.current = e.pointerId;
    movedRef.current = false;
    originRef.current = { px: e.clientX, py: e.clientY, x: posRef.current.x, y: posRef.current.y };
  }

  function onMove(e: PointerEvent) {
    if (pointerRef.current !== e.pointerId) return;
    const dx = e.clientX - originRef.current.px;
    const dy = e.clientY - originRef.current.py;
    if (!movedRef.current && Math.max(Math.abs(dx), Math.abs(dy)) <= DRAG_THRESHOLD) return;
    movedRef.current = true;
    setDragging(true);
    const next = clampPos(
      { x: originRef.current.x + dx, y: originRef.current.y + dy },
      vpRef.current.width,
      vpRef.current.height,
    );
    posRef.current = next;
    setPos(next);
  }

  function onUp(e: PointerEvent) {
    if (pointerRef.current !== e.pointerId) return;
    pointerRef.current = null;
    setDragging(false);
    if (movedRef.current) saveValue(KEY, { x: posRef.current.x, y: posRef.current.y });
  }

  const placement = useMemo(
    () => panelPlacement(pos, viewport.width, viewport.height),
    [pos.x, pos.y, viewport.width, viewport.height],
  );

  return {
    pos,
    dragging,
    ready,
    placement,
    onPointerDown,
    onMove,
    onUp,
    wasDragged: () => movedRef.current,
  };
}
