/**
 * Examples for instructions whose operands are all numbers or vectors, and for
 * the loads, stores and atomics. There are over 600, so the source is built
 * from the instruction's stack signature. What is written by hand is the
 * operands, chosen so that the result shows what the instruction does: signed
 * and unsigned versions get values where the two differ, and conversions get a
 * value that does not convert exactly.
 */

import type { Opcode } from '../model/types.ts';
import { func, type Example, type Shape } from './module.ts';
import { RMW } from './shared.ts';

type Lanes = (number | string)[];

const SHAPE = /(i8x16|i16x8|i32x4|i64x2|f16x8|f32x4|f64x2)/;
const laneCount = (shape: Shape) => Number(shape.split('x')[1]);
const isFloat = (shape: string) => shape.startsWith('f');

/** Repeats or shortens the values to fill the vector. */
function vector(shape: Shape, values: Lanes): string {
  const lanes = Array.from({ length: laneCount(shape) }, (_, i) => values[i % values.length]);
  return `v128.const ${shape} ${lanes.join(' ')}`;
}

const upTo = (count: number, value: (n: number) => number): number[] =>
  Array.from({ length: count }, (_, i) => value(i + 1));
const COUNT = upTo(16, (n) => n);
const ALTERNATING = upTo(16, (n) => (n % 2 ? n : -n));

/* ------------------------------------------------------------- scalars */

/** The first pattern that matches the whole instruction name is used. */
const SCALARS: [RegExp, Lanes][] = [
  [/[if]\d\d\.(add)/, [40, 2]],
  [/[if]\d\d\.(sub)/, [44, 2]],
  [/[if]\d\d\.(mul)/, [6, 7]],
  [/i\d\d\.div_s/, [-7, 2]],
  [/i\d\d\.rem_s/, [-7, 2]],
  [/i\d\d\.div_u/, [7, 2]],
  [/i\d\d\.rem_u/, [7, 2]],
  [/f\d\d\.div/, [7, 2]],
  [/i\d\d\.(and|or|xor)/, [12, 10]],
  [/i\d\d\.shl/, [5, 3]],
  [/i\d\d\.shr_[su]/, [-16, 2]],
  [/i32\.rot[lr]/, ['0x12345678', 8]],
  [/i64\.rot[lr]/, ['0x0123456789abcdef', 8]],
  [/i\d\d\.eqz/, [0]],
  [/[if]\d\d\.eq/, [7, 7]],
  [/[if]\d\d\.ne/, [7, 6]],
  [/i\d\d\.(lt|le)_s/, [-3, 7]],
  [/i\d\d\.(gt|ge)_s/, [7, -3]],
  [/i\d\d\.(lt|le)_u/, [7, -3]],
  [/i\d\d\.(gt|ge)_u/, [-3, 7]],
  [/f\d\d\.(lt|le)/, [-3, 7]],
  [/f\d\d\.(gt|ge)/, [7, -3]],
  [/i\d\d\.(clz|ctz)/, [16]],
  [/i\d\d\.popcnt/, [22]],
  [/f\d\d\.abs/, [-5.5]],
  [/f\d\d\.neg/, [5.5]],
  [/f\d\d\.ceil/, [1.25]],
  [/f\d\d\.(floor|trunc)/, [-1.75]],
  [/f\d\d\.nearest/, [2.5]],
  [/f\d\d\.sqrt/, [81]],
  [/f\d\d\.(min|max)/, [6, -3]],
  [/f\d\d\.copysign/, [6, -3]],
  [/i32\.wrap_i64/, ['0x100000007']],
  [/i64\.extend_i32_[su]/, [-1]],
  [/i\d\d\.extend8_s/, ['0xfe']],
  [/i\d\d\.extend16_s/, ['0xfffe']],
  [/i64\.extend32_s/, ['0xfffffffe']],
  [/i\d\d\.trunc_f\d\d_s/, [-1.75]],
  [/i\d\d\.trunc_f\d\d_u/, [1.75]],
  [/i\d\d\.trunc_sat_f\d\d_s/, ['1e30']],
  [/i\d\d\.trunc_sat_f\d\d_u/, [-5]],
  [/f\d\d\.convert_i\d\d_[su]/, [-1]],
  [/f32\.demote_f64/, [0.1]],
  [/f64\.promote_f32/, [0.1]],
  [/i\d\d\.reinterpret_f\d\d/, [1]],
  [/f32\.reinterpret_i32/, ['0x3f800000']],
  [/f64\.reinterpret_i64/, ['0x3ff0000000000000']],
  // 128-bit numbers, each as a low half and a high half.
  [/i64\.add128/, [-1, 0, 1, 0]],
  [/i64\.sub128/, [0, 1, 1, 0]],
  [/i64\.mul_wide_[su]/, [-1, 2]],
];

const NOTES: [RegExp, string][] = [
  [/i\d\d\.(lt|le|gt|ge)_u/, 'As an unsigned number, -3 is larger than 7.'],
  [/i\d\d\.and/, 'In binary, 12 is 1100 and 10 is 1010. The result, 8, is 1000.'],
  [/i\d\d\.or/, 'In binary, 12 is 1100 and 10 is 1010. The result, 14, is 1110.'],
  [/i\d\d\.xor/, 'In binary, 12 is 1100 and 10 is 1010. The result, 6, is 0110.'],
  [/i\d\d\.popcnt/, 'In binary, 22 is 10110, which contains three 1 bits.'],
  [/i\d\d\.clz/, 'In binary, 16 is 10000. The result is the number of 0 bits above the 1.'],
  [/i\d\d\.ctz/, 'In binary, 16 is 10000. The result is the number of 0 bits below the 1.'],
  [/i32\.rotl/, 'In hexadecimal, the result is 0x34567812. The first two digits, 12, moved to the end.'],
  [/i32\.rotr/, 'In hexadecimal, the result is 0x78123456. The last two digits, 78, moved to the start.'],
  [/i64\.rotl/, 'In hexadecimal, the result is 0x23456789ABCDEF01. The first two digits, 01, moved to the end.'],
  [/i64\.rotr/, 'In hexadecimal, the result is 0xEF0123456789ABCD. The last two digits, EF, moved to the start. The result is shown as a signed number, so it is negative.'],
  [/i32\.reinterpret_f32/, 'In hexadecimal, the result is 0x3F800000, the bits of the f32 value 1.'],
  [/i64\.reinterpret_f64/, 'In hexadecimal, the result is 0x3FF0000000000000, the bits of the f64 value 1.'],
  [/f32\.reinterpret_i32/, '0x3F800000 is the bits of the f32 value 1.'],
  [/f64\.reinterpret_i64/, '0x3FF0000000000000 is the bits of the f64 value 1.'],
  [/i\d\d\.trunc_f\d\d_[su]/, 'The fraction is removed.'],
  [/i\d\d\.shr_u/, 'The two new high bits are 0, so the result is a large positive number.'],
  [/i\d\d\.shr_s/, 'The two new high bits are copies of the sign bit, so the result is still negative.'],
  [/f\d\d\.nearest/, 'A value halfway between two integers rounds to the even one.'],
  [/f\d\d\.copysign/, 'The result has the magnitude of the first operand and the sign of the second.'],
  [/i32\.wrap_i64/, 'Only the low 32 bits are kept.'],
  [/i\d\d\.extend8_s/, 'The low 8 bits are 0xFE, which is -2 as a signed number.'],
  [/i\d\d\.extend16_s/, 'The low 16 bits are 0xFFFE, which is -2 as a signed number.'],
  [/i64\.extend32_s/, 'The low 32 bits are 0xFFFFFFFE, which is -2 as a signed number.'],
  [/i\d\d\.trunc_sat_f\d\d_s/, 'The operand is too large for the result type, so the result is the largest signed value.'],
  [/i\d\d\.trunc_sat_f\d\d_u/, 'An unsigned result cannot be negative, so the result is 0.'],
  [/f32\.convert_i32_u/, 'As an unsigned number, -1 is 4294967295, the largest i32. The closest f32 is 1 higher.'],
  [/f\d\d\.convert_i64_u/, 'As an unsigned number, -1 is the largest i64. The closest floating-point number is 2 to the power of 64, which JavaScript shows as 18446744073709552000.'],
  [/f\d\d\.convert_i\d\d_u/, 'As an unsigned number, -1 is the largest value of its type.'],
  [/f(32\.demote_f64|64\.promote_f32)/, '0.1 has no exact binary representation, so the f32 and f64 values differ slightly.'],
  [/i64\.add128/, 'Each 128-bit number is a low half, then a high half. The low halves overflow, which adds 1 to the high half of the result.'],
  [/i64\.sub128/, 'Each 128-bit number is a low half, then a high half. The low halves underflow, which subtracts 1 from the high half of the result.'],
  [/i64\.mul_wide_s/, 'The two results are the low half and the high half of the 128-bit product, -2.'],
  [/i64\.mul_wide_u/, 'As an unsigned number, -1 is the largest i64. The two results are the low half and the high half of the 128-bit product.'],
];

/* ------------------------------------------------------------- vectors */

type VectorOperands = Lanes[] | ((shape: Shape) => Lanes[]);

/** Matched against the part of the name after the first dot. */
const VECTORS: [RegExp, VectorOperands][] = [
  [/(eq|ne|lt|le)(_[su])?/, [[3, 5, -3, 7], [3, 9, 2, -4]]],
  [/(gt|ge)(_[su])?/, [[3, 9, 2, -4], [3, 5, -3, 7]]],
  // Floating-point versions other than the relaxed ones, which differ on NaN.
  [/p?(min|max)/, [[3, 2, 9, -3], [5, 'nan', 2, 2]]],
  [/(relaxed_)?(min|max)(_[su])?/, [[3, 9, -3, 7], [5, 2, 2, -4]]],
  [/avgr_u/, [[1, 10, 0, 255], [2, 20, 0, 255]]],
  [/(add|sub|mul|div)/, (shape) =>
    isFloat(shape)
      ? [[1.5, 10, -3, 1], [2, 4, 0.5, 0]]
      : [[1, 2, 3, 4], [10, 20, 30, -5]]],
  [/add_sat_s/, (shape) => {
    const big = shape === 'i8x16' ? 100 : 30000;
    return [[big, -big, 5, 0], [big, -big, 6, 1]];
  }],
  [/add_sat_u/, (shape) => {
    const big = shape === 'i8x16' ? 200 : 60000;
    return [[big, 5], [big, 6]];
  }],
  [/sub_sat_s/, (shape) => {
    const big = shape === 'i8x16' ? 100 : 30000;
    return [[big, -big, 5, 0], [-big, big, 3, 1]];
  }],
  [/sub_sat_u/, [[5, 200], [10, 100]]],
  [/shl/, [[1, 2, 3, -1]]],
  [/shr_[su]/, [[16, -16, 5, -1]]],
  [/(abs|neg)/, (shape) => [isFloat(shape) ? [-1.5, 2, -3, 0.5] : [-1, 2, -3, 4]]],
  [/(ceil|floor|trunc|nearest)/, [[1.5, -1.5, 2.5, -0.25]]],
  [/sqrt/, [[9, 2, 0.25, 16]]],
  [/(extract|replace)_lane(_[su])?/, (shape) => [
    isFloat(shape) ? [1.5, -2.5, 3.5, 4.5] : [10, -20, 30, 40],
  ]],
  [/popcnt/, [[0, 1, 7, -1]]],
  [/any_true/, [[0, 0, 3, 0]]],
  [/all_true/, [[1, 2, 3, 4]]],
  [/bitmask/, [[-1, 2, -3, 4]]],
  [/narrow_i16x8_[su]/, [[1, -1, 300, -300], [2, -2, 400, -400]]],
  [/narrow_i32x4_[su]/, [[1, -1, 70000, -70000], [2, -2, 80000, -80000]]],
  [/extend_(low|high)_.*/, [ALTERNATING]],
  [/extmul_(low|high)_.*/, [ALTERNATING, [10]]],
  [/extadd_pairwise_.*/, [[100, 100, -100, -50]]],
  [/(relaxed_)?dot_.*/, [COUNT, [10, 100], [1000]]],
  [/(relaxed_)?q15mulr(_sat)?_s/, [[16384, -16384, 8192, 100], [16384, 16384, 8192, 100]]],
  [/swizzle/, [upTo(16, (n) => n + 9), upTo(16, (n) => (n === 16 ? 255 : 16 - n))]],
  [/relaxed_swizzle/, [upTo(16, (n) => n + 9), upTo(16, (n) => 16 - n)]],
  [/shuffle/, [upTo(16, (n) => n - 1), upTo(16, (n) => n + 99)]],
  [/not/, [[0, -1, 5, -6]]],
  [/(and|andnot|or|xor)/, [[12, 255, 7, 0], [10, 15, 8, 1]]],
  [/(bitselect|relaxed_laneselect)/, [[1, 2, 3, 4], [10, 20, 30, 40], [-1, 0]]],
  [/trunc_sat_f32x4_[su]/, [[1.75, -1.75, '5e9', 'nan']]],
  [/trunc_sat_f64x2_[su]_zero/, [[-1.75, '5e9']]],
  [/trunc_sat_f16x8_[su]/, [[1.75, -1.75, 60000, 'nan']]],
  [/(relaxed_)?trunc_f\d\dx\d_s(_zero)?/, [[1.75, -2.75, 100.5, 0]]],
  [/(relaxed_)?trunc_f\d\dx\d_u(_zero)?/, [[1.75, 2.75, 100.5, 0]]],
  // -20000 as an unsigned i16 is 45536. Unsigned values near 65536 do not fit in an f16.
  [/convert_(low_)?i\d\dx\d_[su]/, (shape) => [shape === 'i16x8' ? [1, -20000, 3, 0] : [1, -2, 3, -4]]],
  [/(demote|promote)_.*/, [[0.1, 1.5, -2, 100]]],
  [/(relaxed_)?n?madd/, [[1, 2, 3, 4], [10], [0.5]]],
];

const VECTOR_NOTES: [RegExp, string][] = [
  [/(eq|ne|lt|gt|le|ge)(_[su])?/, 'Each lane of the result is -1 (all bits set) where the comparison is true, and 0 where it is false.'],
  [/(add|sub)_sat_[su]/, 'Results outside the range of the lane type become the nearest value in the range.'],
  [/(min|max)/, 'If either operand is NaN, the result is NaN.'],
  [/(pmin|pmax)/, 'If either operand is NaN, the result is the first operand.'],
  [/bitmask/, 'Each bit of the result is the sign bit of one lane. Lane 0 is the lowest bit.'],
  [/narrow_.*/, 'Values outside the range of the narrower type become the nearest value in the range. The lanes of the first operand come first.'],
  [/swizzle/, 'The second operand contains the index of the byte to put in each lane. The last index is out of range, so the last lane is 0.'],
  [/relaxed_swizzle/, 'The second operand contains the index of the byte to put in each lane. For an index of 16 or more, the result can depend on the processor.'],
  [/shuffle/, 'Indices 0 to 15 select bytes from the first operand, and 16 to 31 from the second.'],
  [/(bitselect|relaxed_laneselect)/, 'The third operand is the mask. Where it is -1 (all bits set), the result is from the first operand. Where it is 0, the result is from the second.'],
  [/(relaxed_)?q15mulr(_sat)?_s/, 'The lanes are fractions in units of 1/32768, so 16384 is 0.5 and the first result, 8192, is 0.25.'],
  [/trunc_sat_.*/, 'Values outside the range of the result type become the nearest value in the range, and NaN becomes 0.'],
  [/convert_(low_)?i\d\dx\d_u/, 'The negative operands are large positive numbers when read as unsigned.'],
  [/dot_i16x8_s/, 'Multiplies the lanes, then adds each pair of products: 1×10 + 2×100 = 210.'],
  [/relaxed_dot_i8x16_i7x16_s/, 'Multiplies the lanes, then adds each pair of products: 1×10 + 2×100 = 210.'],
  [/relaxed_dot_i8x16_i7x16_add_s/, 'Multiplies the lanes, adds each group of four products, then adds the third operand.'],
  [/extadd_pairwise_.*/, 'Adds each pair of neighbouring lanes. The result has half as many lanes, each twice as wide.'],
  [/avgr_u/, 'Averages that end in .5 are rounded up.'],
  [/nearest/, 'Values halfway between two integers round to the even one.'],
];

function find<T>(table: [RegExp, T][], name: string): T | undefined {
  return table.find(([pattern]) => new RegExp(`^(?:${pattern.source})$`).test(name))?.[1];
}

/** The shape of a vector instruction's operands. */
function operandShape(name: string): Shape {
  const [prefix, operation = ''] = name.split('.');
  return ((SHAPE.exec(operation) ?? SHAPE.exec(prefix!))?.[1] as Shape | undefined) ?? 'i32x4';
}

/** The shape of a vector instruction's result. */
function resultShape(name: string): Shape {
  const load = /^v128\.load(\d+)(x\d|_splat|_zero|_lane)/.exec(name);
  if (load) {
    const bits = Number(load[1]) * (load[2]!.startsWith('x') ? 2 : 1);
    return `i${bits}x${128 / bits}` as Shape;
  }
  const shape = (SHAPE.exec(name.split('.')[0]!)?.[1] as Shape | undefined) ?? 'i32x4';
  const comparison = /\.(eq|ne|lt|gt|le|ge)$/.test(name);
  return comparison ? (shape.replace('f', 'i') as Shape) : shape;
}

/* -------------------------------------------------------------- memory */

const MEMORY = '(memory (export "memory") 1)';
const SHARED_MEMORY = '(memory (export "memory") 1 1 shared)';

/** Numbers as the little-endian bytes of a data segment. */
function data(type: 'i8' | 'i16' | 'i32' | 'i64' | 'f16' | 'f32' | 'f64', values: number[]): string {
  const size = Number(type.slice(1)) / 8;
  const view = new DataView(new ArrayBuffer(size * values.length));
  values.forEach((value, i) => {
    const at = i * size;
    if (type === 'i8') view.setInt8(at, value);
    else if (type === 'i16') view.setInt16(at, value, true);
    else if (type === 'i32') view.setInt32(at, value, true);
    else if (type === 'i64') view.setBigInt64(at, BigInt(value), true);
    else if (type === 'f32') view.setFloat32(at, value, true);
    else if (type === 'f64') view.setFloat64(at, value, true);
    else view.setUint16(at, 0x3e00, true); // 1.5, the only f16 used here
  });
  const bytes = new Uint8Array(view.buffer);
  const text = Array.from(bytes, (byte) => `\\${byte.toString(16).padStart(2, '0')}`).join('');
  return `(data (i32.const 0) "${text}")`;
}

function loadData(name: string): string {
  if (name === 'f32.load_f16') return data('f16', [1.5]);
  const vectorLoad = /^v128\.load(\d*)(x\d)?/.exec(name);
  if (vectorLoad) {
    const bits = vectorLoad[1] || '32';
    return data(`i${bits}` as 'i8', vectorLoad[2] ? ALTERNATING.slice(0, 64 / Number(bits)) : [1, 2, 3, 4].slice(0, 128 / Number(bits)));
  }
  const [, type, narrow] = /^([if]\d\d)\.(?:atomic\.)?load(\d*)/.exec(name)!;
  if (type!.startsWith('f')) return data(type as 'f32', [1.5]);
  if (narrow) return data(`i${narrow}` as 'i8', [-2]);
  return data(type as 'i32', [type === 'i32' ? 123456789 : 1234567890123]);
}

function memoryExample(name: string, inputs: string[], outputs: string[]): Example {
  const atomic = name.includes('atomic');
  const memory = atomic ? SHARED_MEMORY : MEMORY;
  const comment = atomic
    ? [';; Real code would share this memory', ';; with another worker or thread.']
    : [];
  const address = 'i32.const 0   ;; address';
  const result = outputs.join(' ');
  const example = (declarations: string[], body: string[], note?: string): Example => ({
    source: func(declarations, [...comment, ...body].join('\n'), result),
    ...(note ? { note } : {}),
    ...(result === 'v128' ? { shape: resultShape(name) } : {}),
  });

  if (name.startsWith('memory.atomic.wait')) {
    const type = inputs[1]!;
    return example(
      [memory],
      [
        address,
        `${type}.const 0   ;; expected value`,
        'i64.const 1000000   ;; timeout in nanoseconds',
        name,
      ],
      'The value in memory is the expected value, so the thread waits. Nothing notifies it within 1 millisecond, so the result is 2, which means the wait timed out.',
    );
  }
  if (name === 'memory.atomic.notify') {
    return example(
      [memory],
      [address, 'i32.const 1   ;; maximum number of waiters to wake', name],
      'No other thread is waiting at this address, so the result is 0.',
    );
  }

  const rmw = /\.rmw\d*\.(\w+?)(_u)?$/.exec(name);
  if (rmw) {
    const { before, operands, note } = RMW[rmw[1]!]!;
    const type = inputs[1]!;
    return example(
      [memory, data('i8', [before])],
      [
        address,
        ...(rmw[1] === 'cmpxchg'
          ? [`${type}.const 40   ;; expected value`, `${type}.const 42   ;; replacement`]
          : operands.map((value) => `${type}.const ${value}`)),
        name,
      ],
      `${note} The result is the value before the change.`,
    );
  }

  const lane = /(load|store)(\d+)_lane$/.exec(name);
  if (lane) {
    const shape = `i${lane[2]}x${128 / Number(lane[2])}` as Shape;
    const body = [address, vector(shape, upTo(16, (n) => n)), `${name} 1`];
    return lane[1] === 'load'
      ? example([memory, data(`i${lane[2]}` as 'i8', [-1])], body, 'Replaces lane 1 with the value from memory, -1.')
      : example([memory], body, 'Writes only lane 1, which is 2.');
  }

  if (name.includes('store')) {
    const type = inputs[1]!;
    const value =
      type === 'v128'
        ? vector('i8x16', COUNT)
        : `${type}.const ${type === 'i32' ? '0x12345678' : type === 'i64' ? '0x1122334455667788' : '1.5'}`;
    const bits = /store(\d+)$/.exec(name)?.[1];
    return example([memory], [address, value, name], bits
      ? `Writes only the low ${bits} bits of the value.`
      : type.startsWith('i')
        ? 'The lowest byte of the value goes at the lowest address.'
        : undefined);
  }
  return example([memory, loadData(name)], [address, name]);
}

/* ------------------------------------------------------------- generic */

const VALUE_TYPES = new Set(['i32', 'i64', 'f32', 'f64', 'v128']);

/** Reads `[i32 i32] → [i32]`. Null if a type is not a number or a vector. */
function signature(html: string): { inputs: string[]; outputs: string[] } | null {
  const match = /^\[(.*)\] → \[(.*)\]$/.exec(html);
  if (!match) return null;
  const [inputs, outputs] = [match[1]!, match[2]!].map((side) => side.split(' ').filter(Boolean));
  return [...inputs!, ...outputs!].every((type) => VALUE_TYPES.has(type))
    ? { inputs: inputs!, outputs: outputs! }
    : null;
}

const CONSTANTS: Record<string, Example> = {
  'i32.const': { source: func([], 'i32.const 42') },
  'i64.const': {
    source: func([], 'i64.const 42', 'i64'),
    note: 'JavaScript receives an i64 as a BigInt, so the result ends with n.',
  },
  'f32.const': {
    source: func([], 'f32.const 0.1', 'f32'),
    note: 'The result is the f32 value closest to 0.1.',
  },
  'f64.const': { source: func([], 'f64.const 0.1', 'f64') },
  'v128.const': { source: func([], 'v128.const i32x4 1 2 3 4', 'v128'), shape: 'i32x4' },
  pause: { source: func([], 'pause\ni32.const 1'), note: 'Tells the processor that the thread is waiting in a loop. It does not change the result.' },
};

export function numericExample(op: Opcode): Example | undefined {
  const example = buildExample(op);
  return example && op.proposal === 'half-precision' ? { ...example, compiler: 'watr' } : example;
}

function buildExample(op: Opcode): Example | undefined {
  const name = op.name!;
  const constant = CONSTANTS[name];
  if (constant) return constant;

  const stack = signature(op.stack?.html ?? '');
  if (!stack) return undefined;
  const { inputs, outputs } = stack;
  if (/load|store|atomic/.test(name)) return memoryExample(name, inputs, outputs);

  const operation = name.slice(name.indexOf('.') + 1);
  if (!inputs.includes('v128') && !outputs.includes('v128')) {
    const operands = find(SCALARS, name);
    if (!operands) return undefined;
    const note = find(NOTES, name);
    return {
      source: func(
        [],
        [...inputs.map((type, i) => `${type}.const ${operands[i]}`), name].join('\n'),
        outputs.join(' '),
      ),
      ...(note ? { note } : {}),
    };
  }

  const shape = operandShape(name);
  const table = find(VECTORS, operation) ?? [];
  const operands = typeof table === 'function' ? table(shape) : table;
  let vectors = 0;
  const lines = inputs.map((type) => {
    if (type === 'v128') {
      const values = operands[vectors++];
      if (!values) throw new Error(`${name}: no operands to use in an example`);
      // The dot products' last operand is added to their results.
      return vector(vectors === 3 && operation.includes('dot') ? 'i32x4' : shape, values);
    }
    if (/^(shl|shr)/.test(operation)) return `i32.const ${operation === 'shl' ? 3 : 2}`;
    return `${type}.const ${type.startsWith('f') ? 9.5 : operation === 'splat' ? 7 : 99}`;
  });
  const immediate =
    operation === 'shuffle'
      ? ` ${upTo(16, (n) => (n % 2 ? (n - 1) / 2 : 15 + n / 2)).join(' ')}`
      : /_lane/.test(operation) && operation !== 'relaxed_laneselect'
        ? ' 1'
        : '';
  const note = find(VECTOR_NOTES, operation);
  const comparison = /^(eq|ne|lt|gt|le|ge)(_[su])?$/.test(operation);
  return {
    source: func([], [...lines, name + immediate].join('\n'), outputs.join(' ')),
    ...(note ? { note } : {}),
    ...(outputs[0] === 'v128' ? { shape: resultShape(name) } : {}),
    ...(!comparison && /_u(_zero)?$/.test(operation) ? { unsigned: true } : {}),
  };
}
