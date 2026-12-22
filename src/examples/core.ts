/**
 * Hand-written examples for control flow, variables, memory and tables.
 *
 * Keyed by instruction name. The later files are keyed by opcode id where names
 * are not unique.
 */

import { func, type Example } from './module.ts';

interface CoreExample {
  body: string[];
  results?: string[];
  declarations?: string;
  note?: string;
}

const EXAMPLES: Record<string, CoreExample> = {
  unreachable: {
    body: ['unreachable'],
    results: [],
    note: 'The function traps, so there is no result.',
  },
  nop: {
    body: ['nop', 'i32.const 7'],
    note: 'nop does nothing. The function returns 7.',
  },
  drop: {
    body: ['i32.const 99', 'drop', 'i32.const 7'],
    note: 'Removes the 99 from the stack. The function returns 7.',
  },
  select: {
    body: ['i32.const 40', 'i32.const 2', 'i32.const 1', 'select'],
    note: 'The condition is 1, so the result is the first value, 40. If it were 0, the result would be the second value, 2.',
  },
  'select t': {
    body: ['i32.const 40', 'i32.const 2', 'i32.const 1', 'select (result i32)'],
    note: 'Works like select, but the type of the values is written out. This form is required for reference types.',
  },
  block: {
    body: [
      'block $done (result i32)',
      '  i32.const 42',
      '  br $done',
      '  unreachable',
      'end',
    ],
    note: 'The branch to $done jumps to the end of the block. The 42 becomes the result of the block.',
  },
  loop: {
    body: [
      '(local $n i32) (local $total i32)',
      'i32.const 4',
      'local.set $n',
      'loop $again',
      '  local.get $total',
      '  local.get $n',
      '  i32.add',
      '  local.set $total',
      '  local.get $n',
      '  i32.const 1',
      '  i32.sub',
      '  local.tee $n',
      '  br_if $again',
      'end',
      'local.get $total',
    ],
    note: 'Adds 4, 3, 2 and 1. The branch to $again jumps to the start of the loop until $n is 0.',
  },
  if: {
    body: ['i32.const 1', 'if (result i32)', '  i32.const 42', 'else', '  i32.const 0', 'end'],
    note: 'The condition is 1, so the first branch runs and the result is 42.',
  },
  else: {
    body: ['i32.const 0', 'if (result i32)', '  i32.const 42', 'else', '  i32.const 7', 'end'],
    note: 'The condition is 0, so the else branch runs and the result is 7.',
  },
  end: {
    body: ['block', '  nop', 'end', 'i32.const 1'],
    note: 'Marks the end of the block.',
  },
  br: {
    body: ['block $done', '  br $done', '  unreachable', 'end', 'i32.const 1'],
    note: 'The branch jumps to the end of the block, so unreachable does not run.',
  },
  br_if: {
    body: ['block $done', '  i32.const 1', '  br_if $done', '  unreachable', 'end', 'i32.const 1'],
    note: 'The condition is not 0, so the branch is taken and unreachable does not run.',
  },
  br_table: {
    body: [
      'block $default',
      '  block $case-1',
      '    block $case-0',
      '      i32.const 1',
      '      br_table $case-0 $case-1 $default',
      '    end',
      '    i32.const 10',
      '    return',
      '  end',
      '  i32.const 20',
      '  return',
      'end',
      'i32.const 30',
    ],
    note: 'The operand is 1, so the instruction branches to the second label, $case-1, and the function returns 20. An operand of 2 or more would branch to the last label, $default.',
  },
  return: {
    body: ['i32.const 7', 'return', 'unreachable'],
    note: 'Returns 7 from the function immediately.',
  },
  call: {
    body: ['call $answer'],
    declarations: '  (func $answer (result i32) i32.const 42)',
    note: 'Calls a function that returns 42.',
  },
  call_indirect: {
    body: ['i32.const 0', 'call_indirect (type $answer-type)'],
    declarations:
      '  (type $answer-type (func (result i32)))\n' +
      '  (table 1 funcref)\n' +
      '  (func $answer (type $answer-type) i32.const 42)\n' +
      '  (elem (i32.const 0) func $answer)',
    note: 'Calls the function at index 0 of the table, which returns 42.',
  },
  return_call: {
    body: ['return_call $answer'],
    declarations: '  (func $answer (result i32) i32.const 42)',
    note: 'A tail call: $answer replaces run on the call stack, and its result, 42, is returned to the caller of run.',
  },
  return_call_indirect: {
    body: ['i32.const 0', 'return_call_indirect (type $answer-type)'],
    declarations:
      '  (type $answer-type (func (result i32)))\n' +
      '  (table 1 funcref)\n' +
      '  (func $answer (type $answer-type) i32.const 42)\n' +
      '  (elem (i32.const 0) func $answer)',
    note: 'A tail call to the function at index 0 of the table. It replaces run on the call stack, and its result, 42, is returned to the caller of run.',
  },
  'global.get': {
    body: ['global.get $value'],
    declarations: '  (global $value (export "value") (mut i32) (i32.const 42))',
    note: 'The global starts at 42.',
  },
  'global.set': {
    body: ['i32.const 42', 'global.set $value', 'global.get $value'],
    declarations: '  (global $value (export "value") (mut i32) (i32.const 0))',
    note: 'Changes the global from 0 to 42.',
  },
  'local.set': {
    body: ['(local $value i32)', 'i32.const 42', 'local.set $value', 'local.get $value'],
    note: 'Changes the local from its default value, 0, to 42, then reads it.',
  },
  'local.tee': {
    body: ['(local $value i32)', 'i32.const 42', 'local.tee $value', 'drop', 'local.get $value'],
    note: 'Stores 42 in the local and leaves the 42 on the stack. The example drops that copy, then reads the local.',
  },
  'memory.size': {
    body: ['memory.size'],
    declarations: '  (memory (export "memory") 1)',
    note: 'The memory is one 64 KiB page.',
  },
  'memory.grow': {
    body: ['i32.const 1', 'memory.grow'],
    declarations: '  (memory (export "memory") 1 2)',
    note: 'Adds one page to the memory. The result is the size in pages before the change.',
  },
  'memory.init': {
    body: [
      'i32.const 0   ;; address in memory',
      'i32.const 0   ;; offset in the segment',
      'i32.const 4   ;; number of bytes',
      'memory.init $bytes',
      'i32.const 0',
      'i32.load',
    ],
    declarations: '  (memory (export "memory") 1)\n  (data $bytes "\\78\\56\\34\\12")',
    note: 'Copies four bytes from the data segment into memory, then loads them as an i32. The result is 0x12345678 in hexadecimal.',
  },
  'data.drop': {
    body: ['data.drop $bytes', 'i32.const 1'],
    declarations: '  (data $bytes "\\2a")',
    note: 'Discards the data segment. Copying from it with memory.init would then trap.',
  },
  'memory.copy': {
    body: [
      'i32.const 4   ;; destination address',
      'i32.const 0   ;; source address',
      'i32.const 4   ;; number of bytes',
      'memory.copy',
      'i32.const 4',
      'i32.load',
    ],
    declarations: '  (memory (export "memory") 1)\n  (data (i32.const 0) "\\78\\56\\34\\12")',
    note: 'Copies four bytes from address 0 to address 4, then loads them as an i32. The result is 0x12345678 in hexadecimal.',
  },
  'memory.fill': {
    body: [
      'i32.const 0      ;; address',
      'i32.const 0x41   ;; byte to write',
      'i32.const 4      ;; number of bytes',
      'memory.fill',
      'i32.const 0',
      'i32.load',
    ],
    declarations: '  (memory (export "memory") 1)',
    note: 'Sets the first four bytes to 0x41, then loads them as an i32. The result is 0x41414141 in hexadecimal.',
  },
  'table.get': {
    body: ['i32.const 0   ;; index', 'table.get $items', 'ref.is_null'],
    declarations: '  (table $items (export "table") 2 funcref)',
    note: 'The table element is empty, so the instruction returns a null reference and ref.is_null returns 1.',
  },
  'table.set': {
    body: [
      'i32.const 0   ;; index',
      'ref.func $answer',
      'table.set $items',
      'i32.const 0',
      'call_indirect $items (result i32)',
    ],
    declarations:
      '  (table $items (export "table") 2 funcref)\n' +
      '  (func $answer (result i32) i32.const 42)\n' +
      '  (elem declare func $answer)',
    note: 'Puts a function reference in the table, then calls the function through the table. It returns 42.',
  },
  'table.size': {
    body: ['table.size $items'],
    declarations: '  (table $items (export "table") 2 funcref)',
    note: 'The table has two elements.',
  },
  'table.grow': {
    body: ['ref.null func', 'i32.const 1', 'table.grow $items'],
    declarations: '  (table $items (export "table") 2 3 funcref)',
    note: 'Adds one element to the table. The result is the size before the change.',
  },
  'table.fill': {
    body: [
      'i32.const 0   ;; start index',
      'ref.func $answer',
      'i32.const 2   ;; number of elements',
      'table.fill $items',
      'i32.const 1',
      'call_indirect $items (result i32)',
    ],
    declarations:
      '  (table $items (export "table") 2 funcref)\n' +
      '  (func $answer (result i32) i32.const 42)\n' +
      '  (elem declare func $answer)',
    note: 'Sets both elements of the table to the same function reference, then calls the function at index 1. It returns 42.',
  },
  'table.init': {
    body: [
      'i32.const 1   ;; index in the table',
      'i32.const 0   ;; index in the segment',
      'i32.const 1   ;; number of elements',
      'table.init $items $functions',
      'i32.const 1',
      'call_indirect $items (result i32)',
    ],
    declarations:
      '  (table $items (export "table") 2 funcref)\n' +
      '  (func $answer (result i32) i32.const 42)\n' +
      '  (elem $functions func $answer)',
    note: 'Copies the function reference from the element segment to index 1 of the table, then calls the function there. It returns 42.',
  },
  'elem.drop': {
    body: ['elem.drop $source', 'i32.const 1'],
    declarations: '  (func $item)\n  (elem $source func $item)',
    note: 'Discards the element segment. Copying from it with table.init would then trap.',
  },
  'table.copy': {
    body: [
      'i32.const 1   ;; destination index',
      'i32.const 0   ;; source index',
      'i32.const 1   ;; number of elements',
      'table.copy $items $items',
      'i32.const 1',
      'call_indirect $items (result i32)',
    ],
    declarations:
      '  (table $items (export "table") 2 funcref)\n' +
      '  (func $answer (result i32) i32.const 42)\n' +
      '  (elem (i32.const 0) func $answer)',
    note: 'Copies the function reference at index 0 of the table to index 1, then calls the function at index 1. It returns 42.',
  },
  'atomic.fence': {
    body: [
      ';; Real code would coordinate',
      ';; with another worker or thread.',
      'atomic.fence',
      'i32.const 1',
    ],
    note: 'Orders memory accesses between threads. This example has one thread, so the fence does not change the result.',
  },
  'ref.null': {
    body: ['ref.null extern'],
    results: ['externref'],
    note: 'JavaScript receives a null externref as null.',
  },
  'ref.is_null': {
    body: ['ref.null extern', 'ref.is_null'],
    note: 'The reference is null, so the result is 1.',
  },
  'ref.func': {
    body: ['ref.func $item', 'ref.is_null'],
    declarations: '  (func $item)\n  (elem declare func $item)',
    note: 'Creates a reference to $item. It is not null, so ref.is_null returns 0.',
  },
};

/** The one example that takes an argument. `run` is called with 42. */
const LOCAL_GET: Example = {
  source: `(module
  (func (export "run") (param $value i32) (result i32)
    local.get $value
  )
)`,
  note: 'The function is called with the argument 42.',
};

export function coreExample(name: string): Example | undefined {
  if (name === 'local.get') return LOCAL_GET;
  const example = EXAMPLES[name];
  if (!example) return undefined;
  const { body, results = ['i32'], declarations, note } = example;
  return {
    source: func(
      declarations ? declarations.split('\n').map((line) => line.replace(/^  /, '')) : [],
      body.join('\n'),
      results.join(' '),
    ),
    ...(note === undefined ? {} : { note }),
  };
}
