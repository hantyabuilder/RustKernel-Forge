import React from 'react';
import { CheckCircle2, Circle, Loader2, AlertTriangle } from 'lucide-react';
import type { AgentId, AgentRunState } from '../types/forge.ts';
import { AGENT_PIPELINE } from '../data/forgeCatalog.ts';

interface PipelineStepperProps {
  agents: Record<AgentId, AgentRunState>;
  activeAgentId: AgentId;
  onSelectAgent: (id: AgentId) => void;
}

function formatDuration(ms: number | null): string {
  if (ms === null || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}d`;
}

export const PipelineStepper: React.FC<PipelineStepperProps> = ({
  agents,
  activeAgentId,
  onSelectAgent,
}) => {
  return (
    <div className="border-b border-[#212A36] bg-[#0F151D] overflow-x-auto">
      <div
        className="flex items-stretch min-w-[680px]"
        role="tablist"
        aria-label="Tahapan Pipeline 5 Agen"
      >
        {AGENT_PIPELINE.map((meta, idx) => {
          const state = agents[meta.id];
          const isActive = activeAgentId === meta.id;

          let statusLabel = 'Menunggu';
          let statusColor = 'text-[#718093]';
          let StatusIcon = <Circle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;

          if (state.status === 'running') {
            statusLabel = 'Berjalan';
            statusColor = 'text-[#E05A2B]';
            StatusIcon = (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            );
          } else if (state.status === 'completed') {
            statusLabel = 'Selesai';
            statusColor = 'text-[#22C55E]';
            StatusIcon = <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
          } else if (state.status === 'error') {
            statusLabel = 'Gagal';
            statusColor = 'text-[#EF4444]';
            StatusIcon = <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
          }

          const duration = formatDuration(state.elapsedMs);

          return (
            <button
              key={meta.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectAgent(meta.id)}
              className={`flex-1 min-w-[136px] flex flex-col justify-between gap-1.5 px-4 py-3 text-left transition-colors cursor-pointer relative ${
                idx > 0 ? 'border-l border-[#212A36]' : ''
              } ${
                isActive
                  ? 'bg-[#161E29] text-[#F0F4F8]'
                  : 'bg-transparent text-[#9BA8B7] hover:bg-[#141B26] hover:text-[#E6EDF3]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#718093] tabular-nums whitespace-nowrap shrink-0">
                  0{meta.id}. {meta.shortName}
                </span>
                {duration && (
                  <span className="font-mono text-[11px] text-[#718093] tabular-nums whitespace-nowrap shrink-0">
                    {duration}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${statusColor}`}>
                  {StatusIcon}
                  <span className="whitespace-nowrap shrink-0">{statusLabel}</span>
                </div>
                {state.filePaths.length > 0 && (
                  <span className="text-[11px] text-[#718093] tabular-nums whitespace-nowrap shrink-0">
                    {state.filePaths.length} berkas
                  </span>
                )}
              </div>

              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E05A2B]"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
