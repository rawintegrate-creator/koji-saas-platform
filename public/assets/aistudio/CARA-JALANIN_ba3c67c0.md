# Koji Space — Back Office (Standalone)

Aplikasi back office Koji Space yang dipisah dari projekt storefront, siap di-import ke Google AI Studio.

## Isi

- Back office lengkap: Operations Command Center, POS Kasir, KDS (dapur), Warehouse/Resep, Growth Flywheel, Marketing, CRM, Attendance, Audit Log, Service Request.
- `server.ts` — Express server: API proses PNG menu (`/api/products/process-png`), QR WiFi (`/api/settings/wifi-qr`), serve `dist/` di production.
- `firestore.rules` — aturan keamanan Firestore (sama dengan projekt asli).
- `preview.html` — harness dev untuk melihat UI tanpa login (data contoh).

## Cara menjalankan

```bash
bun install
bun run dev        # server + Vite di http://localhost:3000
```

Production:

```bash
bun run build      # output ke dist/
bun start          # serve dist + API di http://localhost:3000
```

## Login

- Buka `http://localhost:3000`, klik **Masuk dengan Google**.
- Akun owner (bootstrap): `adhibbagusnf009@gmail.com` — otomatis dapat akses penuh.
- Staf lain: tambahkan dokumen di `admins/{uid}` dengan `active: true` dan `role`.

## Catatan Firebase

1. **Authorized domains**: pastikan `localhost` dan `127.0.0.1` ada di Firebase Console → Authentication → Settings → Authorized domains (biasanya sudah ada).
2. Konfigurasi Firebase dibaca dari `firebase-applet-config.json` (sudah disertakan, projectId sama dengan projekt asli — data produk/pesanan langsung tersambung).
3. `AI_GATEWAY_ENC_KEY` (opsional, untuk server): lihat `.env.example`.

## Catatan AI Studio

- `node_modules` tidak disertakan — jalankan `bun install` (atau `npm install` setelah `bun install --lockfile-only` gagal, gunakan `--legacy-peer-deps`) setelah di-import.
- `dist/` adalah hasil build lama, bisa dihapus dan di-generate ulang dengan `bun run build`.
- `preview.html?mode=backoffice` hanya untuk dev, tidak dipakai di production.
