import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Square,
  MessageSquare,
  Trash2,
  Maximize2,
  Minimize2,
  FileCode2,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import type { ChatMessage, ChatTarget, ForgeConfig } from '../types/forge.ts';
import { AGENT_PIPELINE } from '../data/forgeCatalog.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface ForgeChatBoxProps {
  messages: ChatMessage[];
  target: ChatTarget;
  isStreaming: boolean;
  config: ForgeConfig;
  fileCount: number;
  expanded: boolean;
  onTargetChange: (target: ChatTarget) => void;
  onSendMessage: (text: string) => void;
  onStopStream: () => void;
  onClearChat: () => void;
  onToggleExpand: () => void;
  onOpenFile: (path: string) => void;
}

const TARGET_OPTIONS: Array<{ id: ChatTarget; label: string }> = [
  { id: 'orchestrator', label: 'Orkestrator' },
  ...AGENT_PIPELINE.map((a) => ({
    id: a.id as ChatTarget,
    label: `0${a.id}. ${a.shortName}`,
  })),
];

const QUICK_PROMPTS = [
  'Jelaskan alur eksekusi dari bootloader ke _start',
  'Periksa potensi UB atau deadlock pada kode saat ini',
  'Tambahkan dukungan logging serial UART untuk debug QEMU',
  'Bagaimana cara debug kernel ini menggunakan GDB?',
];

export const ForgeChatBox: React.FC<ForgeChatBoxProps> = ({
  messages,
  target,
  isStreaming,
  config,
  fileCount,
  expanded,
  onTargetChange,
  onSendMessage,
  onStopStream,
  onClearChat,
  onToggleExpand,
  onOpenFile,
}) => {
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isStreaming]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || isStreaming) return;
    setDraft('');
    onSendMessage(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const getTargetLabel = (t: ChatTarget): string => {
    if (t === 'orchestrator') return 'Orkestrator Multi-Agent';
    const meta = AGENT_PIPELINE.find((a) => a.id === t);
    return meta ? `Agen 0${meta.id} · ${meta.shortName}` : `Agen ${t}`;
  };

  return (
    <section
      aria-label="Chatbox AI Multi-Agent"
      className={`flex flex-col border-t border-[#212A36] bg-[#0F151D] shrink-0 transition-[height] duration-200 ${
        expanded ? 'h-[430px] xl:h-[420px]' : 'h-[300px] xl:h-[268px]'
      }`}
    >
      {/* Chatbox Top Toolbar */}
      <div className="px-4 py-2 border-b border-[#212A36] bg-[#111720] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <MessageSquare className="w-3.5 h-3.5 text-[#E05A2B]" aria-hidden="true" />
            <h2 className="text-[12.5px] font-semibold text-[#F0F4F8] whitespace-nowrap">
              Chatbox AI Kernel
            </h2>
          </div>

          <span className="hidden sm:inline text-[#35445A]" aria-hidden="true">
            ·
          </span>

          <span className="hidden sm:inline text-[11.5px] text-[#718093] font-mono truncate tabular-nums">
            {config.arch} · {fileCount} berkas
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <label htmlFor="chat-target-select" className="sr-only">
            Pilih Agen Tujuan
          </label>
          <select
            id="chat-target-select"
            value={String(target)}
            disabled={isStreaming}
            onChange={(e) => {
              const val = e.target.value;
              onTargetChange(val === 'orchestrator' ? 'orchestrator' : (Number(val) as ChatTarget));
            }}
            className="px-2.5 py-1 rounded-md bg-[#0C1016] border border-[#212A36] text-[11.5px] text-[#E6EDF3] focus:border-[#E05A2B] cursor-pointer disabled:opacity-60"
          >
            {TARGET_OPTIONS.map((opt) => (
              <option key={String(opt.id)} value={String(opt.id)}>
                Tanya: {opt.label}
              </option>
            ))}
          </select>

          {messages.length > 0 && !isStreaming && (
            <button
              type="button"
              onClick={onClearChat}
              title="Bersihkan percakapan"
              aria-label="Bersihkan percakapan"
              className="p-1.5 rounded-md border border-[#212A36] bg-[#0C1016] text-[#8B98A8] hover:text-[#E6EDF3] hover:bg-[#161E29] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            title={expanded ? 'Perkecil panel chat' : 'Perluas panel chat'}
            aria-label={expanded ? 'Perkecil panel chat' : 'Perluas panel chat'}
            className="p-1.5 rounded-md border border-[#212A36] bg-[#0C1016] text-[#8B98A8] hover:text-[#E6EDF3] hover:bg-[#161E29] transition-colors cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#0B0F14]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center gap-3">
            <p className="text-[12.5px] text-[#8B98A8]">
              Diskusikan arsitektur OS, minta audit keamanan <span className="font-mono text-[#E6EDF3]">unsafe</span>, atau perintahkan agen memperbarui berkas proyek langsung dari sini.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => onSendMessage(q)}
                  className="px-2.5 py-1.5 rounded-md border border-[#212A36] bg-[#111720] hover:border-[#E05A2B]/60 hover:text-[#F0F4F8] text-[11.5px] text-[#B8C4D4] transition-colors text-left cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-2 mb-1 text-[11px] text-[#718093]">
                <span className="font-medium text-[#9BA8B7]">
                  {msg.role === 'user' ? 'Anda' : getTargetLabel(msg.target)}
                </span>
              </div>

              {msg.role === 'user' ? (
                <div className="max-w-[88%] md:max-w-[72%] px-3.5 py-2 rounded-lg bg-[#1C2533] border border-[#2B3749] text-[13px] text-[#F0F4F8] whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                </div>
              ) : msg.error ? (
                <div className="max-w-[92%] px-3.5 py-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 text-[12.5px] text-[#FECACA] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{msg.content}</span>
                </div>
              ) : (
                <div className="max-w-[96%] xl:max-w-[88%] px-3.5 py-2.5 rounded-lg bg-[#111720] border border-[#212A36] text-[13px]">
                  {msg.content ? (
                    <MarkdownView content={msg.content} />
                  ) : (
                    <div className="flex items-center gap-2 text-[12.5px] text-[#8B98A8] py-0.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E05A2B]" aria-hidden="true" />
                      <span>Menyusun jawaban...</span>
                    </div>
                  )}

                  {msg.filePaths && msg.filePaths.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[#212A36] flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#8B98A8] mr-1">
                        Berkas diperbarui:
                      </span>
                      {msg.filePaths.map((fp) => (
                        <button
                          key={fp}
                          type="button"
                          onClick={() => onOpenFile(fp)}
                          className="flex items-center gap-1 px-2 py-1 rounded border border-[#212A36] bg-[#0C1016] hover:border-[#E05A2B]/60 text-[11px] font-mono text-[#E6EDF3] transition-colors cursor-pointer"
                        >
                          <FileCode2 className="w-3 h-3 text-[#E05A2B]" aria-hidden="true" />
                          <span>{fp}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-4 py-2.5 border-t border-[#212A36] bg-[#111720] flex items-end gap-2 shrink-0"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Kirim instruksi atau pertanyaan ke ${getTargetLabel(target)}... (Enter kirim, Shift+Enter baris baru)`}
          aria-label="Tulis pesan untuk AI OS Builder"
          className="flex-1 px-3 py-2 rounded-lg bg-[#0C1016] border border-[#212A36] text-[12.5px] text-[#E6EDF3] placeholder:text-[#5B687A] focus:border-[#E05A2B] resize-none max-h-24 leading-relaxed"
        />

        {isStreaming ? (
          <button
            type="button"
            onClick={onStopStream}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!draft.trim()}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#E05A2B] hover:bg-[#EA6D40] text-white text-[12.5px] font-semibold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kirim</span>
          </button>
        )}
      </form>
    </section>
  );
};
