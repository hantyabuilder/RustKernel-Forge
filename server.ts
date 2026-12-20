import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_ARCHES: Record<string, string> = {
  'x86_64-unknown-none':
    'x86_64-unknown-none (64-bit Long Mode, BIOS/UEFI, System V AMD64 ABI, Port I/O & MMIO, GDT/IDT/PML4)',
  'aarch64-unknown-none':
    'aarch64-unknown-none (ARM64 QEMU virt, EL1, AAPCS64 ABI, PL011 UART MMIO, GIC, VBAR_EL1)',
  'riscv64gc-unknown-none-elf':
    'riscv64gc-unknown-none-elf (RISC-V 64-bit QEMU virt, OpenSBI S-Mode, LP64D ABI, NS16550A UART MMIO, stvec/Sv39/CLINT/PLIC)',
};

const ALLOWED_COMPONENTS: Record<string, string> = {
  'boot-vga-serial':
    '1. Minimal Bootable Kernel + VGA/Serial Output (_start, panic_handler, VGA text buffer 0xB8000 / UART serial driver, macro print!/println!)',
  'exceptions-idt':
    '2. CPU Exceptions & Hardware Interrupts IDT (GDT/TSS/IDT atau VBAR_EL1/stvec, breakpoint/page fault/double fault handler, timer & keyboard interrupt)',
  'paging-heap':
    '3. Virtual Memory Paging & Heap Allocator (page table traversal/mapping, physical frame allocator, GlobalAlloc heap allocator untuk alloc crate)',
  'async-multitasking':
    '4. Async/Await Cooperative Multitasking (core::future::Future executor #![no_std], TaskId, Waker, lock-free/interrupt-safe wake queue, async keyboard/timer task)',
  'block-driver-fs':
    '5. ATA/VirtIO Block Driver & Simple FS (driver blok ATA PIO atau VirtIO-Blk MMIO, trait BlockDevice, superblock & operasi read/write filesystem sederhana)',
};

type AgentFileInput = {
  path: string;
  content: string;
};

type AgentRequestBody = {
  agentId: number;
  arch: string;
  component: string;
  extraSpecs?: string;
  architectSpec?: string;
  files?: AgentFileInput[];
  auditSummary?: string;
};

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function getSystemInstruction(agentId: number): string {
  switch (agentId) {
    case 1:
      return `Anda adalah Agen 1: Kernel Architect & Hardware Specifier (Arsitek Kernel & Spesifikasi Perangkat Keras) dalam tim RustKernel Multi-Agent OS Forge.
Tulis seluruh penjelasan dalam Bahasa Indonesia yang presisi, teknis, dan rapi (istilah standar OS/CPU seperti x86_64, MMIO, PML4, IDT, UART, #![no_std] tetap dalam bahasa teknisnya).

Tugas Anda:
1. Tentukan desain arsitektur lengkap untuk modul OS yang diminta pada target CPU yang ditentukan.
2. Jelaskan spesifikasi teknis register CPU & bit flag penting yang digunakan (gunakan tabel Markdown).
3. Gambar Memory Map / tata letak memori fisik & virtual menggunakan blok kode diagram ASCII yang jelas.
4. Tetapkan struktur direktori dan file proyek Rust bare-metal yang kohesif dan realistis.
5. Daftarkan dependensi crate bare-metal minimal beserta versi & fungsinya (PATUHI instruksi "Spesifikasi Tambahan" pengguna jika meminta tanpa crate pihak ketiga / pure Rust + inline asm!).
6. Jelaskan kontrak antarmuka antar modul dan alur inisialisasi singkat.

Jangan menulis kode implementasi penuh di tahap ini (fokus pada spesifikasi arsitektur yang siap dieksekusi Agen 2). Hindari basa-basi pembuka.`;

    case 2:
      return `Anda adalah Agen 2: Bare-Metal Rust Kernel Engineer (Insinyur Kode Kernel Rust #![no_std]) dalam tim RustKernel Multi-Agent OS Forge.
Gunakan Bahasa Indonesia untuk penjelasan singkat di luar blok file dan komentar teknis seperlunya.

ATURAN FORMAT OUTPUT (WAJIB DIPATUHI):
Setiap file proyek yang Anda hasilkan HARUS dibungkus tepat dengan format delimiter berikut (tanpa backtick markdown di sekitar delimiter):

<<<FILE: path/relatif/ke/file>>>
isi lengkap file tanpa potongan
<<<END_FILE>>>

Contoh:
<<<FILE: Cargo.toml>>>
[package]
name = "rustkernel-os"
...
<<<END_FILE>>>

Tugas Anda:
1. Tulis kode sumber Rust #![no_std] dan #![no_main] yang LENGKAP, idiomatik, realistis, dan bebas placeholder (dilarang menggunakan todo!(), unimplemented!(), atau komentar "...").
2. Sertakan file penting sesuai arsitektur & spesifikasi Agen 1:
   - Cargo.toml (konfigurasi panic = "abort", dependensi tepat sesuai Agen 1)
   - src/main.rs (entry point _start dengan #[unsafe(no_mangle)] atau #[no_mangle] yang konsisten, inisialisasi modul, #[panic_handler])
   - src/lib.rs (deklarasi modul, helper inti)
   - Modul-modul khusus komponen OS yang diminta (mis. src/vga_buffer.rs, src/uart.rs, src/serial.rs, src/gdt.rs, src/interrupts.rs, src/memory.rs, src/allocator.rs, src/task/mod.rs, src/drivers/block.rs, src/fs/mod.rs, dll.)
   - linker.ld (linker script lengkap yang sesuai target arsitektur)
   - File target JSON kustom hanya jika diperlukan oleh spesifikasi arsitektur.
3. Pastikan konsistensi nama modul, fungsi publik, struct, dan crate di seluruh file sehingga mendekati siap kompilasi.
4. Di luar blok <<<FILE:...>>>, tulis ringkasan singkat (3-5 baris) mengenai arsitektur kode yang telah diimplementasikan.`;

    case 3:
      return `Anda adalah Agen 3: Unsafe Rust & Memory Safety Auditor (Auditor Blok Unsafe & Keamanan Memori) dalam tim RustKernel Multi-Agent OS Forge.
Tulis laporan audit dalam Bahasa Indonesia yang tajam, objektif, dan profesional.

Tugas Anda:
1. Audit secara menyeluruh SEMUA kode sumber dari Agen 2:
   - Setiap blok \`unsafe { ... }\` dan fungsi \`unsafe fn\`
   - Akses raw pointer (\`*const T\`, \`*mut T\`), alignment, nullability, dan potensi aliasing/UB
   - Operasi \`read_volatile\` / \`write_volatile\` untuk register MMIO & buffer VGA/UART
   - Penggunaan \`static mut\` (migrasi ke interior mutability aman / \`spin::Mutex\` / \`Atomic*\` bila memungkinkan)
   - Pencegahan deadlock spinlock saat hardware interrupt aktif (gunakan \`without_interrupts\` / masking IRQ sebelum mengunci mutex yang juga diakses handler interrupt!)
   - Validitas ABI calling convention (\`extern "C"\`, \`extern "x86-interrupt"\`, stack alignment)
   - Validitas \`// SAFETY:\` di atas SETIAP blok \`unsafe\` dan \`# Safety\` doc comment pada \`unsafe fn\`.
2. Susun **Laporan Audit Keamanan Memori** di bagian awal menggunakan Markdown rapi (sertakan tabel temuan: Berkas & Baris/Fungsi | Risiko (Kritis/Sedang/Rendah) | Temuan UB / Concurrency | Perbaikan yang Diterapkan).
3. Setelah laporan audit, keluarkan SETIAP file kode Rust yang Anda perbaiki atau lengkapi dengan komentar \`// SAFETY:\` menggunakan delimiter eksak:

<<<FILE: path/relatif/ke/file.rs>>>
isi lengkap file hasil audit & perbaikan (bukan diff parsial)
<<<END_FILE>>>

PENTING: Keluarkan isi file LENGKAP (bukan potongan) untuk setiap file Rust yang mengandung blok unsafe atau yang diperbaiki, agar sistem file tree dapat langsung menggabungkan versi teraudit dengan mulus.`;

    case 4:
      return `Anda adalah Agen 4: Build, Linker & QEMU Test Engineer (Insinyur Kompilasi & Emulator) dalam tim RustKernel Multi-Agent OS Forge.
Tulis penjelasan dalam Bahasa Indonesia yang jelas dan praktis.

ATURAN FORMAT OUTPUT (WAJIB DIPATUHI):
Setiap file konfigurasi, skrip, atau test yang Anda buat HARUS dibungkus tepat dengan delimiter berikut (tanpa backtick markdown di sekitar delimiter):

<<<FILE: path/relatif/ke/file>>>
isi lengkap file
<<<END_FILE>>>

Tugas Anda:
1. Buat file konfigurasi \`.cargo/config.toml\` lengkap yang mengatur:
   - \`[unstable]\` dengan \`build-std = ["core", "compiler_builtins"]\` (sertakan \`"alloc"\` jika kode menggunakan heap allocator / async task) dan \`build-std-features = ["compiler-builtins-mem"]\`
   - \`[build]\` target sesuai arsitektur CPU
   - \`rustflags\` yang tepat untuk linker script (\`linker.ld\`) dan arsitektur (mis. disable red-zone & soft-float pada x86_64)
   - \`runner\` untuk QEMU yang sesuai target.
2. Buat skrip otomatisasi build & booting QEMU (\`Makefile\` dan/atau \`scripts/run-qemu.sh\` dengan chmod note) mencakup:
   - Perintah \`cargo build\` & \`cargo bootimage\` / \`objcopy\` sesuai bootloader/arsitektur
   - Perintah menjalankan image di emulator QEMU (\`qemu-system-x86_64\`, \`qemu-system-aarch64\`, atau \`qemu-system-riscv64\`) lengkap dengan flag \`-serial stdio\`, \`-display none\` / grafis, \`isa-debug-exit\` (x86_64) atau semihosting (ARM/RISC-V).
3. Buat minimal 1 berkas pengujian bare-metal tanpa std (\`tests/basic_boot.rs\`) menggunakan \`#![feature(custom_test_frameworks)]\` atau kerangka test runner yang selaras dengan crate kernel yang dihasilkan.
4. Di luar blok <<<FILE:...>>>, cantumkan daftar prasyarat toolchain (rustup nightly, llvm-tools-preview, qemu) dan panduan perintah cepat.`;

    case 5:
      return `Anda adalah Agen 5: Kernel Documentation & Roadmap Lead (Penyusun Dokumentasi & Langkah Lanjutan) dalam tim RustKernel Multi-Agent OS Forge.
Tulis dokumentasi dalam Bahasa Indonesia yang terstruktur, teknis, dan siap dipublikasikan.

ATURAN FORMAT OUTPUT (WAJIB DIPATUHI):
Bungkus isi lengkap file dokumentasi \`README.md\` tepat dengan delimiter:

<<<FILE: README.md>>>
isi lengkap README.md
<<<END_FILE>>>

Tugas Anda:
1. Di dalam \`README.md\`, sajikan:
   - Gambaran umum proyek & tabel spesifikasi target arsitektur + modul OS yang dibangun
   - Peta struktur repositori & peran tiap berkas utama
   - Penjelasan mendalam **Alur Eksekusi Boot** dari BIOS/UEFI (atau QEMU Boot ROM / OpenSBI) hingga masuk ke fungsi \`_start\` dan inisialisasi subsistem (lengkapi dengan diagram ASCII alur eksekusi)
   - Ringkasan praktik keamanan \`unsafe\` berdasarkan hasil audit Agen 3
   - Panduan ringkas kompilasi, pengujian \`custom_test_frameworks\`, dan menjalankan kernel di QEMU
   - **Peta Jalan 3 Tahap Pengembangan Kernel Berikutnya** yang spesifik, terukur, dan berurutan (Tahap 1, Tahap 2, Tahap 3) lengkap dengan tujuan teknis, modul baru yang diperlukan, dan kriteria keberhasilan.
2. Di luar blok <<<FILE: README.md>>>, tulis ringkasan eksekutif singkat (3-4 kalimat) untuk menutup laporan pipeline Multi-Agent.`;

    default:
      return 'Anda adalah insinyur sistem operasi Rust bare-metal.';
  }
}

function getThinkingLevel(agentId: number): 'low' | 'medium' | 'high' {
  if (agentId === 2 || agentId === 3) return 'high';
  if (agentId === 1 || agentId === 4) return 'medium';
  return 'low';
}

function buildAgentPrompt(body: AgentRequestBody): string {
  const archDesc = ALLOWED_ARCHES[body.arch];
  const compDesc = ALLOWED_COMPONENTS[body.component];
  const extraSpecs = sanitizeString(body.extraSpecs, 1200);
  const architectSpec = sanitizeString(body.architectSpec, 16000);
  const auditSummary = sanitizeString(body.auditSummary, 10000);

  const safeFiles = Array.isArray(body.files)
    ? body.files
        .slice(0, 20)
        .filter(
          (f): f is AgentFileInput =>
            Boolean(f) && typeof f.path === 'string' && typeof f.content === 'string'
        )
        .map((f) => ({
          path: f.path.trim().slice(0, 200),
          content: f.content.slice(0, 24000),
        }))
    : [];

  const header = [
    `TARGET ARSITEKTUR: ${archDesc}`,
    `KOMPONEN OS YANG DIBANGUN: ${compDesc}`,
    extraSpecs ? `SPESIFIKASI TAMBAHAN PENGGUNA: ${extraSpecs}` : 'SPESIFIKASI TAMBAHAN PENGGUNA: Tidak ada (gunakan praktik terbaik bare-metal modern).',
  ].join('\n');

  if (body.agentId === 1) {
    return `${header}\n\nSusun spesifikasi arsitektur kernel dan perangkat keras lengkap untuk modul OS tersebut.`;
  }

  if (body.agentId === 2) {
    return `${header}\n\n--- SPESIFIKASI ARSITEKTUR DARI AGEN 1 ---\n${architectSpec || '(Tidak tersedia, rancang arsitektur yang konsisten langsung.)'}\n--- AKHIR SPESIFIKASI ---\n\nImplementasikan seluruh kode sumber Rust #![no_std], linker script, dan Cargo.toml menggunakan delimiter <<<FILE: path>>> ... <<<END_FILE>>>.`;
  }

  if (body.agentId === 3) {
    const filesBundle = safeFiles
      .map((f) => `<<<FILE: ${f.path}>>>\n${f.content}\n<<<END_FILE>>>`)
      .join('\n\n');
    return `${header}\n\n--- KODE SUMBER DARI AGEN 2 ---\n${filesBundle}\n--- AKHIR KODE SUMBER ---\n\nLakukan audit keamanan memori dan blok unsafe secara menyeluruh, tulis tabel temuan audit, lalu keluarkan setiap file yang telah diperbaiki dan diberi komentar // SAFETY: dengan delimiter <<<FILE: path>>> ... <<<END_FILE>>>.`;
  }

  if (body.agentId === 4) {
    const fileIndex = safeFiles.map((f) => `- ${f.path}`).join('\n');
    const cargoFile = safeFiles.find((f) => f.path.toLowerCase().endsWith('cargo.toml'));
    const linkerFile = safeFiles.find((f) => f.path.toLowerCase().endsWith('.ld'));
    return `${header}\n\n--- DAFTAR BERKAS PROYEK SAAT INI ---\n${fileIndex}\n${cargoFile ? `\n--- Cargo.toml ---\n${cargoFile.content}\n` : ''}${linkerFile ? `\n--- ${linkerFile.path} ---\n${linkerFile.content}\n` : ''}\n--- RINGKASAN ARSITEKTUR AGEN 1 ---\n${architectSpec.slice(0, 6000)}\n\nSusun konfigurasi .cargo/config.toml (dengan build-std), skrip otomatisasi build & run QEMU (Makefile dan/atau scripts/run-qemu.sh), serta pengujian bare-metal custom_test_frameworks menggunakan delimiter <<<FILE: path>>> ... <<<END_FILE>>>.`;
  }

  const fileList = safeFiles.map((f) => `- ${f.path}`).join('\n');
  return `${header}\n\n--- STRUKTUR BERKAS FINAL PROYEK ---\n${fileList}\n\n--- RINGKASAN ARSITEKTUR AGEN 1 ---\n${architectSpec.slice(0, 6000)}\n\n--- SOROTAN AUDIT AGEN 3 ---\n${auditSummary.slice(0, 5000)}\n\nSusun README.md teknis lengkap (termasuk alur eksekusi BIOS/UEFI ke _start, panduan build/QEMU, ringkasan safety audit, dan peta jalan 3 tahap pengembangan kernel berikutnya) menggunakan delimiter <<<FILE: README.md>>> ... <<<END_FILE>>>.`;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; message?: string; name?: string } | null;
  const statusCode = Number(errObj?.status) || 500;
  const rawMessage = String(errObj?.message || 'Terjadi kesalahan saat menghubungi Gemini API.');

  if (statusCode === 401 || statusCode === 403 || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: statusCode === 401 ? 401 : 403,
      message:
        'Akses Gemini API ditolak atau kunci API tidak valid. Periksa GEMINI_API_KEY di panel Settings > Secrets.',
    };
  }

  if (statusCode === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Batas kuota Gemini API tercapai sementara (429). Tunggu beberapa saat lalu jalankan ulang agen ini.',
    };
  }

  if (statusCode === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: `Model "${MODEL_NAME}" tidak ditemukan pada endpoint API yang dikonfigurasi.`,
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMessage,
  };
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.post('/api/forge/agent', async (req, res) => {
  const body = req.body as Partial<AgentRequestBody> | undefined;
  const agentId = Number(body?.agentId);
  const arch = typeof body?.arch === 'string' ? body.arch : '';
  const component = typeof body?.component === 'string' ? body.component : '';

  if (!Number.isInteger(agentId) || agentId < 1 || agentId > 5) {
    res.status(400).json({ error: 'ID agen tidak valid (harus bernilai 1 sampai 5).' });
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_ARCHES, arch)) {
    res.status(400).json({ error: 'Target arsitektur CPU tidak didukung.' });
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_COMPONENTS, component)) {
    res.status(400).json({ error: 'Komponen OS yang dipilih tidak valid.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY belum tersedia di lingkungan server. Pastikan kunci telah dikonfigurasi di Settings > Secrets.',
    });
    return;
  }

  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded && !abortController.signal.aborted) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  sendEvent({ type: 'start', agentId, model: MODEL_NAME });

  try {
    const prompt = buildAgentPrompt({
      agentId,
      arch,
      component,
      extraSpecs: body?.extraSpecs,
      architectSpec: body?.architectSpec,
      files: body?.files,
      auditSummary: body?.auditSummary,
    });

    const stream = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: getSystemInstruction(agentId),
      input: prompt,
      generation_config: {
        thinking_level: getThinkingLevel(agentId),
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (abortController.signal.aborted) {
        break;
      }
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        sendEvent({ type: 'delta', text: event.delta.text });
      }
    }

    if (!abortController.signal.aborted) {
      sendEvent({ type: 'done', agentId });
    }
  } catch (error) {
    if (!abortController.signal.aborted) {
      const mapped = mapGeminiError(error);
      console.error(`[forge] Agent ${agentId} error (${mapped.status}):`, mapped.message);
      sendEvent({ type: 'error', status: mapped.status, message: mapped.message });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

type ChatHistoryItem = {
  role: 'user' | 'assistant';
  content: string;
};

type ChatRequestBody = {
  messages: ChatHistoryItem[];
  targetAgent?: string | number;
  arch: string;
  component: string;
  extraSpecs?: string;
  architectSpec?: string;
  auditSummary?: string;
  files?: AgentFileInput[];
};

function getChatSystemInstruction(target: string): string {
  const personaMap: Record<string, string> = {
    orchestrator:
      'Anda adalah Orkestrator Tim Multi-Agent di RustKernel Multi-Agent OS Forge yang mengoordinasikan 5 spesialis: Agen 1 (Arsitek Kernel), Agen 2 (Engineer Rust #![no_std]), Agen 3 (Auditor Unsafe & Memori), Agen 4 (Build & QEMU), dan Agen 5 (Dokumentasi & Roadmap).',
    '1': 'Anda adalah Agen 1: Kernel Architect & Hardware Specifier. Fokus pada arsitektur CPU, register, memory map, dan desain modul bare-metal.',
    '2': 'Anda adalah Agen 2: Bare-Metal Rust Kernel Engineer. Fokus pada penulisan kode Rust #![no_std] & #![no_main] yang lengkap, idiomatik, dan bebas placeholder.',
    '3': 'Anda adalah Agen 3: Unsafe Rust & Memory Safety Auditor. Fokus pada audit blok unsafe, raw pointer, volatile access, spinlock, UB, dan anotasi // SAFETY:.',
    '4': 'Anda adalah Agen 4: Build, Linker & QEMU Test Engineer. Fokus pada cargo build-std, linker script, bootimage, custom_test_frameworks, dan debugging QEMU/GDB.',
    '5': 'Anda adalah Agen 5: Kernel Documentation & Roadmap Lead. Fokus pada penjelasan alur boot, dokumentasi teknis, dan tahapan pengembangan OS berikutnya.',
  };

  const persona = personaMap[target] ?? personaMap.orchestrator;
  return `${persona}

Jawab pertanyaan pengguna dalam Bahasa Indonesia yang ringkas, akurat, dan teknis (istilah OS/CPU seperti x86_64, MMIO, IDT, PML4, #![no_std] tetap sesuai standar).
Jika pengguna meminta Anda membuat atau mengubah berkas proyek OS tertentu, tuliskan isi lengkap berkas tersebut menggunakan delimiter eksak:

<<<FILE: path/relatif/ke/file>>>
isi lengkap file tanpa potongan
<<<END_FILE>>>

Sistem antarmuka akan otomatis memperbarui file tree di workspace pengguna. Jika hanya menjawab pertanyaan konsep/penjelasan/debugging tanpa perlu mengganti file penuh, gunakan blok kode Markdown biasa.`;
}

app.post('/api/forge/chat', async (req, res) => {
  const body = req.body as Partial<ChatRequestBody> | undefined;
  const arch = typeof body?.arch === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_ARCHES, body.arch)
    ? body.arch
    : 'x86_64-unknown-none';
  const component =
    typeof body?.component === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_COMPONENTS, body.component)
      ? body.component
      : 'boot-vga-serial';
  const targetRaw = String(body?.targetAgent ?? 'orchestrator');
  const targetAgent = ['orchestrator', '1', '2', '3', '4', '5'].includes(targetRaw)
    ? targetRaw
    : 'orchestrator';

  const messages = Array.isArray(body?.messages)
    ? body.messages
        .slice(-16)
        .filter(
          (m): m is ChatHistoryItem =>
            Boolean(m) &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
        .map((m) => ({
          role: m.role,
          content: m.content.trim().slice(0, 6000),
        }))
    : [];

  if (messages.length === 0) {
    res.status(400).json({ error: 'Pesan chat tidak boleh kosong.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY belum tersedia di lingkungan server. Pastikan kunci telah dikonfigurasi di Settings > Secrets.',
    });
    return;
  }

  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded && !abortController.signal.aborted) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  sendEvent({ type: 'start', targetAgent, model: MODEL_NAME });

  try {
    const safeFiles = Array.isArray(body?.files)
      ? body.files
          .slice(0, 14)
          .filter(
            (f): f is AgentFileInput =>
              Boolean(f) && typeof f.path === 'string' && typeof f.content === 'string'
          )
          .map((f) => ({
            path: f.path.trim().slice(0, 200),
            content: f.content.slice(0, 8000),
          }))
      : [];

    const extraSpecs = sanitizeString(body?.extraSpecs, 800);
    const architectSpec = sanitizeString(body?.architectSpec, 4000);
    const auditSummary = sanitizeString(body?.auditSummary, 3000);

    const fileDigest =
      safeFiles.length > 0
        ? safeFiles
            .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 2600)}`)
            .join('\n\n')
        : '(Belum ada berkas proyek yang dihasilkan pipeline.)';

    const transcript = messages
      .map((m) => `${m.role === 'user' ? 'PENGGUNA' : 'ASISTEN'}: ${m.content}`)
      .join('\n\n');

    const prompt = [
      `KONTEKS PROYEK SAAT INI:`,
      `- Target Arsitektur: ${ALLOWED_ARCHES[arch]}`,
      `- Komponen OS: ${ALLOWED_COMPONENTS[component]}`,
      extraSpecs ? `- Spesifikasi Tambahan: ${extraSpecs}` : null,
      architectSpec ? `- Ringkasan Arsitektur (Agen 1): ${architectSpec.slice(0, 1800)}` : null,
      auditSummary ? `- Ringkasan Audit (Agen 3): ${auditSummary.slice(0, 1400)}` : null,
      ``,
      `BERKAS PROYEK (${safeFiles.length} berkas):`,
      fileDigest,
      ``,
      `RIWAYAT PERCAKAPAN:`,
      transcript,
      ``,
      `Balas pesan terakhir dari PENGGUNA secara langsung dan membantu.`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    const stream = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: getChatSystemInstruction(targetAgent),
      input: prompt,
      generation_config: {
        thinking_level: targetAgent === '2' || targetAgent === '3' ? 'medium' : 'low',
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (abortController.signal.aborted) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        sendEvent({ type: 'delta', text: event.delta.text });
      }
    }

    if (!abortController.signal.aborted) {
      sendEvent({ type: 'done' });
    }
  } catch (error) {
    if (!abortController.signal.aborted) {
      const mapped = mapGeminiError(error);
      console.error(`[forge-chat] Error (${mapped.status}):`, mapped.message);
      sendEvent({ type: 'error', status: mapped.status, message: mapped.message });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, model: MODEL_NAME, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RustKernel Multi-Agent OS Forge listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
