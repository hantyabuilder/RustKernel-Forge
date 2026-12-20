import React from 'react';
import { Cpu, Play, Square, RotateCcw } from 'lucide-react';
import type { ForgeConfig, OsComponentId, TargetArchId } from '../types/forge.ts';
import {
  EXTRA_SPEC_PRESETS,
  OS_COMPONENTS,
  TARGET_ARCHITECTURES,
} from '../data/forgeCatalog.ts';

interface ConfigSidebarProps {
  config: ForgeConfig;
  isRunning: boolean;
  hasAnyOutput: boolean;
  onChange: (next: ForgeConfig) => void;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
}

export const ConfigSidebar: React.FC<ConfigSidebarProps> = ({
  config,
  isRunning,
  hasAnyOutput,
  onChange,
  onStart,
  onStop,
  onReset,
}) => {
  const selectedArch = TARGET_ARCHITECTURES.find((a) => a.id === config.arch);

  const handleArchChange = (arch: TargetArchId) => {
    onChange({ ...config, arch });
  };

  const handleComponentChange = (component: OsComponentId) => {
    onChange({ ...config, component });
  };

  const handleAppendPreset = (preset: string) => {
    const current = config.extraSpecs.trim();
    if (current.includes(preset)) return;
    onChange({
      ...config,
      extraSpecs: current ? `${current}\n${preset}` : preset,
    });
  };

  return (
    <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-[#212A36] bg-[#111720]">
      <div className="p-5 flex-1 overflow-y-auto space-y-6">
        <div className="flex items-center gap-2.5">
          <Cpu className="w-4 h-4 text-[#E05A2B] shrink-0" aria-hidden="true" />
          <h2 className="text-[14px] font-semibold text-[#F0F4F8]">
            Konfigurasi Kernel
          </h2>
        </div>

        {/* Target Architecture */}
        <section className="space-y-2.5">
          <label
            htmlFor="arch-select"
            className="block text-[12px] font-medium text-[#9BA8B7]"
          >
            Target Arsitektur CPU
          </label>
          <select
            id="arch-select"
            value={config.arch}
            disabled={isRunning}
            onChange={(e) => handleArchChange(e.target.value as TargetArchId)}
            className="w-full px-3 py-2.5 rounded-lg bg-[#0C1016] border border-[#212A36] text-[#E6EDF3] font-mono text-[12.5px] focus:border-[#E05A2B] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {TARGET_ARCHITECTURES.map((arch) => (
              <option key={arch.id} value={arch.id}>
                {arch.label}
              </option>
            ))}
          </select>
          {selectedArch && (
            <div className="text-[11.5px] leading-relaxed text-[#718093] space-y-0.5">
              <div>{selectedArch.firmwareNote}</div>
              <div className="font-mono text-[#8B98A8]">{selectedArch.qemuBinary}</div>
            </div>
          )}
        </section>

        {/* OS Component Selector */}
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[12px] font-medium text-[#9BA8B7]">
              Komponen OS yang Dibangun
            </span>
            <span className="text-[11px] text-[#718093] tabular-nums">5 modul</span>
          </div>
          <div className="space-y-2" role="radiogroup" aria-label="Komponen OS yang Dibangun">
            {OS_COMPONENTS.map((comp) => {
              const isSelected = config.component === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={isRunning}
                  onClick={() => handleComponentChange(comp.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'bg-[#E05A2B]/10 border-[#E05A2B]/70 text-[#F0F4F8]'
                      : 'bg-[#0C1016] border-[#212A36] text-[#C8D3DF] hover:border-[#2F3B4C] hover:bg-[#141B26]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`font-mono text-[11px] tabular-nums mt-0.5 shrink-0 ${
                        isSelected ? 'text-[#E05A2B] font-semibold' : 'text-[#718093]'
                      }`}
                    >
                      0{comp.index}.
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="text-[12.5px] font-semibold leading-snug">
                        {comp.label}
                      </div>
                      <p className="text-[11.5px] leading-relaxed text-[#8B98A8]">
                        {comp.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional Extra Specifications */}
        <section className="space-y-2.5">
          <label
            htmlFor="extra-specs"
            className="block text-[12px] font-medium text-[#9BA8B7]"
          >
            Spesifikasi Tambahan (opsional)
          </label>
          <textarea
            id="extra-specs"
            rows={3}
            disabled={isRunning}
            value={config.extraSpecs}
            onChange={(e) => onChange({ ...config, extraSpecs: e.target.value })}
            placeholder='Contoh: "Gunakan UEFI bootloader v0.11" atau "Pure Rust + inline asm tanpa crate pihak ketiga"'
            className="w-full px-3 py-2.5 rounded-lg bg-[#0C1016] border border-[#212A36] text-[#E6EDF3] placeholder:text-[#5B687A] text-[12.5px] leading-relaxed resize-y focus:border-[#E05A2B] transition-colors disabled:opacity-60"
          />
          <div className="space-y-1.5">
            <div className="text-[11px] text-[#718093]">Tambahkan cepat:</div>
            <div className="flex flex-col gap-1">
              {EXTRA_SPEC_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleAppendPreset(preset)}
                  className="text-left px-2.5 py-1.5 rounded text-[11.5px] text-[#9BA8B7] hover:text-[#F0F4F8] bg-[#0C1016]/60 hover:bg-[#161E29] border border-[#212A36]/80 transition-colors truncate disabled:opacity-50 cursor-pointer"
                  title={preset}
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Primary Action Footer */}
      <div className="p-4 border-t border-[#212A36] bg-[#0F151D] space-y-2">
        {isRunning ? (
          <button
            type="button"
            onClick={onStop}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Hentikan Pipeline</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#E05A2B] hover:bg-[#EA6D40] text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>Bangun Modul Kernel Multi-Agent</span>
          </button>
        )}

        {hasAnyOutput && !isRunning && (
          <button
            type="button"
            onClick={onReset}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#212A36] text-[#9BA8B7] hover:text-[#E6EDF3] hover:bg-[#161E29] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Workspace</span>
          </button>
        )}
      </div>
    </aside>
  );
};
