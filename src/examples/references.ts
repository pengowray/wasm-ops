/**
 * Hand-written examples for instructions that need types, tags or references
 * around them: garbage collection, typed function references, both versions of
 * exception handling, custom descriptors and stack switching.
 *
 * Keyed by opcode id, because names repeat between the current encodings and
 * the withdrawn ones.
 */

import { func, type Example } from './module.ts';

const POINT = '(type $point (struct (field $x (mut i32)) (field $y (mut i32))))';
const PIXEL = '(type $pixel (struct (field $red (mut i8))))';
const NUMBERS = '(type $numbers (array (mut i32)))';
const BYTES = '(type $bytes (array (mut i8)))';
const ANSWER = '(type $answer-type (func (result i32)))';
const ANSWER_FUNC = '(func $answer (type $answer-type) i32.const 42)';
const DECLARE_ANSWER = '(elem declare func $answer)';
const ERROR = '(tag $error (param i32))';

const GC: Record<string, Example> = {
  '0xD3': {
    source: func(
      [POINT],
      `(local $p (ref $point))
       struct.new_default $point
       local.tee $p
       local.get $p
       ref.eq`,
    ),
    note: 'Both operands are the same struct, so the result is 1. Two separate structs give 0, even with equal fields.',
  },
  '0xFB.0': {
    source: func([POINT], `i32.const 3\ni32.const 4\nstruct.new $point\nstruct.get $point $y`),
    note: 'Creates a point with x = 3 and y = 4, then reads y.',
  },
  '0xFB.1': {
    source: func([POINT], `struct.new_default $point\nstruct.get $point $x`),
    note: 'Every field starts at its default value, which is 0 for i32.',
  },
  '0xFB.2': {
    source: func([POINT], `i32.const 3\ni32.const 4\nstruct.new $point\nstruct.get $point $x`),
    note: 'Reads the field x, which is 3.',
  },
  '0xFB.3': {
    source: func([PIXEL], `i32.const 254\nstruct.new $pixel\nstruct.get_s $pixel $red`),
    note: 'The i8 field contains the byte 0xFE. Sign-extended to i32, it is -2.',
  },
  '0xFB.4': {
    source: func([PIXEL], `i32.const 254\nstruct.new $pixel\nstruct.get_u $pixel $red`),
    note: 'The i8 field contains the byte 0xFE. Zero-extended to i32, it is 254.',
  },
  '0xFB.5': {
    source: func(
      [POINT],
      `(local $p (ref $point))
       struct.new_default $point
       local.tee $p
       i32.const 42
       struct.set $point $x
       local.get $p
       struct.get $point $x`,
    ),
    note: 'Changes x from 0 to 42, then reads it back.',
  },
  '0xFB.6': {
    source: func(
      [NUMBERS],
      `i32.const 7   ;; value for every element
       i32.const 3   ;; length
       array.new $numbers
       i32.const 2   ;; index
       array.get $numbers`,
    ),
    note: 'Creates the array [7, 7, 7], then reads the element at index 2.',
  },
  '0xFB.7': {
    source: func([NUMBERS], `i32.const 3   ;; length\narray.new_default $numbers\ni32.const 2   ;; index\narray.get $numbers`),
    note: 'Creates an array of three elements with the default value, 0, then reads the element at index 2.',
  },
  '0xFB.8': {
    source: func(
      [NUMBERS],
      `i32.const 10
       i32.const 20
       i32.const 30
       array.new_fixed $numbers 3
       i32.const 1   ;; index
       array.get $numbers`,
    ),
    note: 'Creates the array [10, 20, 30] from the stack, then reads the element at index 1.',
  },
  '0xFB.9': {
    source: func(
      [BYTES, '(data $segment "\\0a\\14\\1e\\28")'],
      `i32.const 1   ;; offset in the data segment
       i32.const 3   ;; length
       array.new_data $bytes $segment
       i32.const 0   ;; index
       array.get_u $bytes`,
    ),
    note: 'Copies three bytes from offset 1 of the data segment into a new array, [20, 30, 40], then reads the first element.',
  },
  '0xFB.10': {
    source: func(
      [
        ANSWER,
        '(type $functions (array (ref $answer-type)))',
        ANSWER_FUNC,
        '(elem $segment (ref $answer-type) (ref.func $answer))',
      ],
      `i32.const 0   ;; offset in the element segment
       i32.const 1   ;; length
       array.new_elem $functions $segment
       i32.const 0   ;; index
       array.get $functions
       call_ref $answer-type`,
    ),
    note: 'Creates an array of function references from the element segment, then calls the first one, which returns 42.',
  },
  '0xFB.11': {
    source: func(
      [NUMBERS],
      `i32.const 10
       i32.const 20
       i32.const 30
       array.new_fixed $numbers 3
       i32.const 2   ;; index
       array.get $numbers`,
    ),
    note: 'Reads the element at index 2 of [10, 20, 30].',
  },
  '0xFB.12': {
    source: func(
      [BYTES],
      `i32.const 254
       array.new_fixed $bytes 1
       i32.const 0   ;; index
       array.get_s $bytes`,
    ),
    note: 'The i8 element is the byte 0xFE. Sign-extended to i32, it is -2.',
  },
  '0xFB.13': {
    source: func(
      [BYTES],
      `i32.const 254
       array.new_fixed $bytes 1
       i32.const 0   ;; index
       array.get_u $bytes`,
    ),
    note: 'The i8 element is the byte 0xFE. Zero-extended to i32, it is 254.',
  },
  '0xFB.14': {
    source: func(
      [NUMBERS],
      `(local $a (ref $numbers))
       i32.const 3
       array.new_default $numbers
       local.tee $a
       i32.const 1    ;; index
       i32.const 42   ;; value
       array.set $numbers
       local.get $a
       i32.const 1
       array.get $numbers`,
    ),
    note: 'Changes the element at index 1 from 0 to 42, then reads it back.',
  },
  '0xFB.15': {
    source: func([NUMBERS], `i32.const 5\narray.new_default $numbers\narray.len`),
    note: 'The array has five elements.',
  },
  '0xFB.16': {
    source: func(
      [NUMBERS],
      `(local $a (ref $numbers))
       i32.const 4
       array.new_default $numbers
       local.tee $a
       i32.const 1   ;; index of the first element to fill
       i32.const 9   ;; value
       i32.const 2   ;; number of elements
       array.fill $numbers
       local.get $a
       i32.const 2
       array.get $numbers`,
    ),
    note: 'Changes [0, 0, 0, 0] to [0, 9, 9, 0], then reads the element at index 2.',
  },
  '0xFB.17': {
    source: func(
      [NUMBERS],
      `(local $a (ref $numbers))
       i32.const 10
       i32.const 20
       i32.const 30
       array.new_fixed $numbers 3
       local.tee $a   ;; destination array
       i32.const 0    ;; destination index
       local.get $a   ;; source array
       i32.const 2    ;; source index
       i32.const 1    ;; number of elements
       array.copy $numbers $numbers
       local.get $a
       i32.const 0
       array.get $numbers`,
    ),
    note: 'Copies the element at index 2 to index 0, which changes [10, 20, 30] to [30, 20, 30], then reads index 0.',
  },
  '0xFB.18': {
    source: func(
      [BYTES, '(data $segment "\\0a\\14\\1e\\28")'],
      `(local $a (ref $bytes))
       i32.const 4
       array.new_default $bytes
       local.tee $a
       i32.const 0   ;; index in the array
       i32.const 2   ;; offset in the data segment
       i32.const 2   ;; number of elements
       array.init_data $bytes $segment
       local.get $a
       i32.const 1
       array.get_u $bytes`,
    ),
    note: 'Copies two bytes from offset 2 of the data segment, which changes [0, 0, 0, 0] to [30, 40, 0, 0], then reads index 1.',
  },
  '0xFB.19': {
    source: func(
      [
        ANSWER,
        '(type $functions (array (mut (ref null $answer-type))))',
        ANSWER_FUNC,
        '(elem $segment (ref null $answer-type) (ref.func $answer))',
      ],
      `(local $a (ref $functions))
       i32.const 2
       array.new_default $functions
       local.tee $a
       i32.const 1   ;; index in the array
       i32.const 0   ;; offset in the element segment
       i32.const 1   ;; number of elements
       array.init_elem $functions $segment
       local.get $a
       i32.const 1
       array.get $functions
       call_ref $answer-type`,
    ),
    note: 'Copies a function reference from the element segment to index 1 of the array, then calls it. The function returns 42.',
  },
  '0xFB.20': {
    source: func([POINT], `struct.new_default $point\nref.test (ref $point)`),
    note: 'The reference is to a point, so the result is 1. A null reference would give 0.',
  },
  '0xFB.21': {
    source: func([POINT], `ref.null none\nref.test (ref null $point)`),
    note: 'The reference is null, and the nullable form of the instruction accepts null, so the result is 1.',
  },
  '0xFB.22': {
    source: func(
      [POINT],
      `(local $any anyref)
       i32.const 42
       i32.const 0
       struct.new $point
       local.set $any
       local.get $any
       ref.cast (ref $point)
       struct.get $point $x`,
    ),
    note: 'The local has type anyref, so it has to be cast to a point before its field x can be read.',
  },
  '0xFB.23': {
    source: func([POINT], `ref.null none\nref.cast (ref null $point)\nref.is_null`),
    note: 'The nullable form of the instruction accepts a null reference. The result is still null, so ref.is_null returns 1.',
  },
  '0xFB.24': {
    source: func(
      [POINT, '(global $any anyref (struct.new $point (i32.const 42) (i32.const 0)))'],
      `block $is-point (result (ref $point))
         global.get $any
         br_on_cast $is-point anyref (ref $point)
         drop
         i32.const -1
         return
       end
       struct.get $point $x`,
    ),
    note: 'The reference is to a point, so the instruction branches to $is-point and the function returns x, which is 42. Without the branch, it would return -1.',
  },
  '0xFB.25': {
    source: func(
      [POINT, '(global $any anyref (ref.i31 (i32.const 7)))'],
      `block $not-point (result anyref)
         global.get $any
         br_on_cast_fail $not-point anyref (ref $point)
         struct.get $point $x
         return
       end
       drop
       i32.const -1`,
    ),
    note: 'The reference is to an i31, not a point, so the instruction branches to $not-point and the function returns -1.',
  },
  '0xFB.26': {
    source: func(
      [],
      `i32.const 42
       ref.i31
       extern.convert_any
       any.convert_extern
       ref.cast (ref i31)
       i31.get_s`,
    ),
    note: 'Converts an i31 reference to externref and back to anyref, then reads its value, 42.',
  },
  '0xFB.27': {
    source: func([], `i32.const 42\nref.i31\nextern.convert_any`, 'externref'),
    note: 'Converts an i31 reference to an externref, which JavaScript receives as the number 42.',
  },
  '0xFB.28': {
    source: func([], `i32.const 42\nref.i31\ni31.get_s`),
    note: 'Stores 42 in an i31 reference, then reads it back.',
  },
  '0xFB.29': {
    source: func([], `i32.const -1\nref.i31\ni31.get_s`),
    note: 'All 31 bits are set. Sign-extended to i32, the value is -1.',
  },
  '0xFB.30': {
    source: func([], `i32.const -1\nref.i31\ni31.get_u`),
    note: 'All 31 bits are set. Zero-extended to i32, the value is 2147483647.',
  },
};

const FUNCTION_REFERENCES: Record<string, Example> = {
  '0x14': {
    source: func([ANSWER, ANSWER_FUNC, DECLARE_ANSWER], `ref.func $answer\ncall_ref $answer-type`),
    note: 'Calls the function through a reference to it. The function returns 42.',
  },
  '0x15': {
    source: func(
      [ANSWER, ANSWER_FUNC, DECLARE_ANSWER],
      `ref.func $answer\nreturn_call_ref $answer-type`,
    ),
    note: 'A tail call through a function reference. The function replaces run on the call stack, and its result, 42, is returned to the caller of run.',
  },
  '0xD4': {
    source: func(
      [ANSWER, ANSWER_FUNC, '(global $f (ref null $answer-type) (ref.func $answer))'],
      `global.get $f
       ref.as_non_null
       call_ref $answer-type`,
    ),
    note: 'The global has a nullable type, but its reference is not null, so the instruction does not trap. The call returns 42.',
  },
  '0xD5': {
    source: func(
      [ANSWER, '(global $f (ref null $answer-type) (ref.null nofunc))'],
      `block $is-null
         global.get $f
         br_on_null $is-null
         call_ref $answer-type
         return
       end
       i32.const -1`,
    ),
    note: 'The reference is null, so the instruction branches to $is-null and the function returns -1.',
  },
  '0xD6': {
    source: func(
      [ANSWER, ANSWER_FUNC, '(global $f (ref null $answer-type) (ref.func $answer))'],
      `block $not-null (result (ref $answer-type))
         global.get $f
         br_on_non_null $not-null
         i32.const -1
         return
       end
       call_ref $answer-type`,
    ),
    note: 'The reference is not null, so the instruction branches to $not-null with the reference on the stack. The call returns 42.',
  },
};

const EXCEPTIONS: Record<string, Example> = {
  '0x08': {
    source: func(
      [ERROR],
      `block $caught (result i32)
         try_table (catch $error $caught)
           i32.const 42
           throw $error
         end
         unreachable
       end`,
    ),
    note: 'Throws an exception that contains 42. The catch clause branches to $caught with the 42 on the stack.',
  },
  '0x0A': {
    source: func(
      [ERROR],
      `block $outer (result i32)
         try_table (catch $error $outer)
           block $inner (result i32 exnref)
             try_table (catch_ref $error $inner)
               i32.const 42
               throw $error
             end
             unreachable
           end
           throw_ref
         end
         unreachable
       end`,
    ),
    note: 'The inner try_table catches the exception and puts a reference to it on the stack. throw_ref throws that exception again, and the outer try_table receives its value, 42.',
  },
  '0x1F': {
    source: func(
      [ERROR, '(func $fail i32.const 42 throw $error)'],
      `block $caught (result i32)
         try_table (catch $error $caught)
           call $fail
         end
         i32.const 0
       end`,
    ),
    note: 'The called function throws an exception that contains 42. The catch clause branches to $caught with the 42 on the stack. Without an exception, the result would be 0.',
  },
  '0x06': {
    source: func(
      [ERROR],
      `try (result i32)
         i32.const 42
         throw $error
       catch $error
       end`,
    ),
    note: 'The exception contains 42, which catch leaves on the stack as the result of the try block.',
  },
  '0x07': {
    source: func(
      [ERROR],
      `try (result i32)
         i32.const 41
         throw $error
       catch $error
         i32.const 1
         i32.add
       end`,
    ),
    note: 'catch puts the 41 from the exception on the stack, and the handler adds 1.',
  },
  '0x09': {
    source: func(
      [ERROR],
      `try (result i32)
         try
           i32.const 42
           throw $error
         catch_all
           rethrow 0
         end
         i32.const 0
       catch $error
       end`,
    ),
    note: 'The inner catch_all throws the same exception again. The outer catch receives its value, 42.',
  },
  '0x18': {
    source: func(
      [ERROR],
      `try $outer (result i32)
         try
           i32.const 42
           throw $error
         delegate $outer
         i32.const 0
       catch $error
       end`,
    ),
    note: 'The inner try has no handler of its own. delegate passes the exception to $outer, whose catch receives the 42.',
  },
  '0x19': {
    source: func(
      [ERROR],
      `try (result i32)
         i32.const 7
         throw $error
       catch_all
         i32.const -1
       end`,
    ),
    note: 'catch_all handles any exception but does not receive its value. This handler returns -1.',
  },
};

const DESCRIBED =
  '(rec\n' +
  '    (type $point (descriptor $point-info) (struct (field $x i32)))\n' +
  '    (type $point-info (describes $point) (struct (field $id i32))))';
const INFO = '(global $info (ref (exact $point-info)) (struct.new $point-info (i32.const 7)))';

const CUSTOM_DESCRIPTORS: Record<string, Example> = {
  '0xFB.32': {
    source: func(
      [DESCRIBED, INFO],
      `i32.const 42       ;; field x
       global.get $info   ;; descriptor
       struct.new_desc $point
       struct.get $point $x`,
    ),
    note: 'Creates a point with a descriptor attached, then reads the point’s field x, which is 42.',
  },
  '0xFB.33': {
    source: func(
      [DESCRIBED, INFO],
      `global.get $info   ;; descriptor
       struct.new_default_desc $point
       struct.get $point $x`,
    ),
    note: 'Creates a point with a descriptor attached. Its fields start at their default values, so x is 0.',
  },
  '0xFB.34': {
    source: func(
      [DESCRIBED, INFO],
      `i32.const 42
       global.get $info
       struct.new_desc $point
       ref.get_desc $point
       struct.get $point-info $id`,
    ),
    note: 'Gets the point’s descriptor, then reads the descriptor’s field id, which is 7.',
  },
  '0xFB.35': {
    source: func(
      [DESCRIBED, INFO],
      `i32.const 42
       global.get $info
       struct.new_desc $point
       global.get $info   ;; descriptor to compare
       ref.cast_desc_eq (ref $point)
       struct.get $point $x`,
    ),
    note: 'The point’s descriptor is the one in $info, so the cast succeeds and x is 42. With any other descriptor, the instruction would trap.',
  },
  '0xFB.36': {
    source: func(
      [DESCRIBED, INFO],
      `ref.null none
       global.get $info   ;; descriptor to compare
       ref.cast_desc_eq (ref null $point)
       ref.is_null`,
    ),
    note: 'The nullable form of the instruction accepts a null reference. The result is still null, so ref.is_null returns 1.',
  },
  '0xFB.37': {
    source: func(
      [DESCRIBED, INFO],
      `block $matches (result (ref $point))
         i32.const 42
         global.get $info
         struct.new_desc $point
         global.get $info   ;; descriptor to compare
         br_on_cast_desc_eq $matches anyref (ref $point)
         drop
         i32.const -1
         return
       end
       struct.get $point $x`,
    ),
    note: 'The point’s descriptor is the one in $info, so the instruction branches to $matches and the function returns x, which is 42.',
  },
  '0xFB.38': {
    source: func(
      [DESCRIBED, INFO],
      `block $differs (result anyref)
         i32.const 42
         i32.const 8
         struct.new $point-info
         struct.new_desc $point
         global.get $info   ;; descriptor to compare
         br_on_cast_desc_eq_fail $differs anyref (ref $point)
         struct.get $point $x
         return
       end
       drop
       i32.const -1`,
    ),
    note: 'The point has a different descriptor from the one in $info, so the instruction branches to $differs and the function returns -1.',
  },
};

const TASK = '(type $task (func))';
const TASK_CONT = '(type $task-cont (cont $task))';
const YIELD = '(tag $yield (param i32))';
const GENERATOR = '(func $generator (type $task) i32.const 42 suspend $yield)';
const DECLARE_GENERATOR = '(elem declare func $generator)';
const RUN_GENERATOR = `block $yielded (result i32 (ref $task-cont))
         ref.func $generator
         cont.new $task-cont
         resume $task-cont (on $yield $yielded)
         i32.const -1
         return
       end
       drop   ;; the suspended continuation`;

const STACK_SWITCHING: Record<string, Example> = {
  '0xE0': {
    source: func(
      [ANSWER, '(type $answer-cont (cont $answer-type))', ANSWER_FUNC, DECLARE_ANSWER],
      `ref.func $answer
       cont.new $answer-cont
       resume $answer-cont`,
    ),
    note: 'Creates a continuation from a function, then runs it. The function returns 42.',
  },
  '0xE1': {
    source: func(
      [
        '(type $add-type (func (param i32 i32) (result i32)))',
        '(type $add-cont (cont $add-type))',
        '(type $add-40-type (func (param i32) (result i32)))',
        '(type $add-40-cont (cont $add-40-type))',
        '(func $add (type $add-type) local.get 0 local.get 1 i32.add)',
        '(elem declare func $add)',
      ],
      `i32.const 2    ;; second argument
       i32.const 40   ;; first argument
       ref.func $add
       cont.new $add-cont
       cont.bind $add-cont $add-40-cont
       resume $add-40-cont`,
    ),
    note: 'Supplies 40 as the first argument of the continuation. resume supplies the second argument, 2, and the function returns their sum.',
  },
  '0xE2': {
    source: func([TASK, TASK_CONT, YIELD, GENERATOR, DECLARE_GENERATOR], RUN_GENERATOR),
    note: 'The generator suspends with the value 42. Execution continues at $yielded with the 42 and the suspended continuation on the stack.',
  },
  '0xE3': {
    source: func([TASK, TASK_CONT, YIELD, GENERATOR, DECLARE_GENERATOR], RUN_GENERATOR),
    note: 'resume runs the generator until it suspends with the $yield tag, which branches to $yielded with the value 42.',
  },
  '0xE4': {
    source: func(
      [TASK, TASK_CONT, ERROR, '(func $generator (type $task))', DECLARE_GENERATOR],
      `block $caught (result i32)
         try_table (catch $error $caught)
           i32.const 42   ;; value in the exception
           ref.func $generator
           cont.new $task-cont
           resume_throw $task-cont $error
         end
         i32.const -1
       end`,
    ),
    note: 'Resumes the continuation by throwing an exception inside it. The generator does not catch the exception, so the try_table catches it and receives the value, 42.',
  },
  '0xE5': {
    source: func(
      [TASK, TASK_CONT, ERROR, '(func $generator (type $task))', DECLARE_GENERATOR],
      `(local $exception exnref)
       block $caught (result i32 exnref)
         try_table (catch_ref $error $caught)
           i32.const 42
           throw $error
         end
         unreachable
       end
       local.set $exception
       drop
       block $caught-again (result i32)
         try_table (catch $error $caught-again)
           local.get $exception
           ref.func $generator
           cont.new $task-cont
           resume_throw_ref $task-cont
         end
         i32.const -1
       end`,
    ),
    note: 'Catches an exception, then throws the same exception inside the continuation. The generator does not catch the exception, so the second try_table catches it and receives the value, 42.',
  },
  '0xE6': {
    source: func(
      [
        '(rec\n' +
          '    (type $first (func (result i32)))\n' +
          '    (type $first-cont (cont $first))\n' +
          '    (type $second (func (param (ref null $first-cont)) (result i32)))\n' +
          '    (type $second-cont (cont $second)))',
        '(tag $swap (result i32))',
        '(func $b (type $second) i32.const 42)',
        '(func $a (type $first)\n' +
          '    ref.func $b\n' +
          '    cont.new $second-cont\n' +
          '    switch $second-cont $swap\n' +
          '    i32.const -1)',
        '(elem declare func $a $b)',
      ],
      `ref.func $a
       cont.new $first-cont
       resume $first-cont (on $swap switch)`,
    ),
    note: 'Function $a suspends itself and switches directly to $b, which returns 42. $a is not resumed, so its -1 is never returned.',
  },
};

/**
 * The 2022 GC draft used other opcodes for these instructions. No current
 * compiler or browser accepts them, so the examples use today's instruction.
 */
const DRAFT: Record<string, { current: string; name: string }> = {
  '0xFB.64': { current: '0xFB.20', name: 'ref.test' },
  '0xFB.65': { current: '0xFB.22', name: 'ref.cast' },
  '0xFB.66': { current: '0xFB.24', name: 'br_on_cast' },
  '0xFB.67': { current: '0xFB.25', name: 'br_on_cast_fail' },
  '0xFB.72': { current: '0xFB.21', name: 'ref.test' },
  '0xFB.73': { current: '0xFB.23', name: 'ref.cast' },
  '0xFB.74': { current: '0xFB.24', name: 'br_on_cast' },
  '0xFB.75': { current: '0xFB.25', name: 'br_on_cast_fail' },
  '0xFB.112': { current: '0xFB.26', name: 'any.convert_extern' },
  '0xFB.113': { current: '0xFB.27', name: 'extern.convert_any' },
};

const ALL: Record<string, Example> = {
  ...GC,
  ...FUNCTION_REFERENCES,
  ...EXCEPTIONS,
  ...CUSTOM_DESCRIPTORS,
  ...STACK_SWITCHING,
};

export function referenceExample(id: string): Example | undefined {
  const draft = DRAFT[id];
  if (!draft) return ALL[id];
  const example = ALL[draft.current]!;
  const opcode = draft.current.replace('.', ' ');
  return {
    ...example,
    instruction: draft.name,
    note: `This opcode was withdrawn. The example uses the current ${draft.name} instruction, ${opcode}. ${example.note}`,
  };
}
