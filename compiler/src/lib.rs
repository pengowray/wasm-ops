//! Compiles WebAssembly text to a binary module, for the chart's examples.
//!
//! The parsing and validation are the `wast` and `wasmparser` crates from
//! wasm-tools. This file adds line numbers to validation errors, which
//! `wasmparser` reports as byte offsets into the binary.
//!
//! JavaScript calls `alloc`, writes the source there, and calls `compile`. The
//! result (the module, or an error message) is at `output_ptr`/`output_len`
//! until the next call. `src/wat/compiler.ts` is the other half.

use std::cell::RefCell;
use wasmparser::{
    Operator, OperatorsReader, Parser, Payload, TableInit, Validator, WasmFeatures,
};
use wast::core::{FuncKind, ModuleField, ModuleKind};
use wast::parser::{self, ParseBuffer};
use wast::token::Span;
use wast::Wat;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|input| {
        *input = vec![0; len];
        input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn output_ptr() -> *const u8 {
    OUTPUT.with_borrow(|output| output.as_ptr())
}

#[no_mangle]
pub extern "C" fn output_len() -> usize {
    OUTPUT.with_borrow(|output| output.len())
}

/// Returns 1 if the output is a module, 0 if it is an error message.
#[no_mangle]
pub extern "C" fn compile() -> u32 {
    let source = INPUT.with_borrow(|input| String::from_utf8_lossy(input).into_owned());
    let (ok, output) = match compile_source(&source) {
        Ok(module) => (1, module),
        Err(message) => (0, message.into_bytes()),
    };
    OUTPUT.with_borrow_mut(|slot| *slot = output);
    ok
}

fn compile_source(source: &str) -> Result<Vec<u8>, String> {
    let wast_error = |error: wast::Error| at_line(source, error.span(), &error.message());

    let mut buffer = ParseBuffer::new(source).map_err(wast_error)?;
    buffer.track_instr_spans(true);
    let parsed = parser::parse::<Wat>(&buffer).map_err(wast_error)?;
    let Wat::Module(mut module) = parsed else {
        return Err("Expected a (module ...).".into());
    };
    let mut binary = module.encode().map_err(wast_error)?;

    if let Err(error) = Validator::new_with_features(WasmFeatures::all()).validate_all(&binary) {
        let ModuleKind::Text(fields) = &module.kind else {
            return Err(error.message().into());
        };
        return Err(match span_at(&binary, fields, error.offset()) {
            Some(span) => at_line(source, span, error.message()),
            None => error.message().into(),
        });
    }
    correct_opcodes(&mut binary);
    Ok(binary)
}

/// wasm-tools 1.264 encodes `ref.i31_shared` as 0xFE 0x72. The shared-everything
/// threads proposal, V8 and Binaryen all use 0xFB 0x1F.
fn correct_opcodes(binary: &mut [u8]) {
    let mut offsets = Vec::new();
    let mut find = |operators: OperatorsReader| {
        for (operator, offset) in operators.into_iter_with_offsets().flatten() {
            if matches!(operator, Operator::RefI31Shared) {
                offsets.push(offset as usize);
            }
        }
    };
    for payload in Parser::new(0).parse_all(binary).flatten() {
        match payload {
            Payload::CodeSectionEntry(body) => {
                if let Ok(operators) = body.get_operators_reader() {
                    find(operators);
                }
            }
            Payload::GlobalSection(globals) => {
                for global in globals.into_iter().flatten() {
                    find(global.init_expr.get_operators_reader());
                }
            }
            Payload::TableSection(tables) => {
                for table in tables.into_iter().flatten() {
                    if let TableInit::Expr(init) = table.init {
                        find(init.get_operators_reader());
                    }
                }
            }
            _ => {}
        }
    }
    for offset in offsets {
        if binary[offset..].starts_with(&[0xFE, 0x72]) {
            binary[offset..offset + 2].copy_from_slice(&[0xFB, 0x1F]);
        }
    }
}

/// The source position of the instruction at a byte offset in the binary.
///
/// Function bodies are encoded in source order, one operator per parsed
/// instruction, so counting operators up to the offset gives the index of the
/// instruction. The `end` that closes the function is not in the parsed list;
/// errors there are about what the body left on the stack, so they are reported
/// at the last instruction.
fn span_at(binary: &[u8], fields: &[ModuleField], offset: u64) -> Option<Span> {
    let mut functions = fields.iter().filter_map(|field| match field {
        ModuleField::Func(func) => match &func.kind {
            FuncKind::Inline { expression, .. } => Some((func.span, expression)),
            _ => None,
        },
        _ => None,
    });
    for payload in Parser::new(0).parse_all(binary) {
        let Ok(Payload::CodeSectionEntry(body)) = payload else {
            continue;
        };
        let (func_span, expression) = functions.next()?;
        if !(body.range().start..=body.range().end).contains(&offset) {
            continue;
        }
        let mut index = 0;
        for operator in body.get_operators_reader().ok()?.into_iter_with_offsets() {
            let Ok((_, start)) = operator else { break };
            if start > offset {
                break;
            }
            index += 1;
        }
        let spans = expression.instr_spans.as_deref().unwrap_or_default();
        return Some(match index {
            0 => func_span,
            _ => spans.get(index - 1).or(spans.last()).copied().unwrap_or(func_span),
        });
    }
    None
}

fn at_line(source: &str, span: Span, message: &str) -> String {
    let (line, _) = span.linecol_in(source);
    let text = source.lines().nth(line).unwrap_or("").trim();
    format!("Line {}: {}\n    {}", line + 1, message, text)
}
