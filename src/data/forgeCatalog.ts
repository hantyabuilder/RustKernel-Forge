import type {
  AgentId,
  AgentMeta,
  AgentRunState,
  OsComponentOption,
  TargetArchOption,
} from '../types/forge.ts';

export const TARGET_ARCHITECTURES: TargetArchOption[] = [
  {
    id: 'x86_64-unknown-none',
    label: 'x86_64-unknown-none',
    qemuBinary: 'qemu-system-x86_64',
    firmwareNote: 'BIOS / UEFI Long Mode (64-bit)',
    abiNote: 'System V AMD64, x86-interrupt, Port I/O & MMIO',
  },
  {
    id: 'aarch64-unknown-none',
    label: 'aarch64-unknown-none',
    qemuBinary: 'qemu-system-aarch64',
    firmwareNote: 'QEMU virt machine · EL1 Exception Level',
    abiNote: 'AAPCS64, PL011 UART MMIO, GICv2/v3',
  },
  {
    id: 'riscv64gc-unknown-none-elf',
    label: 'riscv64gc-unknown-none-elf',
    qemuBinary: 'qemu-system-riscv64',
    firmwareNote: 'OpenSBI · Supervisor Mode (S-Mode)',
    abiNote: 'LP64D, NS16550A UART MMIO, CLINT/PLIC',
  },
];

export const OS_COMPONENTS: OsComponentOption[] = [
  {
    id: 'boot-vga-serial',
    index: 1,
    label: 'Minimal Bootable Kernel + VGA/Serial Output',
    shortLabel: 'Boot & VGA/Serial',
    description:
      'Entry point _start, panic handler, driver teks VGA 0xB8000 / UART serial MMIO, dan formatting macro.',
    keyModules: ['src/main.rs', 'src/lib.rs', 'src/vga_buffer.rs / src/uart.rs', 'linker.ld'],
  },
  {
    id: 'exceptions-idt',
    index: 2,
    label: 'CPU Exceptions & Hardware Interrupts IDT',
    shortLabel: 'Exceptions & IDT',
    description:
      'Tabel deskriptor (GDT/TSS/IDT atau VBAR/stvec), handler page fault/double fault, timer PIT/CLINT, dan keyboard.',
    keyModules: ['src/gdt.rs', 'src/interrupts.rs', 'src/pic.rs / src/gic.rs', 'src/main.rs'],
  },
  {
    id: 'paging-heap',
    index: 3,
    label: 'Virtual Memory Paging & Heap Allocator',
    shortLabel: 'Paging & Heap',
    description:
      'Page table multi-level (PML4/Sv39/4-level ARM), frame allocator fisik, serta GlobalAlloc heap (linked-list / bump).',
    keyModules: ['src/memory.rs', 'src/allocator.rs', 'src/allocator/linked_list.rs', 'src/lib.rs'],
  },
  {
    id: 'async-multitasking',
    index: 4,
    label: 'Async/Await Cooperative Multitasking',
    shortLabel: 'Async Multitasking',
    description:
      'Executor kooperatif #![no_std] berbasis core::future::Future, TaskId, Waker, antrean bebas alokasi/lock, dan timer tick.',
    keyModules: ['src/task/mod.rs', 'src/task/executor.rs', 'src/task/keyboard.rs', 'src/main.rs'],
  },
  {
    id: 'block-driver-fs',
    index: 5,
    label: 'ATA/VirtIO Block Driver & Simple FS',
    shortLabel: 'Block Driver & VFS',
    description:
      'Driver penyimpanan blok (ATA PIO / VirtIO-Blk MMIO), abstraksi trait BlockDevice, dan sistem berkas in-memory/sederhana.',
    keyModules: ['src/drivers/block.rs', 'src/fs/mod.rs', 'src/fs/superblock.rs', 'src/main.rs'],
  },
];

export const AGENT_PIPELINE: AgentMeta[] = [
  {
    id: 1,
    shortName: 'Arsitek',
    title: 'Kernel Architect & Hardware Specifier',
    role: 'Arsitek Kernel & Spesifikasi Perangkat Keras',
    summary:
      'Merancang peta memori, register CPU, struktur modul Rust, dan dependensi crate bare-metal minimal.',
    outputLabel: 'Spesifikasi Arsitektur',
  },
  {
    id: 2,
    shortName: 'Engineer',
    title: 'Bare-Metal Rust Kernel Engineer',
    role: 'Insinyur Kode Kernel Rust',
    summary:
      'Menulis kode sumber Rust #![no_std] & #![no_main] lengkap, panic_handler, linker script, dan Cargo.toml.',
    outputLabel: 'Kode Sumber Awal',
  },
  {
    id: 3,
    shortName: 'Auditor',
    title: 'Unsafe Rust & Memory Safety Auditor',
    role: 'Auditor Blok Unsafe & Keamanan Memori',
    summary:
      'Mengaudit blok unsafe, raw pointer, volatile access, spinlock, UB, dan menambahkan anotasi // SAFETY:.',
    outputLabel: 'Laporan Audit & Patch',
  },
  {
    id: 4,
    shortName: 'Build & QEMU',
    title: 'Build, Linker & QEMU Test Engineer',
    role: 'Insinyur Kompilasi & Emulator',
    summary:
      'Menyiapkan .cargo/config.toml (build-std), skrip build bootimage, custom_test_frameworks, dan perintah QEMU.',
    outputLabel: 'Build, Skrip & Uji',
  },
  {
    id: 5,
    shortName: 'Dokumentasi',
    title: 'Kernel Documentation & Roadmap Lead',
    role: 'Penyusun Dokumentasi & Langkah Lanjutan',
    summary:
      'Menyusun README.md teknis, diagram alur boot menuju _start, dan peta jalan 3 tahap berikutnya.',
    outputLabel: 'README & Roadmap',
  },
];

export function createInitialAgentsState(): Record<AgentId, AgentRunState> {
  const makeIdle = (id: AgentId): AgentRunState => ({
    id,
    status: 'idle',
    rawOutput: '',
    proseOutput: '',
    filePaths: [],
    errorMessage: null,
    startedAt: null,
    completedAt: null,
    elapsedMs: null,
  });

  return {
    1: makeIdle(1),
    2: makeIdle(2),
    3: makeIdle(3),
    4: makeIdle(4),
    5: makeIdle(5),
  };
}

export const EXTRA_SPEC_PRESETS: string[] = [
  'Gunakan bootloader UEFI v0.11 dengan framebuffer/serial',
  'Pure Rust + inline asm! tanpa crate pihak ketiga (hanya core)',
  'Sertakan spinlock aman terhadap interrupt (without_interrupts)',
  'Siapkan dukungan logging serial COM1 / UART untuk debugging QEMU',
];
