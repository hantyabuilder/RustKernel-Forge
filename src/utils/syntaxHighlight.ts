export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'unsafe'
  | 'type'
  | 'string'
  | 'comment'
  | 'safety'
  | 'number'
  | 'macro'
  | 'attr'
  | 'lifetime'
  | 'key';

export interface HighlightToken {
  kind: TokenKind;
  text: string;
}

const RUST_KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'break',
  'const',
  'continue',
  'crate',
  'dyn',
  'else',
  'enum',
  'extern',
  'false',
  'fn',
  'for',
  'if',
  'impl',
  'in',
  'let',
  'loop',
  'match',
  'mod',
  'move',
  'mut',
  'pub',
  'ref',
  'return',
  'self',
  'Self',
  'static',
  'struct',
  'super',
  'trait',
  'true',
  'type',
  'use',
  'where',
  'while',
]);

const RUST_TYPES = new Set([
  'bool',
  'char',
  'str',
  'i8',
  'i16',
  'i32',
  'i64',
  'i128',
  'isize',
  'u8',
  'u16',
  'u32',
  'u64',
  'u128',
  'usize',
  'f32',
  'f64',
  'Option',
  'Some',
  'None',
  'Result',
  'Ok',
  'Err',
  'Box',
  'Vec',
  'String',
  'Pin',
  'Poll',
  'Future',
  'Waker',
  'Context',
  'Layout',
  'AtomicBool',
  'AtomicU64',
  'AtomicUsize',
  'Ordering',
  'UnsafeCell',
  'MaybeUninit',
  'PanicInfo',
]);

const SHELL_KEYWORDS = new Set([
  'if',
  'then',
  'else',
  'fi',
  'for',
  'do',
  'done',
  'while',
  'case',
  'esac',
  'export',
  'set',
  'echo',
  'cd',
  'mkdir',
  'cp',
  'rm',
  'cargo',
  'rustup',
  'exit',
  'qemu-system-x86_64',
  'qemu-system-aarch64',
  'qemu-system-riscv64',
  'make',
  'chmod',
]);

const LINKER_KEYWORDS = new Set([
  'ENTRY',
  'SECTIONS',
  'MEMORY',
  'KEEP',
  'ALIGN',
  'PROVIDE',
  'ORIGIN',
  'LENGTH',
  'OUTPUT_FORMAT',
  'OUTPUT_ARCH',
  'DISCARD',
  'ASSERT',
]);

function tokenizeRustLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const trimmed = line.trimStart();

  if (trimmed.startsWith('#![') || trimmed.startsWith('#[')) {
    return [{ kind: 'attr', text: line }];
  }

  let i = 0;
  const push = (kind: TokenKind, text: string) => {
    if (!text) return;
    if (tokens.length > 0 && tokens[tokens.length - 1].kind === kind) {
      tokens[tokens.length - 1].text += text;
    } else {
      tokens.push({ kind, text });
    }
  };

  while (i < line.length) {
    const rest = line.slice(i);

    // Line comment (special highlight for // SAFETY: and # Safety)
    if (rest.startsWith('//')) {
      const isSafety = /^\/\/\s*(?:SAFETY:|#\s*Safety\b|Safety:)/i.test(rest);
      push(isSafety ? 'safety' : 'comment', rest);
      break;
    }

    // String literal
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
        } else if (line[j] === '"') {
          j++;
          break;
        } else {
          j++;
        }
      }
      push('string', line.slice(i, j));
      i = j;
      continue;
    }

    // Byte / char literal or lifetime
    if (line[i] === "'") {
      const charMatch = /^'(?:\\.|[^'\\])'/.exec(rest);
      if (charMatch) {
        push('string', charMatch[0]);
        i += charMatch[0].length;
        continue;
      }
      const lifeMatch = /^'[a-zA-Z_][a-zA-Z0-9_]*/.exec(rest);
      if (lifeMatch) {
        push('lifetime', lifeMatch[0]);
        i += lifeMatch[0].length;
        continue;
      }
    }

    // Hex / binary / decimal numbers
    const numMatch = /^(?:0x[0-9a-fA-F_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*(?:[ui](?:8|16|32|64|128|size))?)/.exec(rest);
    if (numMatch && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      push('number', numMatch[0]);
      i += numMatch[0].length;
      continue;
    }

    // Identifiers, keywords, macros, unsafe
    const idMatch = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(rest);
    if (idMatch) {
      const word = idMatch[0];
      const nextChar = line[i + word.length];
      if (word === 'unsafe') {
        push('unsafe', word);
      } else if (nextChar === '!') {
        push('macro', `${word}!`);
        i += word.length + 1;
        continue;
      } else if (RUST_KEYWORDS.has(word)) {
        push('keyword', word);
      } else if (RUST_TYPES.has(word) || (/^[A-Z]/.test(word) && /[a-z]/.test(word))) {
        push('type', word);
      } else {
        push('plain', word);
      }
      i += word.length;
      continue;
    }

    push('plain', line[i]);
    i++;
  }

  return tokens;
}

function tokenizeTomlLine(line: string): HighlightToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) return [{ kind: 'comment', text: line }];
  if (trimmed.startsWith('[')) return [{ kind: 'attr', text: line }];

  const eqIdx = line.indexOf('=');
  if (eqIdx > 0) {
    const keyPart = line.slice(0, eqIdx);
    const valPart = line.slice(eqIdx + 1);
    const tokens: HighlightToken[] = [
      { kind: 'key', text: keyPart },
      { kind: 'plain', text: '=' },
    ];
    const valTrim = valPart.trim();
    if (valTrim.startsWith('"') || valTrim.startsWith("'")) {
      tokens.push({ kind: 'string', text: valPart });
    } else if (/^(?:true|false)$/.test(valTrim)) {
      tokens.push({ kind: 'keyword', text: valPart });
    } else if (/^\d+$/.test(valTrim)) {
      tokens.push({ kind: 'number', text: valPart });
    } else {
      tokens.push({ kind: 'plain', text: valPart });
    }
    return tokens;
  }

  return [{ kind: 'plain', text: line }];
}

function tokenizeShellOrMakeLine(line: string): HighlightToken[] {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) return [{ kind: 'comment', text: line }];
  const tokens: HighlightToken[] = [];
  const parts = line.split(/(\s+|"[^"]*"|'[^']*')/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('"') || part.startsWith("'")) {
      tokens.push({ kind: 'string', text: part });
    } else if (SHELL_KEYWORDS.has(part)) {
      tokens.push({ kind: 'keyword', text: part });
    } else if (/^[a-zA-Z0-9_.-]+:$/.test(part)) {
      tokens.push({ kind: 'attr', text: part });
    } else if (part.startsWith('--') || /^-[a-zA-Z]+$/.test(part)) {
      tokens.push({ kind: 'key', text: part });
    } else {
      tokens.push({ kind: 'plain', text: part });
    }
  }
  return tokens;
}

function tokenizeLinkerLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i);
    if (rest.startsWith('/*')) {
      const end = rest.indexOf('*/');
      if (end >= 0) {
        tokens.push({ kind: 'comment', text: rest.slice(0, end + 2) });
        i += end + 2;
        continue;
      }
      tokens.push({ kind: 'comment', text: rest });
      break;
    }
    if (rest.startsWith('//') || rest.startsWith('#')) {
      tokens.push({ kind: 'comment', text: rest });
      break;
    }
    const numMatch = /^0x[0-9a-fA-F]+|^\d+[KMG]?/.exec(rest);
    if (numMatch && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      tokens.push({ kind: 'number', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }
    const idMatch = /^[a-zA-Z_.][a-zA-Z0-9_.]*/.exec(rest);
    if (idMatch) {
      const word = idMatch[0];
      if (LINKER_KEYWORDS.has(word)) {
        tokens.push({ kind: 'keyword', text: word });
      } else if (word.startsWith('.')) {
        tokens.push({ kind: 'attr', text: word });
      } else {
        tokens.push({ kind: 'plain', text: word });
      }
      i += word.length;
      continue;
    }
    tokens.push({ kind: 'plain', text: line[i] });
    i++;
  }
  return tokens;
}

export function highlightCodeLine(line: string, language: string): HighlightToken[] {
  if (!line) return [{ kind: 'plain', text: '' }];
  switch (language) {
    case 'rust':
      return tokenizeRustLine(line);
    case 'toml':
    case 'yaml':
      return tokenizeTomlLine(line);
    case 'shell':
    case 'makefile':
      return tokenizeShellOrMakeLine(line);
    case 'linker':
    case 'ld':
      return tokenizeLinkerLine(line);
    default:
      return [{ kind: 'plain', text: line }];
  }
}

export const TOKEN_CLASS_MAP: Record<TokenKind, string> = {
  plain: 'text-[#E6EDF3]',
  keyword: 'text-[#FF9E64] font-medium',
  unsafe: 'text-[#FF6B6B] bg-[#FF6B6B]/15 px-1 rounded font-semibold',
  type: 'text-[#7DCFFF]',
  string: 'text-[#9ECE6A]',
  comment: 'text-[#6C7A8E] italic',
  safety: 'text-[#34D399] bg-[#34D399]/10 px-1 rounded font-medium',
  number: 'text-[#E0AF68]',
  macro: 'text-[#BB9AF7]',
  attr: 'text-[#E5A47B]',
  lifetime: 'text-[#F7768E]',
  key: 'text-[#7AA2F7]',
};
