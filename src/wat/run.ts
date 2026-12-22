/**
 * Compiles an example and calls its exported `run` function. Used by the
 * browser's worker and by the scripts that check the examples.
 */

import type { Shape } from '../examples/module.ts';
import type { Compile, CompilerName } from './compiler.ts';

export interface RunRequest {
  source: string;
  compiler?: CompilerName | undefined;
  shape?: Shape | undefined;
  unsigned?: boolean | undefined;
}

export interface Snapshot {
  memory?: Uint8Array;
  globals: Record<string, string>;
  tables: Record<string, number>;
}

/**
 * `error` is a failure outside the module's own code, such as a missing import
 * or a parameter type that JavaScript cannot supply.
 */
export type FailureReason = 'trap' | 'exception' | 'error';

export type RunResult =
  | {
      status: 'done';
      /** Null if the module has no `run` export. */
      value: string | null;
      /** The shape the value is shown in, if it is a v128. */
      shape?: Shape;
      before: Snapshot;
      after: Snapshot;
      size: number;
    }
  /** The WAT is not valid. */
  | { status: 'invalid'; message: string }
  /** The WAT compiled, but this engine does not accept the module. */
  | { status: 'rejected'; message: string; size: number }
  /** The module did not finish. */
  | { status: 'failed'; reason: FailureReason; message: string; before: Snapshot; after: Snapshot; size: number };

/**
 * JavaScript cannot receive a v128, but another module can. This one calls
 * `run` and stores the vector in a memory, where JavaScript can read it.
 */
const VECTOR_READER = `(module
  (import "example" "run" (func $run (result v128)))
  (memory (export "memory") 1)
  (func (export "read")
    i32.const 0
    call $run
    v128.store))`;

function formatNumber(value: number | bigint): string {
  return Object.is(value, -0) ? '-0' : String(value);
}

function format(value: unknown): string {
  if (value === undefined) return 'completed';
  if (typeof value === 'bigint') return `${value}n`;
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(format).join(', ')}]`;
  return String(value);
}

function halfToNumber(bits: number): number {
  const sign = bits >> 15 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const fraction = bits & 1023;
  if (exponent === 31) return fraction ? NaN : sign * Infinity;
  if (exponent === 0) return sign * fraction * 2 ** -24;
  return sign * (1024 + fraction) * 2 ** (exponent - 25);
}

function formatVector(memory: ArrayBuffer, shape: Shape, unsigned: boolean): string {
  const view = new DataView(memory);
  const [type, count] = shape.split('x') as [string, string];
  const read: Record<string, (at: number) => number | bigint> = {
    i8: (at) => (unsigned ? view.getUint8(at) : view.getInt8(at)),
    i16: (at) => (unsigned ? view.getUint16(at, true) : view.getInt16(at, true)),
    i32: (at) => (unsigned ? view.getUint32(at, true) : view.getInt32(at, true)),
    i64: (at) => (unsigned ? view.getBigUint64(at, true) : view.getBigInt64(at, true)),
    f16: (at) => halfToNumber(view.getUint16(at, true)),
    f32: (at) => view.getFloat32(at, true),
    f64: (at) => view.getFloat64(at, true),
  };
  const lanes = Array.from({ length: Number(count) }, (_, lane) =>
    formatNumber(read[type]!((lane * 16) / Number(count))),
  );
  return `[${lanes.join(', ')}]`;
}

function snapshot(exports: WebAssembly.Exports): Snapshot {
  const state: Snapshot = { globals: {}, tables: {} };
  for (const [name, value] of Object.entries(exports)) {
    if (value instanceof WebAssembly.Memory) {
      state.memory ??= new Uint8Array(value.buffer).slice(0, 16);
    } else if (value instanceof WebAssembly.Global) {
      state.globals[name] = format(value.value);
    } else if (value instanceof WebAssembly.Table) {
      state.tables[name] = value.length;
    }
  }
  return state;
}

function reasonFor(error: unknown): FailureReason {
  if (error instanceof WebAssembly.RuntimeError) return 'trap';
  // TypeScript's WebAssembly types do not include Exception.
  const { Exception } = WebAssembly as unknown as { Exception?: new () => object };
  return Exception && error instanceof Exception ? 'exception' : 'error';
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function runExample(compile: Compile, request: RunRequest): Promise<RunResult> {
  let binary: Uint8Array<ArrayBuffer>;
  try {
    binary = compile(request.source, request.compiler);
  } catch (error) {
    return { status: 'invalid', message: messageOf(error) };
  }
  const size = binary.length;

  let module: WebAssembly.Module;
  try {
    module = await WebAssembly.compile(binary);
  } catch (error) {
    const message = messageOf(error).replace(/^WebAssembly\.\w+\(\): /, '');
    return { status: 'rejected', message, size };
  }

  let instance: WebAssembly.Instance;
  try {
    instance = await WebAssembly.instantiate(module, {});
  } catch (error) {
    const empty: Snapshot = { globals: {}, tables: {} };
    const message = messageOf(error).replace(/^WebAssembly\.\w+\(\): /, '');
    return { status: 'failed', reason: reasonFor(error), message, before: empty, after: empty, size };
  }

  const before = snapshot(instance.exports);
  const run = instance.exports['run'];
  if (typeof run !== 'function') {
    return { status: 'done', value: null, before, after: before, size };
  }

  // The reader's import only links if `run` takes nothing and returns a v128.
  let reader: WebAssembly.Instance | null = null;
  try {
    const readerModule = await WebAssembly.compile(compile(VECTOR_READER));
    reader = await WebAssembly.instantiate(readerModule, { example: { run } });
  } catch {
    // `run` returns something that JavaScript can receive.
  }

  try {
    if (reader) {
      (reader.exports['read'] as () => void)();
      const { buffer } = reader.exports['memory'] as WebAssembly.Memory;
      const shape = request.shape ?? 'i32x4';
      const value = formatVector(buffer as ArrayBuffer, shape, request.unsigned ?? false);
      return { status: 'done', value, shape, before, after: snapshot(instance.exports), size };
    }
    const value = format(run(...Array.from({ length: run.length }, () => 42)));
    return { status: 'done', value, before, after: snapshot(instance.exports), size };
  } catch (error) {
    return {
      status: 'failed',
      reason: reasonFor(error),
      // A WebAssembly exception has no message.
      message: reasonFor(error) === 'exception' ? '' : messageOf(error),
      before,
      after: snapshot(instance.exports),
      size,
    };
  }
}
