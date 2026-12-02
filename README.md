# PetCare Connect — Platform Layanan Hewan Peliharaan Kota Tegal

Aplikasi web full-stack responsif berdasarkan **PRD PetCare Connect Versi 1.0** yang mempertemukan pemilik hewan peliharaan di Kota Tegal dan sekitarnya dengan penyedia layanan terverifikasi (dokter hewan & klinik, jasa grooming, serta penitipan hewan).

## Teknologi
- **Frontend**: Vue 3 + Vue Router + Tailwind CSS v4 + Vite (`client/`)
- **Backend**: Node.js + Express REST API (`server/`)
- **Database**: SQLite lokal bawaan Node.js (`node:sqlite`, tanpa setup tambahan; skema SQL relasional siap migrasi ke PostgreSQL)
- **Keamanan & Privasi (UU No. 27 Tahun 2022)**: Hash kata sandi `scrypt`, enkripsi data kontak WhatsApp `AES-256-GCM`, persetujuan data pribadi eksplisit (F-02), dan penghapusan akun/data atas permintaan (F-17)
- **Pembayaran**: Midtrans Snap Mode Simulasi Interaktif (siap sambung ke `MIDTRANS_SERVER_KEY` di `.env`) dengan pemotongan komisi **10%** & biaya PG **1,5%**
- **Pengingat & Notifikasi**: Cron job idempotent **H-3 & H-1** dengan rantai fallback **WhatsApp → Email → Tautan Konfirmasi Langsung (`/konfirmasi/:kode`)**

## Cara Menjalankan

### 1. Mode Produksi (Satu Perintah — disarankan untuk demo)
```bash
npm run build
npm start
```
Buka browser di **http://localhost:3001**

### 2. Mode Pengembangan (Hot Reload Frontend + Backend)
```bash
npm run dev
```
- Frontend Vite: **http://localhost:5173**
- Backend API: **http://localhost:3001**

### 3. Menjalankan Pengujian Otomatis Kriteria PRD
```bash
npm run test:api
```

### 4. Reset & Isi Ulang Data Pilot Kota Tegal
```bash
npm run seed
```

## Akun Uji Coba (Tersedia Juga di Menu "Akun Demo")
| Peran | Email | Kata Sandi | Keterangan |
|---|---|---|---|
| Pemilik Hewan | `nabila@petcare.id` | `petcare123` | 2 hewan (Mochi & Boba), jadwal vaksin H-1 & H-3 aktif |
| Mitra Klinik (Terverifikasi) | `klinik@petcare.id` | `petcare123` | Klinik Hewan Bahari Vet Tegal (Tegal Timur) |
| Mitra Grooming (Terverifikasi) | `grooming@petcare.id` | `petcare123` | Paws & Bubbles Grooming Tegal (Tegal Barat) |
| Mitra Penitipan (Terverifikasi) | `hotel@petcare.id` | `petcare123` | Rumah Meong & Paw Hotel Slawi (6 kandang) |
| Mitra Pending (Uji F-10) | `pending@petcare.id` | `petcare123` | Klinik Satwa Margadana (tersembunyi sebelum diverifikasi Admin) |
| Admin Platform | `admin@petcare.id` | `admin123` | Verifikasi mitra, komisi 10%, BEP tracker, uji fallback WA/Email |
