# Perbaikan & Penyempurnaan KitaPDF-Desktop

## Penyempurnaan Terbaru
1. **Elektron & Keamanan Jendela (`main.js`)**
   - Tautan eksternal (`target="_blank"`, `mailto:`, `wa.me`) kini dibuka di browser default sistem (`shell.openExternal`), bukan jendela Electron baru.
   - Navigasi tidak sengaja akibat drop file di luar dropzone dicegah (`will-navigate` + global `dragover`/`drop` guard).
   - Ukuran jendela minimum disetel (`900x650`).

2. **Perbaikan Bug & Peningkatan Tool**
   - **Crop PDF (`crop.js`)**: Mengonversi margin dari milimeter ke PDF points (`72 / 25.4`) secara akurat serta memvalidasi batas margin terhadap ukuran halaman.
   - **Watermark (`watermark.js`)**: Teks watermark kini benar-benar terpusat di tengah halaman dengan skala font otomatis untuk teks panjang, plus pilihan opasitas.
   - **Page Numbers (`pagenumbers.js`)**: Perataan nomor halaman kini dihitung dari lebar teks, dilengkapi pilihan format (`1`, `1 / N`, `Page 1 of N`) dan posisi.
   - **E-Sign PDF (`esign.js`)**: Mencegah teks tanda tangan terpotong di tepi kanan, menambahkan stempel tanggal, dan pilihan halaman target.
   - **Split PDF (`split.js`)**: Menambahkan mode *Split every page into separate PDFs (ZIP)* selain ekstraksi rentang halaman.
   - **PDF to Text / Word / Excel / Markdown & Compare (`_util.js`, `pdf2*.js`, `compare.js`)**: Ekstraksi teks kini mempertahankan baris berdasarkan koordinat Y dan kolom berdasarkan jarak X (bukan digabung menjadi satu baris panjang). `Compare PDF` menghasilkan laporan diff baris per baris.
   - **AI Summary (`ai-summary.js`)**: Kini berfungsi penuh secara lokal (*extractive summary* 100% offline) serta mendukung opsi BYOK (Gemini / OpenAI API Key).
   - **Metadata & Sanitize (`metadata.js`)**: Menambahkan mode *Sanitize* untuk menghapus seluruh metadata tersembunyi.
   - **OCR PDF (`ocr.js`)**: Menambahkan pilihan bahasa (`eng`, `ind`, `eng+ind`), progress yang stabil, dan pembersihan memori canvas.
   - **Compress PDF & PDF to JPG**: Menambahkan `pdf.destroy()` dan pembersihan canvas agar hemat RAM pada PDF besar.
   - **Text/HTML to PDF (`main.js`)**: Editor teks langsung kini juga mendukung tombol *Load File* (`.txt`/`.html`).

3. **UI/UX & Dark Mode**
   - Mengganti seluruh `alert()` dengan notifikasi toast non-blocking.
   - Dark mode kini persisten (`localStorage`), ikon tombol berubah (`🌙`/`☀️`), dan seluruh panel/modal/kartu hasil memiliki styling `dark:` yang konsisten.
   - Daftar file menampilkan jumlah halaman PDF secara otomatis, serta memvalidasi tipe file sebelum diproses.
   - Membersihkan file sampah OS (`src/libs/desktop.ini`) dan memperbarui `.gitignore`.
