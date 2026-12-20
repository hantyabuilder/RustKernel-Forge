import React, { useMemo, useState } from 'react';
import {
  Folder,
  FolderOpen,
  FileCode2,
  FileText,
  Settings2,
  Copy,
  Check,
  Download,
  ShieldCheck,
  Search,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import type { GeneratedFile } from '../types/forge.ts';
import { buildFileTree, type FileTreeNode } from '../utils/fileParser.ts';
import { highlightCodeLine, TOKEN_CLASS_MAP } from '../utils/syntaxHighlight.ts';
import { computeLineDiff } from '../utils/exportBundle.ts';

interface CodeExplorerPanelProps {
  files: GeneratedFile[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  onCopyAll: () => void;
  onDownloadMarkdown: () => void;
  onDownloadText: () => void;
  copiedAll: boolean;
}

type CodeViewMode = 'audited' | 'original' | 'diff';

function getFileIcon(path: string): React.ReactNode {
  const lower = path.toLowerCase();
  if (lower.endsWith('.rs')) {
    return <FileCode2 className="w-3.5 h-3.5 text-[#E05A2B] shrink-0" aria-hidden="true" />;
  }
  if (lower.endsWith('.toml') || lower.endsWith('.json') || lower.endsWith('.ld')) {
    return <Settings2 className="w-3.5 h-3.5 text-[#7DCFFF] shrink-0" aria-hidden="true" />;
  }
  return <FileText className="w-3.5 h-3.5 text-[#9BA8B7] shrink-0" aria-hidden="true" />;
}

export const CodeExplorerPanel: React.FC<CodeExplorerPanelProps> = ({
  files,
  selectedPath,
  onSelectFile,
  onCopyAll,
  onDownloadMarkdown,
  onDownloadText,
  copiedAll,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(new Set());
  const [copiedSingle, setCopiedSingle] = useState(false);
  const [viewMode, setViewMode] = useState<CodeViewMode>('audited');

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [files, searchQuery]);

  const fileTree = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const selectedFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0] ?? null,
    [files, selectedPath]
  );

  // Reset to audited mode when changing files if the new file has no diff
  const effectiveViewMode: CodeViewMode =
    selectedFile?.originalContent !== undefined ? viewMode : 'audited';

  const displayedContent = useMemo(() => {
    if (!selectedFile) return '';
    if (effectiveViewMode === 'original' && selectedFile.originalContent !== undefined) {
      return selectedFile.originalContent;
    }
    return selectedFile.content;
  }, [selectedFile, effectiveViewMode]);

  const diffLines = useMemo(() => {
    if (!selectedFile || effectiveViewMode !== 'diff' || selectedFile.originalContent === undefined) {
      return [];
    }
    return computeLineDiff(selectedFile.originalContent, selectedFile.content);
  }, [selectedFile, effectiveViewMode]);

  const lineCount = useMemo(
    () => (displayedContent ? displayedContent.split(/\r?\n/).length : 0),
    [displayedContent]
  );

  const toggleDir = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const handleCopySingle = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(displayedContent);
    setCopiedSingle(true);
    setTimeout(() => setCopiedSingle(false), 1800);
  };

  const renderTree = (nodes: FileTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      if (node.isDir) {
        const isCollapsed = collapsedDirs.has(node.path);
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${10 + depth * 12}px` }}
              className="w-full flex items-center gap-1.5 py-1.5 pr-2 text-left text-[12px] text-[#9BA8B7] hover:text-[#E6EDF3] hover:bg-[#161E29] transition-colors cursor-pointer"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 text-[#5B687A] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#5B687A] shrink-0" aria-hidden="true" />
              )}
              {isCollapsed ? (
                <Folder className="w-3.5 h-3.5 text-[#718093] shrink-0" aria-hidden="true" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-[#9BA8B7] shrink-0" aria-hidden="true" />
              )}
              <span className="truncate font-mono">{node.name}</span>
            </button>
            {!isCollapsed && renderTree(node.children, depth + 1)}
          </div>
        );
      }

      const file = node.file!;
      const isSelected = selectedFile?.path === file.path;
      return (
        <button
          key={node.path}
          type="button"
          onClick={() => {
            onSelectFile(file.path);
            setViewMode('audited');
          }}
          style={{ paddingLeft: `${24 + depth * 12}px` }}
          className={`w-full flex items-center justify-between gap-2 py-1.5 pr-2.5 text-left text-[12px] transition-colors cursor-pointer ${
            isSelected
              ? 'bg-[#E05A2B]/15 text-[#F0F4F8]'
              : 'text-[#B8C4D4] hover:bg-[#161E29] hover:text-[#F0F4F8]'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {getFileIcon(file.path)}
            <span className="truncate font-mono">{node.name}</span>
          </div>
          {file.auditedByAgent3 && (
            <ShieldCheck
              className="w-3.5 h-3.5 text-[#34D399] shrink-0"
              aria-label="Telah diaudit Agen 3"
            />
          )}
        </button>
      );
    });
  };

  return (
    <section className="flex flex-col flex-1 min-h-0 border-t lg:border-t-0 lg:border-l border-[#212A36] bg-[#0C1016]">
      {/* Panel Header & Export Controls */}
      <div className="px-4 py-3 border-b border-[#212A36] bg-[#111720] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F0F4F8]">
          <span>Berkas Proyek OS</span>
          <span className="text-[11.5px] font-normal text-[#718093] tabular-nums">
            · {files.length} berkas
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={onCopyAll}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#212A36] bg-[#0C1016] hover:bg-[#161E29] text-[12px] text-[#C8D3DF] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedAll ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin Semua Kode</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={files.length === 0}
            onClick={onDownloadMarkdown}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#212A36] bg-[#0C1016] hover:border-[#E05A2B]/60 hover:text-[#F0F4F8] text-[12px] text-[#C8D3DF] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            title="Unduh paket proyek lengkap sebagai file Markdown"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>.md</span>
          </button>

          <button
            type="button"
            disabled={files.length === 0}
            onClick={onDownloadText}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#212A36] bg-[#0C1016] hover:border-[#E05A2B]/60 hover:text-[#F0F4F8] text-[12px] text-[#C8D3DF] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            title="Unduh seluruh kode sebagai satu file teks"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>.txt</span>
          </button>
        </div>
      </div>

      {files.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 min-h-[260px]">
          <Folder className="w-7 h-7 text-[#4D5A6D] mb-3" aria-hidden="true" />
          <p className="text-[13.5px] font-semibold text-[#E6EDF3]">
            Struktur proyek belum terbentuk
          </p>
          <p className="text-[12.5px] leading-relaxed text-[#8B98A8] mt-1 max-w-xs">
            Setelah Agen 2 hingga Agen 5 berjalan, pohon direktori Rust OS, skrip QEMU, dan README.md akan tampil di sini.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col sm:flex-row min-h-0">
          {/* File Tree Column */}
          <div className="w-full sm:w-[210px] shrink-0 border-b sm:border-b-0 sm:border-r border-[#212A36] bg-[#0F151D] flex flex-col min-h-[160px] max-h-[240px] sm:max-h-none">
            <div className="p-2 border-b border-[#212A36]">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#5B687A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari berkas..."
                  aria-label="Cari berkas proyek"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[#0C1016] border border-[#212A36] text-[12px] text-[#E6EDF3] placeholder:text-[#5B687A] focus:border-[#E05A2B]"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto py-1.5">
              {fileTree.length > 0 ? (
                renderTree(fileTree)
              ) : (
                <div className="px-3 py-4 text-[12px] text-[#718093]">
                  Tidak ada berkas cocok.
                </div>
              )}
            </div>
          </div>

          {/* Code Viewer Column */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0C1016]">
            {selectedFile && (
              <>
                <div className="px-3.5 py-2.5 border-b border-[#212A36] bg-[#111720]/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {getFileIcon(selectedFile.path)}
                      <span className="font-mono text-[12.5px] font-medium text-[#F0F4F8] truncate">
                        {selectedFile.path}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#718093] tabular-nums">
                      <span>{selectedFile.language}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lineCount} baris</span>
                      <span aria-hidden="true">·</span>
                      <span>Agen {selectedFile.sourceAgent}</span>
                      {selectedFile.language === 'rust' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {selectedFile.unsafeBlockCount} unsafe / {selectedFile.safetyCommentCount} // SAFETY:
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {selectedFile.originalContent !== undefined && (
                      <div className="flex items-center p-0.5 rounded-md bg-[#0C1016] border border-[#212A36]">
                        <button
                          type="button"
                          onClick={() => setViewMode('audited')}
                          className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                            effectiveViewMode === 'audited'
                              ? 'bg-[#1F2937] text-[#F0F4F8]'
                              : 'text-[#8B98A8] hover:text-[#E6EDF3]'
                          }`}
                        >
                          Teraudit
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('original')}
                          className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                            effectiveViewMode === 'original'
                              ? 'bg-[#1F2937] text-[#F0F4F8]'
                              : 'text-[#8B98A8] hover:text-[#E6EDF3]'
                          }`}
                        >
                          Awal
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('diff')}
                          className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                            effectiveViewMode === 'diff'
                              ? 'bg-[#1F2937] text-[#F0F4F8]'
                              : 'text-[#8B98A8] hover:text-[#E6EDF3]'
                          }`}
                        >
                          Diff
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCopySingle}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#212A36] bg-[#0C1016] hover:bg-[#161E29] text-[11.5px] text-[#C8D3DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedSingle ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Code Content Scroll Area */}
                <div className="flex-1 overflow-auto font-mono text-[12.5px] leading-[1.65]">
                  {effectiveViewMode === 'diff' ? (
                    <table className="w-full border-collapse">
                      <tbody>
                        {diffLines.map((line, idx) => {
                          const bgClass =
                            line.type === 'added'
                              ? 'bg-[#10B981]/12 text-[#D1FAE5]'
                              : line.type === 'removed'
                                ? 'bg-[#EF4444]/12 text-[#FECACA]'
                                : 'text-[#C8D3DF]';
                          const prefix =
                            line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                          return (
                            <tr key={idx} className={bgClass}>
                              <td className="w-10 px-2 py-0 text-right select-none text-[#5B687A] tabular-nums border-r border-[#212A36]/60">
                                {line.oldLine ?? ''}
                              </td>
                              <td className="w-10 px-2 py-0 text-right select-none text-[#5B687A] tabular-nums border-r border-[#212A36]/60">
                                {line.newLine ?? ''}
                              </td>
                              <td className="w-5 pl-2 select-none text-[#718093]">{prefix}</td>
                              <td className="pr-4 py-0 whitespace-pre">{line.text || '\u00A0'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full border-collapse">
                      <tbody>
                        {displayedContent.split(/\r?\n/).map((line, idx) => (
                          <tr key={idx} className="hover:bg-[#161E29]/60">
                            <td className="w-12 px-3 py-0 text-right select-none text-[#5B687A] tabular-nums border-r border-[#212A36]/50 align-top">
                              {idx + 1}
                            </td>
                            <td className="pl-3.5 pr-4 py-0 whitespace-pre">
                              {highlightCodeLine(line, selectedFile.language).map((tok, tIdx) => (
                                <span key={tIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                                  {tok.text}
                                </span>
                              ))}
                              {line === '' ? '\u00A0' : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
