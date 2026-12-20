import React from 'react';
import { X, Trash2, ArrowUpRight, History } from 'lucide-react';
import type { SavedForgeSnapshot } from '../types/forge.ts';
import { OS_COMPONENTS } from '../data/forgeCatalog.ts';

interface HistoryDrawerProps {
  open: boolean;
  items: SavedForgeSnapshot[];
  onClose: () => void;
  onRestore: (snapshot: SavedForgeSnapshot) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  items,
  onClose,
  onRestore,
  onDelete,
  onClearAll,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Sesi Lokal"
    >
      <div className="w-full max-w-md bg-[#111720] border-l border-[#212A36] h-full flex flex-col">
        <div className="px-5 py-4 border-b border-[#212A36] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#E05A2B]" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-[#F0F4F8]">Riwayat Build Lokal</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat"
            className="p-1.5 rounded-md text-[#8B98A8] hover:text-[#F0F4F8] hover:bg-[#161E29] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#8B98A8]">
              Belum ada build tersimpan di browser ini.
            </div>
          ) : (
            items.map((snap) => {
              const comp = OS_COMPONENTS.find((c) => c.id === snap.config.component);
              const dateLabel = new Date(snap.createdAt).toLocaleString('id-ID', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={snap.id}
                  className="p-3.5 rounded-lg border border-[#212A36] bg-[#0C1016] hover:border-[#2F3B4C] transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#E6EDF3] truncate">
                        {comp?.shortLabel ?? snap.config.component}
                      </div>
                      <div className="text-[11.5px] text-[#718093] mt-0.5 tabular-nums">
                        <span className="font-mono">{snap.config.arch}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{snap.files.length} berkas</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{dateLabel}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onRestore(snap)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#161E29] hover:bg-[#E05A2B] text-[#E6EDF3] text-[12px] font-medium transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Muat Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(snap.id)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[#8B98A8] hover:text-[#EF4444] hover:bg-[#161E29] text-[12px] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 border-t border-[#212A36]">
            <button
              type="button"
              onClick={onClearAll}
              className="w-full py-2 px-3 rounded-md border border-[#212A36] text-[12px] text-[#9BA8B7] hover:text-[#EF4444] hover:border-[#EF4444]/40 transition-colors cursor-pointer"
            >
              Bersihkan Semua Riwayat Lokal
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
