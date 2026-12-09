# T3 log — top-down mover + camera + input (tdd)

## 1. Test ĐỎ trước (trước khi có src/mover.js)

```
$ node --test tests/mover.test.mjs
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/mover.js'
  imported from .../tests/mover.test.mjs
tests 1, pass 0, fail 1
```

## 2. Test XANH (sau khi viết src/mover.js, 2 lần sửa TEST — không sửa luật)

- Lần 1: 9/11 pass. Fail (a) camera look-ahead: test gọi `cam.update`
  sau cả chặng chạy thay vì mỗi tick — camera chỉ đổi state trong update
  (sửa test: chạy mover + camera cùng tick). (b) restart: test còn giữ
  phím phải khi tap restart nên hero nhích 1 tick sau reset (sửa test:
  tap nhả hết phím trước).
- Lần 2: 10/11 pass. Fail duy nhất: clamp `cam.x=479.99999999999994`
  vs 480 — làm tròn float (sửa test: dung sai < 0.01).
- Lần 3: 10/11 pass. Fail 8 hướng đi xuống: `|d|=56` thay vì 75 —
  lưới test 320x160 quá nhỏ, hero đụng tường đáy đúng luật (sửa test:
  lưới 60x34, spawn giữa).
- Lần 4 (cuối): **11/11 pass, 0 fail** (sau cả fix guard `input.has()`
  ở mover.js, vẫn 11/11):

```
✔ RED-check: hằng số tốc độ đúng hợp đồng ARCH §2.1
✔ va chạm: đi phải vào tường dọc thì dừng ở mặt tường, không xuyên
✔ va chạm: đi lên vào tường biên trên thì dừng, không xuyên
✔ đi đủ 8 hướng: mỗi hướng dịch đúng dấu, chéo không nhanh hơn thẳng
✔ kẹt góc: chéo vào góc lõm thì dừng sạch, không xuyên, bấm ngược thoát được
✔ trượt góc: chéo dọc tường thì trượt theo tường (x kẹp, y vẫn tăng)
✔ cổng: tới mép phải đúng hàng cổng thì thoát (onExit + exited)
✔ cổng: mép phải ngoài hàng cổng thì bị chặn, không thoát
✔ Shift chạy nhanh x1.5 (đo bằng quãng đường / 60 tick)
✔ camera: dead zone giữ yên, follow + look-ahead khi đi xa, clamp mép scene
✔ pause: Esc dừng di chuyển, Esc nữa chơi tiếp; R restart về spawn
tests 11, pass 11, fail 0
```

## 3. Số tốc độ thật (đo bằng script, không bịa)

```
walk 60t: 75 px (ly thuyet 75)        -> 75 px/s
run 60t: 113 px (ly thuyet 112.5)     -> 112.5 px/s (x1.5, +0.5 lam tron)
diag 60t: dx 53 dy 53 mag 74.95       -> cheo = thang
walk 300t: 375 px (ly thuyet 375)
```

## 4. Sim headless node-run (?demo=1, timeline 24s)

```
$ node .../node-run.mjs main.js --params 'demo=1' --ticks 1800 \
    --trace 60 --fields x,y,scene,camX,exited,switches \
    --until "s.scene==='t3b'" --state
[bake] scene "t3a": enter 183.7 ms, bake 175.1 ms (86.9 ms per screen)
tick   60  x=123 y=120 scene=t3a camX=0
tick  180  x=273 y=120 scene=t3a camX=69.13
tick  360  x=468 y=120 scene=t3a camX=266.54   <- dam tuong doc col 60
tick  420  x=468 y=173 scene=t3a               <- truot xuong doc tuong
tick  480  x=468 y=176 scene=t3a               <- dung goc lom (192-16)
tick  600  x=393 y=176 scene=t3a               <- vong trai
tick  720  x=280 y=214 scene=t3a               <- xuong qua row 24
tick  780  x=280 y=248 scene=t3a               <- hanh lang duoi
tick 1140  x=731 y=248 scene=t3a camX=480      <- clamp cam.x=480
tick 1260  x=768 y=135 scene=t3a               <- len hang cong
tick 1380  x=918 y=135 scene=t3a
[bake] scene "t3b": enter 169.8 ms, bake 167.2 ms (83.0 ms per screen)
tick 1440  x=47 y=120 scene=t3b camX=0         <- (trace 60 nen thay o 1440)
node-run: --until true at tick 1440 (24.00 s)
```

Chạy lại không trace (until check từng tick): `--until` đúng ở **tick 1420
(23.67 s)**, state t3b tại spawn (24,120), vx=0, moving=false.

Lỗi demo đã gặp và sửa: timeline cũ lên tới y=98 (box 98..114 thò lên
rows 12-13, tường đặc trên cổng) nên hero kẹt ở x=940, không qua cổng.
Sửa: lên 1.5s thay vì 2s (y≈135, box 135..151 nằm trọn rows 14..19).

## 5. boxes() hiển thị actor box

```
boxes@tick120: [{"name":"hero","x":198,"y":120,"w":12,"h":16,
  "vx":198,"vy":120,"role":"hero","state":"run"}]
boxes@tick360: [{"name":"hero","x":468,"y":120,"w":12,"h":16,
  "vx":202,"vy":120,"role":"hero","state":"run"}]
```

## 6. Render thật (shot.mjs, Chrome headless, serve :8750)

```
shot: walk (tick 120) -> shots/t3-mover_walk.png
shot: box hero (walk) -> ..._box-hero.png (180x204, x6 of view px 198,120 12x16)
shot: figure hero [walk] reads — reads (top 100 %, middle 100 %, bottom 100 %)
shot: wall (tick 360) -> ... view px 202,120 12x16 (world 468 - camX 266)
shot: figure hero [wall] reads — reads (top 100 %, middle 100 %, bottom 100 %)
shot: gate (tick 1400) -> ... view px 464,134 12x16
shot: figure hero [gate] reads — reads (top 100 %, middle 100 %, bottom 100 %)
shot: figure hero: reads in all 3 state(s)
sheet -> shots/t3-mover.png
```

## 7. Bug sửa trong lúc làm (refactor)

`mover.update` gọi `input.pressed('pause')` trực tiếp: createVirtualInput
throw khi action không có trong danh sách của nó. Sửa: guard bằng
`input.has()` trước khi đọc mọi action (pause/restart/run). Test vẫn
11/11 sau sửa; sim demo chạy lại pass (until tick 1420).
