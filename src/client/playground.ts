import type { Opcode } from '../model/types.ts';
import { proposal } from '../model/proposals.ts';
import { exampleFor, type Example } from '../examples/index.ts';
import proposalResults from '../examples/proposal-results.json' with { type: 'json' };
import type { FailureReason, RunRequest, RunResult, Snapshot } from '../wat/run.ts';

const TIME_LIMIT_SECONDS = 5;

type WorkerMessage =
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'result'; id: number; result: RunResult };

/** Runs examples in a worker, which is replaced if an example does not finish. */
class Runner {
  #worker: Worker | null = null;
  #ready: Promise<void> | null = null;
  #lastId = 0;

  #start(): { worker: Worker; ready: Promise<void> } {
    if (this.#worker && this.#ready) return { worker: this.#worker, ready: this.#ready };
    const worker = new Worker(new URL('assets/wat-worker.js', document.baseURI));
    const ready = new Promise<void>((resolve, reject) => {
      const fail = (message: string) => {
        this.#stop();
        reject(new Error(message));
      };
      worker.addEventListener('message', ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.type === 'ready') resolve();
        else if (data.type === 'failed') fail(data.message);
      });
      worker.addEventListener('error', (event) =>
        fail(event.message || 'The WAT compiler did not load.'),
      );
    });
    this.#worker = worker;
    this.#ready = ready;
    return { worker, ready };
  }

  #stop(): void {
    this.#worker?.terminate();
    this.#worker = null;
    this.#ready = null;
  }

  async run(request: RunRequest): Promise<RunResult> {
    const { worker, ready } = this.#start();
    await ready;
    // Two runs can be waiting at once, if another instruction was opened.
    const id = ++this.#lastId;
    return new Promise((resolve, reject) => {
      const done = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', receive);
      };
      const receive = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.type !== 'result' || data.id !== id) return;
        done();
        resolve(data.result);
      };
      const timer = setTimeout(() => {
        done();
        this.#stop();
        reject(new Error(`Stopped after ${TIME_LIMIT_SECONDS} seconds: the function did not finish`));
      }, TIME_LIMIT_SECONDS * 1000);
      worker.addEventListener('message', receive);
      worker.postMessage({ id, request });
    });
  }
}

const runner = new Runner();

const FAILURE_TITLES: Record<FailureReason, string> = {
  trap: 'Trapped',
  exception: 'Uncaught exception',
  error: 'Could not run',
};

/** For example `Chrome 156`. */
const RECORDED_IN = `Chrome ${/\d+/.exec(proposalResults.browser)?.[0]}`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hex(bytes: Uint8Array, before?: Uint8Array): string {
  const rows: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8) {
    const values = Array.from(bytes.slice(offset, offset + 8), (byte, index) => {
      const value = byte.toString(16).padStart(2, '0');
      const previous = before?.[offset + index];
      if (previous === undefined || previous === byte) return `<span class="memory-byte">${value}</span>`;
      const oldValue = previous.toString(16).padStart(2, '0');
      return `<span class="memory-byte memory-byte-changed" title="Changed from ${oldValue} to ${value}">${value}</span>`;
    }).join(' ');
    rows.push(`<span class="memory-offset">${offset.toString(16).padStart(2, '0')}:</span>${values}`);
  }
  return rows.join('\n');
}

function stateRow(label: string, before: string, after: string): string {
  return (
    `<div class="example-state-row"><span class="state-name">${label}</span>` +
    `<div class="state-snapshot"><span>Before</span><code>${before}</code></div>` +
    `<span class="state-arrow" aria-hidden="true"></span>` +
    `<div class="state-snapshot"><span>After</span><code>${after}</code></div></div>`
  );
}

function stateRows(before: Snapshot, after: Snapshot): string {
  const rows: string[] = [];
  if (before.memory && after.memory) {
    rows.push(stateRow('Memory bytes 0–15 (hexadecimal)', hex(before.memory), hex(after.memory, before.memory)));
  }
  for (const name of new Set([...Object.keys(before.globals), ...Object.keys(after.globals)])) {
    rows.push(
      stateRow(
        `Global ${escapeHtml(name)}`,
        escapeHtml(before.globals[name] ?? ''),
        escapeHtml(after.globals[name] ?? ''),
      ),
    );
  }
  for (const name of new Set([...Object.keys(before.tables), ...Object.keys(after.tables)])) {
    rows.push(
      stateRow(
        `Table ${escapeHtml(name)} length`,
        String(before.tables[name]),
        String(after.tables[name]),
      ),
    );
  }
  return rows.join('');
}

function block(title: string, kind: 'error' | 'notice', message: string, body = ''): string {
  return (
    `<strong class="example-${kind}-title">${escapeHtml(title)}</strong>${body}` +
    (message ? `<pre class="example-error">${escapeHtml(message)}</pre>` : '')
  );
}

export class Playground {
  #root: HTMLElement;
  #example: Example;
  /** Set for examples that browsers do not run by default yet. */
  #proposal: { name: string; result: string | undefined } | null;
  #editor: HTMLTextAreaElement;
  #output: HTMLElement;
  #run: HTMLButtonElement;
  #expand: HTMLButtonElement;
  #running = false;

  constructor(op: Opcode) {
    this.#example = exampleFor(op)!;
    const results: Record<string, string | null> = proposalResults.results;
    this.#proposal =
      op.id in results
        ? { name: proposal(op.proposal)?.name ?? '', result: results[op.id] ?? undefined }
        : null;
    const root = document.createElement('section');
    root.className = 'example-shell';
    root.innerHTML = `
      <div class="example-heading">
        <h4>Example${this.#proposal ? ' <span class="example-status">Proposal</span>' : ''}</h4>
        <button type="button" class="icon-button example-expand" aria-pressed="false"
          aria-label="Expand example" title="Expand example">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="17" height="17">
            <path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>
          </svg>
        </button>
      </div>
      <p class="example-note" id="example-note"${this.#example.note ? '' : ' hidden'}>${escapeHtml(
        this.#example.note ?? '',
      )}</p>
      <div class="example-workspace">
        <div class="example-editor-pane">
          <label class="example-label" for="wat-editor">WAT</label>
          <textarea id="wat-editor" class="wat-editor" spellcheck="false" autocapitalize="off"
            autocomplete="off" rows="${
              // One more than the source, because a horizontal scrollbar covers a line.
              this.#example.source.split('\n').length + 1
            }" aria-describedby="example-note">${escapeHtml(this.#example.source)}</textarea>
          <div class="example-actions">
            <button type="button" class="example-run">Run</button>
            <button type="button" class="ghost example-reset">Reset</button>
          </div>
        </div>
        <div class="example-output-pane">
          <span class="example-label">Result</span>
          <div class="example-output" role="status" aria-live="polite">${this.#prompt}</div>
        </div>
      </div>`;

    this.#root = root;
    this.#editor = root.querySelector('.wat-editor')!;
    this.#output = root.querySelector('.example-output')!;
    this.#run = root.querySelector('.example-run')!;
    this.#expand = root.querySelector('.example-expand')!;

    this.#run.addEventListener('click', () => void this.#execute());
    root.querySelector('.example-reset')?.addEventListener('click', () => {
      this.#editor.value = this.#example.source;
      this.#output.textContent = this.#prompt;
    });
    this.#expand.addEventListener('click', () => this.toggleExpanded());
    this.#editor.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        void this.#execute();
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        const start = this.#editor.selectionStart;
        this.#editor.setRangeText('  ', start, this.#editor.selectionEnd, 'end');
      }
    });
  }

  get #prompt(): string {
    return this.#proposal
      ? `This example needs the ${this.#proposal.name} proposal. In a browser without it, the example compiles but does not run.`
      : 'Run the example to see its result.';
  }

  get element(): HTMLElement {
    return this.#root;
  }

  get expanded(): boolean {
    return this.#root.dataset['expanded'] === 'true';
  }

  toggleExpanded(force?: boolean): void {
    const expanded = force ?? !this.expanded;
    this.#root.dataset['expanded'] = String(expanded);
    this.#expand.setAttribute('aria-pressed', String(expanded));
    this.#expand.setAttribute('aria-label', expanded ? 'Collapse example' : 'Expand example');
    this.#expand.title = expanded ? 'Collapse example' : 'Expand example';
    document.body.classList.toggle('example-expanded', expanded);
    if (expanded) this.#editor.focus();
  }

  destroy(): void {
    if (this.expanded) document.body.classList.remove('example-expanded');
  }

  async #execute(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    this.#run.disabled = true;
    this.#run.textContent = 'Running…';
    this.#output.innerHTML = '<span class="example-progress">Running…</span>';
    const { compiler, shape, unsigned } = this.#example;
    const source = this.#editor.value;
    try {
      const result = await runner.run({ source, compiler, shape, unsigned });
      this.#output.innerHTML = this.#describe(result, source === this.#example.source);
    } catch (error) {
      this.#output.innerHTML = `<strong class="example-error-title">${escapeHtml(
        error instanceof Error ? error.message : String(error),
      )}</strong>`;
    } finally {
      this.#running = false;
      this.#run.disabled = false;
      this.#run.textContent = 'Run';
    }
  }

  #describe(result: RunResult, unedited: boolean): string {
    if (result.status === 'invalid') return block('Could not compile', 'error', result.message);

    const size = `<p class="example-meta">Module size: ${result.size} bytes</p>`;
    if (result.status === 'rejected') {
      // watr does not check types, so an edited module can be at fault.
      const unsupported = unedited || this.#example.compiler !== 'watr';
      if (!this.#proposal || !unsupported) return block('This browser rejected the compiled module', 'error', result.message) + size;
      const expected =
        unedited && this.#proposal.result !== undefined
          ? `<p class="example-expected">Expected result: <code>${escapeHtml(
              this.#proposal.result,
            )}</code> (from ${RECORDED_IN} with the proposal enabled)</p>`
          : '';
      return (
        block(
          `This browser does not support the ${this.#proposal.name} proposal`,
          'notice',
          result.message,
          expected,
        ) + size
      );
    }

    const states = stateRows(result.before, result.after);
    const state = states ? `<div class="example-state">${states}</div>` : '';
    if (result.status === 'failed') {
      return block(FAILURE_TITLES[result.reason], 'error', result.message) + state + size;
    }
    if (result.value === null) {
      return `<strong class="example-value">Compiled</strong><p class="example-meta">Export a function named <code>run</code> to see a result.</p>${size}`;
    }
    const type = result.shape ? `<span class="example-type">${result.shape}</span>` : '';
    return `<strong class="example-value">${type}${escapeHtml(result.value)}</strong>${state}${size}`;
  }
}
