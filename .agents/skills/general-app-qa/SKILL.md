---
name: general-app-qa
description: Khuôn mẫu Kiểm thử 6 Lớp chuẩn Doanh nghiệp (Property-Based Fuzzing fast-check, Biome Static Gate, Accessibility axe-core, UI Geometry/Overlap, Video Recording .webm & Playwright Trace) cho mọi phần mềm Web, SaaS, Dashboard và ứng dụng nghiệp vụ ngoài ngành hàng hải.
---

# ENTERPRISE 6-LAYER QA & VERIFICATION SKILL (ĐA LĨNH VỰC)

Kích hoạt skill này khi thiết kế hợp đồng kiểm thử (Pha 0), lập trình lõi/giao diện (Pha 1–2), chạy kiểm thử tự động (Pha 3) hoặc kiểm định độc lập (Pha 4) cho **bất kỳ phần mềm hiện đại nào** (Web App, Dashboard quản trị, CRM, Kế toán/Kho, Công cụ AI/Dữ liệu, Ứng dụng Desktop).

## 1. Lớp 1 — Property-Based Fuzzing & Schema Contract (`Vitest` + `fast-check` + `zod`)
- Mọi dữ liệu bên ngoài đi vào hệ thống (Form người dùng, File JSON/CSV/Excel import, API/WebSocket payload, LocalStorage) BẮT BUỘC đi qua schema **`zod`** (`safeParse`), cấm ép kiểu mù `as MyType`.
- Ngoài các ca Unit Test mẫu cố định, BẮT BUỘC dùng **`fast-check`** (`fc.assert(fc.property(...), { numRuns: 500 })`) cho các hàm tính toán, định dạng tiền tệ/ngày giờ, bộ lọc tìm kiếm, phân trang và parser để kiểm chứng:
  1. **Round-trip Invariant:** `decode(encode(x)) === x` với mọi dữ liệu hợp lệ ngẫu nhiên.
  2. **No-Crash Invariant:** Truyền chuỗi rỗng, ký tự Unicode đặc biệt, số `0`, số âm, số cực lớn, mảng rỗng không bao giờ văng `Uncaught Error` hoặc trả về `NaN`/`Infinity`.
  3. **Idempotency / Monotonicity:** Thao tác lưu/tính lặp lại không làm sai lệch tổng số hoặc nhân bản bản ghi.
- Xuất toàn bộ kết quả ra `.ai/evidence/latest/unit_tests.json`.

## 2. Lớp 2 — Static Type & Lint Gate 50ms (`tsc --noEmit` + `biome check`)
- Ở Pha 2 (`@integrator`), bắt buộc vượt qua cả `npx tsc --noEmit` (`strict: true`, cấm `any`) lẫn `npx biome check src tests` với **0 lỗi** trước khi đóng gói sản phẩm.

## 3. Lớp 3 — UI Geometry, Anti-Overlap & Accessibility (`@axe-core/playwright`)
- Kiểm tra tự động trên ít nhất 2 kích thước màn hình chuẩn (`1366x768` Laptop và `1920x1080` Desktop):
  - **Zero Unintended Horizontal Overflow:** `document.documentElement.scrollWidth <= window.innerWidth`.
  - **100% Interactive Hit-Test:** Mọi nút bấm, ô nhập, tab điều hướng chính không bị modal ẩn, toast hay thanh cố định che khuất tâm (`document.elementFromPoint`).
  - **DOM Overlap Scan:** Không có 2 nhãn văn bản hiển thị đè chồng lên nhau.
  - **WCAG Accessibility Scan:** Chạy `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()` xác nhận 0 vi phạm nghiêm trọng (`critical`/`serious` về độ tương phản màu, thiếu nhãn form/nút).
- Ghi báo cáo chi tiết vào `.ai/evidence/latest/ui_audit.json`.

## 4. Lớp 4 — Full User-Journey Sweep (Thao tác Thật 100%)
- CẤM dùng `page.evaluate()` để sửa thẳng state hoặc bỏ qua giao diện đăng nhập/nhập liệu.
- Bắt buộc dùng thao tác người dùng thật (`getByRole`, `getByLabel`, `click()`, `fill()`, `keyboard.press('Tab'/'Enter'/'Escape')`) đi xuyên suốt mọi màn hình, tab, hộp thoại Thêm/Sửa/Xóa/Lọc/Xuất dữ liệu và chụp cặp ảnh bằng chứng ở từng bước.

## 5. Lớp 5 — Quay Video Toàn Trình (`.webm`) & Hộp Đen `trace.zip`
- Luôn bật `video: { mode: 'on', size: { width: 1366, height: 768 } }`, `slowMo: 60` và `trace: 'retain-on-failure'` trong `playwright.config.ts`.
- Toàn bộ video thao tác được lưu vào `.ai/evidence/latest/videos/*.webm` kèm `videos_manifest.json` để Auditor ở Pha 4 xem trực tiếp chuyển động (bắt lỗi nháy trắng trang, giật layout CLS, loading treo, nút bấm không phản hồi).
- Nếu có bài test đỏ, file hộp đen `.ai/evidence/latest/traces/*_trace.zip` được giữ lại tự động để `@coder` chẩn đoán chính xác từng mili-giây.

## 6. Lớp 6 — Resilience, Security & Persistence Check
- **Bền vững dữ liệu:** Sau khi Thêm/Sửa/Xóa dữ liệu, gọi `await page.reload()` để chứng minh dữ liệu được lưu bền vững thật (LocalStorage / IndexedDB / SQLite / Supabase DB) chứ không chỉ nằm tạm trên RAM.
- **Chống XSS & Dữ liệu độc hại:** Bơm thử chuỗi `<img src=x onerror=alert(1)>` và chuỗi dài 2.000 ký tự vào ô nhập liệu chính — giao diện phải hiển thị dạng văn bản an toàn, 0 lỗi Console, 0 vỡ khung.
