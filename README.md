# Lapangan

Gabungan aplikasi Ceklist Pekerjaan dan Dokumentasi Foto, dengan peta foto.

- `index.html` - Daftar proyek (folder)
- `ceklist.html` - Ceklist per proyek (export PDF/ZIP)
- `dokumentasi.html` - Dokumentasi foto per proyek
- `peta.html` - Peta semua foto yang punya koordinat

Semua data tersimpan di HP (IndexedDB). Upload semua file ke repo, lalu aktifkan
Settings > Pages > branch `main`.

Catatan iPhone: saat memilih foto dari galeri, ketuk **Opsi** dan aktifkan **Lokasi**,
agar koordinat ikut terbawa.

- `sync.js`, `peerjs.min.js` - Sinkron antarperangkat dalam satu WiFi (kode 6 huruf/angka)
- `laptop.css` - Tampilan laptop (layar 1000px ke atas)
