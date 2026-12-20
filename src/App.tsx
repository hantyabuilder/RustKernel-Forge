import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  AgentId,
  AgentRunState,
  ChatMessage,
  ChatTarget,
  ForgeConfig,
  GeneratedFile,
  SavedForgeSnapshot,
} from './types/forge.ts';
import { AGENT_PIPELINE, createInitialAgentsState } from './data/forgeCatalog.ts';
import { mergeGeneratedFiles, parseAgentOutput } from './utils/fileParser.ts';
import {
  buildAllCodeText,
  buildMarkdownBundle,
  triggerTextDownload,
} from './utils/exportBundle.ts';
import { ConfigSidebar } from './components/ConfigSidebar.tsx';
import { PipelineStepper } from './components/PipelineStepper.tsx';
import { AgentInspector } from './components/AgentInspector.tsx';
import { CodeExplorerPanel } from './components/CodeExplorerPanel.tsx';
import { HistoryDrawer } from './components/HistoryDrawer.tsx';
import { ForgeChatBox } from './components/ForgeChatBox.tsx';

const STORAGE_KEY = 'rustkernel_forge_history_v1';

type MobilePane = 'pipeline' | 'files';

function loadSavedHistory(): SavedForgeSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedForgeSnapshot[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage quota issues silently
  }
}

export default function App() {
  const [config, setConfig] = useState<ForgeConfig>({
    arch: 'x86_64-unknown-none',
    component: 'boot-vga-serial',
    extraSpecs: '',
  });
  const [agents, setAgents] = useState<Record<AgentId, AgentRunState>>(createInitialAgentsState);
  const [activeAgentId, setActiveAgentId] = useState<AgentId>(1);
  const [files, setFiles] = useState<GeneratedFile[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [activeWritingFiles, setActiveWritingFiles] = useState<Partial<Record<AgentId, string | null>>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>('pipeline');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<SavedForgeSnapshot[]>(loadSavedHistory);

  // Homepage AI Chatbox state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatTarget, setChatTarget] = useState<ChatTarget>('orchestrator');
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [chatExpanded, setChatExpanded] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  // Sync latest snapshot into refs for sequential agent handoff
  const filesRef = useRef<GeneratedFile[]>(files);
  const agentsRef = useRef<Record<AgentId, AgentRunState>>(agents);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  const hasAnyOutput = useMemo(
    () =>
      files.length > 0 ||
      Object.values(agents).some((a) => a.status !== 'idle' || a.rawOutput.length > 0),
    [files, agents]
  );

  const persistSnapshot = useCallback(
    (finalConfig: ForgeConfig, finalFiles: GeneratedFile[], finalAgents: Record<AgentId, AgentRunState>) => {
      if (finalFiles.length === 0) return;
      const snapshot: SavedForgeSnapshot = {
        id: `${Date.now()}`,
        createdAt: Date.now(),
        config: finalConfig,
        files: finalFiles,
        agents: finalAgents,
      };
      setHistoryItems((prev) => {
        const next = [snapshot, ...prev].slice(0, 8);
        saveHistory(next);
        return next;
      });
    },
    []
  );

  const runSingleAgent = useCallback(
    async (
      agentId: AgentId,
      runConfig: ForgeConfig,
      signal: AbortSignal,
      contextFiles: GeneratedFile[],
      architectSpec: string,
      auditSummary: string
    ): Promise<{ ok: boolean; raw: string; prose: string; nextFiles: GeneratedFile[] }> => {
      const startedAt = Date.now();
      setActiveAgentId(agentId);
      setActiveWritingFiles((prev) => ({ ...prev, [agentId]: null }));
      setAgents((prev) => ({
        ...prev,
        [agentId]: {
          ...prev[agentId],
          status: 'running',
          rawOutput: '',
          proseOutput: '',
          filePaths: [],
          errorMessage: null,
          startedAt,
          completedAt: null,
          elapsedMs: null,
        },
      }));

      let raw = '';
      let parsedProse = '';
      let latestFiles = contextFiles;
      let streamError: string | null = null;

      try {
        const response = await fetch('/api/forge/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            agentId,
            arch: runConfig.arch,
            component: runConfig.component,
            extraSpecs: runConfig.extraSpecs,
            architectSpec,
            auditSummary,
            files: contextFiles.map((f) => ({ path: f.path, content: f.content })),
          }),
        });

        if (!response.ok) {
          let errMsg = `HTTP ${response.status}: Gagal menjalankan Agen ${agentId}.`;
          try {
            const errBody = await response.json();
            if (errBody?.error) errMsg = String(errBody.error);
          } catch {
            // Keep default HTTP message
          }
          throw new Error(errMsg);
        }

        if (!response.body) {
          throw new Error('Server tidak mengirim stream SSE.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;

            let payload: { type?: string; text?: string; message?: string };
            try {
              payload = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }

            if (payload.type === 'delta' && payload.text) {
              raw += payload.text;
              const parsed = parseAgentOutput(raw);
              parsedProse = parsed.prose;

              if (parsed.files.length > 0) {
                latestFiles = mergeGeneratedFiles(contextFiles, parsed.files, agentId);
                filesRef.current = latestFiles;
                setFiles(latestFiles);
                setSelectedFilePath((curr) => curr ?? parsed.files[0].path);
              }

              setActiveWritingFiles((prev) => ({
                ...prev,
                [agentId]: parsed.activeWritingFile,
              }));

              setAgents((prev) => ({
                ...prev,
                [agentId]: {
                  ...prev[agentId],
                  rawOutput: raw,
                  proseOutput: parsed.prose,
                  filePaths: parsed.files.map((f) => f.path),
                },
              }));
            } else if (payload.type === 'error') {
              streamError = payload.message || `Agen ${agentId} mengalami kegagalan.`;
            }
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }

        const finalParsed = parseAgentOutput(raw);
        parsedProse = finalParsed.prose;
        if (finalParsed.files.length > 0) {
          latestFiles = mergeGeneratedFiles(contextFiles, finalParsed.files, agentId);
          filesRef.current = latestFiles;
          setFiles(latestFiles);
          setSelectedFilePath((curr) => {
            if (agentId === 2 && finalParsed.files.some((f) => f.path === 'src/main.rs')) {
              return 'src/main.rs';
            }
            if (agentId === 5 && finalParsed.files.some((f) => f.path === 'README.md')) {
              return 'README.md';
            }
            return curr ?? finalParsed.files[0].path;
          });
        }

        const completedAt = Date.now();
        setActiveWritingFiles((prev) => ({ ...prev, [agentId]: null }));
        setAgents((prev) => {
          const updated: Record<AgentId, AgentRunState> = {
            ...prev,
            [agentId]: {
              ...prev[agentId],
              status: 'completed',
              rawOutput: raw,
              proseOutput: finalParsed.prose,
              filePaths: finalParsed.files.map((f) => f.path),
              errorMessage: null,
              completedAt,
              elapsedMs: completedAt - startedAt,
            },
          };
          agentsRef.current = updated;
          return updated;
        });

        return { ok: true, raw, prose: parsedProse, nextFiles: latestFiles };
      } catch (error) {
        const isAbort =
          signal.aborted || (error instanceof DOMException && error.name === 'AbortError');
        const completedAt = Date.now();
        setActiveWritingFiles((prev) => ({ ...prev, [agentId]: null }));
        setAgents((prev) => {
          const updated: Record<AgentId, AgentRunState> = {
            ...prev,
            [agentId]: {
              ...prev[agentId],
              status: isAbort ? 'idle' : 'error',
              errorMessage: isAbort
                ? null
                : error instanceof Error
                  ? error.message
                  : 'Terjadi kesalahan tidak dikenal.',
              completedAt,
              elapsedMs: completedAt - startedAt,
            },
          };
          agentsRef.current = updated;
          return updated;
        });

        return { ok: false, raw, prose: parsedProse, nextFiles: latestFiles };
      }
    },
    []
  );

  const handleStartPipeline = async () => {
    if (isRunning) return;
    const controller = new AbortController();
    abortRef.current = controller;

    const freshAgents = createInitialAgentsState();
    setAgents(freshAgents);
    agentsRef.current = freshAgents;
    setFiles([]);
    filesRef.current = [];
    setSelectedFilePath(null);
    setActiveWritingFiles({});
    setActiveAgentId(1);
    setIsRunning(true);
    setMobilePane('pipeline');

    let currentFiles: GeneratedFile[] = [];
    let architectSpec = '';
    let auditSummary = '';

    for (const step of AGENT_PIPELINE) {
      if (controller.signal.aborted) break;
      const result = await runSingleAgent(
        step.id,
        config,
        controller.signal,
        currentFiles,
        architectSpec,
        auditSummary
      );
      if (!result.ok) {
        break;
      }
      currentFiles = result.nextFiles;
      if (step.id === 1) architectSpec = result.raw;
      if (step.id === 3) auditSummary = result.prose;
    }

    setIsRunning(false);
    abortRef.current = null;
    if (!controller.signal.aborted && currentFiles.length > 0) {
      persistSnapshot(config, currentFiles, agentsRef.current);
    }
  };

  const handleRetrySingleStage = async (agentId: AgentId) => {
    if (isRunning) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    const architectSpec = agentsRef.current[1].rawOutput;
    const auditSummary = agentsRef.current[3].proseOutput;
    const res = await runSingleAgent(
      agentId,
      config,
      controller.signal,
      filesRef.current,
      architectSpec,
      auditSummary
    );

    setIsRunning(false);
    abortRef.current = null;
    if (res.ok && res.nextFiles.length > 0) {
      persistSnapshot(config, res.nextFiles, agentsRef.current);
    }
  };

  const handleStopPipeline = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
  };

  const handleReset = () => {
    if (isRunning) return;
    setAgents(createInitialAgentsState());
    setFiles([]);
    setSelectedFilePath(null);
    setActiveWritingFiles({});
    setActiveAgentId(1);
  };

  const handleOpenFile = (path: string) => {
    setSelectedFilePath(path);
    setMobilePane('files');
  };

  const handleCopyAll = async () => {
    if (files.length === 0) return;
    const combined = buildAllCodeText(files, config);
    await navigator.clipboard.writeText(combined);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleDownloadMarkdown = () => {
    if (files.length === 0) return;
    const md = buildMarkdownBundle(files, agents, config);
    const filename = `rustkernel-${config.arch}-${config.component}.md`;
    triggerTextDownload(filename, md, 'text/markdown;charset=utf-8');
  };

  const handleDownloadText = () => {
    if (files.length === 0) return;
    const txt = buildAllCodeText(files, config);
    const filename = `rustkernel-${config.arch}-${config.component}.txt`;
    triggerTextDownload(filename, txt, 'text/plain;charset=utf-8');
  };

  const handleRestoreSnapshot = (snapshot: SavedForgeSnapshot) => {
    if (isRunning) return;
    setConfig(snapshot.config);
    setFiles(snapshot.files);
    filesRef.current = snapshot.files;
    setAgents(snapshot.agents);
    agentsRef.current = snapshot.agents;
    setSelectedFilePath(snapshot.files[0]?.path ?? null);
    setActiveAgentId(5);
    setHistoryOpen(false);
  };

  const handleDeleteSnapshot = (id: string) => {
    setHistoryItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    setHistoryItems([]);
    saveHistory([]);
  };

  const handleStopChat = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setIsChatStreaming(false);
  };

  const handleClearChat = () => {
    if (isChatStreaming) return;
    setChatMessages([]);
  };

  const handleSendChatMessage = async (text: string) => {
    if (isChatStreaming) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      target: chatTarget,
      content: text,
      createdAt: Date.now(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      target: chatTarget,
      content: '',
      filePaths: [],
      createdAt: Date.now(),
    };

    const historyPayload = [...chatMessages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setChatMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setIsChatStreaming(true);

    const controller = new AbortController();
    chatAbortRef.current = controller;

    const baseFiles = filesRef.current;
    const sourceAgentForFiles: AgentId =
      typeof chatTarget === 'number' ? chatTarget : 2;
    let raw = '';
    let streamError: string | null = null;

    try {
      const response = await fetch('/api/forge/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: historyPayload,
          targetAgent: chatTarget,
          arch: config.arch,
          component: config.component,
          extraSpecs: config.extraSpecs,
          architectSpec: agentsRef.current[1].rawOutput,
          auditSummary: agentsRef.current[3].proseOutput,
          files: baseFiles.map((f) => ({ path: f.path, content: f.content })),
        }),
      });

      if (!response.ok) {
        let errMsg = `HTTP ${response.status}: Gagal menghubungi chatbox AI.`;
        try {
          const errBody = await response.json();
          if (errBody?.error) errMsg = String(errBody.error);
        } catch {
          // Keep HTTP message
        }
        throw new Error(errMsg);
      }

      if (!response.body) {
        throw new Error('Server tidak mengirim stream respons chat.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;

          let payload: { type?: string; text?: string; message?: string };
          try {
            payload = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }

          if (payload.type === 'delta' && payload.text) {
            raw += payload.text;
            const parsed = parseAgentOutput(raw);
            if (parsed.files.length > 0) {
              const merged = mergeGeneratedFiles(baseFiles, parsed.files, sourceAgentForFiles);
              filesRef.current = merged;
              setFiles(merged);
              setSelectedFilePath((curr) => curr ?? parsed.files[0].path);
            }
            setChatMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content:
                        parsed.prose ||
                        (parsed.activeWritingFile
                          ? `Sedang memperbarui \`${parsed.activeWritingFile}\`...`
                          : parsed.files.length > 0
                            ? 'Berkas proyek telah diperbarui.'
                            : ''),
                      filePaths: parsed.files.map((f) => f.path),
                    }
                  : m
              )
            );
          } else if (payload.type === 'error') {
            streamError = payload.message || 'Chatbox AI mengalami kesalahan.';
          }
        }
      }

      if (streamError) {
        throw new Error(streamError);
      }
    } catch (error) {
      const isAbort =
        controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError');
      if (!isAbort) {
        const errMsg = error instanceof Error ? error.message : 'Terjadi kesalahan pada chatbox AI.';
        setChatMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: errMsg, error: true } : m))
        );
      }
    } finally {
      setIsChatStreaming(false);
      chatAbortRef.current = null;
    }
  };

  const activeMeta = AGENT_PIPELINE.find((a) => a.id === activeAgentId) ?? AGENT_PIPELINE[0];
  const activeState = agents[activeAgentId];

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0F14] text-[#E6EDF3]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="shrink-0 h-14 px-5 border-b border-[#212A36] bg-[#0F151D] flex items-center justify-between gap-8">
        <a
          href="#top"
          className="text-[15.5px] font-bold tracking-tight text-[#F0F4F8] whitespace-nowrap shrink-0"
        >
          RustKernel Forge
        </a>

        <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-[#9BA8B7]">
          <button
            type="button"
            onClick={() => setActiveAgentId(1)}
            className={`hover:text-[#F0F4F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeAgentId === 1 ? 'text-[#F0F4F8]' : ''
            }`}
          >
            Arsitektur
          </button>
          <button
            type="button"
            onClick={() => setActiveAgentId(3)}
            className={`hover:text-[#F0F4F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeAgentId === 3 ? 'text-[#F0F4F8]' : ''
            }`}
          >
            Audit Unsafe
          </button>
          <button
            type="button"
            onClick={() => setActiveAgentId(4)}
            className={`hover:text-[#F0F4F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeAgentId === 4 ? 'text-[#F0F4F8]' : ''
            }`}
          >
            Build &amp; QEMU
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="hover:text-[#F0F4F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Riwayat
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={handleDownloadMarkdown}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E05A2B] hover:bg-[#EA6D40] text-white text-[12.5px] font-semibold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh Paket</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Workbench */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left Panel: Kernel Configuration */}
        <ConfigSidebar
          config={config}
          isRunning={isRunning}
          hasAnyOutput={hasAnyOutput}
          onChange={setConfig}
          onStart={handleStartPipeline}
          onStop={handleStopPipeline}
          onReset={handleReset}
        />

        {/* Right Workspace: Top 5-Agent Stepper + Split Inspector & Code Explorer */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          <PipelineStepper
            agents={agents}
            activeAgentId={activeAgentId}
            onSelectAgent={(id) => {
              setActiveAgentId(id);
              setMobilePane('pipeline');
            }}
          />

          {/* Mobile/Tablet Pane Switcher */}
          <div className="flex xl:hidden items-center gap-1 px-4 py-2 border-b border-[#212A36] bg-[#111720]">
            <button
              type="button"
              onClick={() => setMobilePane('pipeline')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mobilePane === 'pipeline'
                  ? 'bg-[#1F2937] text-[#F0F4F8]'
                  : 'text-[#8B98A8] hover:text-[#E6EDF3]'
              }`}
            >
              Output Agen 0{activeAgentId}
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('files')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                mobilePane === 'files'
                  ? 'bg-[#1F2937] text-[#F0F4F8]'
                  : 'text-[#8B98A8] hover:text-[#E6EDF3]'
              }`}
            >
              Berkas &amp; Kode ({files.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="ml-auto md:hidden px-3 py-1.5 rounded-md text-[12px] font-medium text-[#8B98A8] hover:text-[#E6EDF3] transition-colors whitespace-nowrap cursor-pointer"
            >
              Riwayat
            </button>
          </div>

          {/* Dual Workspace Split on Desktop (Inspector + File Explorer/Code Viewer) */}
          <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
            <div
              className={`${
                mobilePane === 'pipeline' ? 'flex' : 'hidden'
              } xl:flex flex-col flex-1 min-w-0 min-h-[340px] xl:min-h-0 xl:w-[46%]`}
            >
              <AgentInspector
                meta={activeMeta}
                state={activeState}
                activeWritingFile={activeWritingFiles[activeAgentId] ?? null}
                isPipelineRunning={isRunning}
                onRetryStage={handleRetrySingleStage}
                onOpenFile={handleOpenFile}
              />
            </div>

            <div
              className={`${
                mobilePane === 'files' ? 'flex' : 'hidden'
              } xl:flex flex-col flex-1 min-w-0 min-h-[360px] xl:min-h-0 xl:w-[54%]`}
            >
              <CodeExplorerPanel
                files={files}
                selectedPath={selectedFilePath}
                onSelectFile={setSelectedFilePath}
                onCopyAll={handleCopyAll}
                onDownloadMarkdown={handleDownloadMarkdown}
                onDownloadText={handleDownloadText}
                copiedAll={copiedAll}
              />
            </div>
          </div>

          {/* Integrated Homepage Multi-Agent AI Chatbox */}
          <ForgeChatBox
            messages={chatMessages}
            target={chatTarget}
            isStreaming={isChatStreaming}
            config={config}
            fileCount={files.length}
            expanded={chatExpanded}
            onTargetChange={setChatTarget}
            onSendMessage={handleSendChatMessage}
            onStopStream={handleStopChat}
            onClearChat={handleClearChat}
            onToggleExpand={() => setChatExpanded((v) => !v)}
            onOpenFile={handleOpenFile}
          />
        </main>
      </div>

      <HistoryDrawer
        open={historyOpen}
        items={historyItems}
        onClose={() => setHistoryOpen(false)}
        onRestore={handleRestoreSnapshot}
        onDelete={handleDeleteSnapshot}
        onClearAll={handleClearHistory}
      />
    </div>
  );
}
