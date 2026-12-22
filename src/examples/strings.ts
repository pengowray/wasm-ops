/** Examples for the dormant reference-typed strings proposal. */

import { func, type Example } from './module.ts';

const MEMORY = '(memory (export "memory") 1)';
const UTF8 = '(data (i32.const 0) "hello")';
const UTF16 = '(data (i32.const 0) "h\\00e\\00l\\00l\\00o\\00")';
const BYTES = '(type $bytes (array (mut i8)))';
const UNITS = '(type $units (array (mut i16)))';
const BYTE_ARRAY = `i32.const 104   ;; "h"
i32.const 105   ;; "i"
array.new_fixed $bytes 2`;
const UNIT_ARRAY = BYTE_ARRAY.replace('$bytes', '$units');
const HELLO = 'string.const "hello"';
const RANGE = `i32.const 0   ;; address
i32.const 5   ;; length`;
const ARRAY_RANGE = `i32.const 0   ;; start index
i32.const 2   ;; end index`;

/** Creates a string from memory or from an array. */
function create(name: string): Example {
  const wide = name.includes('wtf16');
  if (name.endsWith('_array')) {
    return {
      source: func(
        [wide ? UNITS : BYTES],
        `${wide ? UNIT_ARRAY : BYTE_ARRAY}\n${ARRAY_RANGE}\n${name}`,
        'stringref',
      ),
      note: `Creates the string "hi" from an array of ${wide ? '16-bit code units' : 'bytes'}.`,
    };
  }
  return {
    source: func([MEMORY, wide ? UTF16 : UTF8], `${RANGE}\n${name}`, 'stringref'),
    note: `Creates the string "hello" from ${wide ? 'five 16-bit code units' : 'five bytes'} in memory.`,
  };
}

/** Writes a string to memory or to an array. */
function encode(name: string): Example {
  const wide = name.includes('wtf16');
  const unit = wide ? 'code units' : 'bytes';
  if (name.endsWith('_array')) {
    const array = wide ? '$units' : '$bytes';
    return {
      source: func(
        [wide ? UNITS : BYTES],
        `${HELLO}
i32.const 8   ;; array length
array.new_default ${array}
i32.const 0   ;; start index
${name}`,
      ),
      note: `Writes "hello" to an array. The result is the number of ${unit} written.`,
    };
  }
  return {
    source: func([MEMORY], `${HELLO}\ni32.const 0   ;; address\n${name}`),
    note: `Writes "hello" to memory. The result is the number of ${unit} written.`,
  };
}

function measure(name: string): Example {
  const unit = name.endsWith('wtf16') ? '16-bit code units' : 'bytes';
  return {
    source: func([], `string.const "h\\c3\\a9llo"\n${name}`),
    note: `The string is "héllo". The result is the number of ${unit} needed to encode it.`,
  };
}

/** Writes part of a WTF-8 view to memory. */
function encodeView(name: string): Example {
  return {
    source: func(
      [MEMORY],
      `${HELLO}
string.as_wtf8
i32.const 0   ;; address
i32.const 1   ;; start offset in the string
i32.const 3   ;; maximum number of bytes
${name}`,
      'i32 i32',
    ),
    note: 'Writes "ell" to memory. The two results are the offset reached in the string and the number of bytes written.',
  };
}

const OTHERS: Record<string, Example> = {
  'string.const': {
    source: func([], HELLO, 'stringref'),
    note: 'JavaScript receives the stringref as a string.',
  },
  'string.concat': {
    source: func([], 'string.const "hello "\nstring.const "world"\nstring.concat', 'stringref'),
  },
  'string.eq': {
    source: func([], `${HELLO}\n${HELLO}\nstring.eq`),
    note: 'Both strings have the same contents, so the result is 1.',
  },
  'string.is_usv_sequence': {
    source: func([], `${HELLO}\nstring.is_usv_sequence`),
    note: 'The string has no unpaired surrogates, so the result is 1.',
  },
  'string.as_wtf8': {
    source: func(
      [],
      `${HELLO}
string.as_wtf8
i32.const 1   ;; start offset
i32.const 4   ;; end offset
stringview_wtf8.slice`,
      'stringref',
    ),
    note: 'Creates a WTF-8 view of the string, then uses the view to get the bytes from offset 1 up to, but not including, offset 4.',
  },
  'stringview_wtf8.advance': {
    source: func(
      [],
      `string.const "h\\c3\\a9llo"
string.as_wtf8
i32.const 0   ;; start offset
i32.const 2   ;; maximum number of bytes
stringview_wtf8.advance`,
    ),
    note: 'The string is "héllo". Advancing 2 bytes from offset 0 would end inside the two-byte "é", so the result is 1, where the "é" starts.',
  },
  'stringview_wtf8.slice': {
    source: func(
      [],
      `${HELLO}
string.as_wtf8
i32.const 1   ;; start offset
i32.const 4   ;; end offset
stringview_wtf8.slice`,
      'stringref',
    ),
    note: 'Gets the bytes from offset 1 up to, but not including, offset 4 as a new string.',
  },
  'string.as_wtf16': {
    source: func([], `${HELLO}\nstring.as_wtf16\nstringview_wtf16.length`),
    note: 'Creates a WTF-16 view of the string, then uses the view to get the length in code units.',
  },
  'stringview_wtf16.length': {
    source: func([], `${HELLO}\nstring.as_wtf16\nstringview_wtf16.length`),
    note: 'The string has five code units.',
  },
  'stringview_wtf16.get_codeunit': {
    source: func(
      [],
      `${HELLO}\nstring.as_wtf16\ni32.const 1   ;; index\nstringview_wtf16.get_codeunit`,
    ),
    note: 'The code unit at index 1 is 101, the code for "e".',
  },
  'stringview_wtf16.encode': {
    source: func(
      [MEMORY],
      `${HELLO}
string.as_wtf16
i32.const 0   ;; address
i32.const 1   ;; start index in the string
i32.const 3   ;; maximum number of code units
stringview_wtf16.encode`,
    ),
    note: 'Writes "ell" to memory. The result is the number of code units written.',
  },
  'stringview_wtf16.slice': {
    source: func(
      [],
      `${HELLO}
string.as_wtf16
i32.const 1   ;; start index
i32.const 4   ;; end index
stringview_wtf16.slice`,
      'stringref',
    ),
    note: 'Gets the code units from index 1 up to, but not including, index 4 as a new string.',
  },
  'string.as_iter': {
    source: func([], `${HELLO}\nstring.as_iter\nstringview_iter.next`),
    note: 'Creates an iterator at the start of the string, then gets the first code point, 104, the code for "h".',
  },
  'stringview_iter.next': {
    source: func([], `${HELLO}\nstring.as_iter\nstringview_iter.next`),
    note: 'The first code point is 104, the code for "h".',
  },
  'stringview_iter.advance': {
    source: func(
      [],
      `${HELLO}\nstring.as_iter\ni32.const 9   ;; code points to skip\nstringview_iter.advance`,
    ),
    note: 'The string has only five code points, so the iterator advances by 5.',
  },
  'stringview_iter.rewind': {
    source: func(
      [],
      `(local $iterator stringview_iter)
${HELLO}
string.as_iter
local.tee $iterator
i32.const 3
stringview_iter.advance
drop
local.get $iterator
i32.const 2   ;; code points to go back
stringview_iter.rewind`,
    ),
    note: 'The iterator advances by 3 code points, then goes back by 2. The result is the number of code points that it went back.',
  },
  'stringview_iter.slice': {
    source: func(
      [],
      `${HELLO}\nstring.as_iter\ni32.const 3   ;; number of code points\nstringview_iter.slice`,
      'stringref',
    ),
    note: 'Gets the next three code points as a new string, "hel".',
  },
};

export function stringExample(name: string): Example | undefined {
  const example =
    OTHERS[name] ??
    (name.startsWith('string.new_')
      ? create(name)
      : name.startsWith('string.encode_')
        ? encode(name)
        : name.startsWith('string.measure_')
          ? measure(name)
          : name.startsWith('stringview_wtf8.encode_')
            ? encodeView(name)
            : undefined);
  return example && { ...example, compiler: 'watr' };
}
