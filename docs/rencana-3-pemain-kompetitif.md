# Rencana: Mode 3 Pemain Kompetitif

Tujuan: tiga pemain bergiliran di satu kota yang sama dan berlomba mengumpulkan Victory Points (VP) terbanyak.

Dasar aturannya adalah rulebook asli (nomor halaman di bawah mengacu ke halaman cetak). Bagian yang ditandai **[aturan rumah]** tidak ada di rulebook dan perlu kamu setujui.

---

## 1. Apa kata rulebook

### 1.1 Kompetitif itu resmi, tapi tetap ada musuh bersama (hlm. 19)

Rulebook menyebut permainan bisa dimainkan "dari kooperatif penuh sampai kompetitif penuh". Ada kelompok yang bahkan "mencari cara memperlambat atau menyabotase pemain lain demi VP sendiri".

Kerangka menangnya tetap sama (hlm. 2 dan 13):

| Akhir permainan | Hasil |
|---|---|
| Keempat Tactic Mastermind dikalahkan | Semua pemain menang bersama. **Pemain dengan VP terbanyak menang secara individu.** |
| Hero Deck atau Villain Deck habis | Giliran itu diselesaikan, lalu permainan berakhir **seri antara kebaikan dan kejahatan**. VP terbanyak tetap menang individu. |
| Scheme mencapai "Evil Wins" | Semua kalah. **VP tidak dihitung, tidak ada pemenang.** |

Inilah inti ketegangan kompetitifnya: kamu ingin menimbun VP, tapi kalau semua egois, Mastermind menang dan VP-mu hangus.

Detail tambahan:
- Pemain yang mengalahkan Tactic terakhir boleh menyelesaikan gilirannya untuk mengambil VP tambahan (hlm. 13).
- Ada aturan opsional **"Final Blow"**: setelah 4 Tactic, Mastermind harus dilawan sekali lagi. Kartu Mastermind masuk ke Victory Pile pemain yang mengalahkannya (hlm. 19).

### 1.2 Setup untuk 3 pemain (hlm. 5–7)

| Komponen | Solo (sekarang) | 3 pemain |
|---|---|---|
| Villain Group | 1 | **3** |
| Henchman Group | 2 kartu di deck + 2 masuk kota di giliran pertama | **1 grup penuh (10 kartu)**, tidak ada yang masuk kota di awal |
| Bystander di Villain Deck | 1 | **8** |
| Hero di Hero Deck | 3 | **5** (70 kartu) |
| Master Strike | 5 | 5 |
| Scheme Twist | sesuai Scheme | sesuai Scheme |
| Deck awal tiap pemain | 8 Pawn + 4 Knight | sama, masing-masing punya sendiri |
| Kartu di tangan | 6 | 6 |
| Pemain pertama | – | acak, lalu searah jarum jam |
| Warmup Round | – | tidak ada (hanya untuk 4–5 pemain) |
| Starting HQ Mulligan | opsional | opsional, disepakati semua pemain |

### 1.3 Aturan solo yang harus dimatikan (hlm. 19–20)

- Dua Henchman yang masuk kota di awal giliran pertama.
- Efek tambahan Twist solo (menyelipkan Hero HQ biaya ≤ 6 ke bawah Hero Deck).
- "Each other player" yang mengenai diri sendiri. Di 3 pemain, efek ini **mengenai dua pemain lain**.
- Solo Scoring (−3 per Twist, −1 per Villain/Bystander yang kabur).
- Abaikan "Always Leads". Game ini sudah selalu memakai grup pimpinan Mastermind, jadi sesuai aturan multipemain.

### 1.4 Apa yang bersama dan apa yang milik pribadi

**Milik bersama:**
- Kota (5 ruang), HQ, Villain Deck, Hero Deck
- Hope/Fear track
- KO pile, Escape pile
- Wound Deck (30), Bystander Deck, Sidekick, Support
- Mastermind dan Tactic-nya

**Milik tiap pemain:**
- Deck, tangan, discard pile, kartu yang dimainkan
- **Victory Pile (VP)**
- Attack/Recruit dan flag giliran (Fight Crime, Sidekick, dan sebagainya)

### 1.5 Siapa yang memutuskan

- Villain kabur: **pemain yang sedang giliran** memilih Hero HQ mana yang di-KO. Kalau Villain itu membawa Bystander, **setiap pemain** membuang 1 kartu, hanya 1 kartu berapa pun Bystander-nya (hlm. 8).
- Efek "each player …": setiap pemain memilih untuk dirinya sendiri, mulai dari pemain aktif lalu searah jarum jam.
- Efek "each other player …" dari Tactic: dua pemain lain yang terkena. Inilah **senjata kompetitif utama**: mengalahkan Tactic sekaligus menyakiti lawan.

---

## 2. Kartu yang berubah perilaku di 3 pemain

Teks kartunya sudah ada di `src/game/cardText.ts`. Yang perlu ditambah adalah logika penargetan antar-pemain.

| Kartu | Perilaku di 3 pemain |
|---|---|
| 10 Tactic "each other player" (Rictus, Kane, Ysolde, Vane) | Mengenai 2 lawan: Wound, KO Bystander dari Victory Pile lawan, buang kartu, dan sebagainya. |
| Mirror Flip (`mr_flip`) | "Jika ada minimal 3 pemain …" sekarang **aktif**: urutan giliran berbalik arah. |
| Unbreakable Bulwark (`pg_bulwark`) | Bisa diungkap **di giliran pemain lain** untuk mencegah Wound pemain mana pun. Butuh mekanisme reaksi lintas pemain. |
| Hardlight Platoon (`wf_hardlight`), Toxin (`mc_toxin`) | KO Wound dari discard pile **pemain mana pun**. |
| Relic (`mc_relic`) | Ambil Hero sebanyak jumlah pemain, bagikan satu per pemain. Pemain aktif memilih siapa dapat apa. |
| Chrome (`sb_chrome`) | "Player of your choice" bisa diberi Hero. |
| Warlord Gorm (`sb_gorm`) | Menangkap Bystander acak dari Victory Pile **setiap** pemain. |
| Pounce, Hexie, Ashfall, Shard, Scorch, dan lainnya | Efek "each player" mengenai ketiga pemain. |
| Scheme The Reckoning | Evil Wins pada "3 Villain per pemain" = **9 Villain kabur**. Pengganti solo saat ini (5) dihapus untuk mode 3 pemain. |
| Scheme Biovault | Aturan "tepat 2 pemain" tidak berlaku. |
| Master Strike semua Mastermind | "Each player" mengenai ketiga pemain. |

---

## 3. Keputusan desain yang perlu kamu pilih

**A. Siapa ketiga pemainnya?**
1. **1 manusia + 2 lawan AI** *(rekomendasi untuk tahap pertama)*. Bisa dimainkan sendiri kapan saja, memakai ulang bot yang sudah ada, dan cocok dengan GitHub Pages.
2. **Hot-seat**: 3 manusia di satu perangkat, bergantian. Ada layar "Serahkan ke Pemain 2" agar tangan tidak terlihat.
3. **Online**: 3 perangkat berbeda. GitHub Pages hanya hosting statis, jadi butuh server atau layanan relay. Ini proyek terpisah dan paling mahal.

Saran: bangun 1 dulu, lalu 2. Keduanya memakai mesin yang sama. Kursi mana pun bisa diatur "Manusia" atau "AI", jadi mode 3 manusia juga bisa.

**B. Kalau VP seri.** Rulebook tidak mengatur. **[aturan rumah]** usulan urutan penentu:
1. Lebih sedikit Wound di deck.
2. Lebih banyak Tactic Mastermind.
3. Tetap seri, menang bersama.

**C. Final Blow.** Tawarkan sebagai pilihan di menu, mati secara default, sesuai rulebook.

**D. Tingkat kesulitan.** `NORMAL_MODS` (Mastermind −3) disetel untuk solo. Untuk 3 pemain akan disetel ulang lewat simulasi. Pilihan "Rulebook" tetap memakai angka cetak.

### Keputusan yang diambil

- **A:** 1 manusia + lawan AI. Di layar judul ada pilihan mode **Solo**, **VS 1 AI**, dan **VS 2 AI**. Hot-seat (tahap 5) ditunda.
- **Mode Solo tetap ada dan tidak berubah.** Ini dibuktikan dengan sidik jari 900 game solo (300 seed × Normal/Rulebook/Epic) yang identik sebelum dan sesudah refactor.
- **B:** Seri VP ditentukan oleh Wound lebih sedikit, lalu Tactic lebih banyak, kalau masih sama maka berbagi peringkat.
- **C:** Final Blow ada sebagai kotak centang di menu, mati secara default, dan hanya muncul di mode VS.
- **D:** `NORMAL_MODS` tidak diubah. Simulasi Normal: 2 pemain menang 47%, 3 pemain menang 38%. Peluang juara 1 merata di antara kursi.
- **Lawan AI:** Kestrel (gaya *balanced*) di VS 1 AI. Kestrel (*hero*, mengejar Mastermind) dan Mako (*hunter*, memburu VP Villain) di VS 2 AI.

---

## 4. Perubahan teknis

### 4.1 Mesin aturan (`src/game/rules.ts`)

1. **Pisahkan state pemain.** Tambah `PlayerState { name, kind: 'human'|'ai', deck, hand, discard, played, victory, atk, rec, stats, flag giliran }`, plus `g.players[]`, `g.cur` dan `g.dir` (arah giliran).
   - Sekitar 270 referensi `g.hand`, `g.deck`, `g.victory` dan sebagainya perlu dipindah ke `me(g)` atau `P(g, i)`.
   - Mode solo menjadi `players.length === 1`, sehingga satu mesin melayani dua mode.
2. **Penargetan efek.** Buat helper `eachPlayer(g, fn)`, `eachOtherPlayer(g, fn)` dan `choosePlayer(g, …)` dengan urutan mulai dari pemain aktif lalu searah giliran. Semua efek "each player" di villain, mastermind, scheme dan tactic diarahkan lewat helper ini.
3. **Prompt punya pemilik.** `Prompt.player` menentukan siapa yang memutuskan. Prompt untuk AI dijawab bot, prompt untuk manusia ditampilkan.
4. **Reaksi lintas giliran.** Antrean reaksi untuk Bulwark: sebelum Wound diberikan ke pemain X, tanya setiap pemain yang memegang Bulwark.
5. **Setup per jumlah pemain.** Tabel hlm. 6. Logika solo (Henchman awal, Twist tuck, skor solo) hanya aktif bila `players.length === 1`.
6. **Akhir permainan dan peringkat.** Fungsi `ranking(g)` dengan aturan seri bagian 3B. Event `won`/`lost`/`tie` menyertakan peringkat.
7. **Giliran.** Fungsi `endTurn` berpindah ke pemain berikutnya sesuai `g.dir`. Villain Deck dibuka di awal setiap giliran pemain.

### 4.2 Lawan AI

- `botStep` sekarang memainkan satu pemain. Diubah agar bekerja untuk `g.cur` mana pun.
- Ditambah penilaian kompetitif:
  - Utamakan VP dan Tactic yang melukai lawan.
  - Tetap menyerang Mastermind saat Scheme hampir "Evil Wins", karena kalau evil menang, VP hangus.
  - Rebut Bystander sebelum lawan.
- Tiga gaya AI: **Pahlawan** (fokus mengalahkan Mastermind), **Oportunis** (seimbang), **Pemburu VP** (agresif).

### 4.3 Antarmuka (`Game.ts`, `Hud.ts`, `index.html`)

- **Menu baru:** Solo / 3 Pemain, nama dan jenis tiap kursi (Manusia/AI dan gaya AI), Final Blow on/off.
- **Papan skor:** 3 baris berisi nama, VP, jumlah kartu deck, Wound, dan penanda giliran. Di mobile dibuat ringkas.
- **Banner giliran:** "Giliran Pemain 2". Giliran AI dianimasikan dengan kecepatan yang bisa diikuti, plus tombol "Lewati".
- **Hot-seat:** layar tirai "Serahkan ke …" sebelum tangan pemain berikutnya ditampilkan.
- **Prompt:** judul menyebut siapa yang memilih ("Pemain 2: buang 1 kartu").
- **Pile viewer:** tab Victory Pile tiap lawan, karena itu informasi terbuka.
- **Layar akhir:** podium peringkat, rincian VP (Villain, Bystander, Tactic), dan alasan akhir (menang, seri, evil menang).
- **Log:** setiap baris diberi nama pemain.

### 4.4 Pengujian

- **Regresi solo:** dengan seed yang sama, hasil simulasi solo harus identik sebelum dan sesudah refactor. Rules-audit 33/33 tetap lolos.
- **Audit 3 pemain baru:**
  - Jumlah kartu setup.
  - "Each other player" hanya mengenai 2 lawan.
  - Bystander yang kabur membuat setiap pemain buang 1 kartu.
  - Mirror Flip membalik arah.
  - Bulwark melindungi lawan.
  - The Reckoning di 9.
  - Seri saat deck habis.
  - Peringkat dan aturan seri VP.
- **Simulasi 3000 game 3 pemain:** 0 macet, 0 error, semua efek pernah terpicu. Laporan tingkat kemenangan dan sebaran VP per gaya AI untuk menyetel kesulitan.
- **Playwright desktop dan mobile:** setup 3 pemain, papan skor, giliran AI, tirai hot-seat, prompt milik pemain lain, dan layar akhir.

---

## 5. Tahapan

| Tahap | Isi | Hasil yang bisa dicek |
|---|---|---|
| 1 | Refactor `PlayerState`, solo tetap identik | Simulasi solo identik, audit 33/33 |
| 2 | Setup 3 pemain, urutan giliran, penargetan "each/each other player", reaksi Bulwark, akhir dan peringkat | Audit 3 pemain lolos, simulasi headless 3 pemain tanpa macet |
| 3 | AI kompetitif (3 gaya) | Laporan sebaran VP dan win rate |
| 4 | UI: menu, papan skor, banner giliran, layar akhir, Victory Pile lawan | Screenshot desktop dan mobile |
| 5 | Hot-seat (tirai serah-terima) | Uji 3 manusia di satu perangkat |
| 6 | Penyetelan kesulitan, QA penuh, push dan publish | Artifact dan GitHub Pages terbarui |
| (7) | Online multipemain: opsional, proyek terpisah | – |

Tahap 1–2 adalah yang paling berisiko (refactor besar). Tahap 3–6 bertumpu di atasnya.
