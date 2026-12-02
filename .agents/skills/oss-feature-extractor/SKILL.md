---
name: oss-feature-extractor
description: Giải mã kỹ thuật và tích hợp tính năng từ mọi nguồn phần mềm (kho code C/C++/Python/C#/Rust/TS, gói .zip/.tar.gz/.html/.js/.asar, trang Web trực tuyến, file .log/.nmea tín hiệu máy thật, hoặc Video .mp4 + Ảnh chụp giao diện phần mềm .exe) theo 3 phương pháp kỹ thuật: SPEC-FIRST, DIRECT-CODE, và BLACK-BOX MULTIMODAL.
---

# TECHNICAL SOFTWARE DECODING & FEATURE EXTRACTION SKILL (3 PHƯƠNG PHÁP)

Kích hoạt skill này khi bóc tách và tích hợp một cụm tính năng từ phần mềm/dữ liệu mẫu (`Z:\AI_System\donor_repos\<nguon>\` hoặc URL) vào dự án đích (`Z:\AI_System\workspace\<du-an-dich>\`).

## Kỷ luật Kỹ thuật Bắt buộc cho Cả 3 Phương pháp
1. **Single-Feature Slice (Bóc gọn từng cụm tính năng):** Mỗi chu kỳ chỉ khoanh vùng đúng cụm tính năng người dùng yêu cầu; loại bỏ hoàn toàn thư viện thừa, biến toàn cục rác hoặc kiến trúc cồng kềnh của phần mềm mẫu.
2. **Zero Regression Guard:** Toàn bộ màn hình, phím bấm và tính năng đang chạy ổn định của dự án đích PHẢI được đưa vào mục Regression Guard của `.ai/INTENT_CONTRACT.md` trước khi sửa code.
3. **Công cụ giải mã tốc độ cao đã có trong `PATH`:**
   - `repomix "<dir>" --compress` / `--include`: nén khung hàm & trích lọc đúng cụm tệp tính năng (giảm 70–80% token).
   - `ast-grep`: truy vết cây cú pháp AST đa ngôn ngữ (C, C++, C#, Python, Rust, Go, Java, JS, TS).
   - `wakaru all "<bundle.js>" -o "<out>"`: tách module & làm rõ các tệp JS/Web đóng gói.
   - `asar extract "<app.asar>" "<out>"`: bung gói Electron.
   - `tar -xf` / `Expand-Archive`: bung `.zip`, `.tar.gz`, `.tgz`, `.jar`, `.whl`.
4. **Minh bạch bằng chứng & Bảng đối chiếu bản mẫu:** Gắn nhãn `[ĐÃ XÁC THỰC]` / `[SUY LUẬN]` / `[PHỎNG ĐOÁN]` cho mọi quy luật trích rút (đặc biệt ở Phương pháp 3 Black-Box), cấm để `TODO`/placeholder dở dang, và luôn chốt bảng *Bản mẫu vs Bản tích hợp (Đã khớp · Còn thiếu · Làm tốt hơn)* kèm trạng thái `ĐÃ CHẠY KIỂM` / `CHƯA KIỂM` / `CẦN CHỦ MÁY CHỌN`.

---

## PHƯƠNG PHÁP 1: `SPEC-FIRST` (Rút Đặc tả Công thức & Hành vi trước → Viết mới 100%)
Phù hợp nhất khi nguồn mẫu quá đồ sộ hoặc viết bằng ngôn ngữ/framework cũ (C++/wxWidgets/MFC/Java cũ) và chỉ cần lấy lõi thuật toán tinh hoa:
1. Dùng `repomix --compress` và `ast-grep` lần chính xác luồng tính toán của tính năng trong `donor_repos\`. (Nếu người dùng yêu cầu kiểm tra giấy phép, chạy thêm `license-checker-rseidelsohn`).
2. Xuất tệp đặc tả kỹ thuật sạch `docs/feature_spec_extracted.md` tại dự án đích gồm: Sơ đồ trạng thái (`Input → State → Output`), Công thức toán học & xử lý biên, Bố cục giao diện, và **5+ bộ Test Vectors** kiểm chứng đầu vào/đầu ra.
3. Lập `.ai/INTENT_CONTRACT.md` (Pha 0), chờ người dùng duyệt `OK`, sau đó viết mã TypeScript mới 100% và chạy Kiểm thử 6 Lớp + Quay Video `.webm`.

---

## PHƯƠNG PHÁP 2: `DIRECT-CODE` (Giải mã & Chuyển đổi Mã nguồn Trực tiếp)
Phù hợp khi đã có mã nguồn hoặc gói ứng dụng (`.zip`, `.tar.gz`, `.html`, `.js`, `.asar`) muốn chuyển nhanh trực tiếp sang dự án đích:
1. Bung gói (nếu là `.asar` hoặc JS bundle nén dùng `asar`/`wakaru`) và dùng `repomix` + `ast-grep` khoanh vùng toàn bộ tệp thuật toán, đồ họa Canvas/WebGL/SVG và state của tính năng đó.
2. Lập `.ai/INTENT_CONTRACT.md` + `.ai/TASKBOARD.md` (Pha 0) để chuyển ngữ trực tiếp sang TypeScript `strict: true` (0 `any`, khớp hoàn toàn kiểu dữ liệu của dự án đích), dừng chờ `OK`.
3. Ghép nối, biên dịch (`npm run build`) và chạy Kiểm thử 6 Lớp + Quay Video `.webm`.

---

## PHƯƠNG PHÁP 3: `BLACK-BOX MULTIMODAL` (Phần mềm Bất kỳ Ngoài GitHub / Không có Mã nguồn)
Phù hợp cho phần mềm `.exe` đóng kín, trang Web trực tuyến bất kỳ (`https://...`), hoặc bản ghi tín hiệu phần cứng thật (`.log` / `.nmea`):
1. **Từ Video (`.mp4`/`.webm`) + Ảnh chụp màn hình (`.png`/`.jpg`) + PDF của phần mềm `.exe`:**
   - Đọc trực tiếp từng khung hình video kết hợp ảnh tĩnh độ nét cao: đo chính xác tỷ lệ vùng hiển thị, màu sắc, phông chữ số, thứ tự bấm phím/menu, quy luật biến thiên con số theo thời gian và trạng thái cảnh báo.
2. **Từ Link Trang Web trực tuyến (`http://` hoặc `https://`):**
   - Dùng trình duyệt / Playwright khảo sát bố cục DOM/Canvas, các bước tương tác và quan hệ dữ liệu đầu vào → kết quả hiển thị.
3. **Từ Tệp Log Tín hiệu Thiết bị (`.log`, `.nmea`, `.txt`, `.csv`):**
   - Phân tích cấu trúc câu lệnh, chu kỳ phát (Hz), trường dữ liệu, đơn vị và quy tắc tính checksum để dựng bộ parser/simulator tương thích 100%.
4. Lập `.ai/INTENT_CONTRACT.md` + `.ai/TASKBOARD.md` (Pha 0) mô tả rõ tính năng tái tạo, dừng chờ `OK` rồi triển khai + Kiểm thử 6 Lớp + Quay Video `.webm`.
