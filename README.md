# SafeSteps AI - Asisten Evakuasi Gempa Berbasis GPS & PWA Offline

**SafeSteps AI** adalah aplikasi web kesiapsiagaan dan respons darurat gempa bumi berbasis GPS otomatis, data real-time BMKG, Google Gemini 2.5 Flash, serta dukungan **Offline-First PWA** agar tetap dapat dibuka tanpa sinyal internet saat bencana terjadi.

---

## Fitur Utama

- **Deteksi Bahaya Otomatis Berbasis GPS (Zero Input)**: Meminta akses GPS perangkat untuk langsung menghitung jarak (*Haversine*) dan arah dari pusat gempa BMKG serta menentukan level risiko (**BAHAYA**, **WASPADA**, atau **AMAN**) tanpa pengguna perlu mengetik saat darurat.
- **Integrasi Real-time BMKG**: Mengambil data gempa terkini otomatis dari API TEWS BMKG dan menyimpan snapshot lokal di perangkat sebagai cadangan offline.
- **Panduan Cerdas Gemini 2.5 Flash (Hemat Token)**: Menghasilkan judul, ringkasan, dan 3 langkah aksi spesifik berbasis jarak GPS, potensi tsunami, serta penyesuaian cepat 1 ketuk (jenis bangunan, lansia, bayi/balita) dengan caching lokal.
- **Mode Offline-First (PWA + Service Worker)**:
  - Dapat di-install ke layar utama HP/browser dan tetap terbuka tanpa sinyal internet.
  - Dilengkapi **Protokol Darurat Offline Standar BNPB** (termasuk aturan tsunami 20-20-20) dan tombol cepat *Guncangan Terasa Sekarang!*.
  - **Peluit Darurat SOS 3000 Hz** berbasis Web Audio API (100% offline) untuk sinyal pertolongan.
  - **Checklist Tas Siaga Bencana** tersimpan otomatis di `localStorage` tanpa database eksternal.
- **Dicoding Compliance**: Menyertakan meta-tag verifikasi untuk penyerahan proyek IDCamp.

---

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router + PWA Manifest & Service Worker)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **AI Model**: [Google Gemini 2.5 Flash](https://aistudio.google.com/)
- **Source Data**: [BMKG DataMKG API](https://data.bmkg.go.id/)
- **Icons**: [Lucide React](https://lucide.dev/)

---

## Memulai (Getting Started)

### 1. Persiapan Environment
Salin file `.env.example` menjadi `.env.local` dan masukkan API Key Gemini Anda:

```bash
cp .env.example .env.local
```

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### 2. Instalasi Dependensi
```bash
npm install
```

### 3. Menjalankan Server Development
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000) di browser Anda dan izinkan akses GPS.

---

## Struktur Proyek

- `src/app/page.tsx`: Dashboard utama (Urgent GPS Gate, Auto Threat Banner, AI/Offline Guide, Checklist Tas Siaga, Peluit SOS).
- `src/app/api/ai/route.ts`: Endpoint API Gemini 2.5 Flash yang hemat token dan sadar jarak (*distance-aware*).
- `src/app/manifest.ts` & `public/sw.js`: Konfigurasi Web App Manifest dan Service Worker untuk dukungan akses tanpa sinyal (PWA).
- `src/lib/geo.ts`: Perhitungan jarak Haversine, arah mata angin, dan evaluasi level bahaya.
- `src/lib/offline-guide.ts`: Mesin protokol darurat offline standar BNPB/BMKG.
- `src/types`: Definisi tipe TypeScript untuk data BMKG dan AI.

---

## Lisensi
Proyek ini dilisensikan di bawah MIT License.
