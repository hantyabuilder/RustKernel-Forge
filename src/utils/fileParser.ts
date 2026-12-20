import type { AgentId, GeneratedFile } from '../types/forge.ts';

export interface ParsedAgentOutput {
  prose: string;
  files: Array<{ path: string; content: string }>;
  activeWritingFile: string | null;
}

export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.toml')) return 'toml';
  if (lower.endsWith('.ld')) return 'linker';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'shell';
  if (lower.endsWith('makefile') || lower.endsWith('.mk')) return 'makefile';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.asm') || lower.endsWith('.s')) return 'asm';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  return 'text';
}

export function countRustSafetyMarkers(content: string, language: string): {
  unsafeBlockCount: number;
  safetyCommentCount: number;
} {
  if (language !== 'rust') {
    return { unsafeBlockCount: 0, safetyCommentCount: 0 };
  }

  // Strip string literals roughly and match unsafe blocks/fns/impls/traits
  const unsafeRegex = /\bunsafe\s*(?:\{|fn\b|impl\b|trait\b|\()/g;
  const safetyRegex = /\/\/\s*SAFETY\s*:/g;

  const unsafeMatches = content.match(unsafeRegex);
  const safetyMatches = content.match(safetyRegex);

  return {
    unsafeBlockCount: unsafeMatches ? unsafeMatches.length : 0,
    safetyCommentCount: safetyMatches ? safetyMatches.length : 0,
  };
}

function normalizeFilePath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/^[`"']+|[`"']+$/g, '')
    .replace(/^\.\//, '')
    .replace(/\\/g, '/');
}

function stripSurroundingCodeFence(content: string): string {
  const trimmed = content.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
  const fenceMatch = /^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/.exec(trimmed);
  if (fenceMatch) {
    return fenceMatch[1];
  }
  return trimmed;
}

export function parseAgentOutput(rawOutput: string): ParsedAgentOutput {
  const files: Array<{ path: string; content: string }> = [];
  let prose = rawOutput;
  let activeWritingFile: string | null = null;

  // Match completed <<<FILE: path>>> ... <<<END_FILE>>> blocks
  const completeRegex = /<<<FILE:\s*([^\r\n>]+?)\s*>>>\r?\n?([\s\S]*?)<<<END_FILE>>>/g;
  prose = prose.replace(completeRegex, (_match, rawPath: string, body: string) => {
    const cleanPath = normalizeFilePath(rawPath);
    if (cleanPath) {
      files.push({
        path: cleanPath,
        content: stripSurroundingCodeFence(body),
      });
    }
    return '';
  });

  // Detect an in-progress open <<<FILE: path>>> block while streaming
  const openMatch = /<<<FILE:\s*([^\r\n>]+?)\s*>>>/.exec(prose);
  if (openMatch && openMatch.index !== undefined) {
    activeWritingFile = normalizeFilePath(openMatch[1]);
    prose = prose.slice(0, openMatch.index);
  }

  return {
    prose: prose.replace(/\n{3,}/g, '\n\n').trim(),
    files,
    activeWritingFile,
  };
}

export function mergeGeneratedFiles(
  existing: GeneratedFile[],
  incoming: Array<{ path: string; content: string }>,
  sourceAgent: AgentId
): GeneratedFile[] {
  const map = new Map<string, GeneratedFile>();
  for (const file of existing) {
    map.set(file.path, file);
  }

  for (const item of incoming) {
    const language = detectLanguage(item.path);
    const { unsafeBlockCount, safetyCommentCount } = countRustSafetyMarkers(item.content, language);
    const prev = map.get(item.path);

    if (prev && sourceAgent === 3) {
      map.set(item.path, {
        ...prev,
        originalContent: prev.originalContent ?? prev.content,
        content: item.content,
        language,
        sourceAgent: 3,
        auditedByAgent3: true,
        unsafeBlockCount,
        safetyCommentCount,
      });
    } else {
      map.set(item.path, {
        path: item.path,
        content: item.content,
        language,
        sourceAgent,
        auditedByAgent3: sourceAgent === 3,
        originalContent: prev && prev.content !== item.content ? prev.content : undefined,
        unsafeBlockCount,
        safetyCommentCount,
      });
    }
  }

  return sortProjectFiles(Array.from(map.values()));
}

export function sortProjectFiles(files: GeneratedFile[]): GeneratedFile[] {
  const priority = (path: string): number => {
    const lower = path.toLowerCase();
    if (lower === 'cargo.toml') return 0;
    if (lower === '.cargo/config.toml') return 1;
    if (lower.endsWith('.ld')) return 2;
    if (lower.endsWith('.json')) return 3;
    if (lower === 'makefile') return 4;
    if (lower.startsWith('src/main.rs')) return 5;
    if (lower.startsWith('src/lib.rs')) return 6;
    if (lower.startsWith('src/')) return 7;
    if (lower.startsWith('tests/')) return 8;
    if (lower.startsWith('scripts/')) return 9;
    if (lower === 'readme.md') return 10;
    return 11;
  };

  return [...files].sort((a, b) => {
    const diff = priority(a.path) - priority(b.path);
    if (diff !== 0) return diff;
    return a.path.localeCompare(b.path);
  });
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: FileTreeNode[];
  file?: GeneratedFile;
}

export function buildFileTree(files: GeneratedFile[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const file of files) {
    const segments = file.path.split('/').filter(Boolean);
    let currentLevel = root;
    let currentPath = '';

    segments.forEach((segment, idx) => {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      const isLast = idx === segments.length - 1;

      if (isLast) {
        currentLevel.push({
          name: segment,
          path: file.path,
          isDir: false,
          children: [],
          file,
        });
      } else {
        let dirNode = currentLevel.find((node) => node.isDir && node.name === segment);
        if (!dirNode) {
          dirNode = {
            name: segment,
            path: currentPath,
            isDir: true,
            children: [],
          };
          currentLevel.push(dirNode);
        }
        currentLevel = dirNode.children;
      }
    });
  }

  const sortNodes = (nodes: FileTreeNode[]): FileTreeNode[] => {
    return [...nodes]
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) => ({
        ...node,
        children: sortNodes(node.children),
      }));
  };

  return sortNodes(root);
}
