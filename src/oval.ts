import {
  CURVES,
  DesignDef,
  flipEaseIn,
  flipEaseOut,
  getDesignDescription,
  invFlipEaseIn,
  invFlipEaseOut,
  makeBezier,
  prefersReducedMotion,
} from './data';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NAME_EASE = makeBezier(CURVES.name);
const ARC_EASE = makeBezier(CURVES.arc);

let pathIdCounter = 0;

export type LabelPlacement = 'below' | 'inner-left' | 'inner-right' | 'none';

export interface OvalOptions {
  design: DesignDef;
  showLabel?: boolean;
  showFamily?: boolean;
  alwaysShowName?: boolean;
  labelPlacement?: LabelPlacement;
  interactive?: boolean;
  onClick?: (oval: OvalNode, design: DesignDef) => void;
  onTouchReveal?: (oval: OvalNode) => void;
  isTouchMode?: () => boolean;
}

export class OvalNode {
  readonly el: HTMLDivElement;
  readonly btn: HTMLButtonElement;
  readonly disc: HTMLDivElement;
  readonly frontLayer: HTMLDivElement;
  readonly backLayer: HTMLDivElement;
  readonly svg: SVGSVGElement;
  readonly pathEl: SVGPathElement;
  readonly textEl: SVGTextElement;
  readonly textPathEl: SVGTextPathElement;
  readonly familyMask: HTMLDivElement;
  readonly familyEl: HTMLSpanElement;
  readonly labelEl: HTMLDivElement;
  readonly descEl: HTMLDivElement;

  design: DesignDef;
  width = 200;
  height = 300;
  nameGap = 17;
  nameFontSize = 30;
  familyFontSize = 13;
  labelFontSize = 12;
  labelOffset = 19;
  labelPlacement: LabelPlacement;
  alwaysShowName: boolean;
  showFamily: boolean;
  showLabel: boolean;
  touchRevealed = false;

  // Flip state machine (100% original physics & timing)
  private shownSide: 'front' | 'back' = 'front';
  private targetSide: 'front' | 'back' = 'front';
  private flipPhase: 'idle' | 'closing' | 'opening' = 'idle';
  private flipT = 0;
  private closeDur = 0.25;
  private openDur = 0.42;
  private scaleY = 1;
  private pendingDesign: { design: DesignDef; side: 'front' | 'back'; onSwap?: () => void } | null = null;
  private halfFlipTimer: number | null = null;

  // Curved name state
  private nameP = 0;
  private nameFrom = 0;
  private nameTo = 0;
  private nameElapsed = 0;
  private nameDur = 0.68;
  private nameDelay = 0;
  private nameEase: (x: number) => number = NAME_EASE;
  private nameAnimating = false;

  // Family word state
  private familyP = 0;
  private familyFrom = 0;
  private familyTo = 0;
  private familyElapsed = 0;
  private familyDur = 0.3;
  private familyDelay = 0;
  private familyAnimating = false;

  // Animation loop
  private rafId: number | null = null;
  private lastT = 0;
  private isHovered = false;
  private isFocused = false;
  private interactive: boolean;
  private onClick?: (oval: OvalNode, design: DesignDef) => void;
  private onTouchReveal?: (oval: OvalNode) => void;
  private isTouchMode?: () => boolean;
  private cleanupFns: Array<() => void> = [];

  constructor(opts: OvalOptions) {
    this.design = opts.design;
    this.showLabel = opts.showLabel ?? true;
    this.showFamily = opts.showFamily ?? true;
    this.alwaysShowName = opts.alwaysShowName ?? false;
    this.labelPlacement = opts.labelPlacement ?? (this.showLabel ? 'below' : 'none');
    this.interactive = opts.interactive ?? true;
    this.onClick = opts.onClick;
    this.onTouchReveal = opts.onTouchReveal;
    this.isTouchMode = opts.isTouchMode;

    this.el = document.createElement('div');
    this.el.className = 'orvel-oval-wrap';

    this.btn = document.createElement('button');
    this.btn.type = 'button';
    this.btn.className = 'orvel-oval-btn';
    if (!this.interactive) {
      this.btn.tabIndex = -1;
      this.btn.style.pointerEvents = 'none';
    }

    this.disc = document.createElement('div');
    this.disc.className = 'orvel-oval-disc';

    this.frontLayer = document.createElement('div');
    this.frontLayer.className = 'orvel-oval-photo';

    this.backLayer = document.createElement('div');
    this.backLayer.className = 'orvel-oval-photo';
    this.backLayer.style.opacity = '0';

    this.disc.appendChild(this.frontLayer);
    this.disc.appendChild(this.backLayer);
    this.btn.appendChild(this.disc);

    // SVG curved design name
    const pid = `sma-path-${++pathIdCounter}`;
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', 'orvel-oval-svg');
    this.svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(SVG_NS, 'defs');
    this.pathEl = document.createElementNS(SVG_NS, 'path');
    this.pathEl.setAttribute('id', pid);
    defs.appendChild(this.pathEl);
    this.svg.appendChild(defs);

    this.textEl = document.createElementNS(SVG_NS, 'text');
    this.textEl.setAttribute('text-anchor', 'middle');
    this.textEl.setAttribute('dominant-baseline', 'auto');

    this.textPathEl = document.createElementNS(SVG_NS, 'textPath');
    this.textPathEl.setAttribute('href', `#${pid}`);
    this.textPathEl.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', `#${pid}`);
    this.textPathEl.setAttribute('startOffset', this.alwaysShowName ? '50%' : '0%');
    this.textEl.appendChild(this.textPathEl);
    this.svg.appendChild(this.textEl);
    this.btn.appendChild(this.svg);

    // Category word above curved name
    this.familyMask = document.createElement('div');
    this.familyMask.className = 'orvel-oval-family-mask';
    this.familyMask.setAttribute('aria-hidden', 'true');
    this.familyEl = document.createElement('span');
    this.familyEl.className = 'orvel-oval-family';
    this.familyMask.appendChild(this.familyEl);
    this.btn.appendChild(this.familyMask);

    // Design label (category/placement, no price)
    this.labelEl = document.createElement('div');
    this.labelEl.className = 'orvel-oval-price';
    this.labelEl.setAttribute('aria-hidden', 'true');
    this.descEl = document.createElement('div');
    this.descEl.className = 'orvel-oval-desc';
    this.descEl.setAttribute('aria-hidden', 'true');
    this.el.appendChild(this.btn);
    this.el.appendChild(this.labelEl);
    this.el.appendChild(this.descEl);

    if (this.alwaysShowName) {
      this.nameP = 1;
      this.textPathEl.setAttribute('startOffset', '50%');
      this.textEl.style.opacity = '1';
    } else {
      this.textEl.style.opacity = '0';
    }

    this.applyDesignVisuals(this.design);
    this.updateGeometry();

    if (this.interactive) {
      const onEnter = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        this.isHovered = true;
        this.syncHoverState();
      };
      const onLeave = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        this.isHovered = false;
        this.syncHoverState();
      };
      const onFocus = () => {
        if (this.btn.matches(':focus-visible')) {
          this.isFocused = true;
          this.syncHoverState();
        }
      };
      const onBlur = () => {
        this.isFocused = false;
        this.syncHoverState();
      };
      const onClick = (e: MouseEvent) => {
        e.stopPropagation();
        if (this.isTouchMode?.() && !this.alwaysShowName) {
          if (!this.touchRevealed) {
            this.touchRevealed = true;
            this.onTouchReveal?.(this);
            this.setRevealed(true);
            return;
          }
        }
        this.onClick?.(this, this.design);
      };

      this.btn.addEventListener('pointerenter', onEnter);
      this.btn.addEventListener('pointerleave', onLeave);
      this.btn.addEventListener('focus', onFocus);
      this.btn.addEventListener('blur', onBlur);
      this.btn.addEventListener('click', onClick);

      this.cleanupFns.push(() => {
        this.btn.removeEventListener('pointerenter', onEnter);
        this.btn.removeEventListener('pointerleave', onLeave);
        this.btn.removeEventListener('focus', onFocus);
        this.btn.removeEventListener('blur', onBlur);
        this.btn.removeEventListener('click', onClick);
      });
    }
  }

  private applyDesignVisuals(design: DesignDef) {
    this.design = design;
    this.btn.setAttribute('aria-label', `${design.name}, ${design.family.toUpperCase()}`);
    this.textPathEl.textContent = design.name;
    this.familyEl.textContent = design.family.toUpperCase();
    this.labelEl.textContent = design.label;
    this.descEl.textContent = getDesignDescription(design);

    this.frontLayer.style.backgroundImage = `url("${design.frontUrl}")`;
    this.frontLayer.style.backgroundSize = 'cover';
    this.frontLayer.style.backgroundPosition = '50% 50%';
    this.frontLayer.style.transform = `translate(${design.x * 100}%, ${design.y * 100}%) scale(${design.zoom})`;

    this.backLayer.style.backgroundImage = `url("${design.backUrl}")`;
    this.backLayer.style.backgroundSize = 'cover';
    this.backLayer.style.backgroundPosition = '50% 50%';
    this.backLayer.style.transform = `translate(${design.backX * 100}%, ${design.backY * 100}%) scale(${design.backZoom})`;

    this.updateSideVisibility();
  }

  private updateSideVisibility() {
    if (this.shownSide === 'front') {
      this.frontLayer.style.opacity = '1';
      this.backLayer.style.opacity = '0';
    } else {
      this.frontLayer.style.opacity = '0';
      this.backLayer.style.opacity = '1';
    }
  }

  setDesignImmediate(design: DesignDef) {
    this.cancelTimers();
    this.pendingDesign = null;
    this.shownSide = 'front';
    this.targetSide = 'front';
    this.flipPhase = 'idle';
    this.scaleY = 1;
    this.disc.style.transform = 'scaleY(1)';
    this.applyDesignVisuals(design);
  }

  flipToDesign(
    design: DesignDef,
    opts: {
      delaySec?: number;
      closeDurSec?: number;
      openDurSec?: number;
      targetSide?: 'front' | 'back';
      onSwap?: () => void;
    } = {}
  ) {
    this.cancelTimers();
    const delaySec = opts.delaySec ?? 0;
    const closeDurSec = opts.closeDurSec ?? 0.25;
    const openDurSec = opts.openDurSec ?? 0.42;
    const targetSide = opts.targetSide ?? 'front';

    if (prefersReducedMotion()) {
      this.applyDesignVisuals(design);
      this.shownSide = targetSide;
      this.targetSide = targetSide;
      this.updateSideVisibility();
      this.scaleY = 1;
      this.disc.style.transform = 'scaleY(1)';
      opts.onSwap?.();
      return;
    }

    const startFlip = () => {
      this.halfFlipTimer = null;
      this.pendingDesign = { design, side: targetSide, onSwap: opts.onSwap };
      this.targetSide = targetSide;
      this.closeDur = closeDurSec;
      this.openDur = openDurSec;
      const norm = Math.max(0, Math.min(1, (1 - this.scaleY) / (1 - 0.012)));
      this.flipT = invFlipEaseIn(norm) * this.closeDur;
      this.flipPhase = 'closing';
      this.ensureLoop();
    };

    if (delaySec > 0) {
      this.halfFlipTimer = window.setTimeout(startFlip, delaySec * 1000);
    } else {
      startFlip();
    }
  }

  private cancelTimers() {
    if (this.halfFlipTimer !== null) {
      window.clearTimeout(this.halfFlipTimer);
      this.halfFlipTimer = null;
    }
  }

  setGeometry(cfg: {
    cx: number;
    cy: number;
    w: number;
    h: number;
    nameGap?: number;
    nameFontSize?: number;
    familyFontSize?: number;
    labelFontSize?: number;
    labelOffset?: number;
    labelPlacement?: LabelPlacement;
  }) {
    this.width = cfg.w;
    this.height = cfg.h;
    if (cfg.nameGap !== undefined) this.nameGap = cfg.nameGap;
    if (cfg.nameFontSize !== undefined) this.nameFontSize = cfg.nameFontSize;
    if (cfg.familyFontSize !== undefined) this.familyFontSize = cfg.familyFontSize;
    if (cfg.labelFontSize !== undefined) this.labelFontSize = cfg.labelFontSize;
    if (cfg.labelOffset !== undefined) this.labelOffset = cfg.labelOffset;
    if (cfg.labelPlacement !== undefined) this.labelPlacement = cfg.labelPlacement;

    this.el.style.width = `${cfg.w}px`;
    this.el.style.height = `${cfg.h}px`;
    this.el.style.transform = `translate3d(${cfg.cx - cfg.w / 2}px, ${cfg.cy - cfg.h / 2}px, 0)`;
    this.updateGeometry();
  }

  updateSizeOnly(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.el.style.width = `${w}px`;
    this.el.style.height = `${h}px`;
    this.updateGeometry();
  }

  private updateGeometry() {
    const w = this.width;
    const h = this.height;
    const cx = w / 2;
    const cy = h / 2;
    const rx = Math.max(10, cx + this.nameGap);
    const ry = Math.max(10, cy + this.nameGap);

    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const d = `M ${cx} ${cy + ry} A ${rx} ${ry} 0 0 1 ${cx} ${cy - ry} A ${rx} ${ry} 0 0 1 ${cx} ${cy + ry}`;
    this.pathEl.setAttribute('d', d);
    this.textEl.style.fontSize = `${this.nameFontSize}px`;

    this.familyEl.style.fontSize = `${this.familyFontSize}px`;
    this.familyMask.style.display = this.showFamily && !this.alwaysShowName ? 'flex' : 'none';
    this.familyMask.style.height = `${Math.ceil(this.familyFontSize * 1.4)}px`;
    this.familyMask.style.top = `${-(this.nameGap + this.nameFontSize * 1.1 + this.familyFontSize * 1.05)}px`;

    if (!this.showLabel || this.labelPlacement === 'none') {
      this.labelEl.style.display = 'none';
      this.descEl.style.display = 'none';
    } else {
      this.labelEl.style.display = 'block';
      this.labelEl.style.fontSize = `${this.labelFontSize}px`;
      if (this.labelPlacement === 'below') {
        this.labelEl.style.left = '50%';
        this.labelEl.style.right = 'auto';
        this.labelEl.style.top = `${h + this.labelOffset}px`;
        this.labelEl.style.transform = 'translate(-50%, -50%)';

        const descWidth = Math.max(140, Math.min(w * 1.04, 286));
        const descFontSize = w < 190 ? 10 : 11;
        this.descEl.style.display = '-webkit-box';
        this.descEl.style.width = `${Math.round(descWidth)}px`;
        this.descEl.style.fontSize = `${descFontSize}px`;
        this.descEl.style.left = '50%';
        this.descEl.style.top = `${h + this.labelOffset + Math.round(this.labelFontSize * 0.5) + 7}px`;
        this.descEl.style.transform = 'translateX(-50%)';
      } else if (this.labelPlacement === 'inner-right') {
        this.labelEl.style.left = `${w + 12}px`;
        this.labelEl.style.right = 'auto';
        this.labelEl.style.top = `${cy}px`;
        this.labelEl.style.transform = 'translateY(-50%)';
        this.descEl.style.display = 'none';
      } else if (this.labelPlacement === 'inner-left') {
        this.labelEl.style.right = `${w + 12}px`;
        this.labelEl.style.left = 'auto';
        this.labelEl.style.top = `${cy}px`;
        this.labelEl.style.transform = 'translateY(-50%)';
        this.descEl.style.display = 'none';
      }
    }
  }

  animateName(to: number, durSec: number, delaySec = 0, easeFn: (x: number) => number = NAME_EASE, fromOverride?: number) {
    if (prefersReducedMotion()) {
      this.nameP = to;
      this.nameAnimating = false;
      this.applyName();
      return;
    }
    this.nameFrom = fromOverride !== undefined ? fromOverride : this.nameP;
    this.nameTo = to;
    this.nameDur = Math.max(0.01, durSec);
    this.nameDelay = Math.max(0, delaySec);
    this.nameElapsed = 0;
    this.nameEase = easeFn;
    this.nameAnimating = true;
    this.ensureLoop();
  }

  setNameImmediate(p: number) {
    this.nameP = p;
    this.nameAnimating = false;
    this.applyName();
  }

  private applyName() {
    const p = this.nameP;
    this.textPathEl.setAttribute('startOffset', `${(p * 50).toFixed(3)}%`);
    this.textEl.style.opacity = p <= 0.001 ? '0' : String(Math.min(1, p / 0.14));
  }

  private animateFamily(to: number, durSec: number, delaySec = 0) {
    if (!this.showFamily || this.alwaysShowName) return;
    if (prefersReducedMotion()) {
      this.familyP = to;
      this.familyAnimating = false;
      this.applyFamily();
      return;
    }
    this.familyFrom = this.familyP;
    this.familyTo = to;
    this.familyDur = Math.max(0.01, durSec);
    this.familyDelay = Math.max(0, delaySec);
    this.familyElapsed = 0;
    this.familyAnimating = true;
    this.ensureLoop();
  }

  private applyFamily() {
    this.familyEl.style.transform = `translateY(${(1 - this.familyP) * 110}%)`;
  }

  setRevealed(revealed: boolean) {
    if (revealed) {
      this.el.classList.add('is-hovered');
      this.startFlipTo('back');
      if (!this.alwaysShowName) {
        this.animateName(1, 0.68, 0, NAME_EASE);
        this.animateFamily(1, 0.3, 0.24);
      }
    } else {
      this.touchRevealed = false;
      this.el.classList.remove('is-hovered');
      this.startFlipTo('front');
      if (!this.alwaysShowName) {
        this.animateName(0, 0.5, 0, NAME_EASE);
        this.animateFamily(0, 0.3, 0);
      }
    }
  }

  resetRevealImmediate() {
    this.cancelTimers();
    this.isHovered = false;
    this.isFocused = false;
    this.touchRevealed = false;
    this.pendingDesign = null;
    this.el.classList.remove('is-hovered');
    this.shownSide = 'front';
    this.targetSide = 'front';
    this.flipPhase = 'idle';
    this.scaleY = 1;
    this.disc.style.transform = 'scaleY(1)';
    this.updateSideVisibility();
    if (!this.alwaysShowName) {
      this.nameAnimating = false;
      this.nameP = 0;
      this.applyName();
      this.familyAnimating = false;
      this.familyP = 0;
      this.applyFamily();
    }
  }

  private syncHoverState() {
    this.setRevealed(this.isHovered || this.isFocused);
  }

  private startFlipTo(side: 'front' | 'back') {
    this.targetSide = side;
    this.pendingDesign = null;
    this.closeDur = 0.25;
    this.openDur = 0.42;

    if (prefersReducedMotion()) {
      this.shownSide = side;
      this.updateSideVisibility();
      this.flipPhase = 'idle';
      this.scaleY = 1;
      this.disc.style.transform = 'scaleY(1)';
      return;
    }

    if (this.shownSide === side) {
      if (this.flipPhase === 'idle' && this.scaleY >= 0.999) return;
      const norm = Math.max(0, Math.min(1, (this.scaleY - 0.2) / (1 - 0.2)));
      this.flipT = invFlipEaseOut(norm) * this.openDur;
      this.flipPhase = 'opening';
    } else {
      if (this.flipPhase === 'closing') return;
      const norm = Math.max(0, Math.min(1, (1 - this.scaleY) / (1 - 0.012)));
      this.flipT = invFlipEaseIn(norm) * this.closeDur;
      this.flipPhase = 'closing';
    }
    this.ensureLoop();
  }

  private ensureLoop() {
    if (this.rafId !== null) return;
    this.lastT = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
    this.lastT = now;

    if (this.flipPhase === 'closing') {
      this.flipT += dt;
      const x = Math.min(1, this.flipT / this.closeDur);
      this.scaleY = 1 - (1 - 0.012) * flipEaseIn(x);
      if (x >= 1) {
        if (this.pendingDesign) {
          const p = this.pendingDesign;
          this.pendingDesign = null;
          this.shownSide = p.side;
          this.applyDesignVisuals(p.design);
          p.onSwap?.();
        } else {
          this.shownSide = this.targetSide;
          this.updateSideVisibility();
        }
        this.flipPhase = 'opening';
        this.flipT = 0;
        this.scaleY = 0.2;
      }
      this.disc.style.transform = `scaleY(${this.scaleY})`;
    } else if (this.flipPhase === 'opening') {
      this.flipT += dt;
      const x = Math.min(1, this.flipT / this.openDur);
      this.scaleY = 0.2 + (1 - 0.2) * flipEaseOut(x);
      if (x >= 1) {
        this.scaleY = 1;
        this.flipPhase = 'idle';
      }
      this.disc.style.transform = `scaleY(${this.scaleY})`;
    }

    if (this.nameAnimating) {
      this.nameElapsed += dt;
      if (this.nameElapsed >= this.nameDelay) {
        const local = Math.min(1, (this.nameElapsed - this.nameDelay) / this.nameDur);
        const eased = this.nameEase(local);
        this.nameP = this.nameFrom + (this.nameTo - this.nameFrom) * eased;
        this.applyName();
        if (local >= 1) {
          this.nameAnimating = false;
        }
      }
    }

    if (this.familyAnimating) {
      this.familyElapsed += dt;
      if (this.familyElapsed >= this.familyDelay) {
        const local = Math.min(1, (this.familyElapsed - this.familyDelay) / this.familyDur);
        const eased = 1 - Math.pow(1 - local, 3);
        this.familyP = this.familyFrom + (this.familyTo - this.familyFrom) * eased;
        this.applyFamily();
        if (local >= 1) {
          this.familyAnimating = false;
        }
      }
    }

    if (this.flipPhase !== 'idle' || this.nameAnimating || this.familyAnimating) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
    }
  };

  animateEntryArc(durSec: number, delaySec: number) {
    this.animateName(1, durSec, delaySec, ARC_EASE, 0);
  }

  destroy() {
    this.cancelTimers();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupFns.forEach((fn) => fn());
    this.el.remove();
  }
}
