import type { AgentId, AgentRunState, ForgeConfig, GeneratedFile } from '../types/forge.ts';
import { AGENT_PIPELINE, OS_COMPONENTS } from '../data/forgeCatalog.ts';

export function buildAllCodeText(files: GeneratedFile[], config: ForgeConfig): string {
  const comp = OS_COMPONENTS.find((c) => c.id === config.component);
  const header = [
    `# RustKernel Multi-Agent OS Forge`,
    `# Target: ${config.arch}`,
    `# Komponen: ${comp?.label ?? config.component}`,
    config.extraSpecs.trim() ? `# Spesifikasi Tambahan: ${config.extraSpecs.trim()}` : null,
    `# Total Berkas: ${files.length}`,
    '',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const body = files
    .map(
      (file) =>
        `================================================================================\n` +
        `FILE: ${file.path}${file.auditedByAgent3 ? ' (Diaudit Agen 3)' : ''}\n` +
        `================================================================================\n` +
        `${file.content.trimEnd()}\n`
    )
    .join('\n');

  return `${header}\n${body}`;
}

export function buildMarkdownBundle(
  files: GeneratedFile[],
  agents: Record<AgentId, AgentRunState>,
  config: ForgeConfig
): string {
  const comp = OS_COMPONENTS.find((c) => c.id === config.component);
  const sections: string[] = [
    `# RustKernel Multi-Agent OS Forge — Paket Proyek OS`,
    '',
    `- **Target Arsitektur**: \`${config.arch}\``,
    `- **Komponen OS**: ${comp?.label ?? config.component}`,
    `- **Spesifikasi Tambahan**: ${config.extraSpecs.trim() || 'Tidak ada'}`,
    `- **Tanggal Dibuat**: ${new Date().toLocaleString('id-ID')}`,
    `- **Total Berkas Proyek**: ${files.length}`,
    '',
    `## Ringkasan Berkas Proyek`,
    '',
    ...files.map(
      (f) =>
        `- \`${f.path}\` (${f.language}${f.auditedByAgent3 ? ', teraudit Agen 3' : ''}${
          f.unsafeBlockCount > 0 ? `, ${f.unsafeBlockCount} blok unsafe / ${f.safetyCommentCount} // SAFETY:` : ''
        })`
    ),
    '',
    `---`,
    '',
    `## Kode Sumber & Konfigurasi Lengkap`,
    '',
  ];

  for (const file of files) {
    const langTag =
      file.language === 'linker'
        ? 'ld'
        : file.language === 'shell'
          ? 'bash'
          : file.language === 'text'
            ? ''
            : file.language;
    sections.push(`### \`${file.path}\``);
    sections.push('');
    sections.push(`\`\`\`${langTag}`);
    sections.push(file.content.trimEnd());
    sections.push('```');
    sections.push('');
  }

  sections.push('---', '', '## Laporan Tiap Agen Spesialis', '');

  for (const meta of AGENT_PIPELINE) {
    const state = agents[meta.id];
    const reportText = state.proseOutput || (state.rawOutput && meta.id === 1 ? state.rawOutput : '');
    if (reportText) {
      sections.push(`### Agen ${meta.id}: ${meta.title}`);
      sections.push('');
      sections.push(reportText.trim());
      sections.push('');
    }
  }

  return sections.join('\n');
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  const n = a.length;
  const m = b.length;

  // Guard against overly huge files in LCS matrix
  if (n * m > 360000) {
    return b.map((text, idx) => ({ type: 'same', text, oldLine: idx + 1, newLine: idx + 1 }));
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let oldNum = 1;
  let newNum = 1;

  while (i < n && j < m) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i], oldLine: oldNum++, newLine: newNum++ });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i], oldLine: oldNum++ });
      i++;
    } else {
      result.push({ type: 'added', text: b[j], newLine: newNum++ });
      j++;
    }
  }

  while (i < n) {
    result.push({ type: 'removed', text: a[i], oldLine: oldNum++ });
    i++;
  }
  while (j < m) {
    result.push({ type: 'added', text: b[j], newLine: newNum++ });
    j++;
  }

  return result;
}
