# T4sv LOG — Hero side-view (Dũng/Trang) + select screen

Task T4 phần side-view, 2026-12-04. Rig T4 top-down dùng lại (không vẽ mới).
Chế độ kiểm chứng: **ui** — render thật (shot.mjs / Chrome for Testing + CDP,
SwiftShader) + test headless. Mọi bằng chứng là VM SwiftShader,
**chưa kiểm máy thật**.

## 1. Việc làm (code)

- `src/hero.js`: `updateFromPlatformer(dt, anim)` — đưa thẳng anim record của
  `createPlatformer` vào `rig.states.update` rồi `R.build()` (rise/apex/fall/
  land/anticipate theo vy, land squash theo tốc độ rơi); `setAirPose(state,
  o)` — frame nhảy/rơi xác định cho sheet (rise vy -300, apex 0, fall +300,
  land landK = clamp(|fallVy|/420, 0.35, 1)); `pose()` thêm nhánh `air` (apex
  blend rise/fall theo e = smoothstep(|vy|/90), đúng công thức engine) và
  nhánh `land` (`poseVec(LAND, k, landK)`); `draw()` cộng `drawDy`
  (anticipation crouch giữ trên mặt đất cất cánh). Mode mới `'air'|'land'`,
  hướng side-view chỉ `'E'|'W'`.
- `recipes/hero.js`: `paintRim(fig, J, layer)` — rim light 1px màu 0xf4f4f4
  (màu sáng nhất SG-DAY, không thêm màu mới, không đổi màu áo) ôm mép thân +
  vòng trên-trái của đầu, phía đón nắng (E: -u, W: +u, theo `fig.facing` nên
  flip đúng). Chỉ thân + đầu (cố định theo J); tay/chân động theo pose nên
  không vẽ rim tay/chân. Part `rim` đăng ký trong `createHeroRig`.
- `hero-sheet.js`: bench viết lại thành side-view — 4 hàng, cùng foot row mỗi
  hàng: A y=100 Dũng walk E/W, B y=150 Trang walk E/W, C y=200 Dũng air E
  rise/apex/fall/land + idle E, D y=250 Trang air E + dance frame 1. Nền
  **ASPHALT body 2** (đường thật S1, không phải PAVE như sheet T4 cũ) từ y=64
  để đo C4 trong điều kiện thật. DIRS = ['E','W'] — yêu cầu walk 4 hướng
  (S/N/E/W) đã XÓA theo SPEC §8. Air figures đi đường thật
  `updateFromPlatformer` với anim giả lập (rise vy -300 x8 tick, apex -20 x8,
  fall +260 x8, land: rơi vy +300 x10 tick rồi 1 tick chạm đất -> landK 0.71).
- `tests/hero.test.mjs`: +7 test (xem §5). `src/scenes/select.js` KHÔNG đổi
  (menu/save giữ nguyên T4); `src/hero.js` mang theo wiring T6 đã có sẵn
  trong tree (import `SAVE_KEY/SAVE_VERSION/heroStore` từ `./save.js`) —
  KHÔNG phải việc T4, không xóa, không tự nhận.

## 2. Hero sheet — render thật

- `shots/t4sv-sheet.png` (480x270, 12.8 KB, sha256
  `e6c91bf1180ab7c4e3a55f97b92276a58eb7ffbe6d969eeb3f1a6907868dd85a`,
  render 2026-12-04 09:54, shot.mjs 27.7s, software WebGL2 SwiftShader):
  0 page error. Bake 438.1 ms tổng / 434.9 ms per screen — VƯỢT budget
  250 ms/screen, nhưng đây là bench sheet (không phải scene game; cùng bậc
  với strip T2 443 ms). Ghi số, không claim pass bake.
- `__px.boxes()` / inspect (CDP): figures 18, footRows [100,150,200,250],
  heights [29,28,31,32,23,30], dirs ['E','W'], airStates đúng hết
  (dung/trang x rise/apex/fall/land). Boxes: hero-dung (28,72,20,29),
  hero-trang (28,122,20,29), hero-rise (26,169,20,31), hero-land
  (189,178,19,23).
- Đọc bằng mắt (crop 4x/6x/8x): walk E/W là flip gương nhau, cùng foot row,
  cùng chiều cao (test headless chứng minh, crop `t4sv-crop-dung-walkEW.png`
  thấy rõ); rise duỗi dài + tay giơ, apex co chân + tay dang, fall chân duỗi
  xuống + tay giơ, land lún (h=23 so với 31) — 4 frame đọc khác nhau rõ
  (`t4sv-crop-dung-air.png`, `t4sv-crop-trang-air.png`). Land ở 6x trông
  rất lún nhưng ở 4x đọc là tư thế crouch, không phải vỡ hình. Idle đứng
  thẳng, dance tay giơ xen kẽ.
- figureCheck trên nền đường thật (bg ASPHALT[2]): dungWalkE FAIL "value
  separation 0.04 < 0.10", trangWalkE FAIL "0.07 < 0.10". KHÔNG so được với
  sheet T4 cũ (nền PAVE[1] khác, view S khác) — số này là điều kiện đường
  thật, lần đầu đo.
- Probe air (node, `/tmp`, đã mất sau wipe — số ghi lại đây): idle bounds
  h=31 bottom 201, footV 1.6/1.6; rise footV 8.5/4.9, bounds h=31 bottom 200;
  apex footV 9.1/7.6, bounds h=26 bottom 196; fall footV 3.1/4.9, bounds h=32
  bottom 201; land-cứng (fallVy 420, k=0) bounds h=20 bottom 202, sy 0.80,
  crouch 6.0; land-mềm (fallVy 100) bounds h=27, sy 0.93, crouch 2.1.
  **Bài học đo**: rise bounds bottom vẫn 200 dù lòng bàn chân đã nhấc
  8.5/4.9px — do mũi giày nhọn (toe=1) + bán kính giày chạm hàng đất; test
  rise/fall assert trên `J.footV` (ngữ nghĩa engine, body.js), không assert
  bounds.

## 3. C4 — hero đọc được ở 1x trên nền đường

Đo bằng PIL, công thức benchmark `lum()` (sRGB thô, tỉ lệ thường):

- Đường (body 2, final): #353f4b, lum 0.242, chiếm 68% frame (87947 px).
- Áo Dũng trước rim: dominant #29366f (lum 0.217) / #111836 (0.097) ->
  tỉ lệ ~1.1:1 (đúng lỗi 1.12:1 đã biết, ART-BENCHMARK §6.2); pixel áo sáng
  nhất #2c528b (lum 0.306) -> 1.26:1.
- Rim sau khi thêm (albedo `t4sv-sheet-alb.png`): 74 px #f4f4f4 (lum 0.957)
  ở các hàng walk, chứng minh rim CÓ trong albedo. Final: cả 74 px đều
  render thành đúng **#95a09d (lum 0.617)** — ánh sáng phẳng của figure
  (ambient 0.2, sun 1.0, không point light trong sheet) + LUT nén giá trị
  (benchmark §7 issue #2: dải nén 0.22-0.79). Tỉ lệ rim vs đường =
  **2.55:1 < 3:1**.
- **Trần (ceiling) đã chứng minh**: albedo #f4f4f4 là màu sáng nhất palette;
  LUT map nó thành 0.617 trong điều kiện figure phẳng không đèn. KHÔNG có
  thay đổi nào phía hero (rộng rim, đổi áo — áo cũng bị cấm đổi tùy tiện)
  vượt được 2.55:1 trên đường body-2 không đèn. Rim đã là fix tối đa phía
  hero (§7.1b), cải thiện 1.12:1 -> 2.55:1 và silhouette giờ có mép sáng
  đón nắng đọc được ở 1x (xem crop walkE 8x: viền sáng dọc mép trái thân +
  đỉnh tóc).
- **Dưới đèn thì PASS**: select scene có point light LAMP_DAY ở preview —
  pixel sáng nhất hero preview #d1c9b6 (lum 0.79) -> 0.79/0.242 =
  **3.26:1 so với đường S1**. S1 có cột đèn dọc đường; hero chạy qua đèn
  thì đạt C4. **Follow-up thuộc scene (T5/T10, KHÔNG phải T4)**: đảm bảo
  đèn đặt dọc đường hero chạy, hoặc dải vỉa hè sáng dưới đường hero, hoặc
  dải đường tối hơn ở chỗ hero chạy — cả 3 đều nằm ở `recipes/landmarks.js`
  (file cấm với T4). Không hạ ngưỡng, không đổi đường trong sheet để lấy số.
- Mặt hero: da render #a66f37 (lum 0.465), ~12 px sáng ở vùng mặt walk-E —
  đạt "mặt hero >= 4 px sáng" (benchmark C4).

## 4. Select screen — đổi lựa chọn + reload

- `shots/t4sv-select.png` (480x270, 16.7 KB, 2026-12-04 09:58, shot.mjs):
  mặc định Dũng, preview H=60, menu 4 hàng + BAT DAU. Crop preview so với
  baseline T4 (`shots/t4-select-dung.png`) giống hệt — rim chỉ thêm viền
  sáng mép trái thân, không vỡ mặt/tóc/mũ (mặt cam + tóc 2 bên + áo xanh
  giữ nguyên T4).
- `shots/t4sv-select-trang.png` (16.2 KB, shot.mjs, `?look=trang,1,1,1`):
  menu `<TRANG>`, `AO DO`, `NON LA`, `TOC VUA` — preview đổi ngay: nón lá
  cam + áo đỏ + lọn tóc 2 bên, rim ở mép trái thân (phía nắng, front view).
  Crop `t4sv-crop-select-trang.png`.
- Reload (browser thật, script `~/workspace/.scratch/t4sv/reload.mjs`,
  Chrome headless + CDP, profile cố định `/tmp/t4sv-reload-profile`,
  `?paused=1&mute=1`, phím thật + `__px.step(1)`):
  - **A đổi lựa chọn: PASS** — từ mặc định Dũng (save null) bấm
    Right/Down x7 -> state look = saved = `{who:trang, clothes:1, hat:1,
    hair:1}`; localStorage `saigon-pixel-core.save` =
    `{"v":1,"data":{"v":1,"hero":{"who":"trang","clothes":1,"hat":1,"hair":1},
    "progress":{"stamps":{},"food":{},"album":[],"certificate":false},
    "checkpoint":null,"night":{"visited":[]},"settings":{"lang":"vi",
    "sfx":true,"music":true,"quality":"auto"}}}`.
  - **B reload trong session (Page.navigate): PASS** — save + state giống
    hệt sau reload.
  - **C browser mới trên cùng profile (Browser.close tử tế, chờ process
    thoát rồi mở lại): PASS** — save@load vẫn trang/1/1/1.
  - Lưu ý: 2 ảnh chụp bằng `Page.captureScreenshot` trong script reload ra
    dải hẹp (canvas WebGL paused không composite kịp vào viewport shot) —
    đã bỏ, không dùng làm bằng chứng; bằng chứng visual là ảnh shot.mjs
    `t4sv-select-trang.png`, bằng chứng bền vững là state JSON A/B/C.

## 5. Regression + palette

- `node --test tests/hero.test.mjs tests/mover.test.mjs`: **27/27 pass**
  (hero 16/16 — 9 cũ + 7 mới; mover 11/11). 7 test mới: platformer
  rise/apex/fall theo vy; idle/run theo vx; land squash theo tốc độ rơi
  (cứng < mềm < idle); flip E<->W không bồng (cao + foot row); setAirPose
  rise/fall theo footV + land lún; apex nằm giữa rise/fall theo vy;
  rim đúng phía nắng theo facing + >= 3 px 0xf4f4f4 ở dải thân.
- Palette: `node scripts/check-palette.mjs` = **137/256 PASS** (rim dùng
  0xf4f4f4 đã có trong SG-DAY, không thêm màu).
- `src/scenes/select.js`, `src/save.js`, `recipes/landmarks.js`,
  `src/scenes/s1-leduan.js`, `src/triggers.js`, `plan.json`, `shots/LOG.md`,
  `engine/` KHÔNG chạm.

## 6. Chưa chốt / còn chặn

- **C4 2.55:1 < 3:1 trên đường không đèn** — đã chứng minh là trần phía
  hero; cần quyết scene-side ở T5/T10 (đèn dọc đường / vỉa hè sáng / dải
  đường tối). Rim + đèn thì 3.26:1 PASS.
- figureCheck value separation vẫn FAIL (0.04/0.07 < 0.10) — metric trung
  bình cả figure, rim 9 px không đủ kéo mean; cùng nguyên nhân C4.
- Bake sheet 438 ms > 250 ms/screen (bench only, không phải scene game).
- Chưa kiểm trên máy thật (mọi bằng chứng VM SwiftShader).
- Sự cố giữa chừng: service restart wipe /tmp (mất probe script, script
  reload T4 cũ, server 8750 chết) — đã khởi động lại server, viết lại
  script kiểm chứng ở `~/workspace/.scratch/t4sv/` (không để /tmp nữa).
