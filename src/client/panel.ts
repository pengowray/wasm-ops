/**
 * The instruction detail panel.
 *
 * This replaces the old Tippy tooltips, which vanished the moment the pointer
 * moved, so their text could never be selected or copied. Clicking a cell docks
 * the description to the side of the window (or the bottom, on a narrow
 * screen) and leaves it there until it is dismissed.
 *
 * The panel is assembled from two sources: the written description, cloned out
 * of the static `#details` block already in the page, and the encoding
 * breakdown, which is derived here from the opcode's prefix and code rather
 * than being repeated in the markup 630 times.
 */

import type { Opcode } from '../model/types.ts';
import { renderEncoding, renderHeading } from '../render/items.ts';
import { exampleFor } from '../examples/index.ts';
import { Playground } from './playground.ts';

export class Panel {
  readonly #panel: HTMLElement;
  readonly #body: HTMLElement;
  readonly #details: HTMLElement;
  readonly #opcodes: Map<string, Opcode>;
  readonly #chart: HTMLElement;
  #currentKey: string | null = null;
  #onClose: (() => void) | null = null;
  #playground: Playground | null = null;

  constructor(
    panel: HTMLElement,
    details: HTMLElement,
    opcodes: Map<string, Opcode>,
    chart: HTMLElement,
  ) {
    this.#panel = panel;
    this.#details = details;
    this.#opcodes = opcodes;
    this.#chart = chart;
    this.#body = panel.querySelector('.panel-body')!;

    panel.querySelector('.panel-close')?.addEventListener('click', () => this.close());

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || this.#panel.dataset['open'] !== 'true') return;
      if (this.#playground?.expanded) this.#playground.toggleExpanded(false);
      else this.close();
    });

    this.#wireFlick();
  }

  /**
   * Flick the sheet away.
   *
   * On a phone the details come up as a sheet over the bottom of the screen,
   * and the only way out was a small × in its top corner — the far end of the
   * thing you are holding, reached with the hand that is not free. Every other
   * sheet on a phone is dismissed by pushing it back down, so this one is too.
   *
   * The drag only begins when the sheet is scrolled to its top, so a downward
   * swipe part-way through a long description scrolls it as it always did; and
   * only downwards, so pulling up to read more is never mistaken for a
   * dismissal.
   */
  #wireFlick(): void {
    const sheet = window.matchMedia('(max-width: 900px)');
    let startY = 0;
    let startAt = 0;
    let dragging = false;

    const offset = (y: number): void => {
      this.#panel.style.transform = y ? `translateY(${y}px)` : '';
    };

    this.#panel.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' || !sheet.matches) return;
      if (this.#panel.scrollTop > 0) return;
      startY = event.clientY;
      startAt = event.timeStamp;
      dragging = true;
      this.#panel.classList.add('panel-dragging');
    });

    this.#panel.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dy = event.clientY - startY;
      // Upwards is the reader scrolling, and the sheet is already at its top,
      // so there is nothing to do but let go of the gesture.
      if (dy < 0) {
        dragging = false;
        this.#panel.classList.remove('panel-dragging');
        offset(0);
        return;
      }
      offset(dy);
    });

    const release = (event: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      this.#panel.classList.remove('panel-dragging');
      const dy = event.clientY - startY;
      const speed = dy / Math.max(1, event.timeStamp - startAt);
      offset(0);
      // Far enough, or fast enough. A flick is short and quick; a deliberate
      // push is long and slow. Either is a dismissal.
      if (dy > 110 || (dy > 30 && speed > 0.5)) this.close();
    };

    this.#panel.addEventListener('pointerup', release);
    this.#panel.addEventListener('pointercancel', release);
  }

  get openKey(): string | null {
    return this.#currentKey;
  }

  onClose(handler: () => void): void {
    this.#onClose = handler;
  }

  /**
   * Shows or hides the panel without moving the chart up or down on screen.
   *
   * At some widths the map is hidden and the cells get smaller while the panel
   * is open, so the rows above change height. The page is scrolled by the same
   * amount. The fixed point is the selected cell, or the cell in the middle of
   * the window if the selected one is off screen.
   */
  #setOpen(open: boolean, key: string | null): void {
    const onScreen = (el: Element | null | undefined): el is Element => {
      const box = el?.getBoundingClientRect();
      return !!box && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
    };
    const selected = key
      ? this.#chart.querySelector(`.cell[data-key="${CSS.escape(key)}"]`)
      : null;
    const area = this.#chart.getBoundingClientRect();
    const fixed = onScreen(selected)
      ? selected
      : document
          .elementFromPoint(area.left + area.width / 3, window.innerHeight / 2)
          ?.closest('.chart .cell');

    const before = fixed?.getBoundingClientRect().top;
    this.#panel.dataset['open'] = String(open);
    if (fixed && before !== undefined) {
      window.scrollBy(0, fixed.getBoundingClientRect().top - before);
    }
  }

  open(key: string): void {
    const op = this.#opcodes.get(key);
    if (!op) return;

    // Instructions with something written about them have an article to clone.
    // Unassigned slots do not, and get a heading so that clicking one still
    // answers the question it implies: what is this byte, and is it free?
    // getElementById rather than a selector: ids like `0xFD.256` would need
    // escaping to survive being parsed as a selector, and there is no reason
    // to make them.
    const described = document.getElementById(key);
    let content: Element;
    if (described) {
      content = described.cloneNode(true) as Element;
    } else {
      content = document.createElement('div');
      content.innerHTML = renderHeading(op);
    }

    const encoding = document.createElement('div');
    encoding.className = 'detail-encoding';
    encoding.innerHTML = renderEncoding(op);

    // The summary belongs to the name — it says what the instruction does, and
    // reads as one unit with it. The bytes come after that pair, not between
    // them.
    const anchor =
      content.querySelector('.detail-summary') ?? content.querySelector('.detail-name');
    if (anchor) anchor.after(encoding);
    else content.prepend(encoding);

    this.#playground?.destroy();
    this.#playground = exampleFor(op) ? new Playground(op) : null;
    this.#body.replaceChildren(content, ...(this.#playground ? [this.#playground.element] : []));
    this.#setOpen(true, key);
    this.#currentKey = key;
    this.#panel.scrollTop = 0;
  }

  close(): void {
    this.#playground?.destroy();
    this.#playground = null;
    this.#panel.style.transform = '';
    this.#setOpen(false, this.#currentKey);
    this.#body.replaceChildren();
    this.#currentKey = null;
    this.#onClose?.();
  }
}
