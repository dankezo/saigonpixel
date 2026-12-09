# T3p log — platformer controller side-view (tdd)

## 1. Test ĐỎ trước (trước khi có src/platformer.js / src/levels.js)

```
$ node --test tests/platformer.test.mjs
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/platformer.js'
tests 1, pass 0, fail 1
```

## 2. Test XANH (sau khi viết src/platformer.js + src/levels.js, 1 lần sửa)

- Lần 1: 16/21 pass. Fail 5, đều là hình học/đo đạc của test + level mẫu,
  KHÔNG phải luật engine (xem §5):
  - (a) G5: mẫu Δvy gồm cả tick đã chạm MAX_FALL (Δ=0) nên trung bình tụt
    900 -> 692 (sửa test: chỉ lấy mẫu khi vy < MAX_FALL).
  - (b) Route + camera dọc: nhảy lên 1 tầng (cao 40px) chỉ bay ngang ~51px
    (không phải ~80px như nhảy đất phẳng) — hero nhảy từ mép trái tier2 nên
    đáp hụt tier3, rơi hố (sửa level: route thêm bước {to} định vị gần mép
    phải tầng dưới trước mỗi cú nhảy lên tầng; test camera leo tầng cũng vậy).
  - (c) jumpArc reaches: điểm cất cánh thử ở x=300 cách gem 116px, vượt tầm
    nhảy ~80px (sửa test: cất cánh ở mép tier2 x=360).
  - (d) groundTopRow: hàng 0 cũng thỏa điều kiện cũ nên trả về 0 (sửa levels.js:
    quét từ dưới lên, chỉ tính hàng '#' chiếm đa số).
  - (e) cp-tier2: hero đáp tier2 ở x~320 không chạm box cũ x=300..316
    (chạm mép, không overlap) (sửa level: box dời sang x=310..326).
- Lần 2 (cuối): **21/21 pass, 0 fail**:

```
✔ RED-check: FEEL = PLATFORMER_FEEL mặc định (điểm bắt đầu playtest, chưa chốt)
✔ G1 — jump arc đo được: jumpArc + sim thật khớp nhau (apex/tick/land)
✔ G2 — nhảy biến thiên: giữ cao hơn chạm 3 frame, tỉ lệ >= 1.8x
✔ G3 — coyote time: chạy khỏi mép, nhảy muộn 3/5 frame được, 8 frame không
✔ G4 — jump buffer: nhấn sớm 3/6 frame trước khi đáp vẫn nhảy, 9 frame không
✔ G5 — rơi nặng hơn bay: trọng lực rơi ~900, gần đỉnh khi giữ chỉ ~450 (apex hang)
✔ thềm one-way: nhảy lên xuyên qua, đáp đứng được từ trên
✔ thềm one-way: đứng từ trên (rơi xuống thềm) vẫn đứng được
✔ thềm one-way: down + jump rơi xuống, event drop
✔ rơi hố: chạy vào hố thì rơi xuống dưới, tới tốc rơi tối đa
✔ kẹt góc: chạy vào tường dọc thì dừng ở mặt tường, không xuyên, thoát ngược được
✔ kẹt góc: nhảy lên trần thấp không kẹt, đáp xong đi lại được
✔ cổng: tới mép phải đúng hàng cổng thì thoát (onExit + exited)
✔ cổng: mép phải ngoài hàng cổng thì bị chặn, không thoát
✔ route: lintRoute sạch, pilot đi hết route mẫu không stuck, nhặt gem tier3
✔ jumpArc reaches: gem tier3 với tới từ tier2 (inset 2px), không với tới từ mặt đất
✔ level T3p: >= 2 tầng chơi được (SPEC bắt buộc), tầng cao nhất >= 4 tile
✔ camera: dead zone giữ yên, follow + look-ahead, clamp mép ngang/dọc
✔ camera: cuộn dọc theo hero khi leo lên tầng cao
✔ camera: shake nhẹ khi bị tông (addTrauma)
✔ pause: Esc dừng di chuyển, Esc nữa chơi tiếp
tests 21, pass 21, fail 0
```

## 3. Số thật đo bằng probe (`/tmp/t3p-probe.mjs`, không commit) — ghi vào DECISIONS.md

```
G1 arc (chạy, vx=RUN_MAX): apex=43.25px (5.41 tile) apexTick=19 (0.333s)
    land=80.0px (10.00 tile) ticks=40
G1 arc đứng yên: apex=43.25px land=71.8px
G1 sim chạy-nhảy: apex=43px (tick 16 — plateau làm tròn số nguyên, xem §5),
    tầm xa=84px (10.50 tile) airtime=41 tick (0.68s)
G1 lên tầng 40px: chạm -40px lần đầu ở dx=28px (tick ~14, chưa tới đỉnh)
G2 giữ=43px (apex tick 16) chạm1=12px chạm3=18px chạm6=27px
    tỉ lệ giữ/chạm3=2.39x giữ/chạm1=3.58x (tham chiếu >= 1.8x: PASS)
G3 coyote (muộn k frame): 1-6 nhảy được, 7-10 không -> biên 6 frame = 0.100s
    (tham chiếu 5-7 frame = 0.08-0.12s: PASS)
G4 buffer (nhấn sớm k frame trước đáp, tick đáp L=16): 1-4 nhảy được, 5-10 không
    -> biên 4 frame = 0.067s (tham chiếu <= 0.15s: PASS; xem §5 vì sao 4 mà không 5)
G5 giữ-nhảy: lên đỉnh 20 tick (0.333s), đỉnh->đáp 21 tick (0.350s),
    tỉ lệ lên/xuống=0.95x — xem §5 (rơi nặng hơn bay chỉ qua apex hang, không qua
    trọng lực rơi riêng: engine chỉ có 1 GRAVITY)
G5 rơi tự do: vy tối đa 300 px/s (MAX_FALL) đạt ở tick 19
Tốc độ chạy ngang: 115px/60 tick (tăng tốc 6 tick), 595px/300 tick (~119 px/s
    ổn định; RUN_MAX=120). Đi bộ top-down cũ 75 px/s — chạy ngang nhanh hơn 1.6x.
Route pilot: done tick 456 (7.60s), 9 step, 4 jump, stuck=false, issues=[]
    jumps: x149->201 y448->408 step | x240->291 y408->368 step+gap |
           x339->391 y368->328 step+gap | x443->564 y328->448 gap (qua hố 64px)
    triggers: gem-t3 taken=true, checkpoint=cp-tier2, picked 1/1, reached 2/2
    lintRoute: []
Camera snap spawn: x=0 y=210 (đáy scene 480-270)
Camera sau chạy phải 10s (rơi hố): x=480.0 y=210.0 (clamp mép phải + đáy),
    hero x=952 y=2330 (rơi tự do dưới hố, không kẹt)
```

## 4. Regression (chạy lại, không sửa test cũ)

```
$ node --test tests/mover.test.mjs tests/hero.test.mjs tests/platformer.test.mjs
tests 41, pass 41, fail 0   (mover 11/11 + hero 9/9 + platformer 21/21)
```

## 5. Sim headless node-run (main.js đã đổi preset topdown -> platformer)

```
$ node .../node-run.mjs main.js --params 'demo=1&scene=t3a' --ticks 1800 \
    --trace 300 --fields scene,x,y,camX,exited --until "s.scene==='t3b'"
[bake] scene "t3b": enter 169.6 ms, bake 167.3 ms (83.0 ms per screen)
tick   600  scene=t3a x=393 y=176 camX=150.12 exited=null   <- khớp T3-LOG
tick   900  scene=t3a x=431 y=248 camX=226.67 exited=null
tick  1200  scene=t3a x=731 y=173 camX=480 exited=null
tick  1500  scene=t3b x=122 y=120 camX=0 exited=null
node-run: --until true at tick 1500 (25.00 s)
```

Demo T3 t3a -> t3b vẫn chạy, qua cổng bình thường sau khi đổi preset
(1500 là tick trace 300; T3-LOG ghi 1420 khi check từng tick — cùng 1 đường chạy).

## 6. Ghi chú đo đạc (không bịa số, không giấu lệch)

- **G1 apex 5.41 tile, VƯỢT tham chiếu benchmark 3-4 tile.** Khoảng 3-4 tile là
  tham chiếu, không phải số chốt — số cuối playtest quyết. Giữ nguyên FEEL mặc
  định làm điểm bắt đầu; nếu user muốn nhảy thấp hơn (3-4 tile) thì giảm
  JUMP_SPEED và thiết kế lại cao tầng (hiện tầng cách nhau 40px = 5 tile, vừa
  tầm apex 43px + LEDGE_POP 4px).
- **G5: tỉ lệ thời gian lên/xuống 0.95x, KHÔNG phải 1.5-2.0x.** Engine chỉ có
  một GRAVITY (900) cho cả lên lẫn xuống — không có key trọng lực rơi riêng.
  "Rơi nặng hơn bay" đo được qua **apex hang**: gravity gần đỉnh khi giữ nhảy
  chỉ ~450 px/s² (một nửa), tỉ lệ rơi/bay gần đỉnh = 2.0x (test G5 PASS theo
  cách đo này). Nếu muốn rơi nhanh hơn theo thời gian thì cần feel key riêng
  (engine không có) hoặc tăng MAX_FALL — CHƯA CHỐT, chờ playtest/user.
- **G4 biên 4 frame (0.067s), không phải 5.** INPUT_BUFFER = 0.1s = 6 tick
  nhưng cú nhảy chỉ phát được ở tick SAU khi chạm đất (tick đáp L: hero còn
  airborne lúc update bắt đầu), nên tuổi press lúc đó là k+1 — nhấn sớm 5 frame
  thì tuổi = 6, hết hạn. Số 4 frame là số đo thật, vẫn trong tham chiếu <= 0.15s.
- **G1 sim apex tick 16 vs arc tick 19:** body.y làm tròn số nguyên nên feet
  chạm giá trị nhỏ nhất từ tick 16 và giữ nguyên tới tick 19 (plateau); giá trị
  apex 43px khớp arc (43.25px, sai số <= 2px).
- **Nhảy lên tầng bay ngang ~51px** (route đo thật: 52/51/52px), không phải
  ~80px (đó là nhảy đất phẳng). Thiết kế level: tầng trên phải nằm trong
  ~51px ngang kể từ điểm cất cánh, và điểm cất cánh phải gần mép tầng dưới —
  route T3p đã thêm bước {to} định vị trước mỗi cú nhảy lên tầng.
- **Chưa làm (ngoài scope T3p, để task sau):** scene T3p thật (wiring
  app.switchTo khi onExit chạy — mới chỉ có GATE_FADE + onExit ở controller);
  hero figure nhảy/rơi (T4 làm thêm); nút nhảy mobile (T11); dốc/wall slide/
  wall jump/thang/bơi CHƯA CHỐT, không thêm vào gameplay.
