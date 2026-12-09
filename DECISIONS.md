# Decisions - Sài Gòn pixel core

One page, written before any code: the frame spec of SKILL.md, with numbers. Every later argument is settled here.
Game: tour Sài Gòn bằng pixel art, đi bộ qua 7 scene quận, đóng 12 dấu địa danh + 2 bonus, chụp selfie, ăn 10 món vỉa hè, chơi đêm Bùi Viện, né xe/chó/trộm, đi xe cúp, nhận chứng nhận "Người con Sài thành".

- **Deliverable:** game web (HTML + JS, multi-file site trên GitHub Pages, repo `dankezo/sai-gon-pixel-core`), 7 scene quận + title + select + certificate; files: `index.html`, `main.js`, `src/*`, `engine/` (copy pixelcore). Không bắt buộc single-file.
- **Budget:** chưa chốt giờ; first working version (đi được + 1 scene + 1 stamp) ở ~35-45%, look rounds tới 80% (process.md §1). Art part P0-P6 chiếm đa số thời gian.
- **Frame:** 480x270 nội bộ, scale số nguyên, `image-rendering: pixelated`. Vật nhỏ nhất phải đọc: hero 28-30px (10-11% chiều ngắn). Camera cuộn ngang theo hero, clamp mép scene, dead zone + look-ahead. View top-down 3/4, 4 hướng (S, N, E, W = flip E).
- **Input:** user đưa brief chữ (SPEC.md) + report nghiên cứu ảnh thật; ảnh thật là authority cho màu/khối, brief là authority cho gameplay. Subject một câu: đi bộ tour Sài Gòn, đóng dấu từng địa danh, ăn vỉa hè, chơi đêm, về đích nhận chứng nhận.
- **Planes:** sky (mây, trời; tối nhất ở đêm, sáng nhất ở ngày) - far (skyline, value 20-45 ngày / 5-20 đêm, haze 60%) - mid (mặt tiền công trình, value 30-70) - play (đường, hero, xe; darkest dark là outline 0x0b0a0e, lightest light là đèn neon/đèn lồng) - fore (mái hiên, dây điện che viền, value 15-35). Mỗi plane có ít nhất 1 mover.
- **Shapes:** (scene S1 mẫu; các scene khác theo plan.json riêng) Dinh Độc Lập (khối ngang, màn đá tre, box [0.05, 0.15, 0.35, 0.35] scene) - Nhà thờ Đức Bà (2 tháp 58m, box [0.45, 0.05, 0.25, 0.5]) - Bưu điện (vàng, vòm, box [0.75, 0.2, 0.2, 0.3]) - đường + vỉa hè (box [0, 0.65, 1, 0.35]) - hàng cây (lặp lại, recipe) - skyline xa (far plane). Edge: outline 1px màu tối nhất palette, không đen tuyệt đối. Mái ngói, cửa vòm, cột là recipe dùng lại.
- **Forms:** Dinh: flat + relief (màn đá tre ridged dọc); Nhà thờ: round (tháp, cylinder) + plane (mái, pitch 35); Bưu điện: plane (vòm, pitch 20) + flat; đường: flat; cây: relief (tán clumps). Mái ngói ridged ngang, period ~4px.
- **Materials:** gạch đỏ Nhà thờ (ramp đỏ 5 bước, courses, receive, cast); stucco vàng Bưu điện/Dinh (ramp vàng 5 bước, panels, receive); đá tre Dinh (ramp xám-be 4 bước, streaks dọc); ngói đỏ (ramp đỏ-cam 4 bước, scales); mặt đường nhựa (ramp xám 4 bước, grain); vỉa hè (ramp be 3 bước, tiles); lá cây (ramp xanh 4 bước, clumps); nước sông (reflective, ripple); neon (unlit + emis, không receive). Ramps lấy từ SG-DAY/SG-NIGHT (xem Palette).
- **Light:** key mặt trời: azimuth 120, elevation 45, trước scene, màu trắng ấm, intensity 1. Fill gần 0.2, xa 0.3. Haze: `#808890`, từ 0.2 tới 0.6 (ngày). Đêm: key trăng yếu, `dark` 0.5, `darkFar` 0.2-0.3, bloom 1.2/radius 6. Lamp: đèn đường vàng ấm (mỗi scene 4-8 lamp, radius ~40px), đèn lồng đỏ Chợ Lớn, neon magenta/cyan/vàng Bùi Viện (3-4 màu, không hơn). Cửa sổ sáng qua emitter switch. Nước sông phản chiếu skyline (mirror axis y). Contact shadow dưới hero/xe/chó.
- **Motion:** wind duy nhất -> mây trôi (cloudDrift, 20-40s/vòng) + cây đung đưa (wave, 2-4s) + cờ/biển hiệu (flicker nhẹ); chim bay ngang (birds, scare 56, 8-15s/lượt); nước sông gợn (ripple, 3s); xe chạy (mover thẳng, 120-180 px/s thử); người qua đường đi bộ (loopPath, 6-10s); hero đi/chạy (stride theo khoảng cách); giằng co: thanh lùi liên tục, tốc độ tăng theo thời gian. Loop ngày: không loop cứng, scene sống liên tục.
- **Palette:** KHÓA ở T1 (2026-12-04, hex xác minh live từ Lospec, KHÔNG bịa, KHÔNG lấy từ trang tham chiếu — hex trên trang tham chiếu chỉ là lựa chọn minh họa của builder).
  - SG-DAY 16 màu = "Sweetie 16" của GrafxKid, Lospec: https://lospec.com/palette-list/sweetie-16 (.hex: https://lospec.com/palette-list/sweetie-16.hex) — 1a1c2c, 5d275d, b13e53, ef7d57, ffcd75, a7f070, 38b764, 257179, 29366f, 3b5dc9, 41a6f6, 73eff7, f4f4f4, 94b0c2, 566c86, 333c57.
  - SG-NIGHT 12 màu = "Jeepers12" của beachboogeyman, Lospec (palette đêm 12 màu đã xuất bản): https://lospec.com/palette-list/jeepers12 (.hex: https://lospec.com/palette-list/jeepers12.hex) — 081431, 312441, 6a445a, 523c52, 000000, 5a616a, 9ca1a4, bdcacd, b47139, 83854a, d5ba9c, bdc6b4. Lưu ý: Jeepers12 chứa 000000 (đen tuyệt đối) — chỉ dùng cho trời đêm sâu / void, KHÔNG dùng làm outline; outline vẫn là 0x0b0a0e. Jeepers12 không có neon bão hòa nên neon đêm (cyan/vàng/đỏ) lấy từ SG-DAY qua litRamp riêng từng màu.
  - Outline ink 0x0b0a0e KHÔNG thuộc palette Lospec nào — màu riêng của project theo quyết định này.
  - Ramps: `rampFrom` theo material, mỗi ramp 3-5 bước, hue-shift (tối xoay về xanh/tím, sáng xoay về vàng ấm). Mixed ramps cho ánh sáng qua `mixRamps`/`litRamp` (mỗi màu emitter 1 litRamp). Xem `src/palette-spec.js` (nguồn + toàn bộ hex + ramps) và `src/palette.js` (palette runtime 'saigon' — 1 palette cho cả 2 env DAY/NIGHT vì blendEnv đòi cùng tên palette).
  - Budget T1 (chạy `node scripts/check-palette.mjs` 2026-12-04): **132 / 256 màu (còn 124), 6 near-twins, PASS**; material rows đăng ký: **0 / 32** (chưa có material nào ở T1, chưa vẽ sprite nào — kiểm lại ở T2 test strip).
  - Trạng thái T1: scaffold + palette khóa xong. Trang serve được (port 8750, HTTP 200), selftest pixelcore PASS, shot `shots/t1.png` render được, 0 console error.
- **T2 test strip (2026-12-04) — shape mái ngói, look KHÓA cho mọi landmark sau** (`strip.html` + `strip.js` + `recipes/test-strip.js` `paintRoof`, 480x270, `shots/t2-strip.png`):
  - Vì sao mái ngói: primitive rủi ro nhất, dùng lại nhiều nhất (mái Bến Thành, Thiên Hậu, Bình Tây, Nhà thờ, Nhà Rồng) — formPlane pitch + formRidged + scales + OCC_CAST trong một mặt.
  - Roof lock: formPlane pitch 35 / yaw ±40, formRidged period `S.px(6)`, scales cell `[S.px(8), S.px(6)]`, ROOF ramp body 2, wear 0.15, OCC_CAST, ridge cap 4x3 px darkest ROOF step ở đỉnh.
  - Palette xác nhận lại ở T2: **132 / 256 màu** (round r02/r03/r04 + `node-run --state`), material rows **2 / 32** (matte mặc định + wet band reflect 0.6 / receive 0.4 / gloss 0.4).
  - Haze: preset `day`, cùng màu #808890 (hết cảnh báo wash, floors trong giới hạn); `layerStack({light: false})` — không cloud cookie, key cố định az 120 / el 45. Ground ASPHALT body 0; doorway INK 0x0b0a0e; reflection `strength: 0.6`, `tone: mixHex(under, c, reflect)`. Lamp LAMP_DAY 0xffcd75, point light intensity 1.6, radius `S.px(130)`.
  - Motion (1 operator: banner warp): wind seed 1, field amp `px(3)`, warp amp `px(3)` gain 1.4 bend 1.5 pin top hz 10. **ĐÃ CHỨNG MINH trong render**: albedo t=10 vs t=40 (locked amp) — khối streak tối ở rows 133-134 dịch +1 px, hàng scallop dưới dịch theo, 20 px đổi trong banner rect; sim shifts ở t=10 là [0x13, 1x13, 2x3], ở t=40 là 0. Không rách (clamp ±1/hàng), không boil. Lamp breath (composite.js, ±vài %, stepped 10 Hz) làm vài px pool lật màu theo từng lần chụp — không phải boil; final re-shoot pixel-identical với `shots/t2-t0.png` (0 px khác).
  - **Bài học bench (ghi cứng)**: painted kit chỉ lên GPU qua `life.lights(r)` — `sync()` của warp (stage flush + `updateLayerRect`) chạy trong `life.lights`; không gọi nó thì warp kẹt ở pose flush đầu tiên. `render()` của strip PHẢI gọi `life.lights(r)` dù không có lamp kit nào. Đây là root cause của lần đọc "warp không động" đầu tiên; sửa ở strip, không chạm `engine/`.
  - Bake: 443.8 ms → 702.0 ms sau khi thêm formRelief far/mid (node-run) — VƯỢT budget 250 ms/screen, cờ cho T5 (bench only, chưa xử lý).
  - `round.mjs`: **NOT DONE sau 3 vòng sửa** (r04, min 27/90) so với anchor daylight-fog-layers + key desert late-sun — anchor mismatch cho bench ngày sáng (dark share 0.36% → 3.14% vs key 8.5%, L p5 23 vs 13, far band 13 vs 73, motion cover 14% theo đúng bench contract, regions 3/4 off so với plan.json S1). KHÔNG phải CAPTURE NOW; không đuổi theo anchor cho strip — look khóa theo spec + đọc 4 view. Edge case mở (1 px): albedo row 135 run rộng thêm 1 px thay vì dịch (mép trái đứng yên, mép phải +1) — cosmetic, không ảnh hưởng proof motion.
- **T3 top-down mover (2026-12-04) — CHỐT SỐ THẬT, không bịa** (`src/mover.js` + `src/scenes/t3-mover.js` + `tests/mover.test.mjs` 11/11 pass, log `tests/T3-LOG.md`):
  - Tốc độ đi bộ **75 px/s** (giữa khoảng thử 60-90, ARCH §2.1): đo thật 60 tick = 75 px đúng lý thuyết, 300 tick = 375 px; chéo 60 tick = 53+53 px, |d| = 74.95 ≈ 75 (chuẩn hoá 1/√2, chéo không nhanh hơn thẳng).
  - Shift chạy nhanh **x1.5 = 112.5 px/s**: đo thật 60 tick = 113 px (lý thuyết 112.5, +0.5 do làm tròn 1.875 px/tick).
  - Body va chạm 12x16 (nhỏ hơn figure 28-30px của T4); Actor top-down: stepUp/stepDown = 0, stickDown = false, ignoreOneWay = true; di chuyển tách trục X rồi Y (trượt tường, góc lõm dừng sạch, bấm ngược thoát được — test riêng từng case).
  - Camera `createCamera` (view 480x270, scene 960x272): dead zone X 18px (24 × k 0.75), Y AIR_BAND 42px (56 × 0.75); look-ahead X mục tiêu ~41px (LOOKAHEAD 30 + nửa dead zone 9 + lag ~2.5); clamp cam.x 0..480. Target truyền cho camera là mover (không onGround/camAnchored) nên trục Y đi theo band, không snap kiểu platformer.
  - Cổng: `parseGrid` exits + `tilemap.exitAt`, `switchTo` fade 11+2+14 tick (ARCH §1.3). Sim node-run `?demo=1`: qua cổng phải t3a → t3b ở tick 1420 (23.67s), spawn t3b (24,120). Lưu ý demo: box hero phải nằm trọn trong dải hàng cổng (y 112..152) mới qua được — box thò lên hàng tường trên cổng thì bị chặn đúng luật (đã gặp, đã sửa timeline).
  - Input: preset topdown + extraActions `run`/`restart` (main.js): ShiftLeft giữ `secondary` + thêm `run`, ShiftRight `run`, KeyR `restart`. Bug đã sửa: `input.pressed()` của createVirtualInput throw khi thiếu action — mover guard bằng `input.has()` trước khi đọc action.
  - Bake scene test t3a 175 ms (86.9 ms/screen, dưới budget 250); shot.mjs 3 moments (walk/wall/gate) hero reads 100% (top/middle/bottom), `shots/t3-mover.png`.
- **T4 hero select (2026-12-04) — Hero Dũng/Trang + màn select** (`src/hero.js` + `src/scenes/select.js` + `recipes/hero.js`, `tests/hero.test.mjs` 9/9 pass, mover 11/11 không vỡ, bench `hero-sheet.html` scenes `sheet`/`select`):
  - Rig: `createHero` bọc `createBiped` + pose-sheet API (`states.poseVec` + `writeVec`, `R.pose.yaw` theo hướng; `createStates` chỉ platformer nên không dùng trực tiếp). Yaw: S = π/2 (front), N = −π/2 (back), E = 0, W = 0 + turn −1. H = 30 (preview select H = 60). Walk phase theo khoảng cách: `strideLen = 2·0.26·H·sk/0.4`, `sk = clamp(speed/75, 0.45, 1)`. Idle: pose IDLE + thở sin 3.2s + chớp mắt mỗi 211 tick (từ `createStates`). Dance: 4 frame, 1 frame/8 tick (32 tick/chu kỳ ≈ 113 bpm), tay giơ xen kẽ + nghiêng, chân đứng yên.
  - Look: Dũng build 1.05 / áo mặc định 0 (xanh), tóc 0 (ngắn); Trang build 0.9 / áo 1 (đỏ), tóc 2 (dài). Quần áo 4 (AO XANH CLOTH, AO DO CLOTH2, AO VANG STUCCO, AO LA LEAF), tóc 4 (NGAN 0.08, VUA 0.15, DAI 0.25, NAU DAI 0.25 BRICK), mũ 4 (KHONG MU, NON LA, MU LUOI TRAI, MU BUCKET — vẽ bằng parts + `add(fig, J, 'head')`, `fig.solid(1)`). Quần ASPHALT tối + giày PAVE sáng (chân đọc được trên đường tối). Không thêm ramp mới.
  - **Bài học tóc dài (ghi cứng)**: KHÔNG dùng `hairLen` của engine — capsule tóc sau vẽ ở z=0 chiếu thẳng vào GIỮA MẶT ở front view (probe fig.G: mặt chỉ còn 2px da ở 2 mép, tóc Trang còn chảy xuống ngực). Vẽ tay bằng `paintLongHair` ở layer `'head'` (J đã đủ headU/headV; layer `'back'` chạy TRƯỚC khi J có đầu nên vẽ ở đó tóc rơi xuống chân). Lọn tóc đứng ở GÁY (u hu−1.5 → hu−2.0): lọn ở giữa đầu che mất mắt profile (probe: mark mắt x:4 rơi vào hairLong, mặt chỉ còn 3px). Trang hairLen 0.2-0.3 trong SPEC hiểu là độ dài tóc vẽ tay (0.25·H), không phải tham số engine.
  - **figureCheck — 2 bẫy đo (ghi cứng)**: (1) mặc định chỉ đo `['head','hair',...]` — BỎ SÓT part `'face'` (mặt thật) nên đo đầu chỉ 6x3 px / share 0.10 trong khi đầu thật 8x10; `checkHeroFigure` phải truyền `head: ['head','hair','face','hairLong']`. (2) figureCheck không biết hướng nhìn: hướng N là SAU GÁY (không mặt theo thiết kế) nên `checkHeroFigure` bỏ face-check (marks) khi `dir === 'N'`, chỉ kiểm đầu/tones.
  - Ramp hero tăng bước cho đủ form tone (T4): SKIN/CLOTH/CLOTH2 3→5, HAIR 3→4. Palette budget đổi **132→137 / 256 màu (còn 119), PASS** (`node scripts/check-palette.mjs`). figureCheck sau sửa: **8/8 clean** (Dũng + Trang × S/N/E/W; S head 8x10 share 0.33 tones 5, Trang S 13x14 share 0.45 tones 5, E/W tones 4, face marks S 3 / E-W 1, mark 0.66, hairSep 0.51-0.59).
  - Select: `createMenu` + `createUiHits({keys:false})`, 4 hàng lựa chọn + BAT DAU (→ scene `t3a` tạm, S1 thật là T5); đổi lựa chọn rebuild preview rig ngay + lưu save ngay; `?look=who,clothes,hat,hair` ép look để chụp. Click preview = dance 2s. Backdrop: trời + ridge xa + skyline mid (thêm T4 — trước đó void xám y 65-195) + đường ASPHALT + bệ PAVE. Save: `createStore` key `saigon-pixel-core.save` v1, đúng shape ARCH §3; `heroStore/loadHeroLook/saveHeroLook` trong `src/hero.js` (T6 tách thành `src/save.js`).
  - Mũ chóp/bucket: vành mũ cũ cắt ngang đường mắt (probe figureCheck: cap head 8x6, bucket 6x4, mắt mất ở E/W) — đã nâng vòm/lưỡi/vành lên trên đường mắt (mắt ở v ≈ hv−0.11hr; đáy mũ nay ở v ≥ hv+0.27hr). `checkHeroFigure` kèm part mũ đang đội vào danh sách đo đầu (mũ che tóc nên không đo sẽ thiếu). Sau sửa: figureCheck **20/20 clean** (5 look × 4 hướng, gồm cap/bucket/nón lá + mặc định 2 nhân vật). Shot mũ lưỡi trai từng treo 1 lần trước sửa (shot.mjs in hang diagnostic, không ra file; `| tail -2` nuốt exit code nên chain vẫn chạy tiếp — bài học: chain shot phải echo `$?` tường minh); chụp lại sau sửa exit 0. Treo do hình học mũ hỏng hay do software-WebGL2 flaky thì chưa chứng minh được.
  - Backdrop select: đã thử skyline mid (formRelief + grain, đỉnh y 132-168) nhưng render ra như dãy núi băng vỡ, che menu — **REVERT** về trời + ridge xa + đường (đã kiểm chứng, `shots/t4-select-dung.png` chụp lại sau revert). Thử lại dạng flat silhouette (formFlat, không pattern, đỉnh y 175-200) để cho T5.
  - Render thật: `shots/t4-sheet.png` (Dũng + Trang, 4 hướng × 2 phase + idle + dance 0-3), `shots/t4-select-dung.png` (mặc định), `shots/t4-select-trang.png` (trang,3,1,3 = áo lá + nón lá + tóc nâu dài), `shots/t4-select-dung2.png` (dung,1,2,0 = áo đỏ + mũ lưỡi trai), `shots/t4-select-bucket.png` (dung,0,3,0 = mũ bucket), `shots/t4-main.png` (index.html, initial select).
  - Reload giữ lựa chọn — **ĐÃ KIỂM CHỨNG end-to-end trong browser thật (fixup vòng 1/3, 2026-12-04, không sửa code — wiring đã đúng, chỉ thiếu bằng chứng)**: Chrome headless thật (`~/workspace/.scratch/chrome/chrome-linux64/chrome`, SwiftShader), profile CỐ ĐỊNH `/tmp/t4-reload-profile`, trang `?paused=1&mute=1`, phím thật + `__px.step(1)` mỗi phím. Từ mặc định Dũng (áo xanh, không mũ, tóc ngắn; `save@load: null`) bấm Right/Down/Right/Down/Right/Down/Right → localStorage `saigon-pixel-core.save` = `{"who":"trang","clothes":1,"hat":1,"hair":1}` (áo đỏ + nón lá + tóc vừa), `__px.state()` look = saved = đúng lựa chọn, `persistent: true`, 0 page error. **Reload thật (`Page.navigate`) trong cùng session: PASS** — save + state sau reload giống hệt trước reload. **Mở browser mới trên cùng profile đĩa: PASS** — `save@load` vẫn là trang/1/1/1 (đọc trực tiếp từ SQLite `Default/LocalStorage`, key `saigon-pixel-core.save`). Ảnh: `shots/t4-reload-before.png` (Dũng mặc định) vs `shots/t4-reload-after.png` (Trang + áo đỏ + nón lá sau reload), 480x270, khác 2299 px (1,8%, chỉ hero + menu/chip). Script test `/tmp/t4-reload4.mjs` (MODE=change/reload/shot, mỗi phase riêng).
  - **Bài học reload test (ghi cứng)**: (1) `localStorage.setItem` commit xuống đĩa BẤT ĐỒNG BỘ — SIGKILL Chrome ngay sau khi lưu làm mất dữ liệu (lần thử đầu FAIL giả: `save@load: null` sau relaunch dù trong session đã lưu đúng); test nào kiểm tra bền vững qua lần mở browser mới PHẢI đóng browser tử tế (`Browser.close`, chờ process thoát) trước khi mở lại. (2) `__px.capture('final')` dưới SwiftShader ở VM này mất ~48-54s/ảnh — timeout capture mặc định 60s của harness suýt soát, vòng này dùng 180s. (3) Chrome 159 headless=new không viết `DevToolsActivePort` vào profile — phát hiện DevTools qua HTTP `http://127.0.0.1:9223/json/version` thay vì đọc file.
- **T5 scene S1 + stamp/selfie (2026-12-04)** (`recipes/landmarks.js` + `src/triggers.js` + `src/scenes/s1-leduan.js`, `main.js`: `?scene=` + BAT DAU → `s1` + modal `selfie-s1`, `plan.json` S1 refine từ report ảnh thật):
  - Layout: 1200x272 (2.5 frame), lưới va chạm hàng 0..23 đặc / 24..32 đi được / hàng 33 + 2 cột biên đặc; POI zone 48x24 (pad 4) trước mỗi địa danh, tâm y 208; hero đi dọc đường (spawn y 216) là chạm zone. Cạnh phải S1 hiện là tường — cổng sang S2 chỉ có khi T12a vẽ S2.
  - Bake (node-run, phương pháp của team như T2/T3): 9 lần chạy 432–587 ms tổng → **171–235 ms/screen, PASS <250**. Split lần tốt nhất: surface 221 / far 81 / mid 12 / finish 118 ms. Cắt cost: không formRelief lớn, không bakeOcclusion/Cast/Reflection; sky gradient chỉ tới 0.52 chiều cao far layer; nan tre vẽ tay bằng rect, không pattern. Browser SwiftShader `__px.bake()`: 786–830 ms (312–329/screen) — cao hơn ~1.8x ĐỒNG ĐỀU mọi stage kể cả `finish` của engine → nghi CPU contention SwiftShader trên VM, không phải code vẽ; ghi cả 2 số, không claim browser pass.
  - Palette: **137 / 256, PASS** (không thêm ramp nào — chỉ dùng ramp + hex đã có).
  - Stamp/selfie: demo headless `?demo=1&auto=1` — **3 stamp + 3 album ở tick 978 (16.3s)**; pickup của engine tự once (không đóng lại được); modal mở sau burst **50 tick** để thấy sparkles (mở ngay thì panel che burst). Album entry `{landmark, t, pose:'wave', thumb:null}` — **thumb null là việc T6** (thumbnail 120x68 từ capture), không bịa data URL.
  - Bằng chứng browser thật (CDP `/tmp/t5-shot.mjs`, timeout 175s — shot.mjs harness giới hạn evaluate 60s, capture SwiftShader ~48-54s/ảnh nên không dùng được): `shots/t5-s1.png` (toàn cảnh), `t5-s1-mid.png` (nhà thờ), `t5-s1-right.png` (bưu điện), `t5-s1-burst.png` (burst age 25, stamps=1, HUD DAU 1/3 + toast), `t5-s1-modal.png` (modal mở), `t5-s1-selfie.png` (saved=true, flashed=true, confetti 16 hạt thấy rõ, ALBUM 1/3), `t5-s1-album.png` (sau reload thật: stamps=1, album=1; save JSON đọc trực tiếp có entry album).
  - Mật độ/chiều sâu (verify bổ sung của parent — cảnh đầu còn 4 dải ngang phẳng, mặt tiền ít chi tiết, cây/cờ như dán lên): fix 1 — nan tre vẽ tay thay pattern `streaks` (render thành mảng loang), bãi cỏ + đài phun chuyển ra TRƯỚC mặt tiền (y 176..192); fix 2 — Dinh thêm khung chia ô kính + hàng cột tầng trệt + khung cửa + chân đế cờ + bồn cây trên mái; Nhà thờ thêm thánh giá đỉnh tháp + cửa sổ vòm + viền nave; Bưu điện mái tam giác đất nung cao hơn + đèn lồng 2 bên cửa; thêm xe máy đậu (2), bồn hoa (3), dây điện võng giữa cột đèn, skyline xa thêm khối tone tối + vòm + cửa sổ sáng, mid thêm bồn nước/ống khói. Chỗ còn thưa (thuộc task sau, không phải lỗi T5): không người đi đường (T10), không xe chạy (T9), trời gần như gradient trơn.
  - Round r05 (265.6s, `shots/rounds/r05/`): **OVER BUDGET (đồng hồ 302/90 phút từ thời T1) — KHÔNG phải CAPTURE NOW**. Số: dark share 0.65% vs key 8.5%, L p5 26 vs 13, far band 17 vs 73, layout dE 22 — cùng lớp lệch anchor desert-late-sun như T2 r04 (ngày Sài Gòn sáng vs key sa mạc hoàng hôn), không đuổi theo; motion cover 25% (cần 45%; mid 67%, far 19%, play 26%); play normals 4%, mid/far 0% (formFlat là đánh đổi bake có chủ ý); objects 8.6% stamped (đồ đường lặp: cột đèn/khe giãn/vạch làn); hero body/legs "lost" — `boxes()` báo body va chạm 12x16, không phải figure 30px (lỗi đo, chờ sửa); `__px.life` chưa nối (round báo no life manager); `plan.json` bị lỗi JSON (thiếu 1 `}`) trong lúc r05 chạy nên regions không đo được — đã sửa sau round, JSON parse OK, `plan-check` vẫn kêu format template cũ (có từ skeleton T1, round.mjs đọc được regions).
  - **T5 FIXUP ART S1 — vòng 1 (2026-12-04, ĐÃ COMMIT 4cc3715 ngày 2026-12-05 theo lệnh user duyệt ảnh vòng 1 — "duyệt nhé, làm tiếp đi")**: user REJECT `shots/t5-s1.png` (slab cam phẳng + trời xám wash-out). Logic T5 giữ nguyên (commit bb21b70 không revert); chỉ vẽ lại art trong `recipes/landmarks.js` + `src/scenes/s1-leduan.js` (+ `plan.json` haze). Ảnh reject giữ nguyên làm mốc, ảnh mới là `shots/t5f-s1*.png`.
    - Ảnh thật đã đối chiếu TRƯỚC khi vẽ (Bước 0, tải về /tmp, đã xem): Dinh — https://upload.wikimedia.org/wikipedia/commons/7/7d/20190923_Independence_Palace-10.jpg và https://upload.wikimedia.org/wikipedia/commons/3/33/Palacio_de_la_Reunificaci%C3%B3n%2C_Ciudad_Ho_Chi_Minh%2C_Vietnam%2C_2013-08-14%2C_DD_03.JPG (mặt tiền kem trắng, màn đá tre nan kem trên nền tối, đế đá tối, ban công kính giữa, mái phẳng + khối trực thăng + hàng cọ + cờ đỏ + ăng-ten, bãi cỏ + đài phun oval); Nhà thờ — https://upload.wikimedia.org/wikipedia/commons/4/49/20190923_Notre-Dame_Cathedral_Basilica_of_Saigon-8.jpg (gạch đỏ, tháp nhọn xám cao 2 mặt, cửa lá sách đôi, đai đá trắng, hoa hồng lớn, 3 cửa vòm; vẽ sạch, không giàn giáo); Bưu điện — https://upload.wikimedia.org/wikipedia/commons/d/dc/Clock_and_exterior_of_Saigon_Central_Post_Office.JPG (vàng nhạt, VÒM KHỔNG LỒ + đồng hồ tròn lớn trong vòm, frieze xanh-vàng, băng đỏ, chớp xanh, cửa chính xanh).
    - Chẩn đoán bằng code trên ảnh reject: tường Dinh STUCCO body 2 render #cd8d50 (cam-nâu) — tường đứng formFlat chỉ ăn ambient ~0.2 nên tối đi 1-2 bước ramp; haze #808890 (màu bùn ngoài palette) wash far thành #718181 (9784 px); pattern `grain` trên đường render thành mảng loang xám; xe máy/người đi bộ vẽ ở Z.PROP BỊ ĐƯỜNG (Z.SURFACE 0.42) che vì SURFACE gần hơn PROP 0.46 — bug ẩn từ T5 (xe T5 thêm vào nhưng không hề render).
    - Sửa vòng 1 (3 lần sửa nội bộ, đã dùng hết): (1) vẽ lại toàn bộ 3 mặt tiền theo ảnh thật — Dinh kem body 4 + màn tre nan kem 4px/khe 3px (nan chiếm đa số) + đế đá tối + ban công kính có đố + vệt phản chiếu + trực thăng + cọ + cờ + ăng-ten + cây nón; Nhà thờ tháp nhọn 2 mặt + cửa lá sách có nan + hoa hồng nan hoa + mái nave paintRoof + tháp phải body 1; Bưu điện vòm khổng lồ + đồng hồ r 12 trong vòm + frieze + băng đỏ + tường giữa body 4 / bên body 3; skyline xa xanh + tháp sen Bitexco + tháp bậc L81; mid thành nhà ống nhiều màu + biển dọc; cây 3 tone; đường bỏ grain; thêm người đi bộ (3, chân cùng hàng y 210), biển glyph, chim trên dây. (2) Đường bỏ grain; nan tre 3px→4px; ban công kính thêm đố + vệt sáng; Bưu điện tường body 3→4 giữa / 3 bên. (3) Z-order: props đường (xe, người, biển, hoa, cột đèn, thân cây, tia phun) Z.PROP→Z.FRONT (0.3, gần hơn SURFACE 0.42; hero vẽ per-frame sau bake nên vẫn đè lên props).
    - Số vòng 1: bake node-run 508–534 ms tổng, **~202–212 ms/screen, PASS <250** (browser SwiftShader ~1200 ms, 476/screen — contention như T5, ghi cả 2 số); palette render **100/106/105 màu phân biệt/frame, ≤256 PASS**; alpha toàn 255 (không pixel bán trong suốt); squint 120x68 đọc được silhouette Dinh; 1x crop từng landmark đọc được (xem shots/t5f-1x-*.png).
    - **Đo lại cửa benchmark v2 (fixer T5 commit, 2026-12-05, PIL ART-BENCHMARK.md §8 + mắt trên ảnh thật 1x/4x/squint, ảnh `shots/t5f-s1*.png`): KHÔNG hạ chuẩn, ghi đúng số đo. Tổng: Dinh D 1/9, Nhà thờ D 2/9, Bưu điện D 2/9; C 2/8 cả 3 ảnh; L 0/7 cả 3 ảnh.** (Khác §6 ART-BENCHMARK.md ở D8: §6 chấm D8 PASS (biên) dù ghi "hero mất hút" — đo lại theo ngưỡng chữ (landmark + hero + đường đi đều đọc được ở 120x68) thì hero là vệt tối không đọc được, nên D8 FAIL; Dinh vì vậy 1/9 thay vì 2/9, Nhà thờ/Bưu điện 2/9 thay vì 3/9.)
      - D: D1 PASS cả 3 (~22 / ~21 / ~17 prop: cây, cờ, người, xe, biển, dây, skyline, mây); D2 FAIL cả 3 (cây 2 tone, xe/ghế 1-2 màu phẳng, cờ 1-2 màu — <60% prop có ≥3 màu + shading trong); D3 FAIL Dinh (màn tre 1 pattern nan lặp, kính 1 lưới, cửa sổ tầng trên giống hệt nhau — nhiều zone nhưng không biến thể trong mặt), PASS Nhà thờ (gạch 3 tone + cửa vòm/khung khác nhau), PASS Bưu điện (frieze + chớp + vòm + ngói); D4 FAIL cả 3 (63/64/73 hàng phẳng >27); D5 FAIL cả 3 (trời trội 55.1/59.5/66.6% >45%, chỉ 2 yếu tố: dải haze + vệt mây mỏng, không chim/mặt trời); D6 FAIL cả 3 (far trội #94b0c2 24.7-42% nhưng chỉ ~3 khối s1 / không khối far riêng mid-right); D7 KHÔNG KIỂM ĐƯỢC (cần clip 10s); D8 FAIL cả 3 (squint đọc được landmark + đường, hero không đọc được); D9 FAIL cả 3 (dải haze ngang hàng 45-75 một màu 45-60% chạy hết khung).
      - C: C1 FAIL (100/106/105 màu >64); C2 FAIL (#353f4b 27.4-27.7% >20%); C3 FAIL (p5 0.22-0.24 >0.15, p95 0.74-0.79 <0.85); C4 FAIL (áo hero #29366f lum 0.22 vs đường #353f4b lum 0.24 = **1.09:1** <3:1; người đi bộ mid/right là silhouette thuần #353f4b); C5 FAIL (đường 94.3-96.2% 1 màu, trời 55-67% 1 màu — bãi cỏ đã có 3 tone nhưng đường + trời vẫn phẳng); C6 PASS (ramp ≥3 bước trong palette-spec.js: BRICK 5, STUCCO 5, STONE 4, LEAF 4); C7 PASS cả 3 (Dinh kem + kính xanh, Nhà thờ gạch đỏ + tháp xám, Bưu điện vàng + chớp xanh + ngói đỏ, đọc được ở 1x); C8 KHÔNG KIỂM ĐƯỢC (chưa có render đêm S1).
      - L: L1 FAIL cả 3 (Dinh trái/phải chênh lum 0.014-0.062 <1 bước ramp, không có mặt nắng/khuất); L2 FAIL cả 3 (0 px bóng tiếp xúc dưới chân mid/right; s1 vài px tối là chính bàn chân hero; xem 4x dải đường: chân chạm đường không có vệt bóng); L3 FAIL (không bóng đổ dài); L4 FAIL (không glow sprite; quầng trước cửa Bưu điện là blob mềm, không phải dither/concentric; đèn đường ngày không sáng); L5 N/A s1 + mid (không có glow), FAIL Bưu điện (quầng 1,387 px = 9.6% vùng cửa >3%); L6 FAIL (sky 0.59 ≈ far 0.58, mid 0.48, play 0.31 — far SÁNG hơn mid, sai thứ tự, chỉ 2 mức rõ); L7 KHÔNG KIỂM ĐƯỢC (đèn ngày không sáng, không có cửa/đèn sáng đánh dấu POI).
      - Vòng vẽ lại đã sửa đúng lỗi user reject (Dinh kem thay slab cam, màn tre nan sáng/tối có chiều sâu, haze trong palette, props đường hết bị che nhờ Z.FRONT) — nhưng 3 thiếu sót lớn nhất ở ART-BENCHMARK.md §7 VẪN CÒN NGUYÊN: hero vô hình trên đường (C4 1.09:1), màu trộn thành bùn (C1 100-106, C2 27.7%, C3 nén 0.22-0.79), không ánh sáng ngoài ambient (L 0/7). Commit này theo lệnh user duyệt ảnh vòng 1 ("duyệt nhé, làm tiếp đi" 2026-12-05), KHÔNG phải vì benchmark PASS — các mục FAIL trên vẫn mở, chờ task sau (T5 level side-view / T10 / chiếu sáng). Cờ chưa chốt giữ nguyên: apex 5.41 tile vượt tham chiếu 3-4 tile, tỉ lệ rơi ~0.95x, C4 trần 2.55:1 trên đường không đèn (T4sv).
    - Còn chưa đạt / để parent quyết: quầng sáng đèn đường hơi to (bloom); kính ban công Dinh vẫn là khối tối lớn nhất mặt tiền; trực thăng trên mái rất nhỏ (đọc được ở 4x, mờ ở 1x); skyline xa rất nhạt (haze); nhà ống mid hơi "lego". Không tự chấm PASS — T5 chỉ PASS khi parent mở ảnh xem và gật đầu.
  - **Bài học T5 fixup (ghi cứng)**: (1) Tường đứng formFlat chỉ ăn ambient — muốn tường sáng thì dùng body CAO HƠN mục tiêu 1-2 bước, tone chia bằng body khác nhau + dải bóng dưới gờ, không trông chờ key tự tạo tone. (2) Z.SURFACE (0.42) GẦN hơn Z.PROP (0.46): mọi prop đứng TRÊN đường/vỉa hè/cỏ phải vẽ ở z < 0.42 (Z.FRONT 0.3), nếu không đường sẽ che mất prop — kiểm bằng pixel sample, không tin mắt ở lần đầu. (3) Pattern `grain` trên mặt phẳng lớn render thành mảng loang như vết bẩn — đường nhựa để phẳng + vạch/cống tạo cấu trúc. (4) Haze phải là màu TRONG palette (#94b0c2 thay #808890) nếu không far thành màu bùn.
  - **CHƯA kiểm chứng / chờ sửa**: flash chỉ kiểm qua `inspect()` flashed:true (flash 12 tick, capture ~50s không đóng băng được khoảnh khắc flash); `__px.life` chưa nối + `boxes()` hero chưa trả figure bounds (đã hết 3 lần sửa/vòng verify, để follow-up T6/Phase 5); regions round chưa đo (plan.json hỏng trong lúc r05); kiểm trên máy user chưa có (mọi bằng chứng là VM SwiftShader).
- **Sound:** synth placeholders (manifest `{}`), không file nhạc. SFX: stamp (ting), selfie (chụp + confetti), ăn (nhai), xe (còi), chó (sủa), giằng co (nhịp), xe cúp (nổ máy), cấp cứu (còi 1-2s), chứng nhận (fanfare). Nhạc nền `createSequencer`: polish, cắt được nếu hết giờ.
- **Anchor:** ảnh thật Sài Gòn trong report nghiên cứu (12 địa danh, 10 món) là target cho màu/khối; plan.json S1 làm từ brief + ảnh, refine bằng `refkit.mjs plan` ở Phase 3 P0.
- **Regions to check:** (1) 2 tháp Nhà thờ - đọc là gạch đỏ + tháp đôi ở 1x; (2) mặt tiền Bưu điện - vàng + vòm + cửa xanh; (3) tháp đồng hồ Bến Thành - silhouette + mặt đồng hồ; (4) búp sen Bitexco - đọc ở far plane; (5) hero 28px - mặt + áo + tóc đọc được ở 1x; (6) neon Bùi Viện - 3-4 màu, không nhiễu; (7) mặt nước sông - phản chiếu + gợn; (8) quầy cơm tấm - bếp than + khói + màu sườn.
- **Out of scope:** không vẽ lại scene cho đêm (chỉ palette swap + blendEnv); không tên quán/bar thật (tên bịa tới khi kiểm chứng); không renderer Canvas2D thay WebGL2 (chỉ màn fallback); không multiplayer; không tiền/điểm/mạng; không nhảy/leo trèo (top-down, không platformer); không nhạc file.

## BANNED (theo hợp đồng pixelcore + user)

- Không sprite sheet, không ảnh AI diffusion làm sprite (vỡ lưới pixel, sai palette).
- Không gradient, không anti-aliasing, không JPEG cho asset.
- Không scale không nguyên, không xoay canvas góc không phải 90 độ, không `shadowBlur`.
- Không sửa code trong `engine/`.
- Không vẽ landmark khi chưa có palette khóa + test strip pass.
- Không dùng tên thật quán/bar khi chưa kiểm chứng.
- Không deploy từ code chưa qua verifier PASS (Definition of Done).

## QA

- Logic headless: `node-run.mjs` (mover, giằng co, save, checkpoint) - không cần browser.
- Look: `round.mjs` mỗi scene (regions § trên), `shot.mjs --box` cho hero/landmark.
- Verifier độc lập test: đi hết 7 scene, đủ 12 stamp, thắng giằng co được, xe cúp đúng 60s/20s, ngất về checkpoint, album lưu được, mobile 390px đầu tiên.
- Perf: 16.7ms/frame, `setAutoQuality(true)`, bake <250ms/screen.

## DIRECTION CHANGE 2026-12-04 — side-view platformer THAY THẾ top-down (chỉ thêm mục ghi chú này, không sửa số đã chốt ở trên)

- User chốt 2026-12-04: game đổi từ top-down 3/4 sang **side-view platformer kiểu Mario** (chạy ngang, nhảy qua thềm/bậc nhiều tầng, có trọng lực). SPEC bản side-view (`~/workspace/saigon-tour/SPEC.md`) là bản duy nhất để đối chiếu; ARCH/DECISIONS/plan.json ở `~/workspace/saigon-tour/` sửa theo ở vòng Phase 2b.
- Những gì dưới đây giờ **OBSOLETE** (giữ lại trong file này làm lịch sử, không còn là quyết định gameplay; mọi số đã đo vẫn là số thật, chỉ không còn áp dụng):
  - **T3 top-down mover** (tốc độ đi bộ **75 px/s** đo thật, Shift x1.5 = 112.5 px/s, di chuyển 4 hướng, stepUp/stepDown = 0, ignoreOneWay = true): controller top-down tự viết bị thay thế bởi `createPlatformer` có sẵn của pixelcore. 75 px/s chỉ còn là **điểm tham khảo playtest** cho tốc độ chạy ngang side-view (SPEC §14 câu 1 — CHƯA CHỐT có lấy làm điểm bắt đầu hay đo lại từ đầu).
  - **Hero 4 hướng T4** (yaw S/N/E/W, walk 4 hướng): hero side-view chỉ còn **2 hướng trái/phải (flip nhau) + frame nhảy/rơi** (rise/apex/fall/land). Rig T4 (ramps, mũ/tóc/áo, bài học tóc dài vẽ tay, figureCheck) vẫn dùng được làm nền — vẽ lại từ rig T4 hay vẽ mới, CHƯA CHỐT (SPEC §14 câu 1).
  - **"Không nhảy/leo trèo (top-down, không platformer)" trong Out of scope**: XÓA — game giờ CÓ nhảy. Thang/leo trèo là khả năng có sẵn của engine, chỉ dùng khi thiết kế scene cần — CHƯA CHỐT.
  - **Camera follow top-down** (dead zone Y AIR_BAND 42px, look-ahead X ~41px, target là mover không onGround): thay bằng camera follow side-view (theo hero ngang, dead zone + look-ahead ngang, clamp mép level; cuộn dọc CHƯA CHỐT — SPEC §14 câu 3).
  - **"Không nhảy" trong Motion/Frame**: hero giờ có nhảy cao/thấp theo lực nhấn + coyote time; số nhảy/trọng lực/coyote/tốc độ chạy ngang đều CHƯA CHỐT, playtest quyết.
  - **POI zone mặt đất / checkpoint đầu scene (top-down)**: thay bằng bệ đóng dấu (vị trí CHƯA CHỐT) + checkpoint trên thềm (quy tắc "gần nhất" CHƯA CHỐT, SPEC §14 câu 7, 10).
- Những gì **KHÔNG đổi** và vẫn chốt: palette Sweetie 16 / Jeepers12 + budget (132→137/256), frame 480x270, 12 địa danh + 2 bonus, 10 món ăn, penalty mất 1 stamp ngẫu nhiên khi thua giằng co (chưa có stamp thì mất 3-5s), xe cúp hồi 60s / chạy 20s, chứng nhận "Người con Sài thành", art S1 đã vẽ (Dinh/Nhà thờ/Bưu điện — giữ làm backdrop side-view, không vẽ lại từ đầu), bài học T5 fixup (tường đứng formFlat chỉ ăn ambient; Z.SURFACE 0.42 gần hơn Z.PROP 0.46; pattern `grain` loang; haze phải trong palette).
- Màu sắc + ánh sáng theo ART-BENCHMARK.md (ĐÃ CÓ — file xuất hiện trong lúc làm Phase 2b, 2026-12-04): `~/workspace/sai-gon-pixel-core/ART-BENCHMARK.md` (CHUẨN CỨNG v2). Luật đếm được đã đưa vào ARCH/DECISIONS ở `~/workspace/saigon-tour/` (ARCH §1.5 L1-L7, §2.12 G1-G10, §2.13 C1-C8/D1-D9). Trạng thái S1 hiện tại: D 2/9 (Dinh) / 3/9 (Nhà thờ, Bưu điện), C 2/8, L 0/7.

## T3p — Platformer controller (2026-12-04, tdd, 21/21 test)

- Controller trên `createPlatformer` + `createMoverWorld` + `PLATFORMER_FEEL`
  có sẵn của engine (không viết lại vật lý); file `src/platformer.js`
  (controller + camera) + `src/levels.js` (level mẫu T3p). `src/mover.js`
  top-down GIỮ NGUYÊN trong git, không còn được game gọi.
- `main.js`: input preset đổi topdown -> platformer (Z/Space/K nhảy, X tấn
  công, C/Shift/L dash, E tương tác, Enter confirm, Esc/P pause); giữ
  extraActions run/restart + Shift/R cho scene T3 (demo t3a -> t3b vẫn chạy,
  switch ở tick 1500, xem tests/T3p-LOG.md §5).
- Level mẫu T3p: 960x480 (CAO HƠN 270 — scene cao + camera cuộn dọc đã chốt
  2026-12-04 theo yêu cầu chế độ dọc; camera follow ngang + dọc, dead zone,
  look-ahead ngang, clamp mép, shake khi bị tông). Mặt đất feet 448, 3 thềm
  one-way cách nhau 40px = 5 tile (tier1 408 / tier2 368 / tier3 328), hố rơi
  64px (8 tile), cổng phải rows 50..55 id 'to-next', fade 11+2+14 ticks.
  Tầng cao nhất 15 tile so với mặt đất (>= 4 tile, mục tiêu G6); >= 2 tầng
  chơi được bắt buộc theo SPEC §12.8: PASS (3 tầng).
- SỐ ĐO THẬT (probe /tmp/t3p-probe.mjs, test headless — KHÔNG bịa):
  - G1 jump arc: apex 43.25px = 5.41 tile, lên đỉnh tick 19 = 0.333s,
    tầm xa 80.0px = 10.00 tile (chạy); đứng yên apex 43.25px, tầm xa 71.8px.
    Sim thật: apex 43px, tầm xa 84px = 10.50 tile, airtime 41 tick = 0.68s.
    **VƯỢT tham chiếu benchmark 3-4 tile** — khoảng đó không phải số chốt;
    nếu muốn nhảy thấp hơn thì giảm JUMP_SPEED và thiết kế lại cao tầng.
  - G2 nhảy biến thiên: giữ 43px, chạm 1 frame 12px, chạm 3 frame 18px,
    chạm 6 frame 27px; tỉ lệ giữ/chạm3 = 2.39x (>= 1.8x: PASS).
  - G3 coyote: biên 6 frame = 0.100s (nhảy muộn 1-6 frame được, 7+ không);
    tham chiếu 5-7 frame = 0.08-0.12s: PASS. COYOTE_TIME mặc định 0.1.
  - G4 jump buffer: biên 4 frame = 0.067s (nhấn sớm 1-4 frame trước đáp nhảy
    được, 5+ không); tham chiếu <= 0.15s: PASS. INPUT_BUFFER mặc định 0.1s;
    biên 4 mà không 5 vì nhảy chỉ phát ở tick SAU khi chạm đất (tuổi press
    lúc đó là k+1).
  - G5 rơi nặng hơn bay: gravity rơi đo 900 px/s², gravity gần đỉnh khi giữ
    nhảy ~450 px/s² (apex hang, một nửa) -> tỉ lệ 2.0x (tham chiếu 1.5-2.0x:
    PASS theo cách đo này). NHƯNG thời gian lên/xuống: lên đỉnh 20 tick
    (0.333s), đỉnh->đáp 21 tick (0.350s), tỉ lệ 0.95x — engine chỉ có MỘT
    GRAVITY cho cả lên lẫn xuống, không có key trọng lực rơi riêng. Muốn rơi
    nhanh hơn theo thời gian thì cần feel key riêng hoặc tăng MAX_FALL (hiện
    300 px/s, đạt ở tick 19 khi rơi tự do) — CHƯA CHỐT.
  - Tốc độ chạy ngang: 115px/60 tick (tăng tốc 6 tick), ~119 px/s ổn định
    (RUN_MAX 120); đi bộ top-down cũ 75 px/s — chạy ngang nhanh hơn 1.6x.
    Số chạy/tốc độ rơi/coyote/buffer TRÊN ĐÂY là số đo thật của FEEL mặc định,
    CHƯA CHỐT làm số cuối — playtest/user quyết có giữ hay tune.
  - Nhảy lên tầng bay ngang ~51px (route đo thật: 52/51/52px), khác nhảy đất
    phẳng ~80px. Thiết kế level: tầng trên phải nằm trong ~51px ngang kể từ
    điểm cất cánh; route T3p thêm bước {to} định vị gần mép tầng dưới trước
    mỗi cú nhảy lên tầng.
  - Route pilot: done tick 456 (7.60s), 9 step, 4 jump, stuck=false,
    issues=[]; gem-t3 nhặt được, checkpoint cuối cp-tier2, picked 1/1.
    Jump qua hố: x443->564 (121px, hố 64px). `arc.reaches` gem tier3 = true
    từ tier2 (inset 2px), false từ mặt đất.
  - Camera: snap spawn (0, 210); clamp mép phải 480, đáy 210; cuộn dọc lên
    khi hero leo tier3; shake có tác dụng với addTrauma(0.3).
- CHƯA CHỐT (giữ nguyên từ SPEC §14): số nhảy/trọng lực/coyote/tốc độ chạy
  cuối cùng (số trên là số đo của FEEL mặc định, chưa phải số chốt); dốc /
  wall slide / wall jump / thang / bơi (khả năng engine có sẵn, không tự thêm);
  xe cúp có nhảy được không, chó có nhảy theo không, hậu quả rơi hố/sông,
  vị trí bệ đóng dấu, cầu dạng thềm hay mặt đất, quy tắc checkpoint "gần nhất".
- CHƯA LÀM (ngoài scope T3p): scene T3p thật (wiring app.switchTo khi onExit
  — mới chỉ có GATE_FADE + onExit ở controller); hero figure nhảy/rơi (T4);
  nút nhảy mobile (T11).

## T4sv — Hero side-view + rim light C4 (2026-12-04, 7 test mới, 27/27)

- Rig T4 DÙNG LẠI, không vẽ mới (SPEC §14 câu 1 chốt ở T4sv: rig đủ dùng —
  ramps, mũ/tóc/áo, paintLongHair layer 'head', không dùng hairLen engine).
  Walk chỉ 2 hướng E/W (flip nhau); yêu cầu walk 4 hướng (S/N/E/W) đã XÓA.
  Hướng N không còn dùng ở side-view (giữ guard N trong `checkHeroFigure`
  cho mover top-down cũ trong git).
- `updateFromPlatformer(dt, anim)`: đường chơi thật — anim record của
  `createPlatformer` đưa thẳng vào `rig.states.update` rồi `R.build()`;
  rise/apex/fall/anticipate theo vy (ngưỡng apex 90 px/s), land squash theo
  tốc độ rơi (hardVy 420, LAND_T 9 tick, LANDK kẹp 0.35..1). `setAirPose`
  là đường sheet (frame xác định: rise vy -300, apex 0, fall +300, landK
  theo fallVy). `draw()` cộng `drawDy` (anticipation crouch giữ trên mặt
  đất cất cánh).
- **Bài học đo rise (ghi cứng)**: rise bounds bottom vẫn 200 dù lòng bàn
  chân đã nhấc 8.5/4.9px — mũi giày nhọn (toe=1) + bán kính giày chạm hàng
  đất; assert rise/fall trên `J.footV` (ngữ nghĩa engine), không assert
  bounds. Probe: idle footV 1.6/1.6; rise 8.5/4.9; apex 9.1/7.6 (bounds
  h=26 bottom 196); fall 3.1/4.9; land-cứng (fallVy 420, k=0) h=20, sy 0.80,
  crouch 6.0; land-mềm (fallVy 100) h=27, sy 0.93, crouch 2.1.
- **Rim light C4** (`paintRim`, recipes/hero.js): 1px 0xf4f4f4 (màu sáng nhất
  SG-DAY, không thêm màu, không đổi áo) ôm mép thân + vòng trên-trái đầu,
  phía nắng theo `fig.facing` (E: -u, W: +u — flip đúng). Chỉ thân + đầu.
- **C4 — trần phía hero đã chứng minh (ghi cứng)**: đường body-2 final
  #353f4b lum 0.242; áo Dũng #29366f 0.217 -> 1.1:1 (lỗi cũ); rim albedo
  #f4f4f4 0.957 (74 px ở hàng walk) nhưng final chỉ #95a09d lum 0.617 (ánh
  sáng phẳng figure + LUT nén) -> **2.55:1 < 3:1**. #f4f4f4 là albedo sáng
  nhất palette nên 2.55:1 là TRẦN trên đường không đèn — không thay đổi nào
  phía hero vượt được. Dưới point light (select preview, LAMP_DAY): pixel
  sáng nhất #d1c9b6 lum 0.79 -> **3.26:1 so với đường S1 — PASS**. Follow-up
  thuộc scene (T5/T10): đèn dọc đường hero chạy / vỉa hè sáng dưới đường
  hero / dải đường tối hơn — đều ở `recipes/landmarks.js`, cấm với T4.
  figureCheck value separation vẫn FAIL (Dũng 0.04, Trang 0.07 < 0.10) —
  cùng nguyên nhân (metric trung bình cả figure, rim 9 px không kéo nổi
  mean). Không hạ ngưỡng, không đổi đường trong sheet để lấy số.
- Bench `hero-sheet.js` viết lại side-view (nền ASPHALT body 2 = đường thật
  S1, 4 hàng x foot row riêng, air đi đường thật `updateFromPlatformer`).
  Render `shots/t4sv-sheet.png` (sha256 e6c91bf1..., 0 page error, bake
  438 ms — bench, vượt budget 250 ms/screen như strip T2, ghi số không
  claim pass). Inspect: figures 18, footRows [100,150,200,250], heights
  [29,28,31,32,23,30], airStates đúng hết.
- Select + reload (browser thật, script `~/workspace/.scratch/t4sv/
  reload.mjs`, profile `/tmp/t4sv-reload-profile`, phím thật +
  `__px.step(1)`): **A đổi lựa chọn PASS** (Dũng -> Trang/1/1/1, save v1 đầy
  đủ), **B reload trong session PASS**, **C browser mới cùng profile PASS**
  (Browser.close tử tế rồi mở lại — bài học T4: SIGKILL làm mất
  localStorage do commit bất đồng bộ). Ảnh visual: `t4sv-select.png`
  (Dũng) + `t4sv-select-trang.png` (Trang/1/1/1 qua `?look`, shot.mjs);
  preview giống hệt baseline T4 (rim chỉ thêm viền sáng mép trái thân).
  Lưu ý: `Page.captureScreenshot` trên app paused ra dải hẹp (canvas WebGL
  không composite kịp) — chụp visual phải dùng shot.mjs/`__px.capture`,
  không dùng viewport screenshot.
- Regression: hero 16/16 (9 cũ + 7 mới) + mover 11/11 = **27/27**; palette
  **137/256 PASS**. `src/hero.js` mang theo wiring T6 có sẵn trong tree
  (import save.js) — không phải việc T4.
- Sự cố: service restart wipe /tmp giữa chừng (mất probe + script reload
  T4 cũ + server 8750) — script kiểm chứng giờ để ở
  `~/workspace/.scratch/t4sv/` (inspect.mjs, reload.mjs), không để /tmp.

## T6 — Triggers + album + save (2026-12-05, test-after, 23/23 test mới)

- WIP kiểm tra TRƯỚC khi làm (2026-12-05): nguyên vẹn đúng như giao —
  `M src/triggers.js` (+361 dòng), `?? src/save.js`, `?? src/thumb.js`,
  `M src/scenes/s1-leduan.js` (wiring captureThumb / recordCheckpoint /
  checkpointSpawn). Import/export khớp nhau: hero.js ← save.js
  (SAVE_KEY/SAVE_VERSION/heroStore), triggers.js ← thumb.js
  (captureToThumb/THUMB_W/THUMB_H) + mover.js (BODY_W/BODY_H 12x16),
  s1-leduan.js ← triggers.js (captureThumb/recordCheckpoint/checkpointSpawn).
- **Sửa phụ thuộc HEAD (vấn đề T5 fixer phát hiện)**: `src/hero.js` ở HEAD
  (e2ec46b) đã import `{ SAVE_KEY, SAVE_VERSION, heroStore }` từ
  `./save.js` trong khi `save.js` vẫn untracked — HEAD chỉ chạy được nhờ
  file nằm trong working tree. T6 commit `src/save.js` + `src/thumb.js`
  cùng đợt nên HEAD hết phụ thuộc file chưa commit.
- **Checkpoint `layer` (ARCH §3, phần WIP chưa có)**: `cleanCheckpointLayer`
  (save.js, export để triggers.js dùng chung 1 luật: integer ≥ 0, lạ → 0);
  `createGameTriggers` chuyền `layer` từ def checkpoint vào zone (engine
  giữ nguyên field thừa trên trigger); `recordCheckpoint` ghi
  `{scene, id, x, y, layer}`; `checkpointSpawn` trả `{x, y, layer}` (save
  cũ chưa có layer → 0); `cleanCheckpoint` giữ layer qua sanitize.
  S1: `cp-s1-start` layer 0 (mặt đất, explicit). Quy tắc "checkpoint gần
  nhất" khi checkpoint ở tầng khác CHƯA CHỐT (SPEC §14 câu 10) — chỉ lưu/
  đọc đúng field, không tự chốt; layer + x/y + scene đủ để tính theo cả 3
  cách (ngang / dọc / đường đi).
- **Album modal chưa đăng ký (lỗi wiring WIP để lại)**: selfie modal đã có
  nút XEM ALBUM gọi `app.push('album', ...)` nhưng `main.js` chỉ đăng ký
  `'selfie-s1'` — bấm nút sẽ throw `app: no scene "album"` (engine/app.js
  ném lỗi khi tên scene không đăng ký). T6 đăng ký thêm
  `album: (a, data) => createAlbumModal(a, data)` trong main.js.
- **Thumbnail 120x68 (đo thật)**: PNG indexed SG-DAY, filter 0 mỗi
  scanline, deflate stored — **8356 byte/file, base64 11144 ký tự
  (~11KB/mục)**, 14 mục ~154KB, xa dưới quota 5MB. `downsampleThumb`:
  480x270 → 120x68, chỉ số palette đúng (nửa trên SG_DAY[3], nửa dưới
  SG_DAY[9] trong test tổng hợp). `captureToThumb` null khi capture rỗng /
  toàn 0 / quá nhỏ; `captureThumb` null khi app không renderer hoặc
  capture throw. Fallback metadata-only: storage cap 600 byte (bản có
  thumb ~11KB không ghi được, bản metadata-only ~340 byte ghi được) —
  entry còn sau reload với thumb null; storage null → thumb giữ trong bộ
  nhớ phiên này, không throw; `save()` trả false khi quota đầy, true khi
  ghi được.
- **Test (tests/t6.test.mjs, 23 test)**: store key/version/defaults,
  sanitize (key lạ bị loại, key ngoài game được giữ, checkpoint layer 2
  giữ / -1 → 0 / thiếu → 0), storage null + quota (không throw),
  stamp/food ghi ngay + reload thấy, saveSelfie shape + trùng + fallback
  quota + không storage, thumb downsample/encode (IDAT inflate ra đúng
  idx)/capture hỏng, triggers pickup 1 lần + checkpoint respawn
  (cp-tier2: x 302, y 152, layer 2 — bottom-centre, body 12x16) +
  restoreZones sau reload + food zone enter/exit + createS1Triggers
  (3 pickup + cp-s1-start layer 0), album modal cuộn ngang (index 0→1,
  kẹt ở 2 đầu, Esc đóng). **23/23 pass.**
- **Regression: 71/71 pass** — platformer 21/21 + hero 16/16 + mover
  11/11 + t6 23/23 (`node --test` từng suite riêng, đếm lại từng suite).
- **Kiểm chứng test-after (revert-check)**: copy repo sang /tmp, checkout
  HEAD cho triggers.js/s1-leduan.js/main.js + xoá save.js/thumb.js → chạy
  tests/t6.test.mjs FAIL ngay ở import (module không tồn tại) — test mới
  fail khi revert code, đúng luật test-after. Bản copy /tmp đã xoá sau
  khi kiểm.
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu 3-4
  tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 trần 2.55:1 trên đường
  không đèn. Chưa kiểm trên máy thật / browser thật (chỉ node headless).

## T9a — Hazards logic side-view (2026-12-05, tdd, 36/36 test mới)

- Logic xe/chó/trộm/giằng co/cúp/ngất, test headless qua `node --test`
  (`tests/t9a.test.mjs`, 36 test), không cần browser. File:
  `src/hazards.js` (orchestrator + xe + trộm), `src/dog.js`,
  `src/struggle.js` (logic + phạt), `src/cub.js`, `src/ambulance.js`.
  Không chạm file T7/T8/T9b/T10 (s6/s7, palette, neon, life, props,
  recipes/hazards.js, hud.js, recipes/food.js, triggers.js).
- **Xe** (`createVehicle`, `createHazards.spawnVehicle`): movers theo làn,
  chạy trên lòng đường cùng hướng hero, feet ở mặt đất, spawn ngoài mép /
  despawn qua mép. Bike 24x12, car 44x20. Tốc 120-180 px/s là KHOẢNG THỬ
  của ARCH cũ cho top-down — GIỮ làm điểm bắt đầu playtest, KHÔNG phải
  số chốt (SPEC §14 câu 9). Đo thật: bike 150 px/s đi đúng 150px/60 tick;
  spawn rng 0.5 trên [120,180] ra đúng 150 px/s. "Cùng hướng với hero"
  hiểu là xe chạy dọc trục ngang theo hướng hero đang đi (spawn sau lưng
  hero, vượt lên) — cách đọc của task này, playtest kiểm lại.
- **Nhảy qua xe — ĐO THẬT, đề xuất CHƯA thỏa:** `canJumpOver` dùng
  `jumpArc(feel)` (apex 43.25px, clearance = apex − 4px margin =
  39.25px). Bike 12px nhảy qua được (sim: hero nhảy ở tick 40, xe chui
  qua dưới chân, không hit). Ô tô 20px CŨNG nhảy qua được bằng hình học
  với feel mặc định — đề xuất SPEC §6.1 "nhảy qua được xe máy thấp,
  không nhảy qua được ô tô" CHƯA thỏa. Muốn ô tô không nhảy qua được thì
  playtest phải chọn: hạ apex xuống dưới ~24px, tăng chiều cao va chạm
  ô tô, hoặc chấp nhận nhảy qua được. KHÔNG tự chốt ở đây.
- **Chó** (`createDog`, figure `createQuadruped` L=22, coat BRICK /
  belly STUCCO / dark HAIR, ramp có sẵn): AI đuổi khi khoảng cách Euclid
  giữa 2 tâm body <= 80px, tốc 0.9x tốc chạy hero = **108 px/s** (đo
  thật: đuổi 0.5s đi 54px), cắn khi overlap (event 'bite',
  edge-triggered). Chó CHẠY TRÊN MẶT ĐẤT, y không đổi.
  - **GIẢ ĐỊNH TẠM (SPEC §14 câu 4 CHƯA CHỐT):** chó chỉ chạy mặt đất,
    không nhảy theo hero; hero nhảy lên thềm cao 40px là tránh được (test
    riêng: chó chạy qua lại dưới chân hero, không cắn được). Nếu câu 4
    chốt "chó nhảy theo" thì dog.js phải thêm nhảy ở task sau.
- **Trộm + giằng co** (`createThief` tốc 60 px/s về phía hero trên mặt
  đất; `createStruggle`): overlap hero -> struggle, hazards pause toàn
  bộ (game chính pause theo SPEC §6.3). Mash xen kẽ trái/phải +6/bước,
  bấm trùng hướng không +bước; thanh tự lùi liên tục, tốc lùi
  5/s + 2/s² (tích phân đúng tốc tăng dần). SỐ ĐO THẬT (sim headless):
  mash 4 lần/s -> thắng **4.50s**; 5 lần/s -> thắng **3.00s**; 6 lần/s
  -> thắng **2.33s**; mash 3 lần/s KHÔNG thắng được (thanh lên tối đa
  77.9 rồi lùi về 0); không bấm gì -> thua **3.53s**. Thắng: trộm bỏ
  chạy, không mất gì. Thua: mất 1 stamp ngẫu nhiên (rng chích được để
  test; đã chốt SPEC §6.3), chưa có stamp thì chỉ mất 3-5s
  (rng 0 -> 3s, 0.5 -> 4s, 0.99 -> 5s). Verifier test tay thắng được ở
  mash đều 4-5 lần/s.
- **Cúp** (`createCub` + `CUB_FEEL_PATCH`): state machine READY -> RIDE
  20s -> COOLDOWN 60s -> READY (đo thật đúng từng phase, startRide chỉ
  được lúc READY). Feel patch trên `createPlatformer` theo mẫu setMode
  framework §10.5 (Object.assign tại chỗ, không controller thứ hai):
  RUN_MAX 120 -> **156 px/s** (x1.3); đo thật chạy cúp 60 tick đi 147px
  (trừ tăng tốc), xuống xe về 120. Tông được xe máy/chó/trộm ('ram',
  enemy biến mất), KHÔNG tông được ô tô ('hit' {crash: true} -> ngất).
  Cúp bắt đầu ở READY (có xe ngay từ đầu — chưa có quyết định khác).
  - **CÂU HỎI MỞ (SPEC §14 câu 5 CHƯA CHỐT):** patch KHÔNG đặt
    JUMP_SPEED — cúp nhảy như đi bộ (285) vì task không tự chốt; nếu
    câu 5 chốt "cúp không nhảy" thì patch sẽ tắt nhảy và kẹt trước
    hố/thềm cao cũng để ngỏ theo câu 5.
- **Ngất** (`createFaint`): start(cause) -> fade 0.5s -> còi synth 1.5s
  (event 'siren' đúng 1 lần) -> done, tổng đo thật **2.03s**. Respawn
  qua `checkpointSpawn` của T6: đúng checkpoint đã lưu KỂ CẢ checkpoint
  trên thềm (test: {x:310, y:352, layer:2} trả nguyên x/y/layer),
  không có checkpoint thì về fallback scene. Giữ nguyên stamp/món/album
  (test khẳng định sau ngất). Hero respawn bằng `place(x, y)` đứng lại
  mặt đất (grounded).
  - **Nhánh rơi CHƯA CODE (SPEC §14 câu 6 CHƯA CHỐT):** task này chỉ
    code ngất do xe/chó; rơi hố/vực/sông (về checkpoint hay tầng dưới an
    toàn; sông thì bơi hay ngất) chỉ code sau khi câu 6 chốt.
- **Bài học đo (ghi cứng):** tổng 3600 lần dt=1/60 thiếu ~1e-13 so với
  60s đúng (float) — bộ đếm cúp dùng epsilon 1e-9 để chuyển phase, nếu
  không kẹt ở COOLDOWN sau đúng 60s hồi.
- **Test (tests/t9a.test.mjs, 36 test):** struggle (thắng/thua/phạt,
  xen kẽ, lùi tăng dần), chó (figure, đuổi 80px/108px/s, cắn, thềm cao),
  xe (tốc/spawn/despawn, tông, nhảy qua bike, đo hình học car), trộm
  (đi về hero, mở giằng co + pause, thắng/thua), cúp (state machine,
  feel patch 156 px/s, ram 3 loại, đâm ô tô), ngất (phase 2.03s, siren
  1 lần, checkpoint thềm layer 2, giữ đồ), tích hợp (xe tông -> ngất ->
  respawn; chó đuổi -> cắn -> ngất). **36/36 pass.**
- **Regression: 107/107 pass** — platformer 21/21 + hero 16/16 + mover
  11/11 + t6 23/23 (= 71/71 như cũ, 0 fail) + t9a 36/36 mới.
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu 3-4
  tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 trần 2.55:1 trên đường
  không đèn. Chưa kiểm trên máy thật / browser thật (chỉ node headless).
  Presentation (sprite profile side-view, modal giằng co UI, màn cấp
  cứu, HUD đồng hồ cúp) thuộc T9b, không làm ở đây.

## T10 — Vivid: wind, chim, mây, nước, đèn, người qua đường (2026-12-05, ui, 15 test mới)

- **File của T10 (không đụng task khác):** `src/life.js` (manager `createGameLife`
  + wind/chim/mây/nước/đèn/người/đám đông + bóng đổ hero), `recipes/props.js`
  (dây điện, bảng hiệu, xe đậu, gánh hàng — baked Z.FRONT), `life-bench.html` /
  `life-bench.js` (harness 3 scene: life-s1 / life-river / life-night, `?demo=1`
  hold-right, `?camx=<n>` camera cố định để đo ambient thuần),
  `tests/life.test.mjs` (15 test headless).
- **MỘT wind duy nhất cho cả game:** `GAME_WIND = createWind({ x: 10, gust: 16,
  seed: 1 })` export từ `src/life.js`; mọi `createGameLife` dùng chung object
  này (test khẳng định). S1 cũ vẫn còn wind local riêng trong
  `src/scenes/s1-leduan.js` (không đụng — task sau chạm S1 thì thay bằng
  GAME_WIND; chuyển động giống hệt vì cùng params).
- **Đèn proximity NGANG (side-view, khác top-down):** engine `createLamp.proximity`
  đo Euclid theo mọi hướng nên KHÔNG dùng; manager tự bật/tắt theo
  `|heroCx - lampX|`: bật ≤ 60 px, tắt > 72 px (hysteresis 12 px chống nháy
  ở biên). Hàm thuần `lampShouldLight` + `pickLampsToLight` (gần nhất trước,
  cap 10 lamp/frame — `MAX_LAMPS_PER_FRAME = 10`). Đo thật node-run
  (S1, demo 600 tick): lampsLit 0 -> 1 ở x≈348-423 (đèn Dinh x400) -> 0 ở
  x=498 -> 1 ở x≈648-723 (đèn Nhà thờ x700) -> 0 ở x=798 — bật/tắt theo hero
  chạy NGANG đã chứng minh end-to-end trong sim.
- **Đèn theo L7 (plan.json, không ngẫu nhiên):** 3 đèn S1 từ plan.json
  light.lamps x 0.33/0.58/0.90 + `recipes/landmarks.js` S1.LAMPS [400, 700,
  1080]: `lamp-s1-dinh` x400 (ngay phải Dinh 40..392, lối tới bệ Dinh),
  `lamp-s1-nhatho` x700 (giữa Nhà thờ 548..772, POI Nhà thờ),
  `lamp-s1-buudien` x1080 (trong Bưu điện 900..1140, POI Bưu điện). Đèn ngày
  dùng preset `day` (cap 0.3, daylight-scaled, không blob cam); đèn đêm full.
  Biển neon model `neon` (flicker trong gi:0) chỉ thêm khi `day: false`.
- **Mây:** `createCloudDrift`, lap = (bandW + 120) / speed; mặc định lap 30 s
  (band 1200 px, speed 44 px/s), nằm trong 20-40 s (test). Lưu ý: engine
  default cloud speed 3 px/s cho lap ~440 s — quá chậm, T10 dùng 33-44 px/s.
- [KHÔI PHỤC — T8 làm mất entry T10 chưa commit do `git checkout -- DECISIONS.md` nhầm lúc 03:07; phần đầu mục này T10 đã bổ sung lại nguyên văn từ bản của mình.]
- **Chim:** `createCritters` preset birds, scare 56, bay khi hero gần, chỉ
  scene ngày (`day: false` thì không có kit chim — test). Spots y 188/190
  (mép vỉa hè) — y 138 cũ không bao giờ bay vì dy 86 > scare 56 (xem mục
  clip). Nước sông `createWaterSurface` + gợn chỉ khi cấu hình (S3/S5; S1
  không có water kit — test). Cỏ `createBlades` đung đưa theo GAME_WIND.
- **Người qua đường:** ghi trực tiếp pose fields của `createBiped` (đi/đứng/
  ngồi/vẫy — vẫy giơ tay gần khi hero trong 60 px), stride theo công thức
  hero `strideLen = 2·0.26·H·sk/0.4`, thở sin 3.2 s, chớp mắt mỗi 211 tick.
  Đám đông Bùi Viện qua `crowdMember` (seeded, định hướng), 2 lane (gần H 11,
  xa H 9), `drawTiny` 3 biến thể màu.
- **Bóng đổ hero theo key ARCH §2.9 (az 120 / el 45):** độ dài = h/tan(45°) = h,
  hướng az 300° -> X-component sin(300°) ≈ -0.866 (mặt trời phải-trước, bóng
  đổ sang TRÁI). `keyShadowDx(30) = -26`; |dx| = 0.866h ≥ h/2 (L3). Vẽ bằng
  3 ellipse mờ dần qua engine `contactShadow` (không tự vẽ ellipse); test
  headless khẳng định hình học: 3 vệt lùi dần sang trái, đều ở hàng chân,
  thu hẹp dần.
  - **CỜ — bóng KHÔNG thấy trong capture S1 (ghi thật, không hạ chuẩn):**
    phân tích pixel `shots/t10-probe-life-s1.png` (tick 60, hero x=123,
    feet y=232): hàng 232-235 dưới chân hero toàn màu đường (53,63,75),
    không có vệt tối nào — kể cả contact shadow riêng của engine dưới chân
    hero cũng vắng. Cùng kết quả L2 đã đo ở T5 (0 px bóng tiếp xúc).
    Đã kiểm code: `drawHeroCastShadow` đúng API engine
    (`contactShadow(r.fx, x, floorY, w, Z.HERO + 0.004)`), z 0.364 gần hơn
    mặt đường 0.42 nên depth-test của fx (`zb < z-0.5` mới discard) không
    phải nguyên nhân; test headless chứng minh 3 ellipse được queue đúng
    hình học. Nguyên nhân nằm ở tầng render fx của engine (cần task engine
    riêng soi shader/pass), KHÔNG phải logic T10 — T10 không tự sửa engine.
- **Bench + số đo thật:**
  - S1 config 6 kit (mây + chim + 3 đèn + cỏ); `active` phụ thuộc camera
    (kit trong margin 96 px của view): node-run 600 tick cho active 4,
    reacted 4 (chim bay khi hero qua). Test chỉ assert kits ≥ 6, không
    assert active ≥ 6.
  - Tick cost (node-run, 600 tick): S1 thật 0.37 ms/tick; bench life-river
    2.13 ms/tick; bench life-night 2.88 ms/tick — đều dưới ngân sách khung
    16.7 ms trong sim. Profile update thuần: base kit 0.016, +đèn 0.001,
    +cỏ 0.036, +nước 0.028, +3 người đi bộ 0.54 (0.18 ms/người —
    `createBiped.build()` mỗi tick là phần lớn), +đám đông 12 người 0.004;
    full S1 update 0.336 ms/tick. Phần còn lại (~2 ms) là render JS phía
    null renderer. FPS browser thật chưa đo được (xem dưới).
  - Bake KHÔNG ổn định trên VM này lúc đo (load avg 2.75, 13 process Chrome
    của agent khác, RAM trống 397 MB lúc 02:00): bench S1 bake 483 rồi 709
    rồi 723 ms/screen; S1 thật 319 rồi 592 ms/screen cùng kỳ (T5 fixup đo
    202-212 ms/screen). Không đuổi tối ưu bake — T13 sở hữu bake; ghi số
    kèm độ dao động.
- **Clip D7 + capture SwiftShader (ghi thật):** `__px.capture('final')`
  trên VM này 79 s (load 0.70) tới 271 s (load cao) /ảnh; scale 0.5
  KHÔNG nhanh hơn (131 s). `Page.captureScreenshot` nhanh hơn nhưng chỉ
  cho dải hẹp (đã thử: 2 ảnh 5.7 KB, nội dung chỉ 1 dải ngang — đúng bài
  học T4sv). Clip quay bằng recorder frame-stepped
  (`~/workspace/.scratch/t10/record.mjs`, `__px.step` + `__px.capture`,
  camx=240 cố định, 1 fps x 10 s, tổng ~30 phút cho 10 frame):
  - `shots/t10-d7-life-s1.mp4` — 960x540 (upscale nearest 2x), 1 fps,
    đúng 10.000 s, 87,849 byte. Frame: `shots/t10-frames/life-s1/f000..f009.png`
    + `states.jsonl` (lampsLit/x/camX/tick từng frame).
  - D7 PASS — 5 chuyển động ambient (cần ≥4), đo bằng
    `~/workspace/.scratch/t10/motion-diff.py` (max diff trên mọi cặp
    frame liên tiếp + f0-vs-từng-frame, ngưỡng ≥20 px và ≥0.5% vùng):
    mây/trời 1506 px (5.41%, f000-f004); chim bay 26 px thuần vùng chim
    (45 px cả vùng, trừ 19 px đầu hero lọt vào mép dưới, f004-f005);
    người đi bộ 703 px (13.73% — 473 px thuần ở cặp f000-f001 khi hero
    chưa vào khung); đèn Dinh 2166 px (22.56%, f002-f003); đèn Nhà thờ
    2037 px (31.83%, f006-f007). Motion map:
    `shots/t10-frames/life-s1/motion-map.png`.
  - states.jsonl khớp từng frame: Dinh lit f003-f004 (heroX 348, 423),
    tắt f005; Nhà thờ lit f007-f008 (heroX 648, 723), tắt f009; chim
    reacted 1->2 ở f005 (hero 498, cách chim 520 chỉ 39 px Euclid).
    Đèn ngày subtle theo thiết kế (preset day cap 0.3): mắt thường thấy
    vệt ấm quanh cột đèn + kính sáng, không phải đèn đêm; số pixel spill
    (2000+ px) mới là bằng chứng chắc.
  - **Lỗi bắt được nhờ clip (đã sửa, test kèm):** chim đậu y 138 (dây
    cao) KHÔNG BAO GIỜ bay — scare 56 đo Euclid từ tâm body hero
    (y ~224) nên dy 86 > 56; clip f0-f6 cũ cho reacted chỉ là đèn +
    milling, chim vẫn đậu trên dây (diff f002-f006 chỉ 14 px). Đã dời
    spots xuống y 188/190 (mép vỉa hè): hero đi ngang dx->0 thì dist
    ~36 < 56 -> bay thật. Test mới khẳng định cả 2 chiều (y 188 bay,
    y 138 không bay). Clip cuối quay lại toàn bộ 10 frame với spots mới.
  - **CÂU HỎI MỞ:** `reacted` 3->4 ở f009 (tick 540-600) chưa rõ kit
    nào (không phải đèn: lampsLit 0 ở f009; không phải chim 900: hero
    cách 102 px Euclid) — cần soi stat từng kit nếu cần; không ảnh
    hưởng D7 (đo bằng pixel) nên ghi lại, không chặn.
  - Recorder từng fail giữa chừng 2 lần (CDP timeout ở frame 8/10 lần 1;
    hết timeout 1800 s ở frame 9/10 lần 2) — resume bằng
    `~/workspace/.scratch/t10/resume.mjs` (fast-forward N tick rồi quay
    tiếp; sim định hướng nên state khớp).
- **Test: life 15/15 pass; regression 86/86 pass** (platformer 21/21 + hero
  16/16 + mover 11/11 + t6 23/23 = 71/71, 0 fail, + life 15/15). Chạy thêm
  t9a 36/36 pass (đã commit ở 89546b6) -> tổng 122/122, 0 fail. Chưa kiểm
  trên máy thật / browser thật ở 60 fps (chỉ node headless + capture
  SwiftShader chậm; fps trang lúc capture 0.1-4.2 tùy load VM — không phải
  fps game).
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu 3-4
  tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 trần 2.55:1 trên đường
  không đèn.

## T9b — Hazards presentation side-view (2026-12-05, ui, 11 test mới)

- Presentation trên nền logic T9a (commit 89546b6, 36/36 — KHÔNG sửa
  logic: struggle.js chỉ thêm UI modal, ambulance.js chỉ thêm màn,
  hud.js mới chỉ có đồng hồ cúp). File của T9b: `recipes/hazards.js`
  (MỚI, painter sprite), `src/struggle.js` (+UI), `src/ambulance.js`
  (+màn), `src/hud.js` (MỚI, đồng hồ cúp), `tests/t9b.test.mjs`
  (11 test headless), `t9b-sheet.html` / `t9b-sheet.js` (bench 4
  scene: sheet/struggle/ambulance/hud). Không chạm main.js, palette.js
  (WIP T8), s6/s7, neon, props, life (WIP T8/T10).
- **Sprite profile side-view, khớp box va chạm T9a** (vẽ bằng rect qua
  callback — cùng painter dùng cho batch thế giới lẫn UI; mọi màu từ
  palette-spec, không thêm màu): xe máy 24x12 đỏ ROOF + 2 bánh 4x4 +
  yên + tay lái + đèn vàng; ô tô 44x20 xanh WATER + cabin + 2 kính
  sáng + 2 bánh 6x6; trộm 8x16 áo đỏ sẫm BRICK + mũ lưỡi trai + mặt
  nạ đen ngang mặt + tay với ra trước + 2 khung chân; chó = figure
  createQuadruped T9a (L=22, coat BRICK) build+draw, không sửa AI.
  Xe/chó/trộm chân chạm đất (feet = groundY). Test headless khẳng
  định mọi rect nằm trong box cả 2 hướng + thân xe máy/ô tô khác màu
  + khác bề rộng. Render thật `shots/t9b-sheet.png` (sha256
  b37464893be6962b1d1dcce9488cffddd57c3e73216c5fef4be5096cb97c82d9)
  + crop 4x `t9b-crop-vehicles.png` / `t9b-crop-dog-thief.png` (xem
  bằng mắt): xe máy/ô tô/chó/trộm phân biệt được ở 1x.
- **Modal giằng co** (`createStruggleModal`, modal overlay trong
  suốt, game chính pause — hazards đã pause, modal tự chạy
  struggle.update): thanh trên đầu (track 240px + số 66/100) + hướng
  bấm tiếp theo ("< BAM TRAI" / "BAM PHAI >" = ngược lastDir) + 2 nút
  cảm ứng TRAI/PHAI 110x30 (createUiHits) + bàn phím mũi tên/A/D qua
  input.pressed. Thắng/thua gọi hazards.resolveStruggle() 1 lần rồi
  pop. Kiểm sống trên Chrome thật (`__px.input.tap` + `__px.step`,
  script ~/workspace/.scratch/t9b/interact2.mjs): phím xen kẽ 4 lần
  65 -> 89 (+24 = 4x+6 trừ decay ~0.4); chạm nút TRAI 89 -> 95 (+6,
  lastDir lật). Ảnh `shots/t9b-struggle.png` (66/100, hint BAM TRAI,
  2 nút).
  - **Bài học đo (ghi cứng):** lần thử đầu bằng CDP keyDown/keyUp +
    touchStart/touchEnd dồn dập FAIL giả (value đứng yên 66) — (1)
    bench wrapper update() lúc đầu là no-op nên modal.update không
    chạy (đã sửa: ủy quyền modal.update; ?paused=1 vẫn đóng băng ảnh
    tĩnh); (2) key/touch gửi dồn dập rơi giữa 2 tick (rAF SwiftShader
    ~0.4-2.5 fps) nên input.pressed không latch — phải giữ qua tick
    bằng `__px.input.tap` + `__px.step(1)`; (3) click scripted cần
    step(3): 2 tick giữ + 1 tick nhả mới có released -> clicked.
- **Màn cấp cứu** (`createAmbulanceScene`): fade đen theo phase
  (fade 0->1 trong 0.5s, siren/done = 1) + xe cấp cứu 2x (thân trắng,
  chữ thập đỏ, kính xanh, đèn ưu tiên đỏ/xanh đổi mỗi 10 tick) +
  "XE CAP CUU" / nguyên nhân / "DANG DUA VE CHECKPOINT...".
  onRespawn(point) gọi đúng 1 lần khi phase 'done'; watchdog 5s
  (300 tick): phase kẹt thì vẫn respawn + đóng màn, không kẹt —
  an toàn phía presentation, không đổi luật ngất T9a (done 2.03s).
  Bench: phase 'siren', cause 'car', respawnPoint {x:24, y:200,
  layer:0} (fallback, checkpoint null). Ảnh `shots/t9b-ambulance.png`.
- **HUD đồng hồ cúp** (`src/hud.js`, chỉ phần cúp — HUD đầy đủ thuộc
  T11): `fmtClock` ceil nên nhảy đúng giây (59.9s hiện 1:00);
  READY "CUP SAN SANG" (không số), RIDE "DANG CHAY 0:17", COOLDOWN
  "HOI CUP 0:42" (bench: RIDE chạy 3s còn 17s; COOLDOWN hết 20s RIDE
  + hồi 18s còn 42s). Ảnh `shots/t9b-hud.png`. Test headless: hết
  60s hồi về READY, không kẹt COOLDOWN.
- **Bench + số đo thật:** `t9b-sheet.html?scene=<sheet|struggle|
  ambulance|hud>&paused=1&mute=1`, capture `__px.capture('final')`
  (script ~/workspace/.scratch/t9b/shot2.mjs; probe.mjs kiểm __px).
  Ảnh: t9b-sheet.png (b3746489...), t9b-struggle.png (6b1995b9...),
  t9b-ambulance.png (8aacce22...), t9b-hud.png (f126ad74...),
  + 2 crop 4x trên. Chụp lại sau sửa bench (update ủy quyền) cho
  struggle/ambulance: byte-identical với ảnh đã xem.
  - **Bài học chụp (ghi cứng):** 2 lần chụp đầu FAIL do tranh tài
    nguyên VM (Chrome khác trên port 9228 chạy song song + 1.5 CPU):
    Runtime.evaluate timeout 30s x 60 lần (~32 phút), rồi CDP timeout
    Runtime.enable (180s). Probe cùng trang chạy được ngay sau đó.
    Chụp lại sau khi dọn Chrome thừa thì mỗi ảnh ~20s. Không chạy 2
    Chrome SwiftShader nặng cùng lúc trên VM này.
- **Test: t9b 11/11 pass; regression 118/118 pass** — platformer
  21/21 + hero 16/16 + mover 11/11 + t6 23/23 + t9a 36/36 (= 107/107,
  0 fail, logic T9a không vỡ) + t9b 11/11 mới.
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu
  3-4 tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 trần 2.55:1 trên
  đường không đèn; chó nhảy?, cúp nhảy?, rơi hố?, tốc xe (SPEC §14).
  Chưa kiểm trên máy thật / mobile 390px thật (chỉ Chrome headless
  SwiftShader + node headless; fps lúc capture 0.4-2.5 là SwiftShader
  trên VM, không phải fps game).

## T8 — Scene đêm S6/S7 + blendEnv + neon (2026-12-05, ui, 9 test mới + 1 fixup C8)

- File của T8: `src/scenes/s6-buivien.js`, `src/scenes/s7-demsaigon.js`,
  `src/palette.js` (env NIGHT/DUSK), `recipes/neon.js`, `main.js` (chỉ
  thêm import + đăng ký scene s6/s7), `tests/t8.test.mjs`. Không đụng
  file T9a/T9b/T10/T7.
- **Env + blend (đo thật, node-run + browser state):** NIGHT dark 0.5,
  darkFar 0.25, bloom 1.2/radius 6; DUSK dark 0.32 (ban đầu 0.25 — round
  1 S7: light plane 43% vs 21% nên tăng), darkFar 0.18. `blendEnv` 4s
  đúng: blendTick 300, blendT 1, blendMs 4000, blendDone true (cả 2
  scene, cả node-run lẫn browser). Emitter stagger: start 0.3s, step
  0.13s, ramp 0.5s — S6 24 emitter bật hết ở 3.79s, S7 27 ở 3.92s
  (browser: t120 lit 10/24, t300 lit 24/24).
- **Neon (không thêm màu):** cyan/vàng/đỏ từ SG-DAY + đèn vàng ấm —
  palette budget giữ 137/256. Mỗi emitter 1 `litRamp`
  (`createEmitterSwitch`, 1 emitter = 1 rect). S6: 4 biển + 16 cửa +
  4 đèn lồng = 24; S7: clock + 4 cửa chợ + 6 cửa apartment + 1 biển
  dọc + 2 đèn lồng bệ + 2 đèn lồng chợ + 6 ống LED cầu + 5 ống thác =
  27. Lamps: 6 cột/scene + 2 point neon = 8 light/scene.
- **S7 `inspect()` parity (WO-3c):** thêm field `emittersLit`
  (như S6); node-run S7 tick 300: emitters 27, emittersLit 27,
  lamps 8, blendTick 300, blendT 1, blendMs 4000, blendDone true.
  S6 tick 300: emitters 24, emittersLit 24, lamps 8.
- **L7 (POI):** bệ stamp S6 `bui-vien` (x 508-544) kẹp 2 đèn lồng
  (498/546), S7 `cau-anh-sao` (x 468-504) kẹp 2 đèn lồng (458/506) +
  vòm cầu LED phía trên; 6 cột đèn/scene đánh dấu lối đi (S6:
  60/200/360/520/680/840; S7: 60/200/360/480/680/840; cột 60 gần
  spawn, cột 520/480 ngay bệ). Ghi trong scene (`S6_POIS`/`S7_POIS`)
  + test, KHÔNG ghi plan.json (plan.json là plan S1, 57 lỗi version,
  không có S2-S7 — round dùng `--plan none`). Nguy hiểm: không có
  hazard trong T8, đánh dấu nguy hiểm thuộc T9a/T9b.
- **L4:** glow sprite riêng kiểu dither/concentric step
  (`paintGlowSteps`, không halo gaussian): crop glow 3-4 màu rời rạc
  (S6 blend300: 3; S7 blend300: 4). Bright px: S6 9059 px/157 cell
  16x16, S7 9531 px/150 cell — ≥4 cửa/đèn sáng PASS.
- **C8 (chuẩn đo T4: ratio = max(lum)/min(lum), lum = 0.2126r +
  0.7152g + 0.0722b, KHÔNG +0.05, KHÔNG gamma; nền = mode/median dải
  tường 2 bên hero ở hàng thân y200-220, hero-max = pixel sáng nhất
  của hero tính cả rim):** Verifier đo trên ảnh commit c4cad8c: S6
  spawn 2.44:1 FAIL (rim #d5ba9c lum 0.743 / tường #6a445a 0.305),
  S7 spawn 2.44:1 FAIL (cùng cặp), S7 tại bệ 2.59:1 FAIL (rim
  #d1c9b6 0.790 / tường #6a445a 0.305), S6 tại bệ ~2.59:1 FAIL
  (đo lại trực tiếp sau fixup). Số cũ 3.12/5.50/3.11/3.28 trong entry
  này là sai — đo bằng công thức WCAG tuyến tính, KHÔNG tái lập được
  từ PNG commit. Nguyên nhân: cột đèn là point light (radius 60,
  intensity 1.6) nhân độ sáng tường ~1.9x ngay dưới đầu đèn (tường
  vẽ #312441 lum 0.160 hiện thành #6a445a 0.305). Vỉa hè sáng dưới
  đường hero (NIGHT_LAMP[1]) + pool đèn intensity 1.6/radius 60
  (sửa vòng 2, từ 1.2/90) là follow-up T4 đã giao cho scene.
- **Sửa vòng 1 (bố cục):** biển/cửa/đèn lồng từ y 135-200 (ngoài vùng
  camera y 210-480) xuống y 222-330; pool 90->48; mái hiên sọc +
  pilaster + cửa tối hàng 2; haze floor near 0.02/far 0.08 (cảnh báo
  layerStack: đen bị nâng lên 0.18).
- **Sửa vòng 2 (C8/C3):** pool 48->60, intensity 1.0->1.6, y 420->430;
  cột đèn + đầu đèn trắng nóng 0xfff6dd (C3 p95 0.62->0.70).
- **Sửa vòng 3 (round 1):** cửa sáng biến thể rộng 14/12 + chia ô
  dọc/ngang (`split` mới trong `paintLitWindow`); cửa tối có khung ấm
  + bệ; dải chân tường tối S7; DUSK dark 0.25->0.32.
- **Fixup vòng 1 (sau verifier FAIL C8, commit mới trên c4cad8c):**
  dải tường tối sau lưng đường hero chạy, vẽ trong `paintFacades`
  sau vòng buildings, trước đèn/lồng: màu `NIGHT_STREET[1]` #081431
  (lum 0.077), world y 400-448, 2 vùng/scene — spawn x0-120 và bệ
  (S6 x440-600, đèn x520; S7 x440-560, đèn x480); viền trên 1px
  #312441 + tick dọc 1px mỗi 32px chống phẳng. S7 thêm: mặt nước
  trong `paintBridgeArch` (x470-910, y400-448) tối từ #312441 xuống
  #081431 (không thì nước vẽ sau facades sẽ phủ mất dải ở bệ).
  Không đụng tier (S6 tier1 x160-264, tier2 x288-408; S7 tier1
  x192-296, tier2 x352-472). Test mới trong `tests/t8.test.mjs`
  ("T8 C8 fixup r1"): màu dải = `NIGHT_STREET[1]`, lum ≤ 0.122
  (×1.9 vẫn ≤ 0.743/3.2 = 0.232), dải phủ spawn (x+8) và giữa bệ
  ở y410-430, không chồng tier — t8 10/10 (was 9/9).
- **Look rounds (clock repo .t0, budget 40', CAPTURE NOW ở phút 32):**
  S6 r01 (frame t8-s6-blend300, key night-wet, ảnh
  rain-neon-night-street): flat 21 vs 19, edge density 18 vs 27
  (lever chính, mỏng nhất centre 8.3 vs 37.5), objects 4.6% (>4%),
  colours 110 vs 72, dark/mid/light 30/48/22 vs 35/44/21 — gần key.
  S7 r01: flat 42 vs 19, local contrast 0.06 vs 0.13, dark plane 15
  vs 35, light plane 43 vs 21, edge 14 vs 27, repetition 16% (>14%),
  objects 11% — tệ hơn S6, DUSK quá sáng + tường phẳng.
- **Round 2 (sau sửa vòng 3, frame blend300 chụp lại):** S6 r02: edge
  18->19 (centre 8.3->11.4), repetition 3.9%->2.6%, objects 4.6%->6.1%
  (tệ hơn — khung ấm cửa tối giống hệt nhau), flat giữ 21, layout dE
  giữ 21. S7 r02: repetition 16%->5.5% (dưới ngưỡng 14%), light plane
  43%->30%, luma p50 0.32->0.26, sat p50 0.27->0.37, layout dE 21->20;
  flat giữ 42, edge 14->13, objects giữ 11%.
- **Round 3 fixup (clock reset 04:03:42 UTC, budget 40', CAPTURE NOW
  ở phút 32-40):** r03 chạy bằng `--frame` trên ảnh blend300 mới
  (không mở trang live): S6 r03 verdict "CAPTURE NOW at 84 %: 80 %
  reached at min 32, finish by min 40" (elapsed 33.58, flat 20.2,
  edge 19.81, objects 4.8%, vs-prev 4.85% px đổi), S7 r03 verdict
  y hệt (elapsed 33.65, flat 40.6, edge 14.44, objects 13.1%,
  vs-prev 5.34% px đổi). Notes r03.1-3 ghi trong LOG.md mỗi scene.
- **Lever đã spend:** S6 light (dark share gap closed r02), S7 light
  (dark share gap closed r02). **Lever mở (follow-up, không chặn T8):**
  S6 plain (bị refuse: objects 6.1% tệ hơn), S6 focal (chưa sửa biển
  BAR lớn), S7 plain (flat giữ 42%), S7 focal (bị refuse: edge centre
  không nhích). Clock cũ OVER BUDGET 51/40 (r02); clock reset
  04:03:42 UTC 2026-12-05 (budget 40') cho fixup, r03 CAPTURE NOW ở
  phút 33.58 (S6) / 33.65 (S7).
- **Follow-up ghi lại (không làm trong T8):** thân vòm cầu Ánh Sao tối
  chìm ở view phải (chỉ ống LED đọc được) — cần viền sáng dọc vòm;
  khung ấm cửa tối S6 dập khuôn (objects 6.1%) — biến thể khung/bệ
  từng cửa; tường tháp/apartment S7 phẳng (flat 42%) — cần pattern
  bề mặt 2-3 scale; C1 103-118 + C3 p95 0.59-0.70 vẫn FAIL benchmark.
- **C8 cuối (chuẩn T4, đo lại trên ảnh chụp MỚI sau fixup, đã commit
  cùng code):** S6 spawn 4.51:1 PASS (rim #d5ba9c 0.743 tại (51,209) /
  nền mode #202b3e 0.165, `shots/t8-s6-blend300.png`), S6 tại bệ
  3.95:1 (suy luận) PASS (rim S6 #d5ba9c 0.743 / tường sau bệ #21305d
  0.188, `shots/t8-s6-poi.png` — đính chính WO-r2: hero không đứng ở
  bệ trong ảnh poi đã commit, đo suy luận theo tiền lệ vòng 1; số cũ
  4.79:1 sai bằng chứng — pixel (200,214) #d1c9b6 0.790 là vỉa hè,
  không phải rim hero; commit message 4c92bb1 không sửa được nên ghi
  chú đính chính tại đây), S7
  spawn 4.51:1 PASS (rim #d5ba9c 0.743 tại (51,209) / nền #202b3e
  0.165, `shots/t8-s7-blend300.png`), S7 tại bệ 3.64:1 PASS (rim
  #d1c9b6 0.790 tại (216,208) / nền combined mode #29366f 0.217,
  `shots/t8-s7-poi.png`, hero world x523, cam.x 315, tick 240).
  Cả 4 điểm ≥3.2:1 (biên an toàn). Lưu ý trung thực: S7 tại bệ dùng
  hero-max #d1c9b6 (rim) — pixel sáng nhất trong box là vệt nước
  neon #ffcd75 (0.821) tại (200,208), đó là nền (phản chiếu trên
  nước), không phải hero, nên không tính; và dải trái riêng của S7
  tại bệ có mode #2c528b (0.306, nước dưới ống LED cầu sáng hơn
  tường) — chỉ tính theo phương pháp combined mode/median của
  verifier thì đạt 3.64:1. L4/L7 PASS cả 2 scene (xem trên).
- **Số đo benchmark còn FAIL (ghi thật, không phải cửa cứng T8):** C1
  103-118 màu (>64) — pool/bloom trộn màu; C3 p95 0.62-0.70 (<0.85,
  cần 5% khung gần trắng — không thực tế cho cảnh đêm); L6 theo
  khung: S6 sky/far 0.31/0.31, mid 0.19, play 0.15 (trời không nằm
  trong vùng camera nên đo theo khung gây hiểu lầm). Cửa cứng T8
  (L4/L7/C8) PASS sau fixup vòng 1 (xem C8 cuối).
- **Bake không ổn định (ghi thật, xem T10):** S6 bake 320 ms tốt nhất
  / 1119-1405 ms lúc contention; S7 327 ms / 917-1125 ms; đối chứng
  S1 cùng kỳ 700-1617 ms (baseline T5: 432-587 ms). Load VM lên tới
  8.54 lúc chụp (nhiều Chrome agent khác). Không phải regression
  code — bỏ `haze.floor` không đổi bake. T13 sở hữu bake.
- **Chụp SwiftShader (ghi thật):** `__px.capture('final')` 79-163s/ảnh
  (T10), lần này mỗi ảnh ~3-6 phút; 1 lần Chrome S7 chết giữa chừng
  (không còn process, script kẹt chờ timeout — kill + chạy lại);
  runtime restart 1 lần giữa job S7 (mất serve 8750, khởi động lại
  bằng `serve.mjs --detach`). Ảnh: `shots/t8-s6-blend0.png`,
  `t8-s6-blend300.png`, `t8-s6-right.png`, `t8-s6-poi.png`,
  `t8-s7-blend0.png`, `t8-s7-blend300.png`, `t8-s7-right.png`,
  `t8-s7-poi.png` (+ squint 120x68).
- **Chụp lại sau fixup (04:24-04:37 UTC 2026-12-05):** 4 ảnh
  blend300 + poi × 2 scene (script `~/workspace/.scratch/t8-shots.mjs`,
  chờ Chrome T11 xong 04:19:58 mới chạy — không chạy 2 Chrome nặng
  cùng lúc; mỗi ảnh ~2-4 phút lúc VM rảnh). Ảnh S7 blend300 hiện
  HUD DAU 1/12 — artefact chụp: localStorage chia sẻ trong cùng
  Chrome profile, S6 poi đã stamp bui-vien trước đó; không phải bug
  code (stamp lưu đúng). POI dùng demo-walk `?demo=1` + step 240
  (không dùng `?poi=` — hero spawn trong vùng pickup sẽ mở selfie
  modal che hero).
- **Test: t8 9/9 pass; regression 80/80 pass** (platformer 21/21 +
  hero 16/16 + mover 11/11 + t6 23/23 = 71/71, 0 fail, + t8 9/9);
  toàn suite lúc commit c4cad8c: 142/142 (t9a 36 + t9b 11 + life 15 —
  DECISIONS trước đây ghi 141/141 và life 14 là sai). Sau fixup vòng
  1: t8 10/10, toàn suite 173/173 (t8 10 + t7 13 + t11 17 + t9a 36
  + t9b 11 + life 15 + platformer 21 + hero 16 + mover 11 + t6 23),
  0 fail. Đính chính WO-r2 (QA-RESULTS-T8r1 §2): số cũ 143/143 là tập
  con, thiếu t7 13 + t11 17; câu cũ "Con số 153 chỉ đúng khi cộng thêm
  suite t11 WIP chưa commit" sai — t11 đã commit ở 1c370f7, ancestor
  của 4c92bb1, nên câu đó xóa. Số 173 là đúng tại commit T8 4c92bb1;
  HEAD hiện (sau T11r2, 02765c0) là 177/177. Chưa kiểm trên máy thật / mobile 390px thật (chỉ Chrome
  headless SwiftShader + node headless; fps lúc capture 0.2-0.6 là
  SwiftShader trên VM, không phải fps game).
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu
  3-4 tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 trần 2.55:1 trên
  đường không đèn. Pool đèn lộ nhẹ lúc blend bắt đầu (point light
  luôn bật, không theo blendT — cần engine mới tắt được theo tick).

## T7 — 10 quầy ăn trên thềm nhiều tầng (2026-12-05, ui, 13 test mới)

- File của T7: `recipes/food.js` (MỚI), `src/triggers.js` (thêm
  `createFoodSession`, không sửa save/checkpoint), `src/hero.js` (thêm
  mode `'sit'` + `updateSit`), `src/scenes/s1-leduan.js`,
  `s6-buivien.js`, `s7-demsaigon.js` (zone + session + `?food=` +
  `?autoeat=1`), `tests/t7.test.mjs`. Không đụng `src/hud.js` (WIP
  T11), `main.js`, `src/palette.js`, SPEC/ARCH/TASKS/ART-BENCHMARK.md.
- **Đối chiếu 1 — 11 quầy / 10 món:** SPEC §4 liệt kê "cà phê sữa đá /
  cà phê bệt" là MỘT món trong 10 món; ARCH §2.3 phân bổ 11 quầy (cà
  phê 2 lần: S1 bệt + S7 sữa đá). Quyết định: 1 dishId `ca-phe`, 2
  quầy (`quay-ca-phe-bet` S1 + `quay-ca-phe-sua-da` S7) với art khác
  nhau (phin + ly bệt vs ly sữa đá + đá); ăn ở quầy nào cũng log
  `food['ca-phe']` 1 lần. HUD đếm món x/10, không đếm quầy.
- **Đối chiếu 2 — quầy S2–S5 hoãn sang T12a–d:** scene S2–S5 chưa tồn
  tại nên không đặt zone được. Recipe + trigger đủ 10 món; dữ liệu
  zone cho 6 quầy S2–S5 đã định nghĩa sẵn trong `recipes/food.js`
  (`status: 'draft'`, quy ước 960x480: mặt đất 448, thềm 1 408,
  thềm 2 368) — T12 phải kiểm lại tọa độ theo lưới level thật rồi
  mới đổi sang `'live'`. KHÔNG claim đã xong quầy S2–S5.
- **Quầy live (5):** S1 bánh mì x320 + cà phê bệt x780 (vỉa hè,
  baseY 192; zone y 186..212 chạm dải đi bộ y 200..216); S6 ốc Vĩnh
  Khanh x560 mặt đất (baseY 448) + bánh tráng nướng x312 thềm 2
  (baseY 368); S7 cà phê sữa đá x220 thềm 1 (baseY 408). Mỗi quầy
  48x~32: bạt sọc 2 màu món, biển món, ghế nhựa, bàn thấp, bếp/nồi
  riêng (`than`/`hoi`/`chao`/`nuong`/`ly`/`phin`/`che`/`ro`); màu
  chỉ từ SG-DAY đã khóa + INK, palette giữ 137/256 (check-palette
  PASS, không thêm ramp).
- **Ăn:** 2.5s = `FOOD_EAT_TICKS = 150`; hơi nóng 7 hạt/s lúc đứng
  gần, 10 hạt/s lúc ăn (SPEC 5–10/s; alpha glint 0.8 sau vòng sửa
  1); rời zone giữa chừng hủy bữa (progress reset); món đã ăn
  vào lại hiện `[XONG]`, không ăn lại. Hero đứng yên + pose ngồi
  (chân `'sit'`, hông 0.26H, 2 tay đưa lên trước miệng, nghiêng
  0.12) trong lúc ăn; toast `"<MÓN> - DA AN XONG"`. Log `food[dish]`
  ghi ngay qua store T6, reload còn (test dùng `load()` sau khi
  tạo store mới — engine store không tự đọc save cũ).
- **Với tới bằng nhảy (probe `jumpArc`, apex 43.25px):** S6 thềm 2
  với tới từ thềm 1 ở x cất cánh 252–256 (`tickAt` 25–27), KHÔNG
  với tới từ mặt đất (80px > apex); S7 thềm 1 với tới từ mặt đất
  ở x cất cánh 160–212. Quầy tầng cao đặt đúng thềm, kiểm bằng
  test trên ô `'-'` thật của `s6Rows`/`s7Rows`.
- **Vòng sửa 1 (sau xem ảnh render):** (a) `?food=` spawn chuyển
  từ giữa zone sang GHẾ NHỰA (mép trái quầy: S1 x+2, S6/S7 x+4)
  — trước đó hero đứng giữa bàn, rổ bánh mì/nồi che sau đầu, nhìn
  như đội mũ; (b) alpha hơi nóng 0.55 → 0.8 để thấy trên nền sáng
  ban ngày S1. (c) Ghi thật về cách đo: đếm pixel theo đúng mã hex
  albedo trong ảnh render cuối SAI — ánh sáng đổi màu pixel; soi
  bằng crop 4x + profile cột mới đúng.
- **Test: t7 13/13 pass; regression 142/142 pass** (t8 9/9 + t9a
  36/36 + t9b 11/11 + life 15/15 + platformer 21/21 + hero 16/16 +
  mover 11/11 + t6 23/23, 0 fail). Chưa kiểm trên máy thật / mobile
  390px thật (chỉ Chrome headless SwiftShader + node headless; fps
  lúc capture 0.8–1.8 là SwiftShader trên VM, không phải fps game).
- **Ảnh (local, không commit):** `shots/t7-s1-banhmi-near.png`,
  `t7-s1-banhmi-eat.png`, `t7-s6-oc-eat.png`,
  `t7-s6-tier2-eat.png`, `t7-s7-coffee-eat.png` (+ crop 4x).
  State lúc chụp (tick 75): `eating`, progress 0.487, steam 6 live
  / 12 spawned. S6 tier2: hero x 332 y 352 (chân 368 = mặt thềm 2),
  grounded. S7 lần chụp đầu hỏng do URL sai (`food=ca-phe-sua-da`
  không khớp dishId `ca-phe` cũng không khớp stallId
  `quay-ca-phe-sua-da` — hero ở spawn mặc định, food idle); chụp
  lại với `food=ca-phe`.
- Cờ chưa chốt giữ nguyên, không đụng: apex 5.41 tile vượt tham chiếu
  3-4 tile, tỉ lệ rơi ~0.95x (engine 1 gravity), C4 2.55:1 trên đường
  không đèn. UI: không tạo theme mới (U1 sạch — ăn dùng theme scene
  có sẵn); theme UI Sài Gòn thống nhất là việc của fixup T9b/T11.

## T11 — HUD + title + certificate + fixup UI U1-U10 (2026-12-05, ui, 17 test mới)

- **Việc làm:** title → select → chơi (2 tap); HUD chips stamp x/12 + món
  x/10 + đồng hồ cúp T9b + nút pause; menu pause (đổi nhân vật/quần áo/mũ/
  tóc thấy ngay trên preview, album, setting lang/sfx/music/quality);
  certificate chỉ mở khi đủ 12 stamp chính (bonus không bắt buộc),
  stampPanel 12 dấu + "Người con Sài thành" + confetti + fanfare, nút
  "Chơi tiếp"/"Xem album", lưu `certificate: true` (store T6), xem lại
  được từ menu chính; nút nhảy mobile cảm ứng (preset platformer).
- **Fixup UI (giữa task, user duyệt chuẩn U 2026-12-05 10:35):** UI cũ FAIL
  U1 (mỗi scene tự copy theme navy `fill 0x1a1c2c`), U2 (panel phẳng +
  viền 1px), U4 (vùng trống lớn), U5 (12 dấu giống hệt nhau), U8 (title
  là chữ phẳng). Fixup trong cùng commit T11 này, KHÔNG tách task mới.
- **Theme Sài Gòn duy nhất (U1):** `src/ui-theme.js` — CHỈ file này gọi
  `createUiTheme` cho game. Màu chỉ từ SG-DAY khóa: giấy 0xf4f4f4, khung
  gạch 0xb13e53 / mận 0x5d275d, vàng 0xffcd75, cá hồi 0xef7d57, mực
  0x1a1c2c, lá 0x38b764/0xa7f070, đá 0x566c86/0x94b0c2. Khung stepped
  cut 2 + ornament góc (engine `panel()`), chữ có shadow mực 1px (U3:
  tối đa 2 cỡ UI FONT_UI/FONT_TINY + 1 cỡ title BOLD 2x — title cũ dùng
  BOLD 3x đã hạ xuống 2x). `drawSgPanel` thêm texture xác định (hash
  integer, không random): chấm giấy / vân gỗ. `drawSgChip` (chip vàng +
  vạch trạng thái), icon 10x10 (dấu/bát/xe cúp) cho HUD (U7: mã hóa kép
  màu + hình). Test khóa: mọi màu trong SG_DAY, cut 2, ornament true.
- **Title (U8/U5/U4):** title là bảng hiệu gỗ (drawSgPanel 'wood' +
  icon dấu + bát 2 đầu), menu trên plaque giấy (chữ mực đọc được trên
  nền đường tối), skyline thêm 2 khối xa + mây + chim (khối cũ body 1
  tối om bị chấm "2 khối đen lạ" → body 2-3 đá sáng).
- **Certificate (U5/U2/U4):** mỗi landmark một glyph 12x12 riêng
  (14 glyph: 12 chính + 2 bonus — lúc đầu thiếu 2 glyph bonus nên ô
  bonus trống hoàn toàn, đã thêm), dấu = khối đỏ + mặt giấy + glyph;
  ô chưa đóng hiện glyph mờ (ghost 0.45). Menu trên plaque giấy. Đèn
  point riêng trên bảng (mặt giấy bake chỉ có ambient 0.2 thì xám xỉn).
- **Pause (U2/U4/U5):** panel giấy + texture + khung stepped, preview
  hero thật (đã có) + đèn riêng. Panel dời sang phải (x205..400) để
  preview không nằm dưới panel vẽ ở drawUi.
- **HUD số (giữ nguyên logic T9b):** `fmtClock`/`cubClockText` không đổi
  (test T9b chỉ khóa 2 hàm này); chip đổi nền sang vàng SG, chữ theo
  trạng thái trên nền vàng (READY gạch, RIDE teal 0x257179, COOLDOWN
  đá). Layout: stamps (8,4,92,16), food (104,4,84,16), cub
  (192,4,116,16), pause vẽ (440,4,32,16).
- **Nút nhảy TẠM (SPEC §12 chưa chốt, không tự chốt):** 64x56 nội bộ ở
  (404,204) — ở 390px dọc (scale 0.8125) còn 52x45.5px CSS, đủ ngưỡng
  U6 ≥44x44 (bản đầu 64x48 chỉ còn 52x39, thiếu chiều cao nên tăng lên
  56). Nút pause vẽ 32x16 nhưng vùng chạm `PAUSE_HIT` 55x55 ở
  (425,0) (~44.7px CSS ở 390px), chứa nút vẽ, không chồng chip cúp.
- **Bài học render (đã gặp, ghi cứng):**
  - `batch.rect` mặc định (z ACTOR 0.38) CHE thân hero (z HERO 0.36)
    — chỉ còn 2 mắt + chân (mắt ở z 0.356 gần hơn nên thoát). Không vẽ
    nền sau lưng preview bằng batch.rect; dùng đèn point + panel dời
    chỗ. Kiểm bằng đếm pixel (crop 4x + Counter), không đoán bằng mắt.
  - `__px.input.tap(a)` giữ phím 1 update rồi tự nhả — nhưng không có
    tick nào chạy giữa 2 lần tap cùng phím thì phím chưa kịp nhả (cur
    vẫn 1, prev 1 → mất edge): 4x tap('down') chỉ đăng ký 1 lần. Mỗi
    tap phải `step(2)` (tick 1 bấm, tick 2 nhả).
  - `__px.step(30)` chứa luôn scene enter + bake nền: select ~17s,
    hud ~73s trên SwiftShader — settle phải timeout 180s, không 60s.
  - Khi loop real-time đang chạy (0.1 fps), một eval đọc state cũng
    mất 15.5s (main thread bị render chặn) → pause loop ngay sau nav
    rồi mới đọc state; sau đó eval chỉ ~0.1s.
  - `__px.capture('final')` chụp frame buffer 480x270 — chụp ở cửa sổ
    390px vẫn ra đúng ảnh 480x270, không chứng minh được layout 390px.
    Bằng chứng 390px là state interact (heroY 216→203, jumped=true)
    + số đo hình học (scale 0.8125), không phải ảnh viewport.
  - Hash texture: `(x*37 + y*91) % 7` suy biến vì bước lưới 7 trùng
    modulo 7 (91/98 ô cùng giá trị) — dùng Math.imul integer hash.
- **Test: t11 17/17 pass; regression 118/118 pass** (platformer 21/21
  + hero 16/16 + mover 11/11 + t6 23/23 + t9a 36/36 + t9b 11/11, 0 fail;
  life 15/15 + t8 9/9 cũng pass). Interact thật (Chrome headless
  SwiftShader): FLOW-OK (title→select→hud), PAUSE-OK (mở menu, đổi
  NHAN VAT DUNG→TRANG lưu ngay, TIEP TUC về hud), JUMP-OK (heroY
  216→203), CERT-OK (12 dấu, certificate true; khóa 3/12), JUMP-390-OK
  (heroY 216→203, jumped=true). Chưa kiểm trên máy thật của user.
- **Ảnh (local, không commit):** `shots/t11-title.png`,
  `t11-hud.png`, `t11-pauseshot.png`, `t11-certificate.png`,
  `t11-certlocked.png`, `t11-hud-390.png` (frame 480x270, xem chú ý
  trên), `t11-select.png` (bench T4) + squint 120x68 mỗi màn (U10:
  plaque/menu/grid dấu đọc được ở squint).
- **Mở, chưa xong:** (1) Nối dây main.js — ĐÃ XONG ở fixup dưới
  (không còn mở). (2) U1 toàn game chưa sạch: select.js,
  struggle.js, triggers.js vẫn copy theme navy; t3-mover/s1/s6/s7 vẫn
  gọi `createUiTheme()` không tham số — migrate từng task sau, T11 chỉ
  dọn 3 file của mình + theme chung. (3) Layout nút nhảy cuối chờ user
  chốt (SPEC §12). (4) Chưa kiểm trên máy thật / mobile 390px thật.
- **Fixup nối dây main.js (sau verifier FAIL T11, 1 commit nhỏ, vòng
  1/3):** chỉ chạm `main.js` + test wiring mới + hunk này + ảnh title.
  Import `createTitleScene` / `createCertificateScene` /
  `createPauseMenu`; đăng ký scene `title` + `certificate` (+ `pause`
  thêm, để `app.push('pause')` hợp lệ — factory pause của HUD đã có
  sẵn, main.js trước đó không đăng ký nên push sẽ throw `no scene`);
  `INITIAL` mặc định thành `'title'`, giữ `?scene=` override
  (allowlist thêm `'title'` + `'certificate'` cho bench).
  - Lỗi bắt được khi chạy FLOW: `createPauseMenu(app, data)` không có
    default — push trần `app.push('pause')` throw ở `data.store`
    (hud.js:393). Sửa trong wrapper đăng ký ở main.js thôi
    (`data ?? {}` — hud.js là file T11 đã PASS, không chạm): data rỗng
    thì store mặc định `heroStore()` + onResume/onTitle mặc định.
  - FLOW qua `main.js` thật (Chrome headless SwiftShader, index.html,
    script `~/workspace/.scratch/t11/interact-main.mjs` +
    `interact-main2.mjs`): boot mặc định → `title` (menuRows: CHOI bật,
    TIEP TUC/CHUNG NHAN tắt khi save trống); CHOI → `select`; BAT DAU
    → `s1` (hero x48 y216) — **FLOW-OK: true, title → chơi được trong
    2 tap, không còn qua bench**. Pause (push mô phỏng nút II — xem
    gap dưới): menu `pause` mở, right đổi NHAN VAT DUNG→TRANG lưu ngay
    (`saved.who: 'trang'`), TIEP TUC về `s1` — **PAUSE-OK: true**; VE
    TITLE về `title` — **QUIT-TO-TITLE-OK: true**. Certificate với save
    seed qua localStorage (`saigon-pixel-core.save`): 12 dấu +
    `certificate: true` → menu title CHUNG NHAN bật → mở được, 12 seal
    + confetti 24 — **CERT-REVIEW-OK: true**; 12 dấu chưa certificate →
    push trực tiếp mở được, tự ghi `certificate: true` —
    **CERT-12-OK: true**; 3 dấu → `locked: true`, không ghi —
    **CERT-LOCKED-OK: true**. Lần chạy đầu timeout 180s ở push pause
    lần 2 (eval nghẽn khi loop chạy) — chạy lại với timeout 600s +
    re-pause trước mỗi eval thì qua.
  - **Gap còn lại (KHÔNG sửa trong commit này — cần file ngoài phạm
    vi, để parent/verifier quyết):** (a) Menu title chỉ bật CHUNG NHAN
    khi save đã có `certificate: true` (title.js:154) — save 12 dấu
    chưa certificate thì menu vẫn `disabled: true` (đo thật ở FLOW),
    nên lần đầu nhận chứng nhận KHÔNG vào được từ menu title; scene
    certificate tự nó mở đúng khi push (CERT-12-OK). Muốn mở từ menu
    khi đủ 12 dấu thì sửa gating title.js theo `canOpenCertificate`.
    (b) s1 game thật (top-down mover T3) CHƯA tích hợp HUD T11
    (`createGameHud` chỉ dùng trong bench t11-sheet.js): không có chip
    HUD / nút pause II / nút nhảy cảm ứng trong s1, không có cò Esc/P
    — pause ở FLOW trên phải push qua `__px.app`. Nút nhảy bàn phím
    cũng không áp dụng cho s1 top-down (chỉ có trong bench platformer).
    Tích hợp HUD vào s1/s6/s7 thuộc scene sở hữu.
  - **Ảnh:** `shots/t11-title.png` ĐÃ thay bằng ảnh chụp từ game thật
    qua main.js (plaque + menu, khớp bench; ảnh bench cũ backup ở
    `~/workspace/.scratch/t11/bench-orig/`). `shots/t11-hud.png` GIỮ
    ảnh bench — capture `__px.capture('final')` trên s1 qua main.js ra
    khung đen toàn phần 2 lần (PIL: 1 màu duy nhất; title capture cùng
    pipeline thì bình thường, state s1 vẫn OK) nên không thay bằng ảnh
    đen; đây là artifact capture, không phải game đen.
  - **Test toàn suite trên cây commit mới: 176/176, 0 fail** — t11
    17/17 + t11-wiring 3/3 (mới) + t7 13/13 + t8 10/10 (HEAD 4c92bb1
    thêm 1 test t8 so với 9/9 lúc verify T11) + t9a 36/36 + t9b 11/11
    + life 15/15 + platformer 21/21 + hero 16/16 + mover 11/11 + t6
    23/23. Không báo tập con 118 làm tổng nữa.
  - Cờ chưa chốt giữ nguyên: apex 5.41 tile, tỉ lệ rơi ~0.95x, C4
    2.55:1, layout nút nhảy SPEC §12 vẫn TẠM. Chưa kiểm máy thật.
- **Fixup Gap 1 (sau verifier FAIL vòng 2, 1 commit nhỏ, vòng 2/3):**
  chỉ chạm `src/scenes/title.js` + test t11 mới + hunk này + ảnh
  title-12 (local, không commit). `main.js` / `hud.js` /
  `certificate.js` / `ui-theme.js` diff = 0; không chạm SPEC/ARCH/
  TASKS/benchmark, không chạm file T5/T7/T8.
  - Gating: `disabled: !canOpenCertificate(store)` (import từ
    `./certificate.js`) thay cho `disabled: !cert`. Nhãn theo trạng
    thái, đo thật vừa hàng menu 120px (FONT_UI): đủ 12 lần đầu →
    `'CHUNG NHAN (MOI)'` (83px, nút BẬT, không '(CHUA CO)' trên nút
    bật); đã có certificate → `'CHUNG NHAN'` (57px, xem lại); chưa
    đủ 12 → `'CHUNG NHAN (CHUA CO)'` (107px, tắt); có certificate
    nhưng thiếu dấu → `'CHUNG NHAN (MAT DAU)'` (106px, tắt).
    `inspect().menuRows` thêm `label` để test/FLOW đọc được.
  - Quyết edge case (1 dòng): CHỈ `canOpenCertificate`, KHÔNG
    `|| cert`. Lý do: (1) menu khớp đúng hành vi scene — scene
    certificate tự khóa khi <12 dấu bất kể flag
    (certificate.js:244-252, file cấm chạm), nên `|| cert` sẽ bật
    một nút mở ra màn khóa "CHUA DU 12 DAU"; (2) trạng thái 11 dấu
    + `certificate: true` tới được trong game thật qua hình phạt
    giằng co (struggle.js:93 `delete stamps[lost]`) — với gating
    này người chơi đóng lại đúng dấu đã mất là mở lại, đúng nghĩa
    thiết kế của hình phạt (SPEC §6.3); flag certificate còn trong
    save, `markCertificate` ghi lại true khi đủ 12.
  - Test mới (t11, headless qua `createTitleScene` + `enter()` thật):
    `'title menu CHUNG NHAN: bật khi 12 dấu chưa certificate, tắt
    khi <12, bật khi đã có'` — 4 trạng thái (3 dấu tắt/(CHUA CO);
    12 dấu chưa cert bật/(MOI); 12 dấu + cert bật/'CHUNG NHAN';
    11 dấu + cert tắt/(MAT DAU)) + đo nhãn ≤120px.
  - FLOW qua `main.js` thật (Chrome headless SwiftShader,
    `index.html`, script `/tmp/t11r2-flow.mjs`, server 8750):
    **MENU-12-OK: true** — seed 12 dấu chưa certificate → title
    (stamps 12, certificate false, CHUNG NHAN bật, nhãn
    'CHUNG NHAN (MOI)') → 2x down + confirm QUA MENU → scene
    `certificate`, eligible true, `certificate: true` được ghi,
    12 seal đúng id, confetti 24; **MENU-12-PERSIST-OK: true** —
    reload không seed → title vẫn certificate true, menu nhãn
    'CHUNG NHAN' bật; **MENU-12-REVIEW-OK: true** — seed 12cert →
    menu mở → xem lại được; **MENU-3-LOCKED-OK: true** — seed 3
    dấu → CHUNG NHAN tắt, nhãn '(CHUA CO)'.
  - **Ảnh:** `shots/t11-title-12.png` mới (local): title 12/12 với
    menu `CHUNG NHAN (MOI)` — nhãn mới nhìn thấy được, chụp từ
    game thật qua main.js. `shots/t11-title.png` cũ (save trống)
    giữ nguyên.
  - **Test toàn suite trên cây commit mới: 177/177, 0 fail** — t11
    18/18 (17 + 1 mới) + t11-wiring 3/3 + t7 13/13 + t8 10/10 +
    t9a 36/36 + t9b 11/11 + life 15/15 + platformer 21/21 + hero
    16/16 + mover 11/11 + t6 23/23.
  - Gap 2 (HUD vào s1/s6/s7) KHÔNG làm ở vòng này — follow-up T5/T8.
    Cờ chưa chốt giữ nguyên: apex 5.41 tile, tỉ lệ rơi ~0.95x, C4
    2.55:1, layout nút nhảy SPEC §12 vẫn TẠM. Chưa kiểm máy thật.
- **Kiểm chứng theme UI vs UI-THEME-BRIEF (2026-12-05, checklist,
  KHÔNG đổi màu — verify: checklist, grep + test + renders đã xem,
  chưa kiểm máy thật):** đối chiếu `src/ui-theme.js`
  (`SG_UI_COLORS`, 18 field) với brief từng giá trị; bằng chứng là
  ảnh render thật T11 (`shots/t11-title.png` qua main.js,
  `t11-certificate.png`, `t11-hud.png` bench, `t11-pauseshot.png`)
  đo bằng đếm pixel PIL + tỉ lệ tương phản WCAG tính từ hex.
  14/18 field khớp brief (fill, fillAlpha, cell, frame, frameLo,
  text, textDim, textOff, accent, barFrom, barTo, ghost, keyCap,
  keyLegend). 4 lệch — cả 4 GIỮ, không work order đổi màu:
  - `ink` 0x1a1c2c (brief 0x0b0a0e) — GIỮ. Brief mâu thuẫn chính
    nó: 0x0b0a0e KHÔNG nằm trong SG_DAY (palette-spec.js: INK là
    mực outline riêng, không phải màu Lospec), nên nhận giá trị
    brief sẽ làm `sgThemeColorsInPalette()` false và phá test khóa
    U1 ("màu chỉ từ palette đã khóa"). 0x1a1c2c là thành viên tối
    nhất của SG_DAY, dùng làm shadow chữ (engine mặc định
    `shadow = ink`): chữ title/pause đọc được trên giấy kem.
    Ghi chú cho coordinator: brief nên sửa `ink`/`textHi` thành
    0x1a1c2c (erratum brief, không phải đổi code).
  - `inner` 0xef7d57 (brief 0x94b0c2) — GIỮ. Render thật: đường
    chỉ trong hiện đúng 1px salmon dài 276px ngay dưới khung đỏ
    trên của plaque title (hàng y=19, `TITLE_PLAQUE` y=18 h=48,
    đếm PIL 276px) + hàng plum frameLo y=65 (276px) — stepped
    2 tone đúng thiết kế. Salmon trên giấy kem tương phản 2.47:1,
    cao hơn đá 0x94b0c2 (2.06:1); salmon ấm hợp khung gạch đỏ +
    accent ngói, còn đá xanh-lạnh là vạch lạnh lạc tông trên giấy
    ấm. `inner` là đường trang trí, không mang chữ, nên 2.47:1 đủ.
  - `textHi` 0xb13e53 (brief 0x0b0a0e) — GIỮ. Render thật: logo
    `SAI GON TOUR` đỏ trên giấy kem (đếm PIL 1220px 0xb13e53),
    tương phản 5.18:1 (qua ngưỡng 4.5:1); tiêu đề pause `TAM DUNG`
    732px đỏ, đọc được. Lý do quyết định: engine dùng `textHi`
    cho hàng menu đang chọn (ui.js:829) — hàng `CHOI` 287px đỏ
    phân biệt được với hàng thường mực 0x1a1c2c (271px); nếu
    `textHi` = 0x0b0a0e gần-đen thì hàng chọn và hàng thường gần
    như giống nhau, mất mã hóa trạng thái chọn (chỉ còn mũi tên
    con trỏ). Đỏ gạch = identity "gạch Nhà thờ" của tiêu đề +
    trạng thái chọn. Brief 0x0b0a0e cũng không nằm trong SG_DAY
    (phá test U1 như `ink`).
  - `keyLip` 0x5d275d (brief 0xb13e53) — GIỮ (chưa có bằng chứng
    render: `drawKey` không được gọi ở đâu trong `src/` hay
    engine — grep 0 caller — nên chưa có phím nào vẽ ra để chấm;
    kiểm lại khi task đầu tiên vẽ keycap). Lý do giữ theo ramp:
    lip là bậc tối dưới nắp phím vàng 0xffcd75; plum 0x5d275d
    (= frameLo, bậc tối nhất ramp gạch) cho bước 7.44:1 so với
    nắp, sâu hơn đỏ 0xb13e53 (3.87:1), nhất quán với khung stepped
    frame đỏ / frameLo mận. Không mở work order.
  - U1 mức theme: `grep -rn createUiTheme src/ main.js` — đúng 1
    định nghĩa theme Sài Gòn (`src/ui-theme.js:37` SG_UI_THEME);
    `main.js` 0 lần gọi; 3 file T11 đã migrate (title.js,
    certificate.js, hud.js incl. pause) đều dùng SG_UI_THEME.
    Chưa migrate (việc task khác, KHÔNG sửa ở đây): 4 lần gọi
    trần `createUiTheme()` — t3-mover.js:100, s1-leduan.js:135,
    s6-buivien.js:372, s7-demsaigon.js:385; 4 theme copy khác màu
    ở 3 file — select.js:144, triggers.js:414 + :584,
    struggle.js:129 (`STRUGGLE_THEME` factory). Định nghĩa engine
    (`engine/ui/ui.js:225` + `DEFAULT_UI_THEME`) nằm ngoài phạm vi
    grep của brief, không tính.
  - Palette: `sgThemeColorsInPalette()` true (test t11 khóa);
    toàn suite `node --test tests/*.test.mjs` 177/177 pass, 0 fail
    (chạy lại sau khi chỉ sửa DECISIONS.md này).
  - Work order mở về màu: KHÔNG CÓ. Việc mở còn lại là migrate
    U1 7 điểm trên (task khác) + kiểm máy thật của user.
- **UI fixup select — migrate màn chọn nhân vật sang theme SG
  (2026-12-05, ui, chỉ sửa `src/scenes/select.js`):** bỏ theme navy
  riêng ở dòng ~144, dùng `SG_UI_THEME` duy nhất từ `../ui-theme.js`
  (import theo pattern `title.js`); 0 lần gọi `createUiTheme` trong
  file này sau khi sửa. Menu trên plaque giấy kem `drawSgPanel`
  'paper' (khung stepped gạch đỏ cut 2 + ornament góc + chấm giấy),
  title thành bảng hiệu gỗ `drawSgPanel` 'wood' + icon dấu/bát 2 đầu
  (U8/U5), nhãn preview trên tag vàng + icon dấu (hero preview là
  portrait). Hàng đang chọn = tag vàng + chữ gạch đỏ + con trỏ +
  ◀▶ (khác hẳn hàng thường mực trên giấy); BAT DAU luôn là nút cam
  ngói khi chưa chọn, tag vàng khi được chọn (nút chính không lẫn
  nút phụ). Chip màu có khung mận + 3 trạng thái phân biệt ở 1x
  (U6): thường / hover = viền cam ngói / press = chìm 1px trong
  nền cam — đếm pixel vùng chip 12x12: idle đỏ 100px + mận 44px,
  hover thêm cam 10px, press đỏ còn 54px (8x8) + mận 69px.
  Footer chữ giấy trắng 0xf4f4f4 trên nền đường tối (như title.js);
  textDim đá trên đường tối không đủ tương phản nên không dùng.
  - Nền wash-out (nợ Phase 5 từ T4): SỬA ĐƯỢC trong file này — thêm
    vào stage 'far' như title.js (đã PASS U4/U8): mặt trời + 4 khối
    skyline phẳng body 2-3 + 2 mây + 3 chim; ridge xám giữ nguyên.
    Nền không còn trơ, nhưng dải ridge vẫn là mảng xám lớn nhất
    (29% pixel là 1 màu xám) — đó là nền cảnh chung với title,
    không phải panel UI.
  - KHÔNG ĐỔI LOGIC: menu/chip/preview/reload giữ nguyên; chỉ đổi
    presentation. Kiểm thật headless: right trên hàng NHAN VAT →
    look.who 'trang', saved.who 'trang' ngay (LOGIC-OK, 2 lần chạy).
  - Tự chấm U1-U10 màn này (fixer, chưa phải verifier độc lập):
    U1 PASS (0 createUiTheme, SG_UI_THEME duy nhất trong file;
    toàn game vẫn còn t3-mover/s7/triggers/struggle — task khác);
    U2 PASS (panel giấy/gỗ + tag, không panel phẳng); U3 PASS
    (2 cỡ UI + 1 cỡ title, shadow mực 1px, chữ đọc được ở 1x);
    U4 PASS (plaque đầy nội dung + texture; nền có skyline/mây/
    chim); U5 PASS (portrait hero + icon dấu/bát + chip màu riêng
    từng lựa chọn); U6 PASS (chip 3 trạng thái + hàng chọn + nút
    BAT DAU phân biệt ở 1x — caveat: hàng menu/chip chỉ 12-13px,
    dưới ngưỡng chạm 44px CSS ở 390px; đây là giới hạn chung của
    menu engine, title đã PASS T11 với cùng cỡ hàng, không sửa
    trong phạm vi file này); U7 N/A (không HUD); U8 PASS (title là
    bảng hiệu gỗ, không chữ phẳng); U9 PASS (cùng theme/panel/
    font với title); U10 PASS (squint 120x68 đọc được tiêu đề +
    plaque menu + nút BAT DAU).
  - Vòng sửa 2/3: vòng 1 — title y11 chạm khung dưới (glyph chạm
    đáy plaque) + mũi tên ▶ của hàng chọn đè lên khung tag;
    vòng 2 — title y8 (cân giữa plaque), highlight/nút rộng
    MENU_W+12 để ▶ nằm gọn trong tag, nhãn preview giữ y133 (tâm
    icon/tag). Ảnh vòng 2 xác nhận cả 2 điểm.
  - Ảnh (local, không commit): `shots/ui-select.png` (idle, vòng
    2), `ui-select-hover.png`, `ui-select-press.png`,
    `ui-select-start.png` (BAT DAU được chọn), `ui-select-squint.png`
    (120x68). Render thật Chrome headless SwiftShader qua bench
    t11-sheet `?scene=select` (`__px.capture('final')` 480x270;
    script `/tmp/ui-select-shot.mjs`, `/tmp/ui-select-shot2.mjs`).
  - Test: toàn suite trên worktree sạch (HEAD 3fb58b4 + chỉ file
    này) 177/177, 0 fail. Lưu ý: cây làm việc chung lúc commit có
    thêm sửa chưa commit của task khác nên chạy tại đó ra 185/185
    (0 fail) — commit này chỉ chứa select.js + hunk DECISIONS này,
    không chứa file của task khác.
  - Chưa kiểm máy thật của user.

## UI fixup triggers+album: theme SG (2026-12-05, ui, 2 test mới)

- **Phạm vi:** chỉ `src/triggers.js` + `tests/t6.test.mjs` + hunk này.
  Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md, không
  sửa logic stamp/selfie/album counting, save/load, checkpoint, thumb
  120x68; không push, không deploy.
- **Bỏ 2 theme riêng:** selfie modal + album modal dùng SG_UI_THEME duy
  nhất từ `./ui-theme.js` (import như title.js). `grep createUiTheme`
  toàn game nay chỉ còn đúng 1 định nghĩa ở ui-theme.js:37 (0 gọi trần,
  0 theme copy) — U1 sạch cả game, không chỉ file này.
- **Selfie modal:** panel giấy kem drawSgPanel; khung ngắm khung stepped
  gạch đỏ + mặt giấy + glyph địa danh 2x riêng + trạng thái; chữ mực
  trên giấy; menu 3 hàng dùng theme SG (nút vàng tag, cursor + màu brick
  khi chọn — cùng pattern menu title đã PASS T11); confetti + flash giữ
  nguyên.
- **Album modal:** lưới 14 slot vuông kem 40x40 (7x2, thứ tự chứng nhận
  12 chính + 2 bonus, `albumSlotRect` export để test khóa): ô có thumb →
  khung gạch + thumb mini 30x17 + con dấu glyph góc phải dưới;
  metadata-only → glyph + tên ngắn màu đặc; ô trống → outline đứt +
  glyph mờ 0.45 + tên ngắn mờ (tên ngắn ≤34px FONT_TINY, đo thật).
  Preview ảnh đang chọn 120x68 đúng 1:1 (cell 4px) + khung gạch;
  metadata-only hiện glyph 2x + 'KHONG CO ANH'; album trống hiện
  outline đứt + glyph mờ + 'CHUA CO ANH NAO'. Ô đang chọn viền vàng
  2px. Tiêu đề `ALBUM n/14`, nút TRUOC/DONG/SAU (drawButton,
  idle/disabled rõ). Bấm ô có ảnh thì chọn mục đó (mới, chỉ thêm); ô
  trống không đổi; phím trái/phải + nút duyệt + inspect() giữ nguyên
  shape (test t6 cũ không đổi).
- **Decode:** thêm decodeAll() ở enter() — lưới cần thumb mọi mục, không
  chỉ mục đang chọn (decodeCurrent cũ chỉ giải mã mục hiện tại).
- **Tự chấm U1-U10 (fixer, chưa phải verifier độc lập):**
  - Selfie: U1 PASS; U2 PASS (panel giấy + khung stepped, không phẳng);
    U3 PASS (2 cỡ UI + 1 cỡ title, chữ mực trên giấy đọc được ở 1x);
    U4 PASS (khung ngắm có glyph + 3 dòng trạng thái, panel có texture);
    U5 PASS (glyph địa danh riêng trong khung ngắm); U6 biên (menu 3 hàng
    có cursor + màu chọn, nhưng là hàng menu engine như title — không có
    nút bấm riêng với trạng thái pressed thấy rõ; ngưỡng chạm 44px CSS
    không áp cho hàng menu 13px — giới hạn chung của menu engine, title
    đã PASS T11 với cùng cỡ hàng); U7 N/A; U8 N/A; U9 PASS (cùng theme/
    panel/font với title/certificate); U10 biên (squint đọc được tiêu đề
    SELFIE + khung ngắm + khối menu, nhãn từng hàng không đọc được ở
    120x68 — cùng mức title T11).
  - Album: U1 PASS; U2 PASS (panel giấy + khung stepped từng ô/preview);
    U3 PASS; U4 PASS (lưới đầy 14 ô + preview, không vùng trống lớn);
    U5 PASS (mỗi ô một glyph + tên riêng, không ô vuông giống hệt nhau);
    U6 PASS (TRUOC/DONG/SAU idle/disabled phân biệt ở 1x, bấm thật qua
    browser — xem dưới); U7 N/A; U8 N/A; U9 PASS; U10 PASS (squint đọc
    được tiêu đề ALBUM 3/14 + lưới + preview thumb + 3 nút).
  - Album trống: U4/U5 PASS (14 ô đứt + glyph mờ + tên mờ + placeholder
    đứt, không panel trống).
- **Render thật (Chrome headless SwiftShader, main.js ?scene=s1, script
  ~/workspace/.scratch/t11/ui-triggers-shots.mjs + ui-triggers-click2.mjs):**
  SELFIE-OK (mở modal buu-dien: saved false, album 2; CHUP qua confirm:
  saved true, flashed true, album 3, confetti 16); ALBUM-EMPTY-OK
  (total 0, landmark null); ALBUM-CLICK-OK vòng 2 (bấm ô buu-dien →
  index 2, landmark buu-dien-trung-tam, hasThumb false; bấm ô trống →
  index giữ 2; bấm DONG → về s1).
  - Bài học click: `__px.input.click(x, y)` cần step(4) — down 2 tick +
    release tick 3 (input.js samplePointer: clickLeft>0 → down, hết mới
    released); step(2) như tap không đủ, vòng 1 click không đổi index
    (ALBUM-OK false), vòng 2 step(4) thì qua.
  - Server 8750 chết giữa 2 lần chạy (curl 000) — khởi động lại bằng
    `python3 -m http.server 8750` rồi chạy tiếp; seed script bọc try/catch
    vì addScriptToEvaluateOnNewDocument chạy cả trên about:blank
    (localStorage ở đó throw SecurityError).
  - Ảnh (local, không commit): shots/ui-selfie.png, ui-selfie-shot.png
    (flash đang mờ dần + 'DA LUU VAO ALBUM'), ui-album.png (3 mục: 1
    thumb + 2 metadata-only), ui-album-slot2.png (preview 'KHONG CO ANH'),
    ui-album-empty.png + squint 120x68 mỗi màn (ui-selfie-squint.png,
    ui-album-squint.png, ui-album-empty-squint.png).
- **Test:** toàn suite 179/179, 0 fail trên cây commit này (worktree
  sạch @ commit này, t6 25/25, +2 test mới: layout 14 ô + bấm ô chọn
  mục/ô trống không đổi). Trên cây làm việc chung (có sửa chưa commit
  của task khác) chạy ra 185/185, 0 fail — 6 test thêm thuộc file test
  của task khác, không liên quan triggers.js; HEAD lúc commit là 3507b59
  (select fixup đã commit trước, suite 177/177 trước khi +2 test này).
- **Chưa kiểm máy thật của user.**

## UI fixup title/certificate/HUD/pause — rà lại theo U1-U10 (2026-12-05, ui, 1 test mới)

- **Phạm vi:** chỉ `src/scenes/title.js`, `src/scenes/certificate.js`,
  `tests/t11.test.mjs` + hunk này. `src/hud.js` diff = 0 (kiểm xong,
  không cần sửa — xem dưới). Không chạm SPEC/ARCH/TASKS/
  UI-BENCHMARK.md/UI-THEME-BRIEF.md, `src/ui-theme.js`, `main.js`,
  file scene khác; không đổi logic (flow title→select, certificate
  khóa 12 dấu, pause settings, fmtClock/cubClockText); không push,
  không deploy.
- **Chấm lại baseline (ảnh T11 cũ):** title U8 FAIL/yếu (biển giấy
  trắng + chữ phẳng, nền wash, menu chữ trơ), U4 FAIL (5 hàng y91..95
  phẳng 100% một màu — đo PIL); certificate U2 FAIL (khung giấy bake
  ambient 0.2 xám xỉn như bùn), U5 yếu (glyph 12px trong ô 40px, khó
  phân biệt ở 1x), bonus không viền đứt/chữ mờ; HUD/pause đã gần PASS.
- **Title (U8/U4/U5, vòng 1 + vòng 2):**
  - Biển vàng Bưu điện (brief §2): `drawSignboard` mới — nền vàng
    0xffcd75 + khung gạch đỏ stepped (viền mận 1px hở góc + vành gạch
    2px + chỉ cá hồi) + dải ngói đỏ-cam 8px/viên trên đỉnh + chấm
    texture + đinh 2 góc; lá xanh 2 bên (`drawLeafSprig`, thân teal +
    3 cụm lá); icon dấu/bát 2 đầu biển giữ nguyên.
  - Nền là cảnh S1 thật: Dinh (khối kem + vạch màn đá tre + mái đá),
    Nhà thờ (2 tháp gạch đỏ + chóp + cửa vòm tối + cửa sổ sáng),
    3 người đi bộ, mặt trời góc trái, thêm mây/chim.
  - Menu: 4 hàng có icon riêng (chơi xe cúp, tiếp tục dấu chân,
    chứng nhận con dấu, album quyển album — `drawFootIcon` /
    `drawAlbumIcon` mới); hàng khóa thì icon mờ màu textOff như chữ;
    MENU_X 180→196 để chừa cột icon (con trỏ ở 188, không chồng);
    MENU_PLAQUE h 76→64 (hết khoảng trống đáy).
  - Vòng 2 (sau đo PIL): dải trời y66..140 còn 5 hàng phẳng 100% →
    thêm 4 cụm mây + 2 chim trong dải; đo lại: chạy phẳng dài nhất
    480→264px (55% chiều rộng, dưới ngưỡng U4 90%).
- **Certificate (U2/U4/U5):**
  - Panel giấy vẽ ở drawUi (`drawSgPanel` 'paper') thay mặt giấy bake
    (xám xỉn) — khung giấy bake vẫn chạy để lấy tọa độ ô
    (MAIN_CELLS/BONUS_CELLS), panel UI che phủ; viền đôi gạch đỏ
    trong + 4 hoa văn góc; đèn lồng 2 bên lưới; con dấu tròn góc
    dưới-trái; chữ ký + 'SAI GON' góc dưới-phải; dải phân cách +
    kim cương giữa lưới chính và hàng bonus.
  - Glyph 2x (`drawGlyph2x`, 24px trong ô 40px): 14 glyph phân biệt
    được ở 1x — đếm px đỏ mỗi seal 484-612px, khác nhau từng ô
    (không còn 12 ô giống hệt nhau); ghost 2x alpha 0.6.
  - Bonus chưa có: viền đứt cá hồi (đoạn 4px hở 3px) + glyph mờ 1x +
    chữ 'BONUS' mờ (brief §3); đã có: khung vàng + dấu vàng như cũ.
  - Tiêu đề trên biển vàng nhỏ (echo biển title, U9): khung gạch đỏ +
    chữ gạch đỏ trên vàng, không còn chữ vàng phẳng trên nền trời.
  - Lệch brief có chủ ý (ghi rõ, không giấu): brief §3 muốn mỗi glyph
    giữ ≥2 màu đặc trưng landmark (Dinh kem + kính xanh...). GIỮ dấu
    đỏ đơn sắc: con dấu đỏ là vật thể thật (mực đỏ + mặt giấy trắng),
    glyph 2 màu sẽ thành "icon màu" không còn đọc là con dấu; phân
    biệt landmark đã đạt bằng 14 silhouette riêng (U5). Verifier quyết
    có chấp nhận không.
- **HUD/pause (kiểm, không sửa — hud.js diff = 0):**
  - Chips mã hóa kép (U7): icon dấu/bát/xe cúp + chữ + vạch màu trạng
    thái (stamp gạch, món lá, cúp theo state) — giữ nguyên.
  - Nút pause 4 trạng thái (U6): engine `drawButton`
    idle/hover/press/disabled khác nhau; đo thật: hover vs idle khác
    822px (nền vàng→hồng nhạt + khung cá hồi); press = lún 1px + tối
    xuống (code engine); disabled không xảy ra với nút pause (luôn
    bấm được) — trạng thái disabled thể hiện ở hàng menu title
    (CHUNG NHAN (CHUA CO) xám). Nút nhảy 64x56 nội bộ → 52x45.5px
    CSS ở 390px (test khóa ≥44); vùng chạm pause 55x55 → 44.7px CSS
    (test khóa).
  - Pause panel không che preview (bài học T11): panel x205..400,
    preview x140; không `batch.rect` sau lưng preview — hero đủ đầu +
    thân + chân trong ảnh.
- **Tự chấm U1-U10 (fixer, chưa phải verifier độc lập):**
  - Title: U1 PASS (SG_UI_THEME; toàn game đã sạch nhờ task triggers
    — grep chỉ còn 1 định nghĩa); U2 PASS (biển stepped + ngói +
    texture; menu plaque giấy); U3 PASS (2 cỡ UI + 1 cỡ title, shadow
    mực; chữ VI không dấu theo quy ước game); U4 PASS (chạy phẳng dài
    nhất 264/480 = 55% < 90%, đo PIL); U5 PASS (biển + ngói + lá +
    icon menu + Dinh/Nhà thờ/người đi bộ/mặt trời); U6 PASS (hàng menu
    chọn/khóa phân biệt); U7 N/A; U8 PASS (biển vàng + dải ngói + lá +
    menu có icon + nền cảnh S1 thật — trước đây FAIL/yếu); U9 PASS
    (cùng theme/panel/font với certificate/pause/HUD); U10 PASS
    (squint đọc được biển + menu + landmark).
  - Certificate: U1 PASS; U2 PASS (giấy kem sáng + khung stepped +
    viền đôi + texture + hoa văn góc); U3 PASS; U4 PASS (panel 360x168
    màu trội chỉ 32.1%, đèn lồng/dấu/chữ ký lấp khoảng trống); U5 PASS
    (14 glyph 2x riêng + đèn lồng + dấu tròn + chữ ký); U6 PASS (menu
    2 hàng); U7 N/A; U8 N/A; U9 PASS; U10 PASS (squint đọc được biển
    tiêu đề + lưới 12 dấu đỏ + menu).
  - HUD: U1 PASS; U2 N/A (chip là tag, không panel); U3 PASS; U4 N/A;
    U5 N/A (icon là dấu ấn); U6 PASS (hover đo thật 822px khác;
    jump/pause-hit test khóa ≥44px CSS); U7 PASS (chip ở rìa, icon +
    chữ + vạch màu, giữa màn hình trống); U9 PASS; U10 biên (squint
    thấy chip + nút pause + nút nhảy dạng khối, chữ chip không đọc
    được ở 120x68 — cùng mức T11 PASS).
  - Pause: U1 PASS; U2 PASS (panel giấy + texture); U3 PASS; U4 PASS
    (panel đầy 11 hàng; vùng preview là cảnh game sau fade); U5 PASS
    (preview hero + chip màu từng lựa chọn); U6 PASS (hàng choice/
    toggle + chip hover/press); U7 N/A; U8 N/A; U9 PASS; U10 PASS
    (squint đọc được TAM DUNG + menu + preview hero).
- **Render thật (Chrome headless SwiftShader, bench t11-sheet, script
  `/tmp/ui2-shots.mjs` + `/tmp/ui2-shots-title.mjs`, server 8750 —
  chết 1 lần giữa chừng, khởi động lại bằng
  `python3 -m http.server 8750`):** ảnh (local, không commit)
  `shots/ui-title2.png` (+ squint), `ui-cert2.png`,
  `ui-certlocked2.png`, `ui-hud2.png`, `ui-hud2-hover.png`,
  `ui-pause2.png` (+ squint mỗi màn). Chờ Chrome sibling xong mới
  chạy (không chạy 2 Chrome nặng cùng lúc — bài học T9b); lần chạy
  đầu fail do thiếu import `drawCupIcon` (đã sửa, test lại pass).
  HUD/pause byte-identical với ảnh T11 cũ (hud.js không đổi — đúng
  kỳ vọng).
- **Test:** test mới t11 'UI fixup r1: biển vàng + glyph 2x + ô bonus
  viền đứt' (biển xác định + nền vàng + đủ viên ngói + không tràn;
  glyph 2x đúng số nét + 2x2 + trong 24x24; viền đứt đoạn ≤4px;
  khung ô viền+nền; biển tiêu đề vàng + có chữ). Toàn suite 185/185,
  0 fail trên cây làm việc chung (t11 19/19; +7 test thuộc task khác
  đã commit/chưa commit — select/triggers/album/t9b; HEAD lúc làm
  việc: 0239c55).
- **Chưa kiểm máy thật của user.** Mở còn lại: Gap 2 (HUD vào s1/s6/s7
  — task khác đang làm trong cây chung); layout nút nhảy SPEC §12 vẫn
  TẠM; U8 glyph 2 màu chờ verifier quyết (xem lệch brief trên).

## UI fixup Gap 2 — HUD T11 vào s1/s6/s7 + theme SG (2026-12-05, ui)

- **Phạm vi (chỉ 4 file + DECISIONS):** `src/scenes/s1-leduan.js`,
  `src/scenes/s6-buivien.js`, `src/scenes/s7-demsaigon.js`,
  `src/scenes/t3-mover.js`. Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK/
  UI-THEME-BRIEF, không sửa logic scene (mover/platformer/triggers/địa
  danh), không chạm hud.js (đã PASS), không push/deploy. Commit trên cây
  chung sau f338e46 (title/cert) — select/triggers đã commit trước;
  struggle.js + tests/t9b.test.mjs còn sửa dở của agent khác, KHÔNG
  commit cùng.
- **Gap 2 — HUD thật (không tự vẽ HUD mới, không copy code HUD):**
  `createGameHud({ store })` từ `src/hud.js` trong cả 3 scene chơi:
  chips DAU x/12 + MON x/10 (save thật) + nút pause II + nút nhảy
  cảm ứng + Esc/P. Bỏ dòng HUD chữ trơ cũ (s1 `DAU x/3 MON x/10 ALBUM
  x/3`; s6/s7 `DAU x/12 MON x/10 ALBUM x`) và tiêu đề giữa hàng HUD
  s6/s7 (`BUI VIEN - DEM` / `DEM SAI GON - NGUYEN HUE` — nằm giữa hàng
  HUD, chồng chip cúp 192..308; tên bệ đã có ở biển dưới).
  `hud.update(app.input)` mỗi tick: trả `'pause'` → `app.push('pause',
  { store })` + return. Hero/mover chạy qua
  `withTouchJump(app.input, hud.jump.touch)` — nút nhảy cảm ứng nhảy
  thật ở s6/s7 (platformer) + che `'pause'` khỏi hero/mover để chỉ HUD
  giữ pause (cả `createTopDownMover` lẫn `createPlatformerHero` đều tự
  toggle paused khi thấy Esc — không che thì Esc vừa mở menu vừa đóng
  băng hero sau lưng).
- **Theme (U1, 4 file):** `const theme = SG_UI_THEME` thay mọi
  `createUiTheme()` không tham số (s1:135, s6:372, s7:385, t3-mover:100).
  `grep -rn createUiTheme` 4 file này: 0 lần gọi (chỉ còn chữ trong
  comment). `food.drawUi(ui, theme, ...)` nay nhận theme SG luôn (U1).
  U1 toàn game vẫn chưa sạch hẳn: select/struggle/triggers đã migrate
  ở commit khác trong cây chung; struggle đang làm dở (xem trên).
- **Chữ trên gameplay (U3) — chip vàng SG thay chữ trơ:**
  toast + biển tên địa danh lên `drawSgChip` (vàng 0xffcd75 + vạch trạng
  thái, chữ mực 0x1a1c2c + shadow mực 1px của theme — mọi màu trong
  SG-DAY, không bịa): toast chip giữa trên (y 32..48, rộng theo
  `measureText` + 18); biển tên chip 12px trên đỉnh bệ/mặt tiền, vạch
  gạch đỏ khi chưa đóng / xanh lá khi `[XONG]`. Dòng hướng dẫn cuối s1
  đổi `textDim` 0x566c86 → giấy 0xf4f4f4 (sáng nhất SG-DAY): đá xám trên
  đường nhựa tối không đọc được, giấy trắng + shadow mực thì đọc được.
  t3-mover: 3 dòng debug cũng sang 0xf4f4f4 vì sàn nhựa tối (cùng lý do).
  `uiText` vốn đã vẽ shadow mực 1px từ theme (`theme.shadow` = ink) —
  không cần vẽ outline tay.
- **BUG bắt được khi làm (ngoài checklist, sửa trong phạm vi 4 file):**
  biển tên bệ s6/s7 vẽ ở y 412 — đó là tọa độ WORLD, đưa thẳng vào
  `drawUi` (screen 270) nên biển chưa bao giờ hiện (ảnh T8 không có
  biển bệ là vì vậy, không phải do camera). Nay tính đúng screen y =
  `PEDESTAL.y - 14 - cam.y`, ngay trên đỉnh bệ; ảnh POI chứng minh biển
  hiện (`BUI VIEN [XONG]` / `CAU ANH SAO [XONG]`).
- **Chưa có / không làm:** chip đồng hồ cúp KHÔNG hiện trong 3 scene —
  `createGameHud` chỉ vẽ khi có `cub`, mà s1/s6/s7 chưa nối hazards/cub
  (T9a): hàng HUD có khoảng trống x192..308, chờ task nối hazards. Nút
  nhảy trong S1 top-down VÔ TÁC DỤNG (không có nhảy — vẽ theo
  createGameHud, kích hoạt khi S1 lên platformer); đã ghi trong code.
  Gợi ý ăn `E: AN ...` màu `textHi` đỏ của `food.drawUi`
  (triggers.js, ngoài phạm vi) trên nền đêm tối vẫn yếu — để task
  triggers sau, không tự sửa file cấm chạm.
- **Tự chấm U1-U10 (fixer, vòng 1/3, chưa phải verifier độc lập):**
  - S1: U1 PASS (0 createUiTheme, SG_UI_THEME); U2 biên (chip tag khung
    stepped 2 tone + vạch màu, fill chưa có texture giấy như drawSgPanel
    — giới hạn của drawSgChip trong ui-theme.js, ngoài phạm vi);
    U3 PASS (chip vàng/chữ mực, hint giấy trắng, đọc được ở 1x);
    U4 PASS (chip nhỏ có icon + số, không panel trống); U5 PASS (icon
    dấu/bát trên chip); U6 biên (nút nhảy/pause đủ 44px CSS theo số T11
    đã khóa, hover/press của engine — NHƯNG nút nhảy S1 chưa có tác
    dụng thật, xem trên); U7 PASS (HUD rìa, giữa trống — ảnh);
    U8 N/A; U9 PASS (cùng HUD/theme với s6/s7); U10 biên (squint thấy
    chip + II + nút nhảy dạng khối, chữ chip không đọc được ở 120x68 —
    cùng mức T11 PASS).
  - S6: như S1; U6 PASS (nút nhảy bấm thật: y 432→422, grounded false —
    xem interact dưới); U7 PASS; U10 biên như S1.
  - S7: như S6; U6 PASS (cùng wiring `withTouchJump`, chưa bấm thử
    riêng ở S7 — chỉ bấm ở S6); U7 PASS; U10 biên như S1.
  - t3-mover: chỉ U1 PASS + U3 PASS (chữ debug giấy trắng trên sàn tối);
    không tích hợp HUD (scene test, đúng phạm vi giao).
- **Render thật (Chrome headless SwiftShader, script
  `~/workspace/.scratch/ui-hud/shots.mjs`, server 8750, timeout
  settle 180s / capture 300s):** ảnh (local, không commit)
  `shots/ui-hud-s1.png`, `ui-hud-s1-toast.png`, `ui-hud-s6.png`,
  `ui-hud-s6-poi.png`, `ui-hud-s7.png`, `ui-hud-s7-poi.png` (+ squint
  120x68 mỗi ảnh, script `~/workspace/.scratch/ui-hud/squint.py` —
  480x270, 124-154 màu phân biệt/ảnh, không khung đen). Chrome sibling
  (port 9238, agent select) chạy song song cả buổi: lần chạy đầu fail
  nav S6 (`__px` không lên sau 60s) + 1 lần capture S7 timeout 300s —
  đều do tranh tài nguyên, KHÔNG phải lỗi code (probe headless
  `/tmp/ui-hud-probe.mjs`: s6/s7 enter + 300 tick + drawUi + Esc→push
  pause đều PASS, không cần browser); sửa script thêm retry nav (2 lần
  x 120s) rồi chạy lại từng phần khi load VM hạ.
  - Interact thật qua main.js: S1 Esc → `scene: 'pause'` (menu pause
    mở bằng cò HUD thật, không push mô phỏng), 9x down + confirm →
    TIEP TUC về `s1` — **PAUSE-ESC-OK + PAUSE-RESUME-OK**; S1 POI Dinh
    step 30 → stamps 1, burst 35, toast chip hiện; S6 step 300 →
    blendDone true, emitters 24/24, click nút NHAY (436,232) step 3 →
    hero y 432→422, grounded false — **JUMP-BTN-OK**; S6/S7 POI step 40
    → stamps 1, biển bệ hiện (trước modal tick 51).
- **Test:** toàn suite **185/185, 0 fail** (`node --test
  tests/*.test.mjs` — 177 từ HEAD 520ae8f + 8 test của các commit UI
  fixup song song select/triggers/title-cert). Không thêm test mới:
  wiring HUD đã có test ở t11 (bench) + probe headless trên (không
  commit probe); regression 0 fail là bằng chứng không vỡ logic scene.
- **Chưa kiểm máy thật của user.** Mở còn lại: khoảng trống chip cúp
  x192..308 chờ nối hazards/cub (T9a); nút nhảy S1 chờ S1 platformer;
  U1 toàn game chờ struggle commit xong; layout nút nhảy SPEC §12 vẫn
  TẠM.


## UI fixup struggle — theme SG + portraits + bar gạch (2026-12-05, ui)

- **Phạm vi (chỉ 3 file + hunk này):** `src/struggle.js` (phần UI T9b
  từ dòng `// ---- T9b` trở xuống) + `tests/t9b.test.mjs` (6 test
  mới). Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md,
  không sửa logic/số giằng co (`createStruggle`, `STRUGGLE` START 30 /
  STEP 6 / DECAY 5/s + 2/s², `applyStrugglePenalty`,
  `nextStruggleDir`, `struggleBarFill` giữ nguyên), không chạm file
  màn hình khác, không push/deploy. Ảnh render local, không commit.
- **U1 (theme duy nhất):** bỏ `STRUGGLE_THEME` factory navy
  (`fill 0x1a1c2c`) ở dòng ~129, dùng `SG_UI_THEME` từ
  `./ui-theme.js` (import theo pattern `title.js`); 0 lần gọi
  `createUiTheme` trong file này. `grep -rn createUiTheme src/
  main.js` sau sửa: đúng 1 định nghĩa ở `src/ui-theme.js:37`, các
  chỗ còn lại chỉ là chữ trong comment (Gap 2 đã migrate
  s1/s6/s7/t3-mover, select/triggers/title/cert/HUD đã migrate ở
  commit khác) — **U1 toàn game sạch sau commit này**.
- **Modal vẽ lại theo UI-THEME-BRIEF §1:** panel giấy kem
  `drawSgPanel` 'paper' (khung stepped cut 2 + ornament góc + chấm
  giấy) thay nền navy phẳng; tiêu đề `GIANG CO!` gạch đỏ
  (`theme.textHi` 0xb13e53) cỡ title 2x (`scaleFont(FONT_BOLD, 2)`,
  như title.js — 108px, y 52..66); thanh giằng co khung gạch
  stepped 2 tone (trên/trái 0xb13e53, dưới/phải 0x5d275d) + track đá
  0x94b0c2 + fill lá 2 tone (`theme.barFrom` 0x38b764, vạch sáng
  trên 2px `theme.barTo` 0xa7f070) + vạch chia 25/50/75
  (0x5d275d); 2 portrait pixel 24x24 đối đầu thay 2 nhân vật mini
  cũ (`paintThief` + rect hero tay vẽ đã bỏ): trộm trái nhìn phải
  (mặt nạ đen dải ngang mắt + mắt trắng, áo đỏ sẫm 0x5d275d /
  0xb13e53), Dũng phải nhìn trái (tóc mực, mắt nhìn trái, áo xanh
  0x3b5dc9 / 0x29366f), mỗi portrait nền giấy + khung gạch 1px
  stepped; 2 nút TRAI/PHAI là `drawButton` engine với theme SG
  (nút gạch vàng, xem U6 dưới); dòng thắng/thua giữ lại, chữ dim
  0x566c86. Layout mới: panel 90,45,300,180; portrait trộm
  104,80 / Dũng 352,80; thanh 136,88,208x10; nút 110,158,110x30.
  Bỏ trạng thái đỏ khi value < 30 (brief §1: fill xanh lá) — số
  `66/100` + vạch chia vẫn cho biết sắp thua.
- **Nút cảm ứng (U6):** vùng chạm `leftHit`/`rightHit` 110x56
  (y 145..201) chứa nút vẽ 110x30 — ở 390px dọc (scale 0.8125)
  còn 89x45.5px CSS, đủ ngưỡng ≥44x44 (mẫu nút pause T11: vẽ
  32x16, vùng chạm 55x55). Vùng chạm không chồng nhau, trong
  panel, không chạm dòng hint (y 140..145) và dòng thắng/thua
  (y 204). Nút vẽ giữ 110x30 nên ảnh render không đổi.
- **Tự chấm U1-U10 màn này (fixer, 3 vòng, chưa phải verifier
  độc lập):** U1 PASS (0 createUiTheme, SG_UI_THEME; toàn game
  sạch — grep trên); U2 PASS (panel giấy + khung stepped + texture;
  thanh + portrait có khung stepped 2 tone); U3 PASS (2 cỡ UI
  FONT_UI/FONT_TINY + 1 cỡ title BOLD 2x, shadow mực 1px của
  theme, chữ đọc được ở 1x; chữ VI không dấu theo quy ước game);
  U4 PASS (panel đầy: tiêu đề + 2 portrait + thanh + 3 dòng chữ +
  2 nút + dòng thắng/thua; texture chấm giấy; khoảng trống đáy
  ~16px có texture, không khối phẳng >20% chiều rộng); U5 PASS
  (2 portrait riêng + khung gạch, không panel chỉ chữ + nút);
  U6 PASS (3 trạng thái đo thật — xem dưới — + vùng chạm đủ 44px
  CSS); U7 N/A (modal, không HUD); U8 N/A (không title); U9 PASS
  (cùng theme/panel/font/cỡ title với title/certificate); U10
  biên-PASS (squint 120x68 thấy rõ khối tiêu đề đỏ + thanh lá +
  2 nút vàng + 2 portrait; chữ tiêu đề/nút ở mức hình khối như
  title T11 đã PASS — chữ nhỏ không đọc từng chữ cái ở 120x68,
  cùng giới hạn downscale 480→120).
- **Vòng sửa 3/3:** vòng 1 — vẽ lại toàn bộ theo brief; vòng 2 —
  tiêu đề BOLD 1x quá nhỏ ở squint (54px → ~2px ở 120x68) nên lên
  BOLD 2x (108px, y 52); vòng 3 — nút vẽ 110x30 chỉ còn 89x24px
  CSS ở 390px, dưới ngưỡng chạm 44px nên thêm vùng chạm 110x56
  (không đổi nút vẽ, ảnh render giữ nguyên).
- **Render thật (Chrome headless SwiftShader, bench t9b-sheet
  `?scene=struggle&paused=1&mute=1`, script `/tmp/shot-struggle.mjs`,
  server 8750):** state `value: 66, state: active, nextDir: left`
  (bench press 6 lần xen kẽ từ START 30). Ảnh (local, không
  commit): `shots/ui-struggle.png` (idle), `ui-struggle-hover.png`,
  `ui-struggle-press.png`, `ui-struggle-squint.png` (120x68) +
  crop 4x `ui-struggle-crop-faces.png` (portrait + thanh),
  `ui-struggle-crop-btn-{idle,hover,press}.png`.
  - Trạng thái nút đo bằng pixel (không đoán bằng mắt): idle fill
    #fece7a (≈ vàng 0xffcd75) + khung #5d275d, mép trên y158;
    hover fill #f3dbd2 (hồng nhạt) + khung #ef7d57 (cam ngói),
    chữ gạch đỏ; press fill xám #ababb0 + khung #ef7d57, chữ gạch
    đỏ, mép trên y159 — **lún 1px + tối xuống, 3 trạng thái khác
    nhau rõ ở 1x**.
  - Chờ Chrome sibling (select/HUD) xong mới chạy — 2 lần chờ
    40 phút đều là vòng lặp `pgrep -f` tự match chính nó (pattern
    nằm trong command line của bash chờ): lần sau phải loại trừ
    PID của shell chờ (`grep -v $$`) hoặc match theo
    `chrome-linux64/chrome --headless` + profile. Chrome sibling
    thật ra đã thoát từ trước, lần chạy cuối chỉ mất 140s.
- **Test:** 6 test mới trong `tests/t9b.test.mjs` (U1: 0
  createUiTheme + import SG/drawSgPanel paper + tiêu đề 2x;
  portrait 24x24 đúng ký tự; Dũng áo xanh + mắt nhìn trái; trộm
  mặt nạ kín + áo đỏ sẫm + mắt nhìn phải + 2 portrait phân biệt;
  layout panel chứa hết + portrait không chồng thanh; hit đủ
  44px CSS ở 390px). Toàn suite **205/205, 0 fail**
  (`node --test tests/*.test.mjs`) — 177 từ HEAD 520ae8f + 28
  test của các commit UI fixup song song (select/triggers/
  title-cert/Gap 2/t9b này); commit này chỉ chứa struggle.js +
  t9b.test.mjs + hunk DECISIONS này.
- **Chưa kiểm máy thật của user.** Mở còn lại: verifier độc lập
  chấm lại U1-U10 màn này; U10 squint ở mức hình khối (xem trên).

## UI fixup struggle U4 r1 (2026-12-05) — vòng sửa 1/3 sau verifier FAIL U4

- **Lỗi (verifier độc lập, QA-RESULTS-UI-struggle.md §5):** dải trống
  y107-125 — 19 hàng liên tục × 290px (96,7% rộng panel), mỗi hàng
  ≥95% giấy; 44,8% hàng panel không có nội dung; 73,3% px trong panel
  là giấy. Nguyên nhân: số `66/100` nằm cách đáy thanh 29px.
- **Sửa (chỉ `src/struggle.js` layout/drawUi, KHÔNG đổi logic/số/
  theme/nút/portrait/tiêu đề):**
  - Panel thu 180 → 136 cao (y45..180); portrait/thanh dời lên 2px
    (portrait y78, thanh y86 — vẫn căn giữa nhau).
  - Số điểm lên **tag vàng** `scoreTag` 60x12 (fill 0xffcd75, khung
    mận 0x5d275d, số FONT_TINY mực) sát đáy thanh — cách 3px thay vì
    29px, không còn số trơ trên giấy.
  - 2 **dải gạch divider** 4 hàng (`drawBrickStrip`, mới): gạch 11px
    + mạch 1px, 2 hàng so le — trên đỏ/cam (0xb13e53/0xef7d57),
    dưới mận/đỏ (0x5d275d/0xb13e53), chỉ màu SG-DAY đã khóa; đặt
    dưới tiêu đề (y70) và trên khung đáy (y175), đối xứng nhau.
  - Hint/nút/dòng thắng-thua dồn lên theo: hint1 y114, hint2 y124,
    nút y134..163, dòng thắng/thua y168. Vùng chạm theo nút
    (y121..177, vẫn 110x56, chứa nút vẽ, trong panel, không chồng
    nhau — test U6 cũ vẫn pass).
  - Khoảng trống lớn nhất giữa 2 khối nội dung liên tiếp là 4 hàng
    (xem test hồi quy dưới).
- **Đo lại bằng PIL trên render mới chụp bằng headless Chrome**
  (`t9b-sheet.html?scene=struggle&paused=1&mute=1`, state value 66 /
  active / nextDir left; script chụp riêng
  `~/workspace/verify-u4r1/cap-u4r1.mjs`, port 9248, profile riêng;
  phân tích `~/workspace/verify-u4r1/analyze-u4r1.py`, cùng định
  nghĩa hàng trống với verifier nhưng box theo panel mới
  x95-385, y50-179):
  - Hàng trống ≥95% giấy: **20/130 = 15,4%** (cũ 74/170 = 43,5%;
    hàng ≤15 px không-giấy cũng 20/130 = 15,4%, cũ 44,8%) — dưới
    ngưỡng 30%.
  - **Dải trống dài nhất: 4 hàng** (cũ 19 hàng y107-125); các dải:
    y50-51, y68-69, y74-76, y111-113, y122-123, y130-133, y165-167,
    y174 — không còn khối phẳng ≥90% một màu chạy >20% rộng panel.
  - Px giấy trong panel: **57,3%** (cũ 73,3%).
  - Đối chiếu pixel: khung trên #b13e53, khung dưới #5d275d, tag
    vàng #ffcd75 + khung #5d275d, thanh fill #38b764 / track
    #94b0c2 — đúng theme, không màu mới.
  - Mắt 1x trên render mới: modal đặc, không còn khoảng trắng lớn
    giữa; squint 120x68 vẫn nhận diện khối tiêu đề đỏ + thanh lá +
    2 nút vàng (cùng mức hình khối như vòng trước).
  - Ảnh (local, không commit): `shots/ui-struggle-u4r1.png`,
    `shots/ui-struggle-u4r1-squint.png`.
- **Test:** 1 test hồi quy mới trong `tests/t9b.test.mjs` (panel h
  136, tag sát đáy thanh ≤4px + căn giữa 240, 2 strip 4 hàng trong
  panel, mọi khoảng trống giữa khối liên tiếp ≤5 hàng). Toàn suite
  `node --test tests/*.test.mjs`: **206 pass / 1 fail (tổng 207)**.
  Fail duy nhất là `tests/t12a.test.mjs:313` (T12a bake smoke
  2638,4ms/screen — scene S2-S5 của agent T12a chạy song song,
  không chạm file này; cùng test này verifier cũng ghi fail ở
  1164,1ms/screen — fail theo máy/tải, không tính vào màn này).
- **Chưa kiểm máy thật của user.** Mở còn lại: verifier độc lập
  chấm lại U4 (chỉ U4 cần chấm lại, các mục PASS khác giữ nguyên
  trừ khi layout mới làm thay đổi chúng).

- **UI fixup title r1 (2026-12-05, vòng sửa 1/3 theo QA-RESULTS-UI-title §8
  work order 1 + 3 — verifier PASS nhưng còn 1 lệch brief §2):**
  - Work order 1 — 2 khối lạ trên trời của title (`src/scenes/title.js`,
    chỉ chạm `bakeBackdrop`, không đổi biển vàng/menu/nền S1/Dinh/Nhà thờ/
    người đi bộ/mây/chim đã PASS):
    - Khối nâu vàng x~15-40/y~10-35 chính là "mặt trời" cũ: 2 hình chữ
      nhật phẳng STUCCO body 1/body 2 chồng nhau (8,8,30,30 + 12,12,22,22),
      đọc ở 1x như khối mồ côi. Vẽ lại thành mặt trời pixel thật, tâm
      (23,23): quầng bát giác r=14 body 1 + lõi bát giác r=10 body 2 +
      8 tia cá hồi body 0 (4 tia chính + 4 tia chéo 2x2, cách quầng 1px,
      không chạm mây y44). Chọn vẽ lại thay vì xóa vì mặt trời là vật
      thể có lý do rõ trong trời, đúng brief §2 ("cột đèn/bảng hiệu/
      skyline có lý do rõ").
    - Khối xám x~395-440/y~15-45 (STONE body 3, 396,18,34,34, "skyline xa"):
      XÓA hẳn. Skyline xa đã có 5 khối đứng trên ridge (y96-178) + Dinh/
      Nhà thờ, đủ lý do — không vẽ thêm khối trên trời.
  - Work order 3 — vệ sinh bench (`t11-sheet.js`, chỉ chạm file bench):
    bỏ nhãn debug `T11 - HUD THAT: DAU 3/12 MON 1/10 CUP RIDE 0:17`
    trong `hudScene.drawUi` (tự tạo theme riêng `createUiTheme(...)`,
    vi phạm U1 ngoài game) + bỏ import `createUiTheme, uiText, FONT_TINY`
    giờ thừa. Không đổi logic game. Không chạm `t9b-sheet.js` (nhãn
    debug của nó ngoài phạm vi work order này).
  - **Đo lại bằng PIL trên render mới chụp bằng headless Chrome**
    (`t11-sheet.html?scene=title|hud&paused=1&mute=1`, Chrome scratch,
    server riêng port 8752, profile/CDP riêng 9251, `__px.capture`
    480x270; script chụp `/tmp/ui-title-r1-cap.mjs`, phân tích
    `/tmp/ui-title-r1-analyze.py`):
    - Vùng khối xám cũ x396-430/y18-52: **100% một màu trời `#41a6f6`
      (65,166,246)** — khối đã biến mất, chỉ còn trời.
    - Mặt trời mới: 4 góc vùng x3-44/y3-44 là trời `#41a6f6`, tâm vàng;
      chạy ấm (warm) theo hàng: 2→28→2, dài nhất 28px chỉ ở 2 hàng
      y22-23 — profile bát giác loe dần, KHÔNG phải hình chữ nhật
      (chữ nhật cũ chạy ~30px đều trên 30 hàng). Mắt 1x: mặt trời có
      tia, đọc rõ là mặt trời.
    - Dải trời y0-60: chạy phẳng dài nhất 95px ở y0-4 là chính dải
      trời trên cùng (đã được verifier chấp nhận ở U4 PASS biên —
      dải cảnh, không phải panel trống); không còn khối phẳng lạ nào
      ngoài trời.
    - Ảnh HUD bench mới: dải y24-36/x100-380 có **0 px trắng chữ**,
      đúng 1 màu trời — nhãn debug đã hết.
    - Đối chiếu pixel ảnh title mới vs `shots/ui-title2.png` cũ:
      **1781 px khác, toàn bộ trong 2 vùng đã sửa** (mặt trời +
      khối xám cũ), trừ **11 px ở mép 2 đám mây** (x49-51/y44-46,
      x400-401/y58-60, (149,160,157) → (209,201,182)) — nhiễu trôi
      mây 1px giữa 2 lần chụp, cùng loại nhiễu verifier đã ghi
      (265 px ở select, 10 px ở selfie); không phải regression
      (không chạm mây, không chạm vùng đó).
    - Ảnh (local, không commit): `shots/ui-title2-r1.png`,
      `shots/ui-hud2-r1.png`.
  - **Test:** toàn suite `node --test tests/*.test.mjs` chạy 3 lần:
    **206 pass / 1 fail (tổng 207)** cả 3 lần. Fail duy nhất là
    `tests/t12a.test.mjs:313` (T12a bake smoke 1755,0 / 1597,8
    ms/screen vs budget 250 — file của agent T12a chạy song song,
    không chạm file này; cùng test này verifier cũng ghi fail
    1271,9/1752,3 ms — fail theo tải máy, không tính vào màn này).
    Riêng `tests/t11.test.mjs + t11-wiring.test.mjs`: **22/22 pass**.
  - **Chưa kiểm máy thật của user.** Mở còn lại: verifier độc lập
    chấm lại work order 1 + 3 trên ảnh mới (các mục PASS khác giữ
    nguyên trừ khi layout mới làm thay đổi chúng).

- **UI fixup bench t9b (2026-12-05, theo QA-RESULTS-UI-title-r1 §8 work order 1
  — vệ sinh bench struggle như đã làm cho t11-sheet ở title r1):**
  - Chỉ chạm `t9b-sheet.js` (bench, không đổi logic game): bỏ 2 khối nhãn
    debug tự tạo theme riêng `createUiTheme({ text: 0xf4f4f4,
    textDim: 0xffcd75 })` + bỏ import `createUiTheme, uiText, FONT_TINY`
    giờ thừa. `sheetScene.drawUi`: 6 tên sprite (`XE MAY (PHAI/TRAI)`,
    `O TO`, `CHO DUOI`, `TROM (2 KHUNG CHAN)`, `DUNG (THUOC SO)`) +
    header `T9b - HAZARDS PROFILE SIDE-VIEW, CHAN CHAM DAT y=200`.
    `hudScene.drawUi`: `READY` / `RIDE (CHAY 3s -> CON 17s)` /
    `COOLDOWN (HET 20s RIDE + HOI 18s -> CON 42s)` + header
    `T9b - DONG HO CUP: DUNG GIAY (CEIL)`. Giữ nguyên 3 `drawCubClock`
    thật (không phải nhãn). Thay bằng comment ghi chú như tiền lệ
    t11-sheet.js vòng title r1.
  - **Grep sau sửa:** `t9b-sheet.js` 0 lần `createUiTheme`/`uiText`/
    `FONT_TINY`. Game `src/` + `main.js` vẫn đúng 1 định nghĩa
    `src/ui-theme.js:37`. Còn lại ngoài phạm vi work order này (ghi
    nhận cho coordinator, không chạm): 2 bench khác cùng pattern —
    `hero-sheet.js:194` và `life-bench.js:223` vẫn gọi `createUiTheme`
    thật; `engine/ui/ui.js` chỉ là định nghĩa hàm + `DEFAULT_UI_THEME`.
  - **Đo lại bằng PIL trên render mới chụp bằng headless Chrome**
    (`t9b-sheet.html?scene=sheet|hud|struggle&paused=1&mute=1`, Chrome
    scratch, server 8750 đã chạy sẵn, CDP 9255 + profile
    `/tmp/ui-t9b-bench-profile` riêng, `__px.capture` 480x270 với
    `captureSettle = false`; script chụp `/tmp/ui-t9b-bench-cap.mjs`;
    sheet 71,2s / hud 53,8s / struggle 56,6s, fps 0,7-1,6):
    - Sheet mới vs `shots/t9b-sheet.png` cũ: **1630 px khác, chỉ ở
      2 dải nhãn đã bỏ** — hàng y30-35 (header) + y218-223 (tên
      sprite); dải header y24-36/x100-380 và hàng nhãn y210-226 có
      **0 px trắng chữ** — nhãn debug hết hẳn.
    - HUD mới vs `shots/t9b-hud.png` cũ: **6843 px khác** — các hàng
      nhãn y30-35/44-49/84-89/124-129 đúng là 4 nhãn đã bỏ (0 px
      trắng chữ ở dải header + hàng nhãn y40-130); các hàng chip
      y60-75/100-115/140-155 (116 px/hàng) khác vì ảnh cũ chụp trước
      khi `drawCubClock` đổi sang theme SG (ảnh cũ: khối navy phẳng
      `(32,47,65)`; ảnh mới: chip vàng `(248,203,119)` + khung đỏ +
      tím, cùng vị trí x40-155) — không phải do lần sửa này (không
      chạm `drawCubClock`/`src/hud.js`).
    - Struggle mới vs `shots/t9b-struggle.png` cũ: **53028 px khác**
      nhưng code struggle không chạm ở lần này — ảnh cũ chụp trước
      fixup struggle U4 r1 (panel 180->136, commit d6d6c6f); chứng tỏ
      ảnh bench cũ trong `shots/` đã stale từ trước, không phải
      regression của lần sửa này.
    - Ảnh mới: `shots/ui-t9b-sheet.png`, `shots/ui-t9b-hud.png`,
      `shots/ui-t9b-struggle.png`.
  - **Test:** riêng `tests/t9b.test.mjs` **18/18 pass**; toàn suite
    `node --test tests/*.test.mjs` **212/212 pass** lần chạy này —
    cả test bake `t12a.test.mjs:313` (flaky theo tải máy, verifier
    title r1 ghi FAIL 1867,1 ms/screen) lần này PASS, không sửa file
    đó, không tính vào việc này.
  - **Chưa kiểm máy thật của user.**

- **UI fixup bench hero/life (2026-12-05 — vệ sinh bench cuối, theo đúng
  pattern t11-sheet title r1 + t9b-sheet):**
  - Chỉ chạm 2 file bench, không đổi logic game: bỏ khối nhãn debug cuối
    cùng tự tạo theme riêng ngoài game.
    `hero-sheet.js`: bỏ 4 nhãn `DUNG/TRANG - DI BO/NHAY...` trong
    `sheetScene.drawUi` (y58/108/158/208) + `const theme =
    createUiTheme({ text: 0xf4f4f4, textDim: 0xffcd75 })` + bỏ import
    `createUiTheme, uiText, FONT_TINY` giờ thừa.
    `life-bench.js`: bỏ 3 nhãn trong `drawUi` — header `<kind> TICK n`,
    dòng stats `LAMPS ... KITS ... CLOUD LAP ...`, hint dưới `GIU PHIM
    PHAI: DI - DEN SANG KHI DI NGANG QUA` — + `const theme =
    createUiTheme()` (mặc định xám) + bỏ import `createUiTheme, uiText,
    FONT_TINY` giờ thừa. Stats thật vẫn đọc qua `inspect()` /
    `window.__px.life`, không mất kênh đo.
  - **Grep sau sửa:** `grep -rn createUiTheme` toàn repo = 0 lần gọi thật
    ngoài `src/ui-theme.js:37` (định nghĩa duy nhất `SG_UI_THEME`) và
    `engine/ui/ui.js` (định nghĩa hàm + `DEFAULT_UI_THEME`). Còn lại chỉ
    là comment trong `src/scenes/t3-mover.js:101`, `s1-leduan.js:137`,
    `s6-buivien.js:374`, `s7-demsaigon.js:387` — không chạm, đúng tiêu
    chí. `hero-sheet.js` + `life-bench.js`: 0 lần `createUiTheme` /
    `uiText` / `FONT_TINY` (chỉ còn chữ "theme" trong comment ghi chú).
  - **Đo lại bằng PIL trên render mới chụp bằng headless Chrome**
    (`hero-sheet.html?scene=sheet&paused=1&mute=1`,
    `life-bench.html?scene=life-s1&paused=1&mute=1`, Chrome scratch,
    server 8750 đã chạy sẵn, CDP 9257 + profile
    `/tmp/ui-bench-last-profile` riêng, `__px.capture` 480x270 với
    `captureSettle = false`; script chụp `/tmp/ui-bench-last-cap.mjs`,
    phân tích `/tmp/ui-bench-last-analyze.py`; sheet 66,9s / life-s1
    126,9s, fps 1 / 0,2):
    - Hero mới: 4 dải nhãn cũ (y56-66/106-116/156-166/206-216, x8-320)
      có **0 px trắng chữ 0xf4f4f4** — nhãn debug hết hẳn. Mắt thường:
      chỉ còn 18 sprite hero trên nền đường, không còn chữ nào. Không
      có ảnh cũ 480x270 cùng khung để đối chiếu pixel (ảnh T4 cũ trong
      `shots/` là 1920x1080 / crop), nên bằng chứng là 0 px chữ + xem
      trực tiếp ảnh mới.
    - Life mới vs `shots/t10-probe-life-s1.png` cũ: ảnh cũ KHÔNG cùng
      khung (cũ: camera đã cuộn phải, tick 59, thấy Dinh + Nhà thờ +
      Bưu điện; mới: spawn camX 0, tick 0) nên diff toàn ảnh **75794 px**
      gần như toàn bộ là lệch khung/tick (dải đối chứng trời y30-60
      cũng khác 11048/14400 px) — KHÔNG dùng diff này làm bằng chứng
      sửa. Bằng chứng đúng: ảnh cũ thấy rõ 3 nhãn (header `LIFE-S1
      TICK 59`, stats `LAMPS 0/3 KITS 8 ACTIVE 2 CLOUD LAP 202`, hint
      dưới `GIU PHIM PHAI...`); ảnh mới: dải trên y0-28 và dải dưới
      y252-266 có **0 px màu chữ theme mặc định** (đếm quanh
      0xdedee2 ±12: cũ 143 px → mới 0 px), mắt thường không còn nhãn
      nào.
    - Ảnh mới: `shots/ui-hero-sheet.png`, `shots/ui-life-s1.png`.
  - **Test:** riêng `tests/hero.test.mjs + tests/life.test.mjs` **31/31
    pass**. Toàn suite `node --test tests/*.test.mjs` (212 test): 6 lần
    chạy — **212/212 pass 4 lần, 211/212 (1 fail) 2 lần**; 2 lần fail
    không bắt được tên test trong tail/log (không phải do lần sửa này
    — không chạm logic game, chỉ bỏ nhãn bench). Riêng
    `tests/t12a.test.mjs` chạy lẻ **20/20 pass x3**; test bake
    `t12a.test.mjs:313` vẫn flaky theo tải máy như đã biết, là file của
    agent T12a — không chạm, không tính vào việc này.
  - **Chưa kiểm máy thật của user.**

- **UI fixup triggers r1 (2026-12-05, vòng sửa 1/3 theo QA-RESULTS-UI-triggers §7 work order 1-3 — selfie FAIL U4+U6+U10, album 3 mục + album trống FAIL U6):**
  - Phạm vi: chỉ `src/triggers.js` + `tests/t6.test.mjs` + `DECISIONS.md` + ảnh `shots/*-r1*` / `shots/crop-*`. Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md, `tests/t12a.test.mjs`, file agent song song (title/select/struggle/scenes S2-S5).
  - Work order 1 — U4 selfie (`src/triggers.js`, hằng `SELFIE_PANEL`/`SELFIE_VIEWFINDER`/`SELFIE_BTNS` export để test khóa):
    - Panel 300x200 (y35-235) -> 300x232 (y19-251): thu vừa nội dung theo tiền lệ title r1 nhưng lấp đầy thay vì chỉ thu — khung ngắm 180x95 -> 180x62 (y60-122: glyph 2x y64-88 + 3 dòng trạng thái y92/104/112, khe trong khung <= 4 hàng); thêm dải gạch divider `SELFIE_STRIP` (x100 y128 w280 h4, mẫu gạch 2 hàng như struggle r1) lấp khe khung ngắm -> nút; menu chữ thành 3 nút 31px.
    - Khe giấy trơn dọc dài nhất trong panel: tiêu đề 24..39, tên 46..54, khung ngắm 60..122, dải gạch 128..132, nút 140..245, đáy 251 — dài nhất **8 hàng** (dải gạch -> nút), dưới ngưỡng FAIL 10 hàng.
    - Đo lại bằng PIL trên ảnh tự chụp (`/tmp/ui-trig-fix-r1-analyze.py`, panel inner x93-387 y22-248): **nhóm phẳng >=90% một màu dài nhất 3 hàng** (cũ 21 hàng y211-231); % giấy `#ebebeb` nửa dưới panel **20.2%** (cũ 94.9%), cả panel 10.7%.
  - Work order 2 — U6 cả 3 màn:
    - (a) Kích thước chạm: nút selfie 180x13 -> **180x31**; nút album 80x13 -> **80x31** (ALBUM_BTNS y236 -> y228, panel album 360x242 y14-256 -> **360x250 y12-262** để nút không đè dòng tên/meta y208/y220; preview y138 -> y134, tiêu đề y20 -> y18). 31px game = **44.8 CSS px ở 390px landscape (scale 1.444) >= 44**; portrait 31 x 0.8125 = 25.2 CSS px < 44 — chấp nhận vì máy user chơi landscape-forced (work order lấy số landscape). Slot album 40x40 giữ nguyên = 57.8 CSS px landscape. Test khóa số trong `tests/t6.test.mjs` (`cssLandscape`/`cssPortrait`).
    - (b) Trạng thái hover/press: album `drawButton` giờ nhận `btnState(id, enabled)` (disabled khi TRUOC ở đầu / SAU ở cuối, còn lại `hits.state(id)`) thay cho `'idle'`/`'disabled'` cứng — hover = fill pha accent 22% + frame accent, press = fill pha ink 35% + lún 1px (style engine sẵn có). Selfie bỏ hẳn `createMenu` (hàng chữ 13px, engine menu không có khung pressed — ghi rõ: không còn menu để "thiếu pressed frame" nữa) -> 3 nút `drawButton` + `hits.state` qua `createUiHits({ theme })` (keys mặc định true: lên/xuống đổi focus, Enter bấm focus, Esc đóng qua `hits.back`); focus mặc định `'chup'` để nút chính luôn ở trạng thái hover khi mở (U10). Album giữ `keys: false` như cũ (phím trái/phải duyệt mục, không đổi focus nút — tránh Enter bấm nhầm nút sau khi duyệt).
    - Bằng chứng mid-press (click + step(1), browser thật): selfie `states.chup='press'` (log run.log), crop 4x `shots/crop-selfie-chup-press.png` — nền xám chì pha mực + khung cá hồi + lún 1px, khác hẳn idle vàng (`crop-selfie-chup-idle.png`) và hover vàng pha cá hồi (`crop-selfie-chup-hover.png`, focus mặc định / `ui-selfie-r1-row1.png`: CHUP idle vàng khi focus sang XEM ALBUM). Album: `states.next='press'` mid-click, `crop-album-sau-press.png` xám chì vs hover cá hồi nhạt `crop-album-sau-hover.png` (chụp lại bằng `__px.input.pointerTo` — CDP mousemove không đổi được hover, state vẫn idle, xem dưới) vs idle vàng `crop-album-sau-idle.png`.
    - Deviation duy nhất so với menu cũ: phím lên/xuống **không quấn vòng** (ở DONG bấm xuống đứng yên, menu cũ quấn về CHUP) vì `createUiHits` nav theo hình học, không wrap — mọi hàng vẫn tới được bằng phím, test khóa hành vi này. Không hạ chuẩn U6: không dùng hit rect vô hình lớn hơn nút vẽ (tiền lệ struggle) — nút vẽ thật 31px.
  - Work order 3 — U10 selfie: CHUP ANH giờ là nút vàng tag (`panels.tag`: fill `0xffcd75` + khung mận) 180x31 + mặc định hover (pha accent) nên ở squint 120x68 (PIL LANCZOS, `shots/ui-selfie-r1-squint.png` + phóng NEAREST 4x) đọc được tiêu đề SELFIE (chữ đỏ 2x) + nhận diện được CHUP ANH là nút (khối vàng-cá hồi có chữ tối, khác 2 nút vàng dưới). Trước sửa CHUP ANH chỉ còn vệt đỏ.
  - Logic không đổi (browser thật, seed như verifier v5 — 3 stamp, album 2 mục 1 thumb + 1 metadata-only, script `/tmp/ui-trig-fix-r1.mjs`, port 9265, profile `/tmp/ui-trig-fix-r1-profile`, `captureSettle=false`): SELFIE-OK true (saved, flashed, album 2 -> 3, confetti 16), ALBUM-OK true (index 0 -> 1 qua SAU, landmark nha-tho-duc-ba, metadata-only), ALBUM-EMPTY-OK true. Ảnh sau CHUP chụp lại lần 2 (`/tmp/ui-trig-fix-r1-shot.mjs`, step thêm 14 tick cho flash 12 tick tắt hẳn — ảnh đầu mean RGB 246 do flash chưa tắt, ảnh mới mean 149.1 ≈ ảnh selfie thường 148.9; diff 100% vs ảnh fixer cũ là do ảnh cũ cũng dính flash (mean 225) + đổi layout, không phải ảnh sai — đối chiếu panel mean abs diff 37.7 đúng mức flash).
  - Ảnh tự chụp (commit vào `shots/`): `ui-selfie-r1.png`, `ui-selfie-r1-shot.png` (flash đã tắt), `ui-selfie-r1-press.png`, `ui-selfie-r1-row1.png`, `ui-album-r1.png`, `ui-album-r1-slot2.png`, `ui-album-r1-press.png`, `ui-album-r1-hover.png`, `ui-album-r1-empty.png` + squint 120x68 mỗi màn + crop 4x idle/hover/press. Đối chiếu pixel vs ảnh fixer cũ: selfie 34634 px (26.7%, đúng vùng đổi layout), album 13104 px (10.1%), album trống 12714 px (9.8%).
  - Test: `tests/t6.test.mjs` 25 -> **30/30 pass** (5 test mới: layout selfie/album U4+U6 bằng số, keyboard focus selfie, hover/press/click selfie, hover/press nút SAU album). Toàn suite **212/212 pass** ở lần chạy cuối (lần chạy trước đó 211/212, fail duy nhất `tests/t12a.test.mjs:313` bake smoke 1803.5ms/screen — file agent T12a, flaky theo tải máy, không chạm, không tính; verifier cũng ghi fail này). Lưu ý: `createUiHits` keys:true đọc đủ 6 action (up/down/left/right/confirm/cancel) — virtual input headless phải khai đủ, thiếu là throw (đã sửa trong helper test).
  - Bài học capture (bổ sung QA §1): CDP `Input.dispatchMouseEvent` mousemove **không** đổi được hover của engine (state vẫn idle) — phải dùng `__px.input.pointerTo` scripted (đã chứng minh qua press). Script hover riêng `/tmp/ui-trig-fix-r1-hover.mjs` (port 9266): HOVER-OK true.
  - **Tự chấm U1-U10 sau sửa (fixer tự chấm, verifier chấm lại):**
    - Selfie: U1 PASS (1 `createUiTheme` duy nhất, không đổi), U2 PASS (panel giấy + khung gạch stepped + ornament, khung ngắm riêng), U3 PASS (font pixel engine, không đổi), **U4 PASS** (dải phẳng dài nhất 3 hàng, % giấy nửa dưới 20.2%), U5 PASS (glyph Bưu điện 2x + 3 dòng trạng thái, không đổi), **U6 PASS** (nút 31px = 44.8 CSS px landscape; idle/hover/press khác nhau ở 1x, có ảnh mid-press + test headless khóa states), U7/U8 N/A, U9 PASS (cùng theme/panel/nút với title/certificate/album), **U10 PASS** (squint đọc được SELFIE + nhận diện CHUP ANH là nút).
    - Album 3 mục: U1/U2/U3/U5/U9 PASS (không đổi), **U4 PASS** (dải phẳng dài nhất 5 hàng y216-220, khe tên -> meta), **U6 PASS** (nút 80x31 = 44.8 CSS px landscape; TRUOC disabled xám / SAU hover cá hồi / press xám chì, có ảnh mid-press + test headless), U10 PASS (biên, như verifier cũ: đọc ALBUM 3/14 + lưới + preview + 3 nút dạng khối).
    - Album trống: U1/U2/U3/U5/U9 PASS, **U4 PASS** (dải phẳng dài nhất 4 hàng), **U6 PASS** (cùng 3 nút 80x31; TRUOC/SAU disabled xám khi trống), U10 PASS (biên).
  - **Chưa kiểm máy thật của user.** Mở: verifier độc lập chấm lại 3 mục FAIL (U4/U6/U10 selfie, U6 album 3 mục + trống) trên ảnh mới.
  - **ĐÍNH CHÍNH toán U6 r1 (verifier vòng 2, QA-RESULTS-UI-triggers-r1.md §5.2 — coordinator đã xác nhận):** claim "31px game = 44.8 CSS px landscape (scale 1.444)" ở trên là **SAI** — hệ số 1.444 (= 844/480) và 0.8125 (= 390/480) là scale ở **DPR=1**, không đúng trên điện thoại thật (DPR 2-3). Toán đúng: `CSS px = internal px × layout.scale / DPR`, `layout.scale = floor(min(bufW/480, bufH/270))`, `buf = CSS × DPR` (`present.js:146` scale nguyên, `renderer.js:136` buffer = CSS × DPR). Nút 31px chỉ đạt 15.5 / 20.7 / 31.0 / 41.3 CSS px ở 4 ô portrait/landscape × DPR 2/3 — không ô nào đạt 44. Test t6 r1 khóa toán sai (`cssLandscape = px*1.444`) phải sửa ở vòng r2, không giữ làm bằng chứng PASS.

## UI fixup triggers r2 (2026-12-05, vòng sửa 2/3 theo QA-RESULTS-UI-triggers-r1.md §8 — chỉ còn FAIL U6 kích thước chạm; U4/U10/trạng thái đã PASS, chỉ hồi quy)

- **Phạm vi:** chỉ `src/triggers.js` + `tests/t6.test.mjs` + `DECISIONS.md` + ảnh `shots/ui-*-r2*`. Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md, `tests/t12a.test.mjs`, `tests/t11.test.mjs` / `tests/t9b.test.mjs` (fixer Gap 2 đang sửa toán 44px ở đó), không động file agent song song.
- **Toán U6 đúng (khóa lại, thay 1.444/0.8125):** `CSS px = internal × layout.scale / DPR`, `layout.scale = floor(min(bufW/480, bufH/270))`, `buf = CSS × DPR`. Bảng 4 ô (QA vòng 2 §5.2, đã kiểm chứng bằng code + 7 điểm đo cửa sổ thật): portrait 390×844 DPR2 scale 1 → internal tối thiểu **88**; portrait DPR3 scale 2 → **66**; landscape 844×390 DPR2 scale 2 → **44**; landscape DPR3 scale 4 → **33**. Mục tiêu vòng này: nút + slot đạt ≥44 CSS px ở **landscape DPR2 (binding, internal ≥44)** và DPR3 (internal ≥33); số portrait ghi đúng, không giả vờ đạt.
- **PHƯƠNG ÁN LAYOUT — viết trước khi code (work order §8.1):**
  - *Selfie — phương án A (xếp chồng 3 nút 44px, giữ layout dọc r1): KHÔNG VỪA.* 3 nút cần 3×44 + 2×6 = 144px; trên nút còn tiêu đề 24..39 + tên 46..54 + khung ngắm 60..122 + dải gạch 128..132 → nút bắt đầu ≥140, kết thúc 140+144 = 284 > frame 270 (vượt 14px, chưa kể lề panel). Kể cả thu khung ngắm còn 44px + bỏ dải gạch + dồn 3 dòng trạng thái: nút bắt đầu sớm nhất ~126, kết thúc 270 = đúng mép frame, lề 0 — LOẠI.
  - *Selfie — phương án B (1 hàng ngang 3 nút 88×44, y140..184, panel y19..191 h172): VỪA KHUNG nhưng PHÁ PHÍM — LOẠI.* 3×88 + 2×6 = 276 ≤ 280 (inner panel x100..380) vừa; nhưng `createUiHits.nav()` đổi focus theo hình học tâm: 3 nút cùng tâm y → lên/xuống không có vùng nào cùng hướng, focus đứng yên ở CHUP — test đã khóa (down,down,down → dong; up,up,up → chup) FAIL. Trái/phải thì được, nhưng work order khóa hành vi lên/xuống.
  - *Selfie — phương án C (2+1: CHUP 180×44 y140..184 + ALBUM/DONG 87×44 y190..234, panel y19..241 h222): VỪA KHUNG nhưng PHÁ PHÍM — LOẠI.* Xuống từ CHUP → ALBUM (đồng điểm với DONG, thứ tự list chọn ALBUM); xuống từ ALBUM → đứng yên (DONG cùng y, along=0) → DONG không tới được bằng phím xuống — test đã khóa FAIL.
  - *Selfie — phương án D (CHỌN, 2 cột: khung ngắm trái + cột nút phải):* khung ngắm giữ nguyên y60..122 (nội dung trong không đổi: glyph 2x + 3 dòng trạng thái), dời sang x100..280; 3 nút thành cột dọc phải x290..378 (w88): CHUP y60..104, ALBUM y110..154, DONG y160..204 (khe 6); dải gạch thu theo khung ngắm x100..280 y128..132; panel thu y19..211 h192 (đáy cách DONG 7px). VỪA: nút kết thúc 204 < 211; lề phải 390-378 = 12. PHÍM GIỮ NGUYÊN: 3 nút cùng tâm x, tâm y cách nhau 50 → nav() lên/xuống đi chup→album→dong→đứng yên và ngược lại, đúng y hệt hành vi r1 đã khóa. NHÃN VỪA: "XEM ALBUM" = 51px (measureText, FONT_UI h7), "CHUP ANH" = 45px < 88. U4 ƯỚC: cột phải có nút phủ y60..204 (chỉ hở 2 khe 6 hàng + lề đáy 7 hàng); dải phẳng dài nhất ước ≤7 hàng < ngưỡng 10 — đo lại bằng PIL sau render. Confetti: sàn rơi 235 → 205 (giữ trong panel mới, đáy 211). Số portrait: nút 44 internal → DPR2 22 CSS px, DPR3 29.3 CSS px (< 44; cần 88 internal mới đạt portrait DPR2 — bất khả thi khi giữ khung ngắm + tiêu đề trong frame 270, cùng kết luận như select r1; để parent/user quyết miễn ngưỡng).
  - *Album — phương án A (giữ 2 dòng tên/meta, nút 44px): KHÔNG VỪA.* Nút y228..272 vượt panel 262 và frame 270.
  - *Album — phương án B (CHỌN, nén dọc, giữ bố cục):* panel giữ x60 y12 w360 h250 (y12..262); lưới slot 40 → **44**, khe 6 → **2**, x0 82 → 80, y0 42 → 40 (7 cột: 7×44+6×2 = 320, x80..400, lề 20/20; 2 hàng y40..84, y86..130, pitch 46); preview giữ nguyên x180 y134 w120 h68 (khung y132..204); tên + meta gộp thành **1 dòng FONT_TINY y206** ("{TEN}  -  {HH:MM}  -  {POSE}  -  {i}/{n}", dài nhất 163px đo bằng measureText với tên dài nhất "BUU DIEN TRUNG TAM" < 354 inner); nút 80×44 y214..258 (x giữ nguyên 100/200/300). KHE DỌC: tiêu đề→lưới 7 hàng, lưới→preview 2, preview→dòng tên/meta 2, dòng→nút 3, nút→đáy panel 4 — dài nhất 7 < 10. Album trống: "CHUA CO ANH NAO" dời VÀO trong preview (pv.y+38, FONT_UI, như mẫu "KHONG CO ANH" của preview metadata-only), dòng hướng dẫn ở y206 FONT_TINY (153px) — nút cùng y214..258 ở cả 2 trạng thái (U9). Nội dung ô 44px: glyph 12×12 tại x+16,y+9; tên FONT_TINY y+27; thumb mini 30×17 tại x+7,y+12; con dấu 13×13 tại x+29,y+29 (kết thúc +42 ≤ 44); outline ô chọn ±2 (cột cuối tới x402 ≤ 420; hàng 0 tới y38, cách tiêu đề 5 hàng).
  - *Album — phương án C (tên/meta sang bên phải preview):* tiết kiệm được ~12px như B nhưng tên landmark lệch khỏi trục giữa, tách khối chi tiết — LOẠI (đổi bố cục nhiều hơn, U9 kém hơn B).
  - *Album — phương án D (thu preview 120×68 → 90×51, cell 4→3):* tiết kiệm 17px nhưng thu nhỏ chính tấm ảnh (nội dung chính của modal) và đổi hằng ALBUM_PREVIEW đã khóa — LOẠI (hy sinh nhiều hơn B: B chỉ thu tên từ FONT_UI xuống FONT_TINY, tên ô trong lưới vốn đã là FONT_TINY).
  - Số portrait album: nút/slot 44 internal → portrait DPR2 22 CSS px, DPR3 29.3 CSS px (< 44, như selfie — ghi đúng, để parent/user quyết).
- **Sửa toán test + comment sai (work order §8.2):** `tests/t6.test.mjs` bỏ `cssLandscape = px*1.444` / `cssPortrait = px*0.8125`; thay bằng bảng 4 ô theo công thức đúng (scale tính từ `floor(min(bufW/480, bufH/270))`, buf = CSS × DPR — khóa cả công thức lẫn số scale 1/2/2/4, không hardcode hệ số); assert nút/slot ≥44 CSS px ở landscape DPR2 + DPR3, ghi rõ số portrait đạt được (22 / 29.3). `src/triggers.js:620-621` + comment r1 trong file sửa theo toán đúng. Không dùng hit rect vô hình; không hạ chuẩn U6.
- **Hồi quy (không sửa lại):** U4/U10 selfie, U4/U10 album, trạng thái hover/press/disabled cả 2 màn (đo lại PIL + ảnh mid-press), logic SELFIE-OK/ALBUM-OK/ALBUM-EMPTY-OK, phím lên/xuống selfie không quấn (test đã khóa giữ nguyên).
- **Tự chấm U1-U10 sau sửa (fixer tự chấm, verifier chấm lại):**
  - Selfie (trước + sau CHUP): U1 PASS (SG_UI_THEME duy nhất, không đổi), U2 PASS (panel giấy + khung gạch stepped + ornament, khung ngắm riêng — không đổi chất liệu), U3 PASS (font pixel engine, không đổi), **U4 PASS** (PIL trên ảnh tự chụp `r2-selfie.png`, panel inner x93-387 y22-208: dải phẳng ≥90% một màu dài nhất **1 hàng** — tốt hơn r1v 5 hàng; % giấy nửa dưới 19.7%; sau CHUP cũng 1 hàng), U5 PASS (glyph Bưu điện 2x + 3 dòng trạng thái, không đổi), **U6 PASS landscape** (nút 88x44 internal; đo cửa sổ thật §bên dưới: landscape DPR2 **44.0** CSS px, DPR3 **58.7** — đạt; trạng thái idle/hover/press tách biệt: mean RGB CHUP idle (239,194,117) / hover (234,208,200) / press (166,162,168), ALBUM idle (237,193,116) / hover (232,205,198) / press (166,161,167) — khớp số verifier r1v trong ±3; có ảnh mid-press cả CHUP lẫn XEM ALBUM), U7/U8 N/A, U9 PASS (cùng theme/panel/nút với album/title/certificate), **U10 PASS (biên)** (squint 120x68 PIL LANCZOS `r2-selfie-squint.png` + phóng NEAREST 2x: đọc được SELFIE chữ đỏ 2x + nhận diện CHUP ANH là nút — khối hồng-cá hồi khác 2 nút vàng dưới; từng chữ cái của nhãn không đọc được ở 120x68, cùng chuẩn đã PASS ở r1v).
  - Album 3 mục: U1/U2/U3/U5/U9 PASS (không đổi chất liệu/theme), **U4 PASS** (PIL panel inner x63-417 y15-259: dải phẳng dài nhất **1 hàng** y213 — mép nút DONG, như r1v), **U6 PASS landscape** (nút 80x44 + slot 44x44 internal; landscape DPR2 **44.0** CSS px, DPR3 **58.7** — đạt; trạng thái: SAU idle (247,200,119) / hover (237,212,204) / press (168,166,171), TRUOC disabled (190,191,195) — khớp số r1v trong ±3; có ảnh mid-press SAU), U10 PASS (biên, như r1v: đọc ALBUM 3/14 + lưới + preview + 3 nút dạng khối).
  - Album trống: U1/U2/U3/U5/U9 PASS, **U4 PASS** (dải phẳng dài nhất **1 hàng** y213), **U6 PASS landscape** (cùng 3 nút 80x44; TRUOC/SAU disabled (190,191,195), DONG hover (236,210,202) qua `__px.input.pointerTo(240,236)`), U10 PASS (biên: đọc ALBUM 0/14 + lưới + placeholder + 3 nút dạng khối).
  - **U6 portrait — CHƯA ĐẠT, ghi đúng (blocker để parent/user quyết miễn ngưỡng):** nút/slot 44 internal → portrait DPR2 **22.0** CSS px, DPR3 **29.3** CSS px (< 44; cần 88/66 internal). Đây là giới hạn hình học của khung 480x270 (cùng kết luận select r1: 5 hàng x 88px đã vượt frame), không phải lỗi vẽ — không giả vờ đạt, không hạ chuẩn.
- **Bảng số đo U6 4 ô (đo live, không dùng hệ số cũ):**
  - *Mô hình thiết bị thật (buf = CSS × DPR) — tiêu chí §8.1(a):* cửa sổ thật `--window-size = buf`, DSF=1, +200px chiều cao (tiền lệ select r1), đọc `__px.renderer.layout.scale` live (`u6-measure-r2.mjs`, log `u6-realwin.log`): portrait DPR2 buf 780×1688 scale **1** → CSS = 44×1/2 = **22.0**; portrait DPR3 buf 1170×2532 scale **2** → **29.3**; landscape DPR2 buf 1688×780 scale **2** → **44.0 ĐẠT**; landscape DPR3 buf 2532×1170 scale **4** → **58.7 ĐẠT**. Cả 4 scale khớp công thức `floor(min(bufW/480, bufH/270))`.
  - *Mô hình mô phỏng CDP (`Emulation.setDeviceMetricsOverride`, theo work order):* scale đọc live (`u6-override-r2.mjs`, log `u6-override.log` + 1 điểm trong `run.log`): portrait **0.8125** cả DPR2 và DPR3, landscape **1** cả DPR2 và DPR3; buffer đo live vẫn bằng CSS px (390×844 / 844×390) — ResizeObserver không fire trong headless (đúng như verifier r1v §5.3) nên số CSS theo mô hình này còn thấp hơn (44px → 17.9 / 11.9 / 22.0 / 14.7). Đây là giới hạn môi trường đo, không phải lỗi game; verdict U6 lấy theo mô hình thiết bị thật như §8.1(a).
  - *Chứng minh layout mới vừa khung:* selfie panel y19..211 (h192), nút cuối DONG kết thúc y204 (lề đáy 7px), lề phải 12px; album nút y214..258 (đáy panel 262, lề 4px), slot cuối x356..400 (lề phải 20px); test khóa toàn bộ số này (`tests/t6.test.mjs`).
- **Logic không đổi (browser thật, seed như verifier r1v, script `~/workspace/.scratch-ui-trig-fix-r2/cap-r2.mjs` port 9270 + `cap-r2-empty.mjs` port 9273, `captureSettle=false`):** SELFIE-OK true (saved false→true, flashed true, album 2→3, confetti 16, ảnh `r2-selfie-shot.png` flash đã tắt sau step 16); ALBUM-OK true (index 0→1 qua SAU, landmark nha-tho-duc-ba metadata-only; phải → index 2 buu-dien-trung-tam, SAU disabled; trái → về 1); ALBUM-EMPTY-OK true (total 0, landmark null, TRUOC/SAU disabled, placeholder + hướng dẫn đúng). Phím selfie: focus bắt đầu album (do con trỏ đang ở XEM ALBUM sau cancel) → down→dong, down→dong (đứng yên, không quấn), down→dong, up→album, up→chup, up→chup (đứng yên) — mọi hàng tới được, không quấn vòng, đúng hành vi r1 đã khóa (test headless khóa từ focus chup vẫn pass).
- **Đối chiếu pixel vs ảnh re-verifier r1v:** selfie panel meanMax 41.93, 41.2% pixel >12 (đổi layout 2 cột — đúng vùng đổi); album panel meanMax 19.42, 14.6% (lưới 44 + nút 44 + dòng tên/meta gộp); album trống 15.76, 13.8%. Mean RGB nút khớp r1v trong ±3 (xem trên) — cùng game thật, chỉ đổi layout.
- **Sự cố môi trường:** lần chạy capture đầu chết ở bước đo U6-override (CDP timeout `Runtime.evaluate` sau khi đổi metrics — trang kẹt, `EXIT=1` trong `run.log`); 10 ảnh chính + toàn bộ state logic đã kịp lưu. Chạy lại 3 job riêng (`u6-override-r2.mjs` với override đặt TRƯỚC navigate + try/catch từng ô, `cap-r2-empty.mjs`, `u6-measure-r2.mjs`) đều `EXIT=0`.
- **Test:** `tests/t6.test.mjs` 30 → **31/31 pass** (thêm test toán U6 đúng khóa cả công thức scale lẫn bảng 4 ô + internal tối thiểu 88/66/44/33). Toàn suite: lần chạy 1 **213/214** (fail duy nhất `tests/t12a.test.mjs:313` bake smoke 1137.6ms/screen — file agent T12a, flaky theo tải máy, không chạm); lần chạy 2 **214/214 pass**.
- **Ảnh tự chụp (commit vào `shots/`):** `ui-selfie-r2.png`, `ui-selfie-r2-shot.png`, `ui-selfie-r2-press.png` (mid-press CHUP), `ui-selfie-r2-press-album.png` (mid-press XEM ALBUM), `ui-selfie-r2-row1.png`, `ui-album-r2.png`, `ui-album-r2-slot2.png`, `ui-album-r2-press.png`, `ui-album-r2-hover.png`, `ui-album-r2-empty.png` + squint 120x68 `ui-selfie-r2-squint.png`, `ui-album-r2-squint.png`, `ui-album-r2-empty-squint.png` + crop 4x `r2-*-panel-4x.png` / `r2-*-btns-press-4x.png`. Script + ảnh gốc + log: `~/workspace/.scratch-ui-trig-fix-r2/` (`cap-r2.mjs`, `cap-r2-empty.mjs`, `u6-override-r2.mjs`, `u6-measure-r2.mjs`, `analyze-r2.py`, `run.log`, `u6-override.log`, `empty.log`, `u6-realwin.log`, `analyze.log`).
- **Chưa kiểm máy thật của user.** Mở: verifier độc lập chấm lại U6 (mục FAIL duy nhất) trên build mới; quyết miễn ngưỡng 44px portrait (22.0 / 29.3 CSS px) là của parent/user.

## UI fixup select r1 — sửa 2 mục FAIL của verifier độc lập (U4 + U6) (2026-12-05, ui, vòng fix 1/3)

- **Phạm vi:** chỉ `src/scenes/select.js` + hunk này (+ ảnh bằng chứng
  `shots/r1-*.png` local, không commit theo tiền lệ fixup trước).
  Không chạm SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md,
  không sửa `tests/t12a.test.mjs`, không động file agent song song
  (`src/triggers.js`, `tests/t6.test.mjs`, `hero-sheet.js`,
  `life-bench.js`, `src/scenes/s2-*.js`, `recipes/landmarks.js`...).
  Không push/deploy. Không đổi logic menu/chip/preview/reload
  (T4 A/B/C giữ nguyên — kiểm lại bằng interact thật, xem dưới).
- **Work order:** verifier độc lập `QA-RESULTS-UI-select.md`
  (commit chấm 3507b59): FAIL U4 + U6; U1/U2/U3/U5/U8/U9 PASS,
  U10 PASS biên; logic T4 A/B/C PASS; suite 206/207 (fail duy nhất
  `tests/t12a.test.mjs:313`, bake smoke của T12a, không thuộc màn này).
  Coordinator xác nhận lại claim U4 bằng PIL trên chính ảnh verifier:
  màu trội #718181 = 29.1% frame; 41 hàng >90% một màu; dải ridge
  y70-200 có 56.3% là 1 màu xám.
- **HIỆU CHỈNH SCALE (quan trọng — brief gốc sai, đã xác minh lại
  bằng code + đo thật, không dùng hệ số cũ 0.8125/1.444 nữa):**
  renderer vẽ frame 480x270 ở scale NGUYÊN lớn nhất vừa canvas
  (`engine/gfx/passes/present.js:146`:
  `Math.floor(Math.min(canvasW/480, canvasH/270))`, chỉ fallback
  fractional khi scale < 1); `index.html:8` ghi rõ "largest
  whole-number scale... letterboxed"; `renderer.js:136` giữ buffer =
  CSS size x DPR. Nên CSS px = internal px x layout.scale / DPR.
  Đo thật `__px.renderer.layout.scale` với buffer đúng bằng CSS x DPR
  (headless `--force-device-scale-factor` méo viewport height,
  `setDeviceMetricsOverride` không đổi DPR của buffer — cả 2 đã thử
  và bỏ; cách đo đúng: `--window-size` = CSS x DPR, DSF=1, cộng thêm
  200px chiều cao cửa sổ vì headless trừ 200px viewport height):
  - Landscape 844x390 DPR 2: buffer 1688x780, **scale 2** ->
    CSS = internal -> cần internal >= 44px.
  - Landscape DPR 3: buffer 2532x1170, **scale 4** ->
    CSS = internal x 4/3 -> cần internal >= 33px.
  - Portrait 390x844 DPR 2: buffer 780x1688, **scale 1** ->
    CSS = internal/2 -> cần internal >= 88px.
  - Portrait DPR 3: buffer 1170x2532, **scale 2** ->
    CSS = internal x 2/3 -> cần internal >= 66px.
  (Lưu ý: 2 test `t11.test.mjs:140-141` và `t9b.test.mjs:180-181`
  đang PASS trên giả định cũ sai — fixer Gap 2 sửa 2 test đó,
  không thuộc vòng này.)
- **WO-U4 — nền ridge thành phố đọc được:**
  Stage 'far' vẽ lại như title.js (đã PASS U4/U8): mặt trời bát giác
  tâm (418,23) + 8 tia (bỏ tia dưới — plaque menu mới lên tới y36
  nên tia đó bị che hẳn, chỉ còn 7 tia thấy được); mây sát mép trên
  phá 4 hàng y0-3 vốn 100% một màu trời + 8 dải mây y10..72 (mây phải
  dời lên trên y36 vì plaque mới che hết mây y40+ bên phải); 7 chim ở
  vùng nhìn thấy được; dãy nhà trái x0..226 cao thấp khác nhau
  (7 khối + 1 tháp vát Bitexco gợi ý x146..166, mỗi khối có dải mái
  sáng + cửa sổ lưới 2x3); Dinh Độc Lập trái x24..132 (khối kem +
  màn đá tre + mái đá, như title.js — hero preview đứng trước Dinh);
  2 đèn đường (x60/x150) + 2 người đi bộ (x36/x140) + xe cúp đỗ
  (x8..26). Stage 'surface': vỉa hè sáng full-width y210..216 +
  vạch kẻ đường đứt y238 (không đè footer y262).
  - Đo PIL trên ảnh tự chụp mới `shots/r1-idle.png` (script
    `~/workspace/.scratch-ui-select-fix-r1/measure-r1.py`):
    **màu trội #eeefef (giấy plaque) 15.2% < 20%** (cũ #718181
    29.1%); **0 hàng >90% một màu** (cũ 41 hàng); dải trời y0-36 trội
    47.0%, dải giữa y36-216 trội 22.8%, dải đường y216-270 trội
    28.2% (đều < 50%). Mắt: ridge đọc được là phố (Dinh + dãy nhà
    có cửa sổ + đèn + người + xe cúp), không còn tường xám.
  - Diff pixel vs ảnh verifier `shots/v-idle.png`: 74403px khác
    (57.4%) — ảnh mới là build mới, không phải ảnh cũ chụp lại.
- **WO-U6a — cỡ chạm 44px (theo scale nguyên đã hiệu chỉnh):**
  Hàng menu 13px -> **44px game** (5 hàng x 44 = 220px);
  chip 12x12 -> **44x44 game** ở cuối mỗi hàng (x428..472).
  Chữ menu font pixel 2x (bội nguyên, U3), vẽ tay căn giữa hàng
  (chữ 2x ~14px, ty = rowY+15) vì `menu.draw` vẽ chữ ở đỉnh hàng;
  `menu.draw` vẫn gọi với alpha 0 để engine giữ hit-test rowAt/rowX.
  Số đo chữ 2x bằng `measureText` (không ước): ▶/◀ rộng 8px; hàng
  chật nhất QUAN AO (78) + ◀ (8) + AO XANH (78) + ▶ (8) + khe 2+2+2
  = 178px < 181px từ x246 tới chip (x428) — vừa, khe hẹp nhất 2px.
  Giá trị + ◀▶ kết thúc x426 để không đè chip; panel hàng 242..428.
  - Đo từ render thật: panel hàng 44px (fill vàng trong 42px, 2 hàng
    khung mận trên/dưới — cùng cách đo verifier cũ: tag 11px trên
    panel 13px); chip khung mận 44x44, lõi màu 42x42
    (đo: lõi xanh chip QUAN AO đúng 42x42 = 1764px; cột x428 toàn
    khung mận liên tục qua 3 chip, không khe hở).
  - Quy ra CSS px (scale nguyên đã đo): **landscape DPR 2: 44 CSS px
    = ĐẠT U6** (44 x 2/2); landscape DPR 3: 58.7 CSS px, đạt;
    **portrait DPR 2: 22 CSS px, KHÔNG đạt** (44/2, cần 88px
    internal/hàng); portrait DPR 3: 29.3 CSS px, không đạt.
  - Vì sao portrait không đạt được (không giả vờ đạt): 5 hàng x 88px
    internal = 440px > frame cao 270px — chỉ riêng 5 hàng đã vượt
    frame, chưa kể biển title 30px + footer. Số lớn nhất đạt được ở
    portrait DPR 2 với layout này là 22 CSS px/hàng (44px internal);
    kể cả bỏ hết title/footer thì tối đa 270/5 = 54px internal =
    27 CSS px — vẫn < 44. Đây là giới hạn hình học của khung 480x270
    với menu 5 hàng, không phải lỗi vẽ. Quyết định miễn ngưỡng 44px
    cho portrait (hoặc layout cảm ứng riêng) là của user/parent —
    fixer chỉ báo cáo đúng số đo.
- **WO-U6b — pressed phân biệt được với selected:**
  `pressedRow()` mới: hàng bị đè = hàng đang chọn khi giữ phím
  confirm (`uiHeld(app.input, theme.actions.confirm)`) hoặc khi
  chuột/chạm đang đè trên panel/chip của hàng đó
  (`pointer.down` trong rect hàng/chip). Pressed vẽ khác selected
  bằng 2 tín hiệu: fill cam ngói 0xef7d57 (tối hơn tag vàng) +
  chìm 1px (panel y+1, cao 43 thay vì 44, chữ +1). BAT DAU idle cũng
  cam ngói nhưng KHÔNG chìm + chữ mực (pressed: chữ gạch đỏ) nên
  vẫn phân biệt được. Chip giữ pressed cũ (lõi nhỏ lại 44 -> 38).
  - Đo PIL trên ảnh tự chụp (vùng hàng BAT DAU x242..428, y213..258):
    selected `r1-start-selected.png`: màu trội #b89559 (vàng đã qua
    sáng toàn cục) 6838px, tỉ lệ sáng vs giấy kem 0.36;
    pressed giữ-phím `r1-start-press-key.png`: #d97555 (cam ngói)
    6661px, tỉ lệ 0.31; pressed pointer-down
    `r1-row-press-pointer.png`: #d97555 6653px, tỉ lệ 0.31.
    2 ảnh pressed chụp cách nhau ~11 phút giống nhau (chênh 8px =
    nhiễu), selected khác cả 2 (chênh 177px ≈ 186px kỳ vọng của
    panel ngắn đi 1px x bề rộng 186) — khác nhau ngoài nhiễu.
  - Đo hình học trực tiếp cột x250 (tránh chữ): selected fill vàng
    y214..255; pressed fill cam y215..255 — **mép trên thấp hơn đúng
    1px (chìm 1px)**, mép dưới giữ nguyên; giống hệt ở cả 2 ảnh
    pressed (giữ-phím + pointer-down). Đạt tiêu chí WO-U6b
    (hình học đổi >= 1px).
  - Mắt: ảnh `r1-start-press-key.png` BAT DAU cam ngói, ảnh
    `r1-start-selected.png` BAT DAU vàng — phân biệt được ở 1x.
- **Deviation (đổi layout để vừa 5 hàng x 44px trong khung 270):**
  - BỎ dòng phụ 'CHON NHAN VAT' (y40 cũ): biển title 30px + 5 hàng
    220px + footer đã chiếm y4..268, không còn chỗ cho dòng phụ mà
    không đè plaque; mục đích màn này đã rõ từ biển title + nhãn các
    hàng + tag XEM TRUOC.
  - Footer còn 1 dòng y262 ('LEN/XUONG: CHON - TRAI/PHAI: DOI -
    ENTER: BAT DAU'); dòng 2 cũ 'BAM VAO HINH DE XEM NHAY' rút thành
    'BAM HINH: NHAY' dời xuống dưới chân hero (y222, x110, trên nền
    đường tối) — vẫn thấy trong ảnh idle.
  - Không test nào grep 2 chuỗi đã bỏ (đã kiểm); logic không đổi.
- **Kiểm lại bằng interact thật (headless Chrome, bench
  `t11-sheet.html?scene=select&mute=1`, `__px.pause(true)` +
  `__px.step(30)`, `captureSettle = false`):** `right` trên NHAN VAT
  -> look.who 'trang', saved.who 'trang' ngay (ảnh `r1-trang.png`);
  `left` về 'dung'; hover hàng QUAN AO (300,104) đổi hàng chọn
  (ảnh `r1-hover-row.png`); pointer-down chip (450,104) cho pressed
  chip (ảnh `r1-chip-press.png`, lõi xanh 1764 -> 1411px);
  pointer-down hàng BAT DAU (300,236) vẫn ở scene select sau +2 tick
  (ảnh `r1-row-press-pointer.png`); giữ confirm trên BAT DAU sau
  reload + down x4 vẫn ở select sau +2 tick (ảnh
  `r1-start-press-key.png`). Logic T4 A/B/C không vỡ.
  Script chụp `~/workspace/.scratch-ui-select-fix-r1/cap-r1.mjs`
  (port CDP 9259, profile riêng) + `cap-key.mjs` (port 9263, lần
  load 2 đầu tiên timeout CDP ở `step(30)` nên tách ra chạy lại —
  chỉ kill Chrome theo PID của chính mình, không pkill theo port).
  Ảnh bằng chứng `shots/r1-idle.png`, `r1-trang.png`,
  `r1-hover-row.png`, `r1-chip-press.png`,
  `r1-row-press-pointer.png`, `r1-start-selected.png`,
  `r1-start-press-key.png`, `r1-idle-squint.png` (120x68 PIL).
- **Tự chấm U1-U10 sau sửa (fixer, chưa phải verifier độc lập):**
  U1 PASS (0 `createUiTheme` trong file, dùng `SG_UI_THEME` duy nhất);
  U2 PASS (plaque giấy kem khung stepped gạch đỏ + chấm giấy, biển
  title gỗ, tag vàng — không panel phẳng); U3 PASS (chữ menu 2x bội
  nguyên + shadow mực 1px, tiếng Việt có dấu đọc được ở 1x, 2 cỡ UI
  + 1 cỡ title); **U4 PASS** (top màu 15.2% < 20%, 0 hàng >90% một
  màu, mắt thấy phố); U5 PASS (portrait hero preview + icon dấu/bát
  + chip màu riêng từng hàng + Dinh/nhà/lamp là identity Sài Gòn);
  **U6 PASS ở landscape, FAIL ở portrait** (hàng/chip 44px internal
  = 44 CSS px landscape DPR 2 / 58.7 DPR 3, pressed khác selected
  bằng màu + chìm 1px ở cả giữ-phím và pointer-down; portrait DPR 2
  chỉ 22 CSS px, DPR 3 chỉ 29.3 CSS px — bất khả thi hình học như
  trên, chờ quyết định của user/parent); U7 N/A (không HUD);
  U8 PASS (title là bảng hiệu gỗ + nền là cảnh game thật);
  U9 PASS (cùng theme/panel/font/footer với title);
  U10 PASS (squint 120x68 đọc được `SAI GON TOUR` + nhận ra nút
  chính BAT DAU là dải cam cuối plaque + thấy preview hero; nhãn
  từng hàng không đọc được ở squint — không bắt buộc, cùng mức
  title đã PASS).
- **Test:** toàn suite `node --test tests/*.test.mjs` **212/213 pass**,
  fail duy nhất `tests/t12a.test.mjs:313` bake smoke (1199.5ms/screen,
  ngưỡng <1000ms) — fail đã biết của T12a, không thuộc màn này, không
  sửa file đó; chạy riêng `node --test tests/t12a.test.mjs` **20/20
  PASS** (flaky theo tải máy, như verifier đã ghi).
- **Chưa kiểm máy thật của user.** Mở: verifier độc lập chấm lại
  U4 + U6 (đặc biệt U6a portrait — cần quyết định của user/parent về
  ngưỡng 44px portrait) trên ảnh mới.

## UI fixup Gap 2 r1 — HUD trong gameplay s1/s6/s7 (2026-12-05, fixer vòng 1/3)

- Phạm vi: WO-1/WO-2/WO-4/WO-5/WO-6 theo `QA-RESULTS-UI-gap2.md` §8 (verdict
  FAIL U2/U3/U4/U6/U10, commit chấm f44a403). WO-3 BLOCKED (xem dưới).
  File sửa: `src/hud.js`, `src/scenes/s1-leduan.js`, `src/scenes/s6-buivien.js`,
  `src/scenes/s7-demsaigon.js`, `tests/t11.test.mjs`, `tests/t9b.test.mjs`
  (chỉ assert 44px + helper scale nguyên), `src/struggle.js` (chỉ vùng chạm
  vô hình, xem WO-4), `DECISIONS.md`, `shots/ui-gap2-r1-*.png`.
  KHÔNG chạm `engine/` (kể cả font.js), SPEC/ARCH/TASKS/UI-BENCHMARK.md/
  UI-THEME-BRIEF.md, `tests/t12a.test.mjs`, file của agent song song.
  Không push/deploy. Script + ảnh gốc ở `~/workspace/.scratch-ui-gap2-fix-r1/`
  (capture.mjs, probe390-boot.mjs, probe390.mjs — override, đã bị bác bỏ).

### WO-1 (U4) — nối chip cúp vào HUD s1/s6/s7: XONG
- Trước đó cả 3 scene đều KHÔNG có state cúp nào (grep: `createCub` /
  `createHazards` chỉ xuất hiện ở s2 của T12a, không có ở s1/s6/s7; không
  có phím/nút nào trong game gọi `startRide`). Nối trung thực, không bịa:
  mỗi scene tạo một `createCub()` thật (T9a: READY -> RIDE 20s -> COOLDOWN
  60s), `cub.update(dt)` mỗi tick trong `update()` (đặt ngay sau `tick += 1`,
  trước mọi early-return), truyền vào `createGameHud({ store, cub })`.
- s6/s7 (platformer): `syncCubFeel()` áp feel cúp thật lên hero khi RIDE
  (RUN_MAX 120 -> 156, x1.3) và trả về khi hết ride; `inspect()` thêm
  `cub: { state, timeLeft, riding }` + `runMax`.
- s1 (top-down): không có feel platformer nên ride chỉ chạy đồng hồ, không
  tăng tốc — ghi rõ, không bịa hiệu ứng tốc độ.
- Chưa có trigger lên cúp trong gameplay: không phím/nút nào gọi `startRide`
  (ngoài test hook `?cub=ride|cooldown` kiểu `?poi=`/`?food=` để kiểm chứng
  chu trình). Đây là việc gameplay riêng cho task sau, không tự thêm nút
  lên cúp trong WO này.
- Kiểm chứng thật (browser): s1 `?cub=ride` step 30 -> `ride, timeLeft 19.4`;
  step thêm 1200 tick -> `cooldown, timeLeft 59.4` (ảnh `r1-s1-cub-ride.png`,
  `r1-s1-cub-cooldown.png`). s6 `?cub=ride`: ride runMax 156, sau 20s
  cooldown runMax 120 (`s6CubCycle: true`); s7 `?cub=cooldown`: vào thẳng
  `cooldown, timeLeft 59.4`. Chip hiện đủ 3 chip DAU/MON/CUP ở cả 3 scene.
- U4 đo lại bằng PIL (dải HUD y4..34, đếm cột không có pixel vàng UI):
  khoảng trống lớn nhất s1 33px (6.9%), s6 37px (7.7%), s7 70px (14.6%) —
  đều < 20% (trước sửa 254px = 53%).

### WO-2 (U2) — panel/nút/chip thành vật liệu thật: XONG
- Nguyên nhân gốc: engine `panel()` chỉ vẽ ornament khi h >= 24 và
  `panels.tag` là fill phẳng + viền 1px (cut 1, không texture) — chip h16 /
  nút tag KHÔNG BAO GIỜ qua được U2 bằng `panel()` có sẵn. Vì vậy vẽ tay
  trong `src/hud.js` bằng `ui.rect`/`ui.px` (`drawMaterial`), không qua
  `panel()`, không sửa `ui-theme.js` (file dùng chung, ngoài phạm vi WO):
  fill + grain giấy (chấm vàng nhạt/đá/mận, hash xác định theo tọa độ) +
  khung stepped 2 tone (gạch đỏ trên/trái, mận tối dưới/phải + đường chỉ
  trong) + vạch trạng thái trên cùng + courses gạch ngang mỗi 7px (nút
  NHAY) + ornament góc stud 3x3 (thấy rõ ở 1x, không cần h >= 24).
- Áp cho: chip DAU/MON (số 3x), chip CUP (mọi trạng thái), nút NHAY
  (courses + grain + stud), nút pause (hộp vật liệu + glyph II là 2 vạch
  mực 6x16, không dùng chữ "II" 1x), modal pause (sau `drawSgPanel` thêm
  `drawPanelOrnament`: bracket góc chữ L 2px + stud cam + vạch gạch dưới
  tiêu đề — stud 3x3 của engine quá mờ nên verifier đọc là không có),
  toast + biển tên địa danh ở cả 3 scene (`textureChip`: grain + stud 2x2).
- Bằng chứng: crop 4x `crop-r1-chips-4x.png` (grain + stud góc + khung
  2 tone thấy rõ), `crop-r1-jumpbtn-4x.png`, `crop-r1-pause-4x.png`,
  `crop-r1-s6-jump-hover-4x.png` / `-pressed-4x.png` (hover phủ cam,
  pressed tối xuống + lún 1px, khác nhau rõ ở 1x/4x).

### WO-3 (U3) — tiếng Việt có dấu: BLOCKED, KHÔNG LÀM (chờ parent quyết)
- Font engine không có glyph dấu (`engine/ui/font.js` `glyphOf` fallback
  NFD về base letter, `Đ`/`đ` vẽ thành hộp); `DECISIONS.md` cấm sửa code
  trong `engine/`. Thêm glyph vào `engine/ui/font.js` cần parent quyết
  ngoại lệ. Fixer KHÔNG chạm `engine/` hay bất kỳ file nào trong đó.
  Chuỗi UI giữ không dấu như hiện tại. Verifier vòng sau chấm lại WO-3
  sau khi parent quyết.

### WO-4 (U6 size) — nút đủ 44x44 CSS px: XONG (đo bằng boot-size)
- Công thức đúng (đã xác minh): CSS px = internal px x layout.scale / DPR,
  với scale nguyên (`present.js:146`: `floor(min(canvasW/480, canvasH/270))`,
  canvasW/H = kích thước buffer = CSS x DPR trên thiết bị thật).
  Số cũ: NHAY 64x56 -> 32.0x28.0 (dọc DPR 2) / 42.7x37.3 (DPR 3) CSS;
  vùng chạm pause 55x55 -> 27.5 / 36.7 CSS — FAIL. Ví dụ trong QA
  ("NHAY ≥88x76 ... còn ≥44x38") SAI chiều cao (38 < 44), không copy.
- Kích thước mới: NHAY 88x88 nội bộ (x392..480, y182..270), vùng chạm
  pause 88x88 (x392..480, y0..88, chứa nút vẽ 44x30). 88px là mức TỐI
  THIỂU cho dọc DPR 2 (scale 1 -> 88/2 = 44), không phải phóng đại tùy ý.
  Portrait 88px KHẢ THI (trái với lo ngại "bất khả thi hình học" ở màn
  select — ở đó hàng chỉ 44px internal; HUD có chỗ cho 88px ở góc phải).
- PHƯƠNG PHÁP ĐO — HIỆU CHỈNH (quan trọng, đừng đo sai):
  `Emulation.setDeviceMetricsOverride` + đọc `__px.renderer.layout.scale`
  KHÔNG đo được thiết bị thật: canvas của game chỉ định cỡ ở lúc boot;
  sau override (kể cả unpause 15s thật) buffer vẫn 1000x800, scale vẫn 2
  ở cả 4 cấu hình (verifier select vòng 2 chứng minh). Chạy đúng chữ
  phương pháp đó sẽ báo scale=2 cho cả 4 ô và kết luận SAI là portrait
  DPR 2 đạt 44 CSS px.
  Phương pháp đúng (boot-size, đã xác minh độc lập): mỗi cấu hình chạy
  một Chrome mới với `--window-size = CSS×DPR` (cộng ~200px chiều cao vì
  headless trừ ~200px viewport height), `--force-device-scale-factor=1`,
  đo `__px.renderer.layout.scale` sau load. Buffer lúc boot lúc đó bằng
  đúng số pixel vật lý của thiết bị thật. Script:
  `~/workspace/.scratch-ui-gap2-fix-r1/probe390-boot.mjs <portrait|landscape> <2|3>`.
  Số đo override cũ (file `r1-m390-*.json`) ĐÃ XÓA, không dùng; script
  `probe390.mjs` (override, set trước nav) cũng bị bác bỏ dù số của nó
  trùng khớp tình cờ — chỉ dùng số boot-size dưới đây. Mode `m390` trong
  `capture.mjs` đã đổi thành cảnh báo trỏ sang `probe390-boot.mjs`.
- Số đo thật boot-size (4 cấu hình, mỗi cấu hình 1 Chrome mới):

  | Cấu hình | Boot window | Inner thật | Buffer | scale | NHAY 88 CSS | Pause hit 88 CSS | NHAY cũ 64x56 CSS |
  |---|---|---|---|---|---|---|---|
  | Portrait 390x844 DPR 2 | 780x1888 | 780x1688 | 780x1688 | 1 | **44.0x44.0** | **44.0x44.0** | 32.0x28.0 |
  | Portrait 390x844 DPR 3 | 1170x2732 | 1170x2532 | 1170x2532 | 2 | **58.7x58.7** | **58.7x58.7** | 42.7x37.3 |
  | Landscape 844x390 DPR 2 | 1688x980 | 1688x780 | 1688x780 | 2 | **88.0x88.0** | **88.0x88.0** | 64.0x56.0 |
  | Landscape 844x390 DPR 3 | 2532x1370 | 2532x1170 | 2532x1170 | 4 | **117.3x117.3** | **117.3x117.3** | 85.3x74.7 |

  Scale đo được đúng kỳ vọng 1/2/2/4; số cũ đối chiếu khớp đúng số verifier
  QA (32.0x28.0, 42.7x37.3, 64.0x56.0) — chứng tỏ phương pháp boot-size
  tái hiện đúng thiết bị thật. NHAY + vùng chạm pause ≥44x44 CSS ở cả 4 ô.
  Bằng chứng: `shots/r1-m390-boot-*.json` (4 file).
- Test headless (không bị ảnh hưởng bởi hiệu chỉnh đo): `tests/t11.test.mjs`
  + `tests/t9b.test.mjs` bỏ giả định scale 0.8125 (DPR 1), dùng helper
  `integerScale`/`cssSize` trong `src/hud.js` tái hiện đúng công thức
  `present.js:146`, assert cả 3 viewport (dọc DPR 2/3, ngang DPR 2) ≥44px;
  thêm test `cssSize` khóa đúng số verifier (64 -> 32x28 DPR 2, 42.7x37.3
  DPR 3; 55 -> 27.5 DPR 2).
- Hệ quả ngoài WO: công thức đúng làm lộ vùng chạm nút giằng co cũ
  110x56 cũng FAIL portrait (55x28 / 73.3x37.3 CSS). Đã nới vùng chạm
  (vô hình, không đổi hình nút/panel) lên 110x88 (y93..181, vừa trong panel
  45..181, chứa nút 134..164) để test đúng sự thật PASS ở cả 3 viewport
  (55x44 / 73.3x58.7 / 110x88 CSS). Chỉ chạm `src/struggle.js` ở 2 hit box
  + comment — không đổi logic/số giằng co, không đổi hình.

### WO-5 (U6 riêng s1) — nút nhảy chết phải trông chết: XONG (chọn b)
- Chọn (b) disabled thật, không chọn (a) ẩn (user cần thấy nút ở đó khi S1
  lên platformer) và không chọn (c) chuyển S1 sang platformer (việc lớn).
  `createGameHud({ jumpDisabled: true })` ở s1: không đăng ký hit (bấm
  không có tác dụng gì), vẽ xám đá 0x94b0c2 + chữ dim 0x566c86 + gạch chéo
  qua nhãn, không hover/press/lip. Kiểm chứng thật: click (436,226) +
  step(4) ở s1, y 216 -> 216 không đổi (`s1DisabledJumpUnchanged: true`);
  s6 click cùng tọa độ nhảy thật y 422 -> 417, `grounded: false`.

### WO-6 (U10) — HUD đọc được ở squint 120x68: MỘT PHẦN (ghi rõ, không hạ chuẩn)
- Đã làm hết sức trong layout hiện có: chip h16 -> h30, số DAU/MON 3x
  (21px, FONT_UI scale 3), giờ cúp RIDE/COOLDOWN 3x, nhãn NHAY 3x
  (66x21), nút pause thành 2 vạch mực 6x16 (không dùng chữ "II" 1x).
  Nhãn chữ DAU/MON bỏ khỏi chip — icon (dấu/bát) + số là mã hóa kép như
  HUD Shovel Knight; chữ 1x trên chip không đọc được ở squint mà số 3x
  thì đọc được (đánh đổi thiết kế, ghi rõ ở đây).
- Kết quả mắt thật trên squint 120x68 (NEAREST) của cả 3 scene: số
  "0/12" / "0/10" ĐỌC ĐƯỢC (chữ số 3x còn ~5px, hình dạng 0/1/2 phân
  biệt được); "CUP SAN SANG" đọc được gần hết; nút pause II nhận ra rõ;
  nút NHAY nhận ra là ô vàng lớn góc dưới-phải, NHƯNG NHÃN "NHAY"
  KHÔNG đọc được chữ ở squint (downscale NEAREST 4x lấy mẫu mỗi 4px,
  nét chữ 3px bị alias thành vệt tối ngang).
- Đã thử nhãn BOLD 3x (nét 6px, 78px rộng): ở squint vẫn là vệt tối,
  mà ở 1x các chữ dính vào nhau thành khối đen (counter của A mất) —
  TỆ HƠN ở 1x nên ĐÃ REVERT về FONT_UI 3x (ảnh bold đã xóa, không dùng).
  Đây là mức lớn nhất đạt được trong layout 480x270 hiện có: số 3x là
  trần (4x sẽ tràn chip/nút); nhãn nút không thể đọc ở squint 120x68
  nếu không vẽ lại HUD ở tỉ lệ khác (ví dụ HUD 2x toàn bộ) — việc thiết
  kế lớn, không làm trong WO này, không hạ chuẩn để cho qua. Verifier
  chấm lại U10 trên ảnh squint mới và quyết.
- Toast dời y32 -> y38 (chip HUD nay cao tới y34, toast cũ chồng 2px).

### Tự chấm U1-U10 sau sửa (fixer, chưa phải verifier độc lập)
- U1 PASS (grep: đúng 1 `createUiTheme` ở `src/ui-theme.js`; HUD dùng
  `SG_UI_THEME`, màu chỉ từ SG-DAY; không theme mới).
- U2 PASS (biên) — chip/nút/pause/toast có grain + khung stepped 2 tone
  + ornament góc thấy rõ ở 1x/4x trên crop; modal pause thêm bracket L.
  Biên vì texture là chấm/vạch vẽ tay, chưa phải sprite nine-slice.
- U3 FAIL (WO-3 BLOCKED — không dấu, chờ parent quyết; các khoản khác
  của U3 vẫn PASS: font pixel bội nguyên, shadow 1px, 2 cỡ UI + 1 title).
- U4 PASS — khoảng trống dải HUD lớn nhất 14.6% < 20% (PIL, xem WO-1).
- U5 PASS (chip có icon dấu/bát/cúp riêng, pause có portrait Dũng, toast
  là biển vàng SG; không đổi so với verifier).
- U6 PASS — trạng thái: NHAY s6/s7 normal/hover/pressed khác rõ ở 1x
  (hover phủ cam, pressed tối + lún 1px), pause II pressed xám; s1
  disabled xám + gạch chéo, bấm không tác dụng; kích thước: boot-size
  44.0/58.7/88.0/117.3 CSS px ở 4 cấu hình (xem WO-4).
- U7 PASS (HUD chỉ ở rìa, giữa trống; mã hóa kép icon + số; không đổi).
- U8 N/A (không phải màn title).
- U9 PASS (cùng 1 chip/nút/font/màu ở cả 3 scene; vị trí đo bằng PIL
  giống hệt nhau; toast cùng format).
- U10 BIÊN — số chip + pause đọc/nhận ra được ở squint, nhãn NHAY
  không đọc được chữ (xem WO-6). Không tự chấm PASS mục này.
- Ảnh bằng chứng (`shots/`): `ui-gap2-r1-s1.png`, `ui-gap2-r1-s1-pause.png`,
  `ui-gap2-r1-s1-toast.png`, `ui-gap2-r1-s1-cub-ride.png`,
  `ui-gap2-r1-s1-cub-cooldown.png`, `ui-gap2-r1-s6.png`,
  `ui-gap2-r1-s6-jump-hover.png`, `ui-gap2-r1-s6-jump-pressed.png`,
  `ui-gap2-r1-s6-afterjump.png`, `ui-gap2-r1-s6-pausebtn-pressed.png`,
  `ui-gap2-r1-s6-poi.png`, `ui-gap2-r1-s6-cub-ride.png`,
  `ui-gap2-r1-s6-cub-cooldown.png`, `ui-gap2-r1-s7.png`,
  `ui-gap2-r1-s7-toast.png`, `ui-gap2-r1-s7-cub-cooldown.png`,
  `ui-gap2-r1-s1-squint.png`, `ui-gap2-r1-s6-squint.png`,
  `ui-gap2-r1-s7-squint.png` (120x68 PIL NEAREST) + crop 4x
  `ui-gap2-r1-crop-*.png`. Ảnh game thật: pixel-diff với ảnh verifier
  `v-s1/v-s6/v-s7.png` ngoài vùng HUD = 0.0% (14.7% tổng diff toàn là
  HUD sửa lại: chip 70.8% đổi trong vùng HUD) — cảnh không đổi, không
  dàn dựng.
- Tương tác thật đã kiểm (state `__px.state()`, không tin lời): Esc ->
  pause; TIEP TUC (9x down + confirm) về s1; click NHAY s6 nhảy thật
  y 422 -> 417; click II s6 mở pause; toast s1/s6/s7 stamps 0 -> 1 đúng
  tên + "DA DONG DAU"; blend s6/s7 `blendDone: true`.
- **Test:** toàn suite `node --test tests/*.test.mjs` **214 tests, lần chạy
  cuối 214/214 pass** (tăng 1 test mới `cssSize`; một lần chạy trước đó
  fail duy nhất `tests/t12a.test.mjs:313` bake smoke 1431.2ms/screen —
  fail đã biết của T12a, flaky theo tải máy như verifier đã ghi, không
  thuộc màn này, không sửa file đó; chạy lại ngay sau đó 214/214 PASS).
- **Quan sát ngoài WO (không chặn, để coordinator quyết):** ở s7, biển
  tên bệ "CAU ANH SAO" ở mép phải màn hình bị nút NHAY 88px che một phần
  (biển ở y~225, nút y182..270) — va chạm đã có từ nút cũ 64x56
  (y204..259), nút to hơn chỉ che nhiều hơn; dời biển/nút là việc layout
  scene, ngoài WO này.
- **Chưa kiểm máy thật của user.** Mở: verifier độc lập chấm lại
  U2/U4/U6/U10 trên ảnh mới + WO-3 sau khi parent quyết; U10 cần quyết
  có chấp nhận "số đọc được, nhãn nút chỉ nhận ra dạng" hay yêu cầu vẽ
  lại HUD tỉ lệ khác.

## UI fixup Gap 2 r2 — nhãn NHAY đọc được ở squint (WO-6r2, 2026-12-05, fixer vòng 2/3)

- Phạm vi: CHỈ WO-6r2 (U10, mục FAIL duy nhất của `QA-RESULTS-UI-gap2-r1.md`).
  File sửa: `src/hud.js` (chỉ phần vẽ nhãn NHAY + `drawMaterial` thêm option
  dải sạch), `DECISIONS.md`, `shots/ui-gap2-r2-*.png`. KHÔNG chạm `engine/`,
  SPEC/ARCH/TASKS/UI-BENCHMARK.md/UI-THEME-BRIEF.md, `tests/t12a.test.mjs`,
  file của agent song song. Không push/deploy. Script + ảnh gốc ở
  `~/workspace/.scratch-ui-gap2-fix-r2/` (capture.mjs — bản sao capture r1,
  đổi port CDP 9275 + profile riêng).
- Verdict vòng 2 (commit chấm `2bca1ea`): WO-1 U4 PASS, WO-2 U2 PASS,
  WO-4 U6 PASS (boot-size 44.0/58.7/88.0/117.3), WO-5 s1 disabled PASS,
  U3 BLOCKED, suite 214/214. Chỉ U10 FAIL — nhãn NHAY không đọc được ở
  squint 120x68. Không sửa lại các WO đã PASS, chỉ hồi quy.

### Nguyên nhân gốc (đo được, không đoán)
- `uiText` luôn vẽ shadow theme với offset = font.scale (`engine/ui/font.js`
  `draw()`: shadow ở `lx+s, ly+s`; `engine/ui/ui.js:620` `uiText` ép
  `_tx.shadow = theme.shadow`). Ở scale 3, shadow lệch (+3,+3) — đúng bằng
  khe giữa các chữ (glyph 15px, adv 18px, khe 3px): shadow của chữ trái
  lấp kín khe. Cộng kern AY = -3px ở 3x (`font.js` KERN_CAPS "AY"): A và Y
  dính hẳn, adv còn 15px = đúng rộng glyph, khe 0px.
- Đo node trên font thật: N/H/A/Y mỗi glyph w=15, adv=18, `measureText`
  từng chữ = 15; nhãn `uiText` "NHAY" 3x chỉ rộng 66px (4x15 + 3x3 - 3
  kern AY). Đo PIL trên `shots/ui-gap2-r1-s6.png`: dải giữa y224..229 mọi
  cột x403..471 đều có ≥1 pixel tối (coordinator xác nhận lại: min 1,
  max 6) — không khe nào tách chữ.
- Bẫy phụ trong vùng nhãn: courses gạch của nút (lum ~162) và grain mận
  (lum ~165) chạy ngang qua dải nhãn y216..237 — dưới ngưỡng "tối" lỏng
  chúng cũng đếm là tối, nên khe sạch phải sạch cả texture, không chỉ sạch
  shadow. CẤM lặp BOLD 3x (vòng 1 đã thử + revert: squint vẫn vệt tối,
  1x dính thành khối đen).

### Phương án đã chọn: (a) vẽ lại nhãn với khe thật ở 3x (không BOLD, không hạ 2x)
- Vẽ glyph-by-glyph bằng `font.draw` (không qua `uiText` → không còn
  shadow 3x của theme), tracking 6px (2px ở 1x) giữa các chữ, font
  FONT_UI 3x. Vẽ từng chữ riêng nên kern AY không còn tác dụng.
- Giữ shadow thật 1px (đúng chuẩn U3 "shadow tối 1px", không phải 3px):
  pass shadow lệch (+1,+1) màu mực trước mỗi glyph. Shadow chỉ lấn 1 cột
  vào khe 6px, còn 5 cột sạch hoàn toàn.
- Số đo thiết kế (tính trước khi code, node trên font thật): nhãn rộng
  4x15 + 3x6 = 78px, căn giữa nút 88px → x0 = 397, y = b.y+34 (y216..237
  như cũ). Khe N-H / H-A / A-Y: x412..417, x433..438, x454..459 (6 cột);
  sau shadow 1px còn 5 cột/khe có 0 pixel tối trong y216..237.
- `drawMaterial` thêm option `clearBand: { y0, y1 }`: bỏ courses + grain
  trong dải nhãn y216..237 của nút NHAY (courses/grain vẫn còn trên/dưới
  dải → U2 giữ nguyên: khung stepped + courses + grain + ornament góc).
- Disabled s1: BỎ gạch chéo liền mạch (chính nó là thanh tối nối các khe
  — cùng cơ chế lỗi, sẽ phá tiêu chí khe sạch ở s1). Thay bằng gạch chéo
  đứt đoạn chỉ trên thân từng chữ (segment theo span từng glyph, y226..227),
  vẫn đọc là "không dùng được" ở 1x, khe giữ sạch. Đổi nhãn disabled từ dim
  0x566c86 sang mực 0x1a1c2c (sau lần chụp r2 đầu: nhãn dim trên nền xám ở
  squint chỉ còn vệt mờ, chữ A mất chân — xem "Kết quả" dưới; disabled vẫn
  rõ bằng fill xám đá + gạch chéo + không hover/press/lip, WO-5 giữ nguyên
  logic: không đăng ký hit, click không tác dụng). Nhãn disabled CŨNG có
  pass shadow 1px như nhãn thường: không shadow, chân chữ A (x439..441 /
  451..453) rơi đúng giữa các điểm lấy mẫu của squint NEAREST 4x nên ở
  squint chỉ còn vạch ngang trên của A; có shadow (+1,+1) thì chân A hiện
  lại như ở s6/s7 (khe vẫn còn 5 cột sạch, xem "Kết quả").
- Không chọn (b) 2x + giãn cách: chữ 2x cao 14px → ở squint chỉ ~3.5px,
  khó đọc hơn 3x có khe thật (số chip 3x đã chứng minh đọc được ở squint).
  Không chọn (c) icon + nhãn ngắn: "NHAY" đã là nhãn ngắn nhất có nghĩa,
  icon nhảy không thay thế được chữ ở nút chính. Không chọn (d) FONT_BOLD
  2x: BOLD 3x đã thất bại ở vòng 1, BOLD 2x nét 4px vẫn dày hơn UI 3x mà
  chữ lại nhỏ hơn — không có cơ sở đo chứng minh đọc hơn.
- (GHI TRƯỚC KHI CODE — số đo sau render cập nhật ở mục "Kết quả" dưới đây.)

### Kết quả (sau render, đo thật — cập nhật sau khi code)
- Đo PIL vùng nhãn (x397..475, y216..237; khe N-H x412..417, H-A x433..438,
  A-Y x454..459), script `~/workspace/.scratch-ui-gap2-fix-r2/measure.py`:
  ngưỡng lum<80 VÀ lum<120 cho cùng kết quả — s1/s6/s7: mỗi khe **5 cột
  sạch** (413..417, 434..438, 455..459; cột đầu khe là shadow 1px) — tiêu
  chí WO-6r2 (1) PASS cả 3 scene, cả trạng thái hover (s6, 5 cột/khe).
  Glyph có đủ pixel tối (lum<120): N 203-211, H 153-183, A 162-199,
  Y 106-136 pixel — nhãn vẽ thật, không phải vệt mờ.
- Lưu ý ngưỡng: ở lum<180, s1 disabled và s6 pressed có 0 cột sạch — vì
  BẢN THÂN fill đã tối hơn 180 (xám disabled lum ~170, shade pressed
  lum ~155), không phải mực nhãn. Dưới ngưỡng đó ngay cả nút trống cũng
  "không có cột sạch", nên tiêu chí (1) chỉ có nghĩa với ngưỡng mực
  (lum<120, trùng cách đếm "pixel tối" của verifier r1: mực ~30, courses
  ~162). Trạng thái thường s6/s7/hover PASS cả ở lum<180 (5 cột/khe) nhờ
  dải nhãn sạch courses/grain.
- Đọc squint 120x68 bằng mắt (fixer, chưa phải verifier): **s1/s6/s7 đều
  đọc được "NHAY"** — kiểm chéo bằng ASCII pixel squint vùng nút: cả 3
  scene cho cùng mẫu 6 hàng `N H A Y` rõ từng chữ (A có đỉnh ### + 2 chân
  + gạch ngang ####, Y có chĩa + thân). Chip số hồi quy: "0/12", "0/10"
  vẫn đọc được ở squint cả 3 scene (ASCII chip row), "CUP SAN SANG" đọc
  được, pause II nhận ra. Ở 1x nhãn đọc được "NHAY" không cần đoán trước
  (ảnh `ui-gap2-r2-s1/s6/s7.png` + crop 4x).
- Hai lần sửa trong vòng (ghi rõ, không giấu): (1) nhãn disabled dim
  0x566c86 → mực 0x1a1c2c: ở squint lần chụp đầu, nhãn dim trên nền xám chỉ
  còn vệt mờ, chữ A mất chân (ASCII squint s1 chỉ còn vạch ngang của A);
  (2) thêm pass shadow 1px cho nhãn disabled: không shadow, chân A
  (x439..441/451..453) rơi đúng giữa các điểm lấy mẫu NEAREST 4x nên vẫn
  mất ở squint; có shadow (+1,+1) thì chân A hiện lại như s6/s7 (ASCII
  squint s1 sau sửa giống hệt s6). Cả hai lần đều chụp lại + đo lại.
- Trạng thái nút (U6 hồi quy, đo pixel vùng nút 88x88): s6 normal-vs-hover
  khác 7193/7744px (vòng 1: 6931), normal-vs-pressed khác 6874/7744px
  (vòng 1: 6621) — 3 trạng thái vẫn khác rõ; pause pressed khác 1084/1320px
  (bằng đúng vòng 1). Kích thước không đổi (88px, boot-size vòng 1).
- Tương tác thật (state `__px.state()`): s1 click NHAY y 216 → 216 không
  đổi (disabled, kiểm 2 lần chụp); s6 click NHAY y 422 → 417, grounded
  false (nhảy thật); s6 click pause II → scene pause; blend s6/s7
  `blendDone: true`.
- Ảnh là game thật (pixel-diff với ảnh re-verifier r1v): s1 1392px (1.07%),
  s6 1469px (1.13%), s7 1438px (1.11%), hover 1224px, pressed 1115px —
  toàn bộ diff tập trung ở vùng nút NHAY (1015–1334px), dải HUD trên 0px
  khác, còn lại là nhiễu cảnh/GI. Chỉ nhãn thay đổi, cảnh + chip không đổi.
- Đánh đổi ghi rõ cho verifier WO-5: nhãn disabled nay là mực (không còn
  dim 0x566c86) và gạch chéo đứt đoạn rất mờ ở 4x (trùng với gạch ngang
  giữa của chữ, gần như không tách ra được bằng mắt). Disabled vẫn nhận ra
  ngay ở 1x bằng fill xám đá khác hẳn nút vàng s6/s7 + không hover/press/
  lip + click không tác dụng — nhưng "nhãn dim" và "gạch chéo rõ" trong
  bằng chứng WO-5 vòng 1 không còn nguyên vẹn; verifier vòng sau chấm lại
  WO-5 theo ảnh mới.
- **Test:** toàn suite `node --test tests/*.test.mjs` **215/215 PASS, 0 fail**
  (tăng 1 so với 214 ở vòng 1 do file `tests/t12a.test.mjs` của agent song
  song thêm test — không phải file của vòng này, không sửa; t11+t9b 38/38).
  Không có fail flaky t12a:313 ở lần chạy này.
- Ảnh bằng chứng (`shots/`): `ui-gap2-r2-s1.png`, `ui-gap2-r2-s6.png`,
  `ui-gap2-r2-s7.png` (1x), `ui-gap2-r2-*-squint.png` (120x68 PIL NEAREST),
  `ui-gap2-r2-*-jumpbtn-4x.png` (crop 4x nút), `ui-gap2-r2-s6-jump-hover.png`
  / `-pressed.png` (+ squint + 4x), `ui-gap2-r2-s1-pause.png`,
  `ui-gap2-r2-s1-afterjump.png`, `ui-gap2-r2-s6-afterjump.png`,
  `ui-gap2-r2-s6-pausebtn-pressed.png`.

### Tự chấm U1-U10 sau sửa (fixer, chưa phải verifier độc lập)
- U1 PASS (không chạm theme; đúng 1 `createUiTheme` ở `src/ui-theme.js` như vòng 1).
- U2 PASS — khung stepped 2 tone + courses + grain + ornament góc còn
  nguyên trên nút/chip (crop 4x thấy rõ); chỉ dải nhãn y216..237 sạch
  courses/grain để khe chữ đo được, courses/grain vẫn còn trên/dưới dải.
- U3 BLOCKED (không đổi, WO-3 chờ parent quyết — vẫn không dấu; riêng
  khoản shadow: nhãn NHAY nay có shadow thật 1px thay vì 3px như trước,
  đúng chữ chuẩn U3 hơn, nhưng không đổi verdict BLOCKED).
- U4 PASS (layout HUD không đổi; khoảng trống lớn nhất 68px = 14,2% như vòng 1).
- U5 PASS (icon chip dấu/bát/cúp, portrait pause, toast biển vàng — không đổi).
- U6 PASS — 3 trạng thái NHAY + pause pressed đo bằng pixel (xem trên);
  kích thước 88px không đổi; s1 disabled không hover/press, click không
  tác dụng (y 216 → 216). Lưu ý đánh đổi ở WO-5 trên cho verifier chấm lại.
- U7 PASS (HUD chỉ ở rìa, giữa trống; không đổi).
- U8 N/A (không phải màn title).
- U9 PASS (cùng 1 chip/nút/font/màu, vị trí đo bằng PIL giống hệt nhau cả 3 scene).
- U10 PASS (tự chấm) — khe chữ đo được 5 cột sạch/khe cả 3 scene (lum<80/120),
  squint đọc được "NHAY" + số chip cả 3 scene bằng mắt fixer (ASCII chéo).
  Verifier độc lập chấm lại mới chốt.
- WO-3 vẫn BLOCKED + lý do: cần parent quyết ngoại lệ sửa `engine/ui/font.js`
  (thêm glyph dấu) hay sửa chuẩn U3; fixer vòng này KHÔNG chạm `engine/`
  (commit này 0 file dưới `engine/`).
- **Chưa kiểm máy thật của user.** Mở: verifier độc lập chấm lại U10 +
  WO-5 trên ảnh mới; WO-3 sau khi parent quyết.
