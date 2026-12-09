
## round 02 · min 18/90 · vs source/daylight-fog-layers · shots/rounds/r02/sheet.png
- r02.1 Far planes washed out: haze lifts black to mid 0.18, dark share 0.4% vs key 8.5% — switch haze to preset day (same #808890 colour), re-measure far-band darks
- r02.2 Far/mid silhouettes flat: 0% normals, light spans 0.0 stops — give both a formRelief so the key models them
- r02.3 Motion cover 13% is by design for the strip (1 warp operator: the banner); full-scene 45%+ cover is a T5/T10 concern, not a strip defect

## round 03 · min 23/90 · vs source/daylight-fog-layers · shots/rounds/r03/sheet.png
- r03.1 Haze preset day silenced the wash warning (floors now within limits) but dark share/L p5 did not move (0.36%/23): the gap is the materials, not the haze — ground and doorway need real dark steps
- r03.2 Far ridge relief moved far normals 0% to 10% but far-band darks went L 57 to 71 (relief lit the silhouette brighter); the 50% normals bar is a full-scene heuristic, sky has no normals by design
- r03.3 Cloud cookie came with haze preset day (key motion 3.98%, motion cover inflated 13% to 22%): the strip key is fixed per DECISIONS, turn the light preset off with light:false

## round 04 · min 27/90 · vs source/daylight-fog-layers · shots/rounds/r04/sheet.png
- r04.1 Dark share moved 0.36% to 3.14% (dark asphalt body 0 + INK doorway) but L p5 stuck at 23 vs key 13: a bright Saigon day has a higher value floor than the desert late-sun key — anchor mismatch, not a strip defect; stop here after 3 fix rounds
- r04.2 Far band spread 13 vs 73: the strip far plane is mostly sky gradient by design; the thin relief silhouettes now carry normals (far 10%) but cannot supply a mountain range of values
- r04.3 Motion cover 14% and 0 life kits are the bench contract (1 warp operator: the banner); full-scene cover/kits belong to T5/T10, not the strip

## motion proof (post-r04, locked amp px(3) gain 1.4)
- Sim first: node-run --ticks 600 and --params "t=10" both give warpShifts [0x13, 1x13, 2x3] at t=10, all 0 at t=40; field.at at the banner varies 0..2 px over 40 s with live wind (seed 1).
- First browser reading was wrong: t0/t10/t40 final stills looked identical (dx=0 best, 3 px in banner rect) because render() never called life.lights(r) — the warp's sync() (stage flush + updateLayerRect) runs inside life.lights, so the warp stayed at its first-flushed pose. Fixed in strip.js (one line, no engine change).
- After the fix, albedo t=10 vs t=40 (shots/t2-alb10.png vs shots/t2-alb40.png, locked amp): dark streak blocks in rows 133-134 shift +1 px (both edges), rows 144-147 edge px flip, rows 148-149 scallop gaps cover/uncover (wall colours show at t=40, banner covers them at t=10) — 20 px change in the banner rect, all in the albedo (no light involved, so not breath). No tear (adjacent rows differ by at most 1 px), no boil.
- A big-amp probe (px(6), gain 2, shot t2-t10big.png, since deleted) confirmed the same: the warp only became visible in the render after life.lights(r) was added; amp reverted to px(3)/gain 1.4 before commit.
- Open 1 px edge case: albedo row 135 run widens 1 px instead of shifting (left edge stays, right edge +1). Rows 133-134 + scallop rows prove the shift; this one row is cosmetic.
- Final re-shoot shots/t2-strip.png (480x270) is pixel-identical to shots/t2-t0.png (0 px differ over 129600) — the life.lights(r) addition did not change the t=0 look.

## round 05 · min 302/90 · vs source/daylight-fog-layers · shots/rounds/r05/sheet.png
- r05.1 (capture round: what still falls short, optional)

## T5 — Scene S1 + stamp/selfie (2026-12-04)
- Bake node-run: 432-587 ms tong (171-235 ms/screen, PASS <250); browser SwiftShader __px.bake(): 786-830 ms (312-329/screen, contention, xem DECISIONS.md T5).
- Anh that (CDP /tmp/t5-shot.mjs, timeout 175s): shots/t5-s1.png (toan canh), t5-s1-mid.png (nha tho), t5-s1-right.png (buu dien), t5-s1-burst.png (burst age 25, stamps=1), t5-s1-modal.png (modal mo), t5-s1-selfie.png (saved=true, flashed=true, confetti 16, album=1), t5-s1-album.png (sau reload: stamps=1, album=1).
- Demo headless: 3 stamp + 3 album o tick 978 (16.3s). Test hoi quy: mover 11/11 + hero 9/9 = 20/20 pass.
- Round r05: OVER BUDGET (302/90 phut) — KHONG CAPTURE NOW; dark share 0.65% vs 8.5%, L p5 26 vs 13, far band 17 vs 73, layout dE 22 (lech anchor desert-late-sun nhu T2 r04); motion cover 25%; plan.json hong JSON trong luc r05 chay (da sua sau round), regions chua do.

## T5 fixup art S1 — vòng 1 (2026-12-04, CHƯA COMMIT)
- User REJECT shots/t5-s1.png (slab cam phẳng + trời xám). Vẽ lại art, logic T5 giữ nguyên.
- Ảnh thật đối chiếu (Wikimedia Commons, đã tải /tmp và xem): Dinh 20190923_Independence_Palace-10.jpg + DD_03.JPG; Nhà thờ 20190923_Notre-Dame_Cathedral_Basilica_of_Saigon-8.jpg; Bưu điện Clock_and_exterior_of_Saigon_Central_Post_Office.JPG. URL đầy đủ trong DECISIONS.md §T5 fixup.
- Ảnh mới (CDP /tmp/t5f-shot.mjs, timeout 175s): shots/t5f-s1.png (toàn cảnh), t5f-s1-mid.png (nhà thờ), t5f-s1-right.png (bưu điện), t5f-1x-dinh.png / t5f-1x-cathedral.png / t5f-1x-post.png (crop 1x từng landmark), t5f-squint.png + t5f-squint_4x.png (squint 120x68).
- Số: bake node-run 508-534 ms (202-212 ms/screen, PASS <250); browser SwiftShader ~1200 ms (476/screen, contention); palette render 100/106/105 màu phân biệt/frame (≤256 PASS); alpha toàn 255.
- 3 lần sửa nội bộ đã dùng hết: (1) vẽ lại 3 mặt tiền + skyline/mid/cây/đường/người/biển; (2) bỏ grain đường, nan tre 4px, tường Bưu điện body 4/3; (3) props đường Z.PROP→Z.FRONT (bug ẩn T5: xe/người bị đường che mất).
- Chưa commit — chờ parent xem ảnh và gật đầu mới commit "T5 fixup art S1".
- LƯU Ý: working tree đã có sẵn thay đổi T6 chưa commit (src/hero.js, src/triggers.js, sửa 08:31 UTC, trước khi fixup bắt đầu) — fixup KHÔNG chạm 2 file này.
