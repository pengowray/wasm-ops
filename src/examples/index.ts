/** The runnable WAT example shown with each instruction. */

import type { Opcode } from '../model/types.ts';
import { coreExample } from './core.ts';
import type { Example } from './module.ts';
import { numericExample } from './numeric.ts';
import { referenceExample } from './references.ts';
import { sharedExample } from './shared.ts';
import { stringExample } from './strings.ts';

export type { Example, Shape } from './module.ts';

/** Null for the prefix bytes and the unassigned opcodes. */
export function exampleFor(op: Opcode): Example | null {
  if (!op.name || op.prefixFor?.length) return null;
  const example =
    coreExample(op.name) ??
    referenceExample(op.id) ??
    sharedExample(op.name) ??
    stringExample(op.name) ??
    numericExample(op);
  if (!example) return null;

  if (op.proposal === 'relaxed-simd-prototype') {
    const note = `This opcode was withdrawn. The example uses the current ${op.name} instruction.`;
    return { ...example, note: example.note ? `${note} ${example.note}` : note };
  }
  return example;
}
