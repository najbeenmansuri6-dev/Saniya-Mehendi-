import { isFinePointer, prefersReducedMotion } from './data';

export interface RingCursorController {
  resize: (size: number) => void;
  notifyWheel: () => void;
  destroy: () => void;
}

export function createRingCursor(container: HTMLElement): RingCursorController {
  const el = document.createElement('div');
  el.className = 'orvel-cursor';
  el.setAttribute('aria-hidden', 'true');
  container.appendChild(el);

  let enabled = isFinePointer();
  let size = 44;
  let visible = false;
  let targetX = -200;
  let targetY = -200;
  let x = -200;
  let y = -200;
  let pressed = false;
  let wheelActive = false;
  let wheelTimer: number | null = null;
  let scaleX = 1;
  let scaleY = 1;
  let rafId: number | null = null;
  let lastT = 0;

  const applySize = (s: number) => {
    size = Math.max(30, s);
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
  };

  applySize(size);

  if (enabled) {
    document.body.classList.add('has-ring-cursor');
  } else {
    document.body.classList.remove('has-ring-cursor');
    el.style.display = 'none';
  }

  const startLoop = () => {
    if (rafId !== null || !enabled) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(tick);
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    if (prefersReducedMotion()) {
      x = targetX;
      y = targetY;
      scaleX = pressed ? 0.86 : wheelActive ? 0.92 : 1;
      scaleY = pressed ? 0.86 : wheelActive ? 1.55 : 1;
    } else {
      const kPos = 1 - Math.exp(-dt / 0.045);
      x += (targetX - x) * kPos;
      y += (targetY - y) * kPos;

      const tScaleX = (wheelActive ? 0.92 : 1) * (pressed ? 0.86 : 1);
      const tScaleY = (wheelActive ? 1.55 : 1) * (pressed ? 0.86 : 1);
      const kShape = 1 - Math.exp(-dt / 0.07);
      scaleX += (tScaleX - scaleX) * kShape;
      scaleY += (tScaleY - scaleY) * kShape;
    }

    el.style.transform = `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) scale(${scaleX}, ${scaleY})`;

    const targetBg = pressed ? 'rgba(200, 185, 176, 0.55)' : 'rgba(200, 185, 176, 0)';
    el.style.backgroundColor = targetBg;

    const settled =
      Math.abs(targetX - x) < 0.08 &&
      Math.abs(targetY - y) < 0.08 &&
      Math.abs(scaleX - (wheelActive ? 0.92 : 1) * (pressed ? 0.86 : 1)) < 0.002 &&
      Math.abs(scaleY - (wheelActive ? 1.55 : 1) * (pressed ? 0.86 : 1)) < 0.002;

    if (settled) {
      rafId = null;
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') {
      if (enabled) {
        enabled = false;
        el.style.opacity = '0';
        el.style.display = 'none';
        document.body.classList.remove('has-ring-cursor');
      }
      return;
    }
    if (!enabled) {
      enabled = true;
      el.style.display = '';
      document.body.classList.add('has-ring-cursor');
    }
    if (!visible) {
      x = e.clientX;
      y = e.clientY;
      visible = true;
      el.style.opacity = '1';
    }
    targetX = e.clientX;
    targetY = e.clientY;
    startLoop();
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !enabled) return;
    pressed = true;
    startLoop();
  };

  const onUp = () => {
    if (!enabled) return;
    pressed = false;
    startLoop();
  };

  const onLeave = () => {
    visible = false;
    pressed = false;
    el.style.opacity = '0';
  };

  const onEnter = () => {
    if (enabled && visible) el.style.opacity = '1';
  };

  const notifyWheel = () => {
    if (!enabled) return;
    wheelActive = true;
    if (wheelTimer !== null) window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => {
      wheelActive = false;
      wheelTimer = null;
      startLoop();
    }, 190);
    startLoop();
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave);
  document.documentElement.addEventListener('mouseenter', onEnter);

  return {
    resize(newSize: number) {
      applySize(newSize);
      startLoop();
    },
    notifyWheel,
    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.documentElement.removeEventListener('mouseenter', onEnter);
      document.body.classList.remove('has-ring-cursor');
      el.remove();
    },
  };
}
