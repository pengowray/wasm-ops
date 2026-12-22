/**
 * Examples for the shared-everything threads proposal: atomic access to
 * globals, tables, struct fields and array elements. The four families have the
 * same operations, so the examples are built from the instruction's name.
 */

import { func, type Example } from './module.ts';

/** For each operation: the value before, the operands, and what it does. */
export const RMW: Record<string, { before: number; operands: number[]; note: string }> = {
  add: { before: 40, operands: [2], note: 'Adds 2 to 40.' },
  sub: { before: 44, operands: [2], note: 'Subtracts 2 from 44.' },
  and: { before: 12, operands: [10], note: 'In binary, 12 is 1100 and 10 is 1010. The new value, 8, is 1000.' },
  or: { before: 12, operands: [10], note: 'In binary, 12 is 1100 and 10 is 1010. The new value, 14, is 1110.' },
  xor: { before: 12, operands: [10], note: 'In binary, 12 is 1100 and 10 is 1010. The new value, 6, is 0110.' },
  xchg: { before: 40, operands: [42], note: 'Replaces 40 with 42.' },
  cmpxchg: {
    before: 40,
    operands: [40, 42],
    note: 'The value is 40, which matches the expected value, so it is replaced with 42.',
  },
};

const RESULTS = 'The two results are the value before and the value after.';

interface Family {
  /** What the comment calls the shared object. */
  noun: string;
  declare(value: number, packed: boolean): string[];
  /** Lines that create the object, for the families that need a local. */
  create(value: number): string[];
  /** The operands that say where the value is. */
  address: string[];
  immediate: string;
  /** Tables contain references, so their numbers are wrapped in an i31. */
  wrap?: string;
  unwrap?: string;
}

const FAMILIES: Record<string, Family> = {
  global: {
    noun: 'global',
    declare: (value) => [`(global $counter (shared mut i32) (i32.const ${value}))`],
    create: () => [],
    address: [],
    immediate: '$counter',
  },
  table: {
    noun: 'table',
    declare: (value) => [
      `(table $items shared 1 (ref null (shared i31)) (ref.i31_shared (i32.const ${value})))`,
    ],
    create: () => [],
    address: ['i32.const 0   ;; index'],
    immediate: '$items',
    wrap: 'ref.i31_shared',
    unwrap: 'i31.get_s',
  },
  struct: {
    noun: 'struct',
    declare: (_, packed) => [
      `(type $box (shared (struct (field $value (mut ${packed ? 'i8' : 'i32'})))))`,
    ],
    create: (value) => [
      '(local $box (ref $box))',
      `i32.const ${value}`,
      'struct.new $box',
      'local.set $box',
    ],
    address: ['local.get $box'],
    immediate: '$box $value',
  },
  array: {
    noun: 'array',
    declare: (_, packed) => [`(type $numbers (shared (array (mut ${packed ? 'i8' : 'i32'}))))`],
    create: (value) => [
      '(local $numbers (ref $numbers))',
      `i32.const ${value}`,
      'array.new_fixed $numbers 1',
      'local.set $numbers',
    ],
    address: ['local.get $numbers', 'i32.const 0   ;; index'],
    immediate: '$numbers',
  },
};

export function sharedExample(name: string): Example | undefined {
  if (name === 'ref.i31_shared') {
    return {
      source: func([], 'i32.const 42\nref.i31_shared\ni31.get_s'),
      note: 'Stores 42 in a shared i31 reference, then reads it back.',
    };
  }

  const match = /^(global|table|struct|array)\.atomic\.(?:rmw\.)?(\w+)$/.exec(name);
  if (!match) return undefined;
  const family = FAMILIES[match[1]!]!;
  const operation = match[2]!;
  const wrapped = family.wrap ? [family.wrap] : [];
  const unwrapped = family.unwrap ? [family.unwrap] : [];
  const comment = `;; Real code would share this ${family.noun}\n;; with another worker or thread.`;
  const instruction = `${name} seqcst ${family.immediate}`;

  const example = (before: number, body: string[], note: string, results = 'i32'): Example => {
    const created = family.create(before);
    const locals = created.filter((line) => line.startsWith('(local'));
    const setup = created.filter((line) => !line.startsWith('(local'));
    return {
      source: func(
        family.declare(before, /_[su]$/.test(operation)),
        [...locals, comment, ...setup, ...family.address, ...body].join('\n'),
        results,
      ),
      note,
    };
  };
  const read = [
    ...family.address,
    `${match[1]}.atomic.get seqcst ${family.immediate}`,
    ...unwrapped,
  ];

  switch (operation) {
    case 'get':
      return example(42, [instruction, ...unwrapped], `Reads the value, which is 42.`);
    case 'get_s':
      return example(254, [instruction], 'The i8 value is the byte 0xFE. Sign-extended to i32, it is -2.');
    case 'get_u':
      return example(254, [instruction], 'The i8 value is the byte 0xFE. Zero-extended to i32, it is 254.');
    case 'set':
      return example(
        0,
        ['i32.const 42', ...wrapped, instruction, ...read],
        'Changes the value from 0 to 42, then reads it back.',
      );
  }
  const rmw = RMW[operation];
  if (!rmw) return undefined;
  return example(
    rmw.before,
    [
      ...rmw.operands.flatMap((value, i) => [
        `i32.const ${value}${operation === 'cmpxchg' ? `   ;; ${i ? 'replacement' : 'expected value'}` : ''}`,
        ...wrapped,
      ]),
      instruction,
      ...unwrapped,
      ...read,
    ],
    `${rmw.note} ${RESULTS}`,
    'i32 i32',
  );
}
