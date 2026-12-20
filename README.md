# RustKernel Multi-Agent OS Forge

**RustKernel Multi-Agent OS Forge** adalah aplikasi web interaktif berbasis AI yang mengorkestrasi tim **5 Agen AI spesialis** untuk merancang, menulis kode bare-metal Rust (`#![no_std]` & `#![no_main]`), mengaudit keamanan blok `unsafe`, menyiapkan skrip kompilasi/booting QEMU, serta menyusun dokumentasi teknis untuk membangun komponen Sistem Operasi (OS) dari nol.

Aplikasi ini juga dilengkapi **Chatbox AI Kernel** yang terpasang langsung di halaman utama untuk berdiskusi dengan Orkestrator maupun agen spesialis tertentu, serta memperbarui berkas proyek OS secara langsung melalui percakapan.

---

## Fitur Utama

1. **Orkestrasi Pipeline 5 Agen AI Spesialis (Streaming SSE)**
   - **Agen 01 — Kernel Architect & Hardware Specifier**: Merancang peta memori, register CPU, struktur modul Rust, dan dependensi crate bare-metal minimal.
   - **Agen 02 — Bare-Metal Rust Kernel Engineer**: Menulis kode sumber Rust `#![no_std]` & `#![no_main]` lengkap beserta `#[panic_handler]`, `Cargo.toml`, dan `linker.ld`.
   - **Agen 03 — Unsafe Rust & Memory Safety Auditor**: Mengaudit blok `unsafe`, raw pointer, operasi volatile, potensi data race/deadlock pada spinlock, serta menambahkan komentar `// SAFETY:` dan memperbaiki kode.
   - **Agen 04 — Build, Linker & QEMU Test Engineer**: Menyiapkan `.cargo/config.toml` (`build-std`), skrip build & run QEMU, serta pengujian bare-metal (`custom_test_frameworks`).
   - **Agen 05 — Kernel Documentation & Roadmap Lead**: Menyusun `README.md` teknis proyek OS, alur eksekusi dari BIOS/UEFI/OpenSBI ke `_start`, dan peta jalan 3 tahap pengembangan berikutnya.

2. **Target Arsitektur & Komponen OS Fleksibel**
   - **Target Arsitektur CPU**:
     - `x86_64-unknown-none`
     - `aarch64-unknown-none`
     - `riscv64gc-unknown-none-elf`
   - **Komponen OS**:
     1. Minimal Bootable Kernel + VGA/Serial Output
     2. CPU Exceptions & Hardware Interrupts IDT
     3. Virtual Memory Paging & Heap Allocator
     4. Async/Await Cooperative Multitasking
     5. ATA/VirtIO Block Driver & Simple FS
   - Mendukung **Spesifikasi Tambahan** opsional (beserta preset cepat seperti UEFI bootloader v0.11 atau pure Rust tanpa crate eksternal).

3. **Chatbox AI Kernel di Halaman Utama**
   - Pilih lawan bicara secara dinamis: **Orkestrator** atau langsung ke salah satu dari 5 agen (`01`–`05`).
   - Mendukung konteks penuh proyek (target arsitektur, spesifikasi Agen 1, ringkasan audit Agen 3, serta isi berkas proyek saat ini).
   - Jika agen menghasilkan atau memodifikasi berkas dalam format `<<<FILE: path>>> ... <<<END_FILE>>>`, berkas akan otomatis digabungkan ke file tree proyek.

4. **Eksplorasi Kode, Audit Diff & Ekspor**
   - Struktur folder proyek (file tree) dengan pencarian berkas.
   - Code viewer dengan syntax highlighting khusus Rust bare-metal (menandai kata kunci `unsafe` dan komentar `// SAFETY:`).
   - Perbandingan **Teraudit / Awal / Diff** untuk berkas yang telah diperbaiki oleh Agen 3.
   - Tombol **Salin Semua Kode**, salin per berkas, serta unduh paket proyek dalam format **`.md`** atau **`.txt`**.
   - **Riwayat Build Lokal** otomatis tersimpan di `localStorage` browser (hingga 8 sesi terakhir).

---

## Teknologi yang Digunakan

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend**: Express 4 (`server.ts`) dengan Server-Sent Events (SSE)
- **AI SDK**: `@google/genai` (Interactions API `ai.interactions.create`, model `gemini-helium`)

---

## Struktur Direktori Aplikasi

```text
.
├── server.ts                        # Server Express + endpoint SSE Gemini API + middleware Vite
├── index.html                       # Entry HTML & font (Plus Jakarta Sans, JetBrains Mono)
├── package.json                     # Konfigurasi skrip & dependensi
├── .env.example                     # Contoh variabel lingkungan
├── src/
│   ├── main.tsx                     # Root render React
│   ├── App.tsx                      # Orkestrator pipeline, chatbox, state workspace & ekspor
│   ├── index.css                    # Token tema Tailwind CSS v4 (dark slate + Rust orange)
│   ├── types/
│   │   └── forge.ts                 # Definisi tipe TypeScript aplikasi
│   ├── data/
│   │   └── forgeCatalog.ts          # Katalog arsitektur, komponen OS, 5 agen & preset
│   ├── utils/
│   │   ├── fileParser.ts            # Parser delimiter <<<FILE:...>>> & pembangun file tree
│   │   ├── exportBundle.ts          # Formatter ekspor .md/.txt & komputasi line diff
│   │   └── syntaxHighlight.ts       # Tokenizer syntax highlighting (Rust, TOML, LD, Shell)
│   └── components/
│       ├── ConfigSidebar.tsx        # Panel konfigurasi kernel (sisi kiri)
│       ├── PipelineStepper.tsx      # Visualisasi stepper real-time 5 agen (bagian atas)
│       ├── AgentInspector.tsx       # Inspektor laporan tiap agen & tombol retry tahap
│       ├── CodeExplorerPanel.tsx    # File tree, code viewer, diff & kontrol ekspor
│       ├── ForgeChatBox.tsx         # Chatbox AI multi-agent di halaman utama
│       ├── HistoryDrawer.tsx        # Laci riwayat build lokal (localStorage)
│       └── MarkdownView.tsx         # Renderer Markdown aman berbasis React
```

---

## Prasyarat

- **Node.js** versi 20 atau lebih baru (disarankan **Node.js 22+** jika menjalankan `npm start` langsung pada `server.ts`)
- **npm** (bawaan Node.js)
- **Kunci Gemini API** (`GEMINI_API_KEY`)

---

## Cara Instalasi & Menjalankan Secara Lokal

1. **Instal dependensi**
   ```bash
   npm install
   ```

2. **Konfigurasi variabel lingkungan**
   Salin `.env.example` menjadi `.env`, lalu isi `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
   Contoh isi `.env`:
   ```env
   GEMINI_API_KEY="MASUKKAN_GEMINI_API_KEY_ANDA"
   APP_URL="http://localhost:3000"
   ```

3. **Jalankan mode pengembangan (development)**
   ```bash
   npm run dev
   ```
   Server Express beserta Vite middleware akan berjalan di:
   ```text
   http://localhost:3000
   ```

4. **Pemeriksaan tipe & build produksi**
   ```bash
   npm run lint
   npm run build
   ```
   Untuk menjalankan hasil build dalam mode produksi:
   ```bash
   NODE_ENV=production npm start
   ```
   *(Catatan: Jika versi Node.js Anda belum mendukung eksekusi TypeScript langsung pada `node server.ts`, gunakan `NODE_ENV=production npx tsx server.ts`.)*

---

## Endpoint API Backend

| Endpoint | Metode | Fungsi |
| :--- | :--- | :--- |
| `/api/forge/agent` | `POST` | Menjalankan 1 tahap agen (`agentId: 1..5`) dengan respons streaming SSE. |
| `/api/forge/chat` | `POST` | Menangani percakapan multi-turn streaming pada **Chatbox AI Kernel** dengan konteks proyek & dukungan pembaruan berkas. |
| `/api/health` | `GET` | Pemeriksaan status server, nama model aktif, dan ketersediaan `GEMINI_API_KEY`. |

---

## Menjalankan Proyek OS Hasil Generate di Komputer Lokal (Opsional)

Aplikasi ini menghasilkan paket kode sumber Rust bare-metal. Jika Anda ingin mengompilasi dan mem-boot kernel hasil generate secara lokal di emulator QEMU, siapkan toolchain berikut:

```bash
# 1. Toolchain Rust nightly & komponen bare-metal
rustup toolchain install nightly
rustup default nightly
rustup component add rust-src llvm-tools-preview

# 2. Target sesuai pilihan di aplikasi (pilih salah satu)
rustup target add x86_64-unknown-none
rustup target add aarch64-unknown-none
rustup target add riscv64gc-unknown-none-elf

# 3. Bootimage (untuk proyek x86_64 berbasis crate bootloader)
cargo install bootimage
```

Pastikan **QEMU** (`qemu-system-x86_64`, `qemu-system-aarch64`, atau `qemu-system-riscv64`) juga sudah terpasang di sistem Anda, lalu ikuti perintah build & run yang dihasilkan oleh **Agen 04** dan `README.md` dari **Agen 05**.

---

## Pemecahan Masalah Umum

- **Error `GEMINI_API_KEY belum tersedia` / `403 API_KEY_INVALID`**:
  - Di lingkungan AI Studio: periksa dan aktifkan `GEMINI_API_KEY` di panel **Settings > Secrets**.
  - Di lokal: pastikan file `.env` berada di root proyek dan berisi `GEMINI_API_KEY` yang valid.
- **Error `429 RESOURCE_EXHAUSTED`**:
  - Kuota API sementara tercapai. Tunggu beberapa saat lalu klik tombol **Jalankan Ulang** pada tahap agen yang gagal tanpa perlu mengulang tahap sebelumnya yang sudah selesai.
