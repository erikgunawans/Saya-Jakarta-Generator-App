# Generator 5 Abad Jakarta

Buat poster kampanye dan potret warga dari foto prasetel, unggahan sendiri, atau foto buatan AI. Pratinjau dan ekspor gambar berjalan di peramban.

## Menjalankan aplikasi

Proyek ini telah diuji dengan Bun 1.4 dan Node.js 24. Dari direktori proyek, jalankan perintah berikut.

```sh
bun install --frozen-lockfile
bun run dev
```

Buka [http://localhost:3000](http://localhost:3000). Server Express menjalankan editor Vite dan menyediakan API pada alamat yang sama. Gunakan variabel lingkungan `PORT` jika ingin memakai port lain.

Untuk memeriksa TypeScript dan membuat hasil produksi di `dist/`, jalankan kedua perintah berikut.

```sh
bun run lint
bun run build
```

Setelah build selesai, jalankan `NODE_ENV=production bun run start` untuk menyajikan editor dan API dari server lokal.

## Membuat materi kampanye

| Mode | Penggunaan |
| --- | --- |
| Saya … Jakarta | Pilih tata letak potret atau lanskap, atur foto, lalu lengkapi kalimat “Saya … Jakarta.” Penghitung kata mencakup kata pembuka dan penutup. |
| 5 Abad Jakarta | Buat materi media sosial, cetak, atau acara. Pilih templat tangan, ukuran, bahasa logo, dan sistem ko-branding, lalu tambahkan judul atau teks pendamping. |
| Ekspresi pribadi / Saya Jakarta | Gaya A mengisi siluet tangan dengan potret. Gaya B memisahkan orang dari latar dan menampilkan kepala di atas siluet. Tulis keterangan sendiri atau pilih **Harapan saya untuk Jakarta**, lalu salin keterangan beserta tagarnya. |

Pilih **Unduh PNG** atau **Unduh JPG** untuk menyimpan gambar pada ukuran format yang dipilih. Foto unggahan dapat berupa JPG, PNG, atau WebP.

### Ekspor banyak gambar

Panel ekspor CSV menerima tata letak Saya … Jakarta dan 5 Abad Jakarta. Pilih **Unduh contoh CSV**, lalu isi satu baris per gambar. Empat kolom wajibnya adalah `photo_file`, `caption`, `layout`, dan `scheme`. Nama foto dapat merujuk ke berkas yang ikut diunggah atau ke foto prasetel.

```csv
photo_file,caption,layout,scheme
ojol-warga.jpg,Saya ikut merawat Jakarta.,L1,C1
petugas-mrt.jpg,Jakarta bergerak bersama,IG_FEED,WHITE-BLUE
```

Periksa status dan pratinjau baris, lalu pilih **Unduh ZIP** untuk mengemas hasil PNG. Tersedia pilihan ekspor 2× untuk arsip ZIP.

## Fitur AI opsional

Untuk membuat teks atau foto, menerjemahkan naskah, dan menganalisis foto, isi `GEMINI_API_KEY` pada lingkungan server atau berkas `.env` di direktori proyek. Gunakan [.env.example](.env.example) sebagai acuan, lalu mulai ulang server.

Di tab **Generator foto AI**, pilih salah satu dari enam pilar fotografi (Kota Jakarta, Transportasi, Landmark, Manusia, Makanan, atau Budaya). Tambahkan detail suasana atau subjek jika perlu, lalu pilih **Buat foto**.

Generator foto mencoba Imagen terlebih dahulu dan dapat beralih ke Gemini Flash Image ketika model pertama tidak tersedia. Untuk memakai Imagen melalui Vertex AI, siapkan kredensial Google Application Default Credentials serta akses model untuk proyek dan region, lalu atur `GOOGLE_GENAI_USE_VERTEXAI=true`, `GOOGLE_CLOUD_PROJECT`, dan `GOOGLE_CLOUD_LOCATION`.

Tanpa layanan AI, jalankan server lokal, pilih foto dari galeri atau perangkat, lalu tulis teks dan ekspor gambar seperti biasa. Gaya B pada mode Ekspresi pribadi memakai model segmentasi potret yang disertakan dalam aplikasi. Jika pemisahan gagal, coba foto dengan latar lebih sederhana atau unggah PNG berisi subjek berlatar transparan.
