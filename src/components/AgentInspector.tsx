import React, { useEffect, useRef } from 'react';
import {
  FileCode2,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  Terminal,
} from 'lucide-react';
import type { AgentId, AgentMeta, AgentRunState } from '../types/forge.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface AgentInspectorProps {
  meta: AgentMeta;
  state: AgentRunState;
  activeWritingFile: string | null;
  isPipelineRunning: boolean;
  onRetryStage: (id: AgentId) => void;
  onOpenFile: (path: string) => void;
}

export const AgentInspector: React.FC<AgentInspectorProps> = ({
  meta,
  state,
  activeWritingFile,
  isPipelineRunning,
  onRetryStage,
  onOpenFile,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [copiedReport, setCopiedReport] = React.useState(false);

  // Auto-scroll gently only when actively streaming text
  useEffect(() => {
    if (state.status === 'running' && scrollRef.current) {
      const el = scrollRef.current;
      const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
      if (isNearBottom) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [state.proseOutput, state.status]);

  const handleCopyReport = async () => {
    const text = state.proseOutput || state.rawOutput;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 1800);
  };

  const canRetry = !isPipelineRunning && (state.status === 'error' || state.status === 'completed');

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0B0F14]">
      {/* Agent Context Bar */}
      <div className="px-5 py-3.5 border-b border-[#212A36] bg-[#111720] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F0F4F8]">
            <span className="font-mono text-[#E05A2B] tabular-nums">0{meta.id}.</span>
            <span className="truncate">{meta.title}</span>
          </div>
          <p className="text-[12px] text-[#8B98A8] mt-0.5">{meta.summary}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(state.proseOutput || state.rawOutput) && (
            <button
              type="button"
              onClick={handleCopyReport}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#212A36] bg-[#0C1016] hover:bg-[#161E29] text-[12px] text-[#C8D3DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedReport ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Salin Laporan</span>
                </>
              )}
            </button>
          )}
          {canRetry && (
            <button
              type="button"
              onClick={() => onRetryStage(meta.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#212A36] bg-[#0C1016] hover:border-[#E05A2B]/60 hover:text-[#F0F4F8] text-[12px] text-[#C8D3DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Jalankan Ulang</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Scroll Pane */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-5">
        {state.status === 'idle' && (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 py-10 max-w-md mx-auto">
            <Terminal className="w-7 h-7 text-[#4D5A6D] mb-3" aria-hidden="true" />
            <h3 className="text-[14px] font-semibold text-[#E6EDF3]">
              {meta.role} siap dijalankan
            </h3>
            <p className="text-[12.5px] leading-relaxed text-[#8B98A8] mt-1.5">
              Pilih target arsitektur CPU dan komponen OS di panel kiri, lalu tekan{' '}
              <span className="text-[#E6EDF3] font-medium">Bangun Modul Kernel Multi-Agent</span>{' '}
              untuk memulai orkestrasi berurutan.
            </p>
          </div>
        )}

        {state.status === 'error' && state.errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 flex items-start gap-3"
          >
            <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 min-w-0">
              <div className="text-[13px] font-semibold text-[#FCA5A5]">
                Tahap {meta.id} terhenti karena kesalahan
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#FECACA]">
                {state.errorMessage}
              </p>
            </div>
          </div>
        )}

        {state.status === 'running' && activeWritingFile && (
          <div className="px-3.5 py-2.5 rounded-lg border border-[#E05A2B]/35 bg-[#E05A2B]/10 flex items-center gap-2.5 text-[12.5px] text-[#F2B199]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E05A2B] shrink-0" aria-hidden="true" />
            <span>Menulis berkas:</span>
            <span className="font-mono text-[#F8FAFC] truncate">{activeWritingFile}</span>
          </div>
        )}

        {state.status === 'running' && !state.proseOutput && !activeWritingFile && (
          <div className="flex items-center gap-2.5 text-[13px] text-[#9BA8B7] py-4">
            <Loader2 className="w-4 h-4 animate-spin text-[#E05A2B] shrink-0" aria-hidden="true" />
            <span>{meta.role} sedang menganalisis dan menyusun keluaran...</span>
          </div>
        )}

        {state.proseOutput && <MarkdownView content={state.proseOutput} />}

        {/* Extracted Files Jump List */}
        {state.filePaths.length > 0 && (
          <div className="pt-4 border-t border-[#212A36] space-y-2.5">
            <div className="text-[12px] font-medium text-[#9BA8B7]">
              Berkas yang dihasilkan atau diperbarui tahap ini ({state.filePaths.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {state.filePaths.map((filePath) => (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => onOpenFile(filePath)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#212A36] bg-[#111720] hover:border-[#E05A2B]/60 hover:bg-[#161E29] text-[12px] font-mono text-[#C8D3DF] hover:text-[#F0F4F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#E05A2B] shrink-0" aria-hidden="true" />
                  <span>{filePath}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
