import type { CompilerName } from '../wat/compiler.ts';

/** How to split a 128-bit result into numbers. */
export type Shape = 'i8x16' | 'i16x8' | 'i32x4' | 'i64x2' | 'f16x8' | 'f32x4' | 'f64x2';

export interface Example {
  source: string;
  /** What the example shows, where the code and the result do not say it. */
  note?: string;
  /** How to show the result of `run`, if it is a v128. */
  shape?: Shape;
  /** Whether the lanes of a v128 result are unsigned integers. */
  unsigned?: boolean;
  /** Defaults to wasm-tools. */
  compiler?: CompilerName;
  /** The instruction the source contains, if it is not the opcode's own name. */
  instruction?: string;
}

/** Puts each instruction of a one-line function on its own line. */
function layOut(declaration: string): string[] {
  const match = /^(\(func(?: \$\S+)?(?: \((?:type|param|result|local)[^()]*(?:\([^()]*\))*[^()]*\))*) ([a-z].*)\)$/.exec(
    declaration,
  );
  if (!match) return declaration.split('\n');
  // An operand starts with a digit, $ or ( and an instruction with a letter.
  return [match[1]!, ...match[2]!.split(/ (?=[a-z])/).map((line) => `  ${line}`), ')'];
}

/** Starts the comments that follow an instruction in the same column. */
function alignComments(lines: string[]): string[] {
  const parts = lines.map((line) => /^(.*\S) +(;; .*)$/.exec(line));
  const width = Math.max(...parts.map((part) => part?.[1]?.length ?? 0));
  return lines.map((line, i) => {
    const part = parts[i];
    return part ? `${part[1]!.padEnd(width)}   ${part[2]}` : line;
  });
}

/**
 * A module with the declarations and one exported function, `run`.
 *
 * `body` is one instruction to a line. Its second and later lines can be
 * indented to match the code around the template string: the indentation they
 * share is removed.
 */
export function func(declarations: string[], body: string, result = 'i32'): string {
  const [first = '', ...rest] = body.split('\n');
  const shared = Math.min(...rest.filter(Boolean).map((line) => line.search(/\S/)));
  const lines = alignComments([first, ...rest.map((line) => line.slice(shared))]);
  const results = result ? ` (result ${result})` : '';
  return [
    '(module',
    ...declarations.flatMap(layOut).map((line) => `  ${line}`),
    ...(declarations.length ? [''] : []),
    `  (func (export "run")${results}`,
    ...lines.map((line) => `    ${line}`),
    '  )',
    ')',
  ].join('\n');
}
