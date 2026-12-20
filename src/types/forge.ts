export type TargetArchId =
  | 'x86_64-unknown-none'
  | 'aarch64-unknown-none'
  | 'riscv64gc-unknown-none-elf';

export type OsComponentId =
  | 'boot-vga-serial'
  | 'exceptions-idt'
  | 'paging-heap'
  | 'async-multitasking'
  | 'block-driver-fs';

export type AgentId = 1 | 2 | 3 | 4 | 5;

export type AgentStatus = 'idle' | 'running' | 'completed' | 'error';

export interface TargetArchOption {
  id: TargetArchId;
  label: string;
  qemuBinary: string;
  firmwareNote: string;
  abiNote: string;
}

export interface OsComponentOption {
  id: OsComponentId;
  index: number;
  label: string;
  shortLabel: string;
  description: string;
  keyModules: string[];
}

export interface AgentMeta {
  id: AgentId;
  shortName: string;
  title: string;
  role: string;
  summary: string;
  outputLabel: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
  language: string;
  sourceAgent: AgentId;
  originalContent?: string;
  auditedByAgent3?: boolean;
  safetyCommentCount: number;
  unsafeBlockCount: number;
}

export interface AgentRunState {
  id: AgentId;
  status: AgentStatus;
  rawOutput: string;
  proseOutput: string;
  filePaths: string[];
  errorMessage: string | null;
  startedAt: number | null;
  completedAt: number | null;
  elapsedMs: number | null;
}

export interface ForgeConfig {
  arch: TargetArchId;
  component: OsComponentId;
  extraSpecs: string;
}

export interface SavedForgeSnapshot {
  id: string;
  createdAt: number;
  config: ForgeConfig;
  files: GeneratedFile[];
  agents: Record<AgentId, AgentRunState>;
}

export type ChatTarget = 'orchestrator' | AgentId;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  target: ChatTarget;
  content: string;
  filePaths?: string[];
  createdAt: number;
  error?: boolean;
}
