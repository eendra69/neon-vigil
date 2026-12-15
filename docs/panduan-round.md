# Neon Vigil — Panduan langkah setiap round

Dec 15, 2026

## Satu round dalam 3 fase

Setiap round (giliran) di Neon Vigil berjalan dalam tiga fase yang selalu sama: kota diserang, kamu beraksi, lalu kamu mengambil tangan baru. Mode solo: semua efek "each player" dan "each other player" dari Villain, Mastermind, dan Tactic berlaku untukmu.

| Fase | Siapa yang menjalankan | Isi singkat |
| --- | --- | --- |
| 1. Serangan kota | Otomatis | Kartu teratas Villain Deck dibuka dan efeknya terjadi |
| 2. Aksi | Kamu | Mainkan Hero, lalu pakai Attack dan Recruit untuk bertarung dan merekrut |
| 3. Akhir giliran | Tombol End Turn | Buang semua kartu, ambil 6 kartu baru |

**Tujuan:** kalahkan Mastermind 4 kali (sekali per Tactic). Saat Tactic terakhir diambil, kamu menang.

**Kalah** jika syarat "Evil Wins" dari Scheme terpenuhi. Hasilnya seri (Stalemate) jika Villain Deck atau Hero Deck habis; game berakhir di akhir giliran itu.

## Fase 1 — Serangan kota (otomatis)

Di awal giliran, kartu teratas Villain Deck dibuka. Jenis kartunya menentukan apa yang terjadi. Kalau muncul pilihan, game menampilkan prompt dan menunggu jawabanmu.

| Kartu yang muncul | Yang terjadi |
| --- | --- |
| Villain | Masuk ke Sewers dan mendorong Villain lain satu langkah ke arah Bridge. Lalu Ambush-nya (jika ada) berjalan. |
| Bystander | Ditawan Villain yang paling dekat ke Sewers. Jika kota kosong, Mastermind yang menawannya. |
| Master Strike | Masuk KO pile, lalu efek Master Strike milik Mastermind berjalan. |
| Scheme Twist | Efek Twist dari Scheme berjalan. |

**Jika kota penuh,** Villain di Bridge kabur (escape). Urutannya:

1. Pilih satu Hero di HQ dengan cost 6 atau kurang; Hero itu di-KO.
2. Jika Villain itu membawa Bystander, buang 1 kartu dari tangan (berapa pun Bystander-nya).
3. Efek Escape Villain itu berjalan.
4. Baru setelah itu Ambush Villain yang baru masuk.

**Aturan khusus solo:**

- Giliran pertama: 2 Henchmen masuk kota satu per satu sebelum kartu pertama dibuka.
- Setelah Scheme Twist: taruh satu Hero HQ (cost 6 atau kurang) di bawah Hero Deck. Hanya sekali per giliran, berapa pun Twist-nya.
- Inverso masuk lewat Bridge, bukan Sewers, dan mendorong Villain ke arah Sewers.
- Gauntlets of Triumph di tangan atau yang sudah dimainkan bisa membatalkan Master Strike.
- Giliran ekstra dari Into the Slipstream melewati fase ini.

## Fase 2a — Mainkan Hero dari tangan

Klik kartu di tanganmu untuk memainkannya, atau tekan **Play All** agar game memainkan semua kartu dengan urutan yang menguntungkan. Setiap Hero memberi Attack dan/atau Recruit, ditambah kemampuan yang tertulis di kartu.

1. **Mainkan kartu dasar dulu.** Kartu abu-abu (Pawn, Knight, Support, Sidekick) tidak punya superpower, jadi aman dimainkan lebih awal.
2. **Susun urutan untuk superpower.** Baris berawalan ikon kelas atau tim (misalnya \[strength\]: atau \[aegis\]:) hanya aktif jika kamu sudah memainkan kartu lain dengan ikon itu lebih dulu di giliran ini. Dua ikon berarti butuh dua kartu sebelumnya.
3. **Jawab pilihan.** Kartu "Choose one" atau "You may" memunculkan prompt; pilih atau lewati.
4. **Perhatikan Attack khusus.** Attack yang "usable only against Villains in the Sewers or Bridge, or the Mastermind" hanya bisa dipakai pada target itu.

**Hope dan Fear** berbagi satu jalur dari 3 Fear sampai 3 Hope, mulai di 0.

| Efek | Artinya |
| --- | --- |
| Inspire Hope / Inspire Fear | Geser satu langkah ke arah Hope / Fear |
| Melewati 3 Hope | Ambil 1 kartu, jalur kembali ke 2 Hope |
| Melewati 3 Fear | Buang 1 kartu, jalur kembali ke 2 Fear |
| Reduce Hope | Turun ke arah 0, tidak pernah melewati 0 |
| "If Hope is 2 or more" | Jalur di 2 atau 3 Hope |
| "If there is no Hope" | Jalur di 0 atau sisi Fear |

## Fase 2b — Belanjakan Attack dan Recruit

Attack dan Recruit yang terkumpul bisa dipakai kapan saja selama giliran, bahkan di sela memainkan kartu. Sisa yang tidak dipakai hilang saat giliran berakhir.

| Aksi | Biaya | Catatan |
| --- | --- | --- |
| Fight Villain di kota | Attack ≥ Strength | Selamatkan semua Bystander yang ditawan, lalu jalankan efek Fight. Villain masuk Victory Pile. |
| Fight Mastermind | Attack ≥ Strength | Ambil 1 Tactic acak dan jalankan efeknya. Empat Tactic terambil berarti menang. Hanya sekali per giliran. |
| Recruit Hero dari HQ | Recruit ≥ Cost | Hero masuk discard pile, slot HQ langsung terisi dari Hero Deck. |
| Recruit Support | 3 Recruit | Tanpa batas, selama tumpukan masih ada. |
| Recruit Sidekick | 2 Recruit | Sekali per giliran. |
| Fight Crime | 3 Attack | Sekali per giliran. Pilih Inspire Hope atau Fear (tanpa overflow). Dihitung sebagai "fight". |
| Cairkan slot HQ beku | 1 Attack (2 untuk Rime epic) | Hanya saat scheme/mastermind membekukan HQ. |
| Aksi khusus scheme | Lihat tombol | Misalnya Complete Trial, tukar 7 Recruit jadi 7 Attack, atau Raid the Lair. |

**Penghalang yang perlu diwaspadai**

- Villain bertameng meminta biaya tambahan per Bystander yang ditawannya.
- Mastermind tidak bisa diserang selama ada Bodyguard korup di kota, atau Inverso masih hidup pada scheme yang memintanya.
- Minion (Hexed Swine, Bodyguard) dilawan dengan Attack sebesar Cost-nya (Bodyguard +3), lalu pilih KO atau ambil.

**Recover** hanya muncul jika kamu belum Recruit maupun Fight giliran ini. Tombol itu meng-KO semua Wound di tangan, tetapi setelahnya kamu tidak boleh Fight atau Recruit lagi. Pakai di giliran yang memang lemah.

## Fase 3 — Akhiri giliran

Tekan **End Turn**. Game lalu mengerjakan langkah ini secara berurutan:

1. **Cek kewajiban scheme.** Jika scheme meminta Trial dan kamu belum menyelesaikannya, Fear naik satu langkah dan satu Bystander hilang.
2. **Bersihkan meja.** Semua kartu di tangan dan kartu yang sudah dimainkan masuk discard pile.
3. **Ambil 6 kartu baru.** Jumlahnya bertambah jika ada efek "draw extra card". Deck yang habis diisi ulang dari discard pile yang dikocok.
4. **Cek akhir game.** Jika Villain Deck atau Hero Deck habis, permainan berakhir seri (stalemate).
5. **Giliran berikutnya dimulai** dengan Fase 1. Pengecualian: giliran ekstra dari kartu tertentu melewati kartu Villain.

**Kapan game selesai**

| Hasil | Pemicu |
| --- | --- |
| Menang | Tactic keempat Mastermind terambil |
| Kalah | Kondisi kalah scheme terpenuhi (misalnya terlalu banyak Villain kabur atau Twist mencapai batas) |
| Seri | Villain Deck atau Hero Deck habis |

**Skor solo** dihitung saat menang:

> Skor = total VP di Victory Pile − 3 per Scheme Twist yang keluar − 1 per Villain yang kabur − 1 per Bystander yang kabur

Artinya, menang cepat dan menjaga kota tetap bersih memberi skor lebih tinggi daripada menang lambat.

## Checklist ringkas setiap round

- [ ] Baca kartu Villain yang baru keluar: Ambush, Strike, Twist, atau Bystander?
- [ ] Lihat Bridge: siapa yang akan kabur jika kota penuh giliran depan?
- [ ] Mainkan kartu dasar dulu, lalu kartu dengan superpower sesuai urutan ikon.
- [ ] Cek jalur Hope/Fear sebelum memainkan kartu yang bergantung padanya.
- [ ] Fight Villain di Bridge atau yang menawan Bystander lebih dulu.
- [ ] Fight Mastermind jika Attack cukup (sekali per giliran).
- [ ] Belanjakan Recruit: Hero HQ terbaik, lalu Sidekick, lalu Support.
- [ ] Sisa 3 Attack? Pakai Fight Crime.
- [ ] Tangan penuh Wound dan belum belanja apa pun? Pertimbangkan Recover.
- [ ] Selesaikan aksi wajib scheme (misalnya Trial), lalu End Turn.

## Tips

- **Jaga Bridge tetap kosong.** Villain yang kabur mengurangi skor, meng-KO Hero HQ, dan bisa memicu efek Escape.
- **Bangun deck satu atau dua kelas.** Superpower butuh ikon yang sama, jadi deck yang fokus lebih sering aktif.
- **Buang kartu dasar pelan-pelan.** Efek KO pada Pawn atau Knight membuat Hero kuat lebih sering terambil.
- **Simpan Hope di 2.** Banyak kartu Aegis aktif pada "Hope 2 or more" tanpa risiko overflow.
- **Pakai Play All jika ragu.** Urutannya sudah memprioritaskan superpower.
- **Mulai di Normal.** Setelah terbiasa, coba opsi *Rulebook difficulty* (Mastermind lebih kuat) lalu mode Epic.
