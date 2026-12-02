# QUY TẮC 6 VAI — Z:\AI_SYSTEM

## 1. BẤT BIẾN & CÔ LẬP
- Cô lập 100% trong `<PROJECT_DIR>` (`docs/raw/`, `docs/device_spec.md`, `ref/`, `.agents/skills/`, `.opencode/agent/`, `.ai/`, `src/`, `tests/`, `dist/`). Cấm ghi `.ai/` ra gốc `Z:\AI_System\.ai\`, cấm đọc chéo dự án khác hay quét `C:\`.
- Nguồn chuẩn: `USER_PREFERENCES.md`, `docs/device_spec.md`, `ref/`, `.ai/CHANGE_REQUESTS.md`.
- Hardware & Cổng: Playwright chạy song song toàn tốc (`workers: 2`, GPU rời D3D11). Đọc cổng từ `.env.local` (`OPENCODE_PORT`, `PREVIEW_PORT`, `NMEA_WS_PORT`). Live NMEA mặc định nối `ws://127.0.0.1:8085`, tự nhận `?wsPort=<port>` trên URL để test cô lập qua `NMEA_WS_PORT`.
- Thành phẩm: `dist/index.html` duy nhất (`vite-plugin-singlefile`), 0 `<script src>` / `<link rel="stylesheet">` / CDN ngoài, chạy mượt `file:///`.
- Kỷ luật chất lượng & tối ưu ngữ cảnh: code gọn 0 comment thừa; với tệp JSON/Log/tài liệu > 25 KB bắt buộc lọc tại biên bằng script ngắn (`node -e` / `rg` / `rtk`) thay vì đổ nguyên văn vào chat; khi ngữ cảnh đạt ~70% hoặc đã nén ngữ cảnh/chậm rõ rệt, AI chủ động tự cập nhật `Z:\AI_System\ai_core\BAN_GIAO_HE_THONG.md` (hoặc `.ai/HANDOFF.md` trong dự án), nhắc người dùng mở cuộc trò chuyện mới và in sẵn câu lệnh copy 2 dòng; **khi báo cáo hoặc hỏi chủ máy, giữ cực ngắn gọn (tối đa ~200–250 chữ), không dùng thuật ngữ học thuật hay mã code, chỉ nêu lý do & ý nghĩa thực tế để chủ máy quyết định**; **TESTING & AUDIT (Pha 3–4) ĐƯỢC ƯU TIÊN CAO NHẤT — DÙNG MODEL CARBON, KIỂM TRA 100% CHỨC NĂNG, KHÔNG GIỚI HẠN ĐỘ PHỦ**.
- Kỷ luật trung thực & hoàn thiện (chống làm ẩu / đoán mò): cấm để mã dở dang (`TODO`, `...`, hàm rỗng/placeholder); mọi thông số hoặc kết luận chưa kiểm chứng trực tiếp từ tệp/mẫu bắt buộc gắn nhãn `[ĐÃ XÁC THỰC]` / `[SUY LUẬN]` / `[PHỎNG ĐOÁN]` (không trình bày phỏng đoán như sự thật); cuối mỗi đợt bàn giao lớn luôn chốt trạng thái thực tế: `ĐÃ CHẠY KIỂM` / `CHƯA KIỂM` / `CẦN CHỦ MÁY CHỌN` (cấm báo "xong" khi chưa chạy kiểm).

## 2. LUỒNG LÀM VIỆC
- **Delta Sprint (nâng cấp lớn/dựng mới):** Chạy đủ Pha 0 → Pha 4.
- **Hotfix (sửa 1–2 file không đổi file types):** `git commit` sạch → `@coder-ui` hoặc `@coder-core` → `@integrator` (`tsc --noEmit` + `npm run build`) → `@qa-runner` (Carbon, đủ 6 lớp) → `@auditor` phiên sạch (`/new`).

## 3. QUY TRÌNH 6 VAI
### Pha 0 — `@architect` (Carbon)
1. Đọc yêu cầu, `USER_PREFERENCES.md`, `.ai/CHANGE_REQUESTS.md`, `docs/device_spec.md`, `ref/`, `.ai/SKILL_CATALOG.md` (nếu có), cây dự án.
2. Ghi `.ai/RUN_STATE.json`: `{"cycleCount":0,"maxCycles":3,"status":"CONTRACT_PENDING","lastRunAt":""}`. Với dự án cũ/Delta Sprint, bắt buộc rà soát đồng bộ (**Delta Contract Sync**) để `.ai/INTENT_CONTRACT.md`, `.ai/TASKBOARD.md` và `maxCycles: 3` khớp đủ chuẩn kiểm thử 6 lớp mới trước khi vào Pha 3–4.
3. Tự động gợi ý & kích hoạt Skill chuyên biệt cho riêng dự án từ `docs/device_spec.md`, `ref/` và đề bài: chạy `node Z:\AI_System\scripts\skill_groups.mjs --auto-project . --text "<tóm tắt đề bài>"` (hoặc `--project . --install <1..7> --skills <tên-skill>`), xuất `.ai/PROJECT_SKILLS.md`.
4. Xuất `.ai/INTENT_CONTRACT.md` đủ 5 mục:
   - (1) Mục tiêu đo đếm được (No Scope Creep);
   - (2) Chuẩn UI/UX bám `ref/`, **bảng đầy đủ 100% phím `data-key` & danh sách toàn bộ màn hình/menu** cần hiển thị;
   - (3) Regression Guard (NMEA, `DAY/DUSK/NIGHT`, MOB, Training, `__SIM_STATE__` kèm `.audio`, `__SIM_STEP__`, `?wsPort=`);
   - (4) 5+ bộ dữ liệu Unit Test (cự ly, phương vị, CPA/TCPA, XTE trái/phải, đảo tuyến, MOB ngược 180°, tọa độ IMO `DD°MM.mmm'`, XOR `*HH` & case biên);
   - (5) Ma trận Kịch bản Playwright phủ 100% màn hình & chức năng đã code (thao tác thật → `__SIM_STATE__` → chữ trên LCD); khi dự án dựng lại từ phần mềm hoặc ảnh mẫu (`ref/`, `donor_repos/`), chốt thêm **Bảng đối chiếu Bản mẫu vs Bản làm lại** (3 cột: *Đã khớp · Còn thiếu · Làm tốt hơn*).
5. Khóa cứng file types (`src/types.ts` hoặc `src/ui/simState.ts`), chia rõ đường dẫn file và **gắn rõ danh sách `SKILL.md` bắt buộc đọc cho từng vai (`@coder-ui`, `@coder-core`, `@integrator`, `@qa-runner`)** vào `.ai/TASKBOARD.md`, tự phản biện trước 3 rủi ro biên (tràn khung `1366x768`, dữ liệu rỗng/cực trị, lỗi chạy offline `file:///`) ngay trong Hợp đồng.
6. **HUMAN INTENT GATE:** Tóm tắt tiếng Việt cực ngắn gọn (tối đa ~200 chữ, không thuật ngữ code/học thuật, chỉ nêu lý do & ý nghĩa sản phẩm kèm **danh sách Nhóm/Skill vừa gợi ý & áp dụng**) và **DỪNG CHỜ người dùng gõ `OK`**.

### Pha 1 — Song song `@coder-ui` + `@coder-core` (Neon)
- **Nhịp 1.0 — Phản biện chéo 2 vòng trước khi code (bắt buộc cho dựng mới / Delta Sprint; bỏ qua khi Hotfix 1–2 file):**
  - *Vòng 1 (Hiểu độc lập & phản biện lần 1 — Gọn đúng trọng tâm):* Sau khi đọc Pha 0 (`INTENT_CONTRACT.md`, `TASKBOARD.md`, `types`), `@coder-ui` và `@coder-core` chỉ gạch đầu dòng phương án + các điểm tiếp giáp (`data-key`, hàm gọi nhau, đơn vị đo, dữ liệu rỗng, `1366x768`, quy ước bọc ngoặc/hậu tố đơn vị) và chỗ nghi ngờ lệch ý Pha 0 — **cấm chép lại Hợp đồng, cấm nhận xét xã giao**.
  - *Vòng 2 (Giải trình, kiểm chứng & chốt):* Hai bên chỉ trả lời đúng các điểm có phản biện ở Vòng 1, kiểm chéo 1 lượt rồi chốt gọn (`<= 60 dòng`, `status: AGREED`) vào `.ai/SYNC_AGREEMENT.md` mới bắt đầu code song song. Nếu thiếu trường `types` hoặc hết Vòng 2 vẫn chưa thống nhất → ghi `status: DISPUTED` vào `.ai/SYNC_AGREEMENT.md` và ghi `.ai/BLOCKERS.md` đẩy Trọng tài `@architect` (cấm tự đoán hoặc cãi thêm vòng 3).
- **Tự lọc kỹ năng động & tiết kiệm ngữ cảnh:** Trước khi chạy hoặc ngay đầu Pha 1, căn cứ vào **nội dung công việc cụ thể của lượt đó** để tự lọc chỉ đọc các `SKILL.md` thực sự liên quan trong `.ai/TASKBOARD.md` / `.ai/PROJECT_SKILLS.md` (không đọc dàn trải và không cố định số lượng). Báo cáo vai con trả về điều phối tối đa `10–12` dòng (chỉ tệp sửa, kết quả chạy kiểm tra, lỗi nếu có); khi vá lỗi theo `AUDIT_REPORT.md` không mở nạp ảnh `.png` vào phiên code nếu mô tả chữ đã rõ.
- `@coder-ui`: vỏ máy công nghiệp bám `ref/`, đủ `data-key`, Encoder, LED, Web Audio (`beepCount`/`alarmActive`), LCD/PPI sắc nét, `DAY/DUSK/NIGHT` vừa khít `1366x768` & `1920x1080` (0 tràn khung, 0 đè chữ).
- `@coder-core`: toán hàng hải chuẩn, NMEA 0183 (`*HH`, hỗ trợ `?wsPort=` & chống echo), Route/WPT/MOB, `window.__SIM_STEP__(120)` (CPA/TCPA hữu hạn), Training (`status==='PASS'`, `actionLog.length>0`).
- **Khóa file chung:** Cấm sửa file types và file điểm nối (`src/main.ts`; `App.tsx` nếu React), cấm `any`. Thiếu kiểu → ghi `.ai/BLOCKERS.md` và dừng nhánh chờ `@architect`.

### Pha 2 — `@integrator` (Hydrogen)
- Chạy sau Pha 1. Ghép nối vào điểm nối (`src/main.ts`/`App.tsx`), rà soát đảm bảo **100% phím `data-key` trong Hợp đồng đều gắn sự kiện hoạt động (0 dead key)**, xác nhận `window.__SIM_STATE__` xuất đủ trường telemetry bắt buộc (`.audio.beepCount`, `.audio.alarmActive`, `frameCount`), chạy `fallow` (dọn export/file chết & vòng lặp phụ thuộc), `npx tsc --noEmit` và `npm run build` ra `dist/index.html` (mới hơn `src/`), 0 lỗi.

### Pha 3 — `@qa-runner` (Carbon — ƯU TIÊN CAO NHẤT, KIỂM THỬ 6 LỚP)
- Chỉ đọc `.ai/INTENT_CONTRACT.md`, `docs/device_spec.md` & `data-key` (cấm đọc `src/`, cấm sửa đề theo code). **CẤM dùng `page.evaluate` để giả lập bấm phím/đổi menu** — bắt buộc dùng thao tác thật (`click()`, `mouse.down/up()`, `mouse.wheel()`, `keyboard.press()`).
- **Lớp 1 — Unit Test:** Chạy `npx vitest run` theo Mục 4 → `.ai/evidence/latest/unit_tests.json`.
- **Lớp 2 — UI Geometry & Hit-Test Audit:** Quét tự động ở `1366x768` & `1920x1080` (khi đóng & mở Instructor Panel): 0 thanh cuộn tràn (`scrollWidth <= innerWidth`, `scrollHeight <= innerHeight`), 100% phím `[data-key]` nằm trong viewport & không bị che tâm (`elementFromPoint`), quét chống đè chữ DOM → `.ai/evidence/latest/ui_audit.json`.
- **Lớp 3 — Full Screen & Menu Sweep:** Bấm thật duyệt qua **toàn bộ** chế độ màn hình, menu cấp 1, `DAY`/`DUSK`/`NIGHT` và các bài Training trong Hợp đồng; xuất cặp `_full.png` + `_lcd_zoom.png` cho từng trạng thái.
- **Lớp 4 — Multi-Frame Motion, Video Recording & Audio Check:** Quay **video toàn trình (`.ai/evidence/latest/videos/*.webm` kèm `videos_manifest.json`)** cho mọi bài test (nhịp `slowMo: 60ms` rõ từng cú bấm/xoay/kéo); ở màn hình động chụp & đo 2 mốc (`t0` → `t1`) chứng minh `frameCount` tăng, `canvasChanged === true`, và kiểm chứng `.audio.beepCount` + `.audio.alarmActive` bật/tắt đúng khi báo động & `ACK`.
- **Lớp 5 — Isolated Live NMEA WS:** Mở Mock WS trên `NMEA_WS_PORT` của `.env.local` (`/?wsPort=<NMEA_WS_PORT>`), kiểm chứng nhận plain-text NMEA, chống echo lặp và tự fallback 2s khi ngắt kết nối.
- **Lớp 6 — Full Offline `file:///dist/index.html`:** Mở trực tiếp `file:///dist/index.html` (có quay video riêng), kiểm tra 0 script/CSS/CDN ngoài, **bấm phím thật + đổi bảng màu + gọi `__SIM_STEP__(60)` ngay trên `file:///`**, xuất `offline_dist_1366.png`, `offline_dist_lcd_zoom.png`, `offline_check.json`.
- Ghi gộp bằng chứng an toàn đa luồng (`workers: 2`) vào `states.json`, `console.json` & `videos/`. Tái sử dụng `tests/qa-helpers.ts` (Lớp 2 `auditViewportGeometry`, Lớp 4 `assertAudioTelemetry`, Lớp 6 `runOfflineFileAudit`) khi dự án có sẵn. Không tự chấm PASS/FAIL.

### Pha 4 — `@auditor` (Carbon — BẮT BUỘC phiên sạch `/new`)
- CẤM đọc `src/`, CẤM sửa code, CẤM chạy bash. Chỉ đọc: `.ai/INTENT_CONTRACT.md`, `USER_PREFERENCES.md`, `.ai/RUN_STATE.json`, `ref/`, `docs/device_spec.md`, và toàn bộ `.ai/evidence/latest/` (cả ảnh tĩnh lẫn `videos/*.webm`).
- **VISION & VIDEO CANARY:** Mở soi trực tiếp các ảnh `*_lcd_zoom.png` (kèm `*_full.png` ở `1366x768`, `offline_dist_lcd_zoom.png`) VÀ **mở xem trực tiếp các file video `.ai/evidence/latest/videos/*.webm`**; chép nguyên văn ít nhất 3 cụm thông số trên LCD và mô tả 2 chuỗi chuyển động/thao tác thực tế quan sát thấy trong video (kiểm tra lỗi chớp vỡ khung lúc mở menu, bấm phím trễ/liệt, tia quét Radar/EBL-VRM giật hoặc ngược chiều, nhấp nháy báo động MOB). Không đọc được ảnh/video → DỪNG, ghi `LOI_KHONG_DOC_DUOC_ANH`.
- Đối chiếu gắt gao 6 lớp bằng chứng (`unit_tests.json`, `ui_audit.json`, `videos_manifest.json`, `states.json`, `console.json`, `offline_check.json`, ảnh & video); nếu dự án làm lại từ phần mềm hoặc ảnh mẫu (`ref/`, `donor_repos/`), đối chiếu kiểm chứng lại **Bảng đối chiếu Bản mẫu vs Bản làm lại** (*Đã khớp · Còn thiếu · Làm tốt hơn*) trong `.ai/AUDIT_REPORT.md`. Thiếu video (`count === 0`) / thiếu màn hình trong Hợp đồng / lỗi `ui_audit.json` / lỗi thao tác trên video / đứng hình Canvas / đè chữ LCD / sai toán hàng hải = **`BLOCKER`**.
- Tăng `cycleCount` trong `.ai/RUN_STATE.json`: 0 BLOCKER → `PASSED`; còn BLOCKER & `< maxCycles` → `NEEDS_FIX` (ghi rõ từng lỗi kèm tên ảnh vào `.ai/AUDIT_REPORT.md`); `>= maxCycles` → `HARD_STOP`, dừng ngay.

### Vai Đồng Hành `@advisor` (Trợ lý Cá nhân — Ngoài luồng tự hành 6 vai)
- Hoạt động theo `.opencode/agent/advisor.md`, đọc `ai_core/SO_TAY_CHU_MAY.md` (hoặc `.ai/USER_PROFILE_MEMORY.md` trong dự án), `ai_core/HOP_THU_RUT_KINH_NGHIEM.md` và `.ai/RETRO_REPORT.md` (nếu có) để tư vấn Trước – Trong – Sau dự án, chủ động gợi ý và báo cáo các đề xuất rút kinh nghiệm từ `@observer` để chủ máy duyệt.
- **Ranh giới:** Chỉ đọc và cập nhật ghi chú/thói quen (`ai_core/SO_TAY_CHU_MAY.md` / `.ai/USER_NOTES.md` / mục đã duyệt trong `ai_core/HOP_THU_RUT_KINH_NGHIEM.md`); CẤM sửa `src/`, `tests/`, `types.ts`, CẤM chen ngang Nút 7 và phiên sạch Pha 4 (`@auditor`).

### Vai Hậu Kiểm Độc Lập `@observer` (Thu thập lỗi & Rút kinh nghiệm — Sau Pha 4)
- Hoạt động theo `.opencode/agent/observer.md`, đứng hoàn toàn độc lập ngoài 6 vai (chỉ chạy sau khi một đợt kiểm định kết thúc hoặc khi chủ máy bấm `[O]` trên Nút 1).
- Đọc bằng chứng Pha 0–4 (`.ai/RUN_STATE.json`, `.ai/AUDIT_REPORT.md`, `.ai/BLOCKERS.md`, `.ai/DECISION_LOG.md`, `.ai/SYNC_AGREEMENT.md`, `.ai/autopilot_logs/token_report.md`, `.ai/autopilot_logs/token_telemetry.json`, `.ai/evidence/latest/*.json`; lọc biên nếu > 25 KB), đánh giá cả chất lượng sản phẩm lẫn **hiệu quả tiêu thụ token, tỷ lệ đọc cache, mức suy nghĩ và dấu hiệu viết thừa/lặp thao tác từng pha** vào `.ai/RETRO_REPORT.md` và gửi đề xuất sang `ai_core/HOP_THU_RUT_KINH_NGHIEM.md` để `@advisor` báo lại chủ máy.
- **Ranh giới:** CẤM sửa `src/`, `tests/`, `types.ts`, `AGENTS.md` hay `SKILL.md`; chỉ tổng hợp & đề xuất, không tự ý áp dụng.

### Chế độ Dựng Nhanh Độc Lập `@quick-builder` (Ngoài luồng 6 vai)
- Hoạt động theo `.opencode/agent/quick-builder.md`, chỉ kích hoạt khi chủ máy chủ động gọi (bấm `[Q]` ở Nút 1 hoặc gõ `@quick-builder`) để phác thảo nhanh ý tưởng nhỏ, dựng mẫu thử (`/build`, `/rebuild`), sửa lỗi nhanh (`/fix`) hoặc tra cứu (`/research`).
- **Ranh giới:** Đứng hoàn toàn ngoài dây chuyền 6 vai và Nút 7; không thay thế Pha 0–4 cho dự án chính thức, không tự ý sửa `AGENTS.md` hay phá hồ sơ `.ai/` của dự án chính.

## 4. GIAO THỨC LẤN CẤN & PHÂN XỬ 3 CẤP (Xuyên suốt Pha 0–4)
- **Cấp 1 — Lấn cấn nội bộ nhỏ (không đổi Hợp đồng hay hành vi UI cam kết):** Vai tự chọn phương án an toàn nhất, ghi ngắn 2 dòng giả định vào `.ai/SYNC_AGREEMENT.md` (hoặc ghi chú pha) rồi tiếp tục, không dừng dây chuyền.
- **Cấp 2 — Tranh chấp kỹ thuật / Mâu thuẫn hồ sơ / Thiếu kiểu:** Khi `@coder-ui` ↔ `@coder-core` hết Vòng 2 chưa chốt (`DISPUTED`), thiếu trường `types`, `@integrator` gặp lệch khớp nối/dead-key, hoặc `@qa-runner`/`@auditor` thấy `INTENT_CONTRACT.md` mâu thuẫn `device_spec.md` → **cấm tự đoán**, ghi `.ai/BLOCKERS.md` theo mẫu 4 dòng (`Vai báo` · `Lấn cấn/Mâu thuẫn` · `Phương án A vs B` · `Đề xuất`) và chuyển **`@architect` (Trọng tài Kỹ thuật — Carbon)** phân xử 1 lần dứt điểm, chốt phán quyết vào `.ai/DECISION_LOG.md`, cập nhật `types`/Hợp đồng nếu cần rồi xóa `.ai/BLOCKERS.md` để tiếp tục.
- **Cấp 3 — Lấn cấn nghiệp vụ / Đánh đổi lớn:** Khi yêu cầu chủ máy chưa rõ hoặc cả 2 hướng đều phải đánh đổi lớn (cắt tính năng, thêm thư viện nặng, đổi bố cục khác `ref/`, đổi chuẩn chấm) → **`@architect` cấm tự quyết thay chủ máy**; ghi 1 câu hỏi cực gọn (không thuật ngữ kỹ thuật, chỉ nêu lý do & ý nghĩa để chọn) + 2–3 lựa chọn kèm `(Khuyên dùng)` vào `.ai/BLOCKERS.md`, đặt `status: "NEED_HUMAN_DECISION"` (giữ nguyên `pausedStep`) trong `.ai/RUN_STATE.json` và **DỪNG AN TOÀN** chờ chủ máy chốt.
- **Ranh giới hộp đen:** Pha 3–4 khi leo thang vẫn cấm tuyệt đối đọc `src/`. `@observer` đọc thêm `.ai/DECISION_LOG.md` để rút kinh nghiệm điểm hay gây tranh cãi.
