import React from 'react';
import { highlightCodeLine, TOKEN_CLASS_MAP } from '../utils/syntaxHighlight.ts';

interface MarkdownViewProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={keyIdx++}
          className="font-mono text-[12px] bg-[#161E29] text-[#F2A07B] px-1.5 py-0.5 rounded border border-[#212A36]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={keyIdx++} className="font-semibold text-[#F0F4F8]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={keyIdx++} className="italic text-[#C8D3DF]">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function mapFenceLang(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'rs' || lower === 'rust') return 'rust';
  if (lower === 'toml') return 'toml';
  if (lower === 'sh' || lower === 'bash' || lower === 'shell') return 'shell';
  if (lower === 'makefile' || lower === 'make') return 'makefile';
  if (lower === 'ld' || lower === 'linker') return 'linker';
  return 'text';
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ content }) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceStart = /^```([a-zA-Z0-9_-]*)\s*$/.exec(line);
    if (fenceStart) {
      const lang = fenceStart[1] || '';
      const mappedLang = mapFenceLang(lang);
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push(
        <div
          key={blockKey++}
          className="my-3 rounded-lg border border-[#212A36] bg-[#0C1016] overflow-hidden"
        >
          {lang && (
            <div className="px-3 py-1.5 text-[11px] font-mono text-[#718093] border-b border-[#212A36] bg-[#111720]">
              {lang}
            </div>
          )}
          <pre className="p-3.5 overflow-x-auto text-[12.5px] leading-relaxed font-mono">
            <code>
              {codeLines.map((cl, idx) => (
                <div key={idx} className="whitespace-pre">
                  {highlightCodeLine(cl, mappedLang).map((tok, tIdx) => (
                    <span key={tIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                      {tok.text}
                    </span>
                  ))}
                  {cl === '' ? '\u00A0' : null}
                </div>
              ))}
            </code>
          </pre>
        </div>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={blockKey++} className="my-4 border-[#212A36]" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? 'text-lg font-semibold text-[#F0F4F8] mt-5 mb-2 pb-1.5 border-b border-[#212A36]'
          : level === 2
            ? 'text-base font-semibold text-[#F0F4F8] mt-4 mb-2'
            : level === 3
              ? 'text-sm font-semibold text-[#E6EDF3] mt-3.5 mb-1.5'
              : 'text-sm font-medium text-[#C8D3DF] mt-3 mb-1';
      blocks.push(
        <div key={blockKey++} className={cls}>
          {renderInline(text)}
        </div>
      );
      i++;
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*[-:| ]+\|\s*[-:| ]*/.test(lines[i + 1])) {
      const parseRow = (rowStr: string): string[] =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(line);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div key={blockKey++} className="my-3 overflow-x-auto rounded-lg border border-[#212A36]">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead className="bg-[#161E29] border-b border-[#212A36]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold text-[#E6EDF3] whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#212A36] bg-[#0C1016]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#111720] transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-[#B8C4D4] align-top">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={blockKey++} className="my-2 pl-5 list-disc space-y-1 text-[13.5px] leading-relaxed text-[#C8D3DF]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={blockKey++} className="my-2 pl-5 list-decimal space-y-1 text-[13.5px] leading-relaxed text-[#C8D3DF]">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          className="my-2.5 px-3.5 py-2 rounded-lg bg-[#161E29] border border-[#212A36] text-[13px] text-[#B8C4D4]"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|---+$|\s*[-*]\s+|\s*\d+\.\s+|\s*>)/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={blockKey++} className="my-2 text-[13.5px] leading-relaxed text-[#C8D3DF]">
        {renderInline(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-0.5">{blocks}</div>;
};
