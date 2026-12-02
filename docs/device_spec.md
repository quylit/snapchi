# DEVICE SPEC — ỨNG DỤNG NHẬT KÝ CHI TIÊU QUA ẢNH `MAILOCKET` (iOS SAFARI / WEB APP)

> **Tham chiếu giao diện (`ref/`):**
> - `ref/mau_800k_ban_gai.jpg`: Ảnh mẫu thực tế kiểu Locket — ảnh chụp đời thường kèm nhãn số tiền trắng nổi bật ở giữa (`800k`).
> - `ref/locket_ref_1.jpg` .. `ref/locket_ref_5.jpg`: Giao diện chính thức Locket Widget trên iOS App Store (khung chụp vuông bo tròn giữa màn hình, nút chụp tròn lớn ở đáy, 2 nút phụ hai bên gồm chọn ảnh thư viện & đổi camera, thanh trên tối giản, vuốt dọc xem dòng thời gian, lưới ảnh lịch sử theo tháng).
> - `ref/sds.mp4`: Video mẫu giao diện phong cách bánh bèo pastel dễ thương (nơ hồng `🎀`, thẻ bo góc lớn nền trắng sữa/hồng kem, thanh pill 4 góc nhìn `Hôm nay · Tuần · Tháng · Nhìn lại`, lưới lịch trái tim `♥` theo tuần & 31 ngày, thẻ tổng kết 2×2 kèm chuỗi ngày giữ thói quen, câu quote động lực tự sửa và mục *Chiến thắng nhỏ hôm nay* nhập nhanh kèm nút `+`).

---

## 1. Tổng quan & Bố cục Khung hình
- **Thiết kế Mobile-First kiểu Locket:**
  - Trên màn hình điện thoại (`390×844`): chiếm trọn khung dọc với `safe-area` chuẩn iPhone.
  - Trên máy tính (`1366×768` & `1920×1080`): đặt khung iPhone gọn ở trung tâm (không tràn chiều cao `768px`, `0` thanh cuộn dọc/ngang), kèm thanh công cụ nhẹ hoặc ngăn phụ đặt cạnh theo chuẩn **Docked Flex Panel** (tuyệt đối không đè lên bất kỳ nút `[data-key]` nào).
- **Thành phần thanh trên (Top Bar — Tối giản kiểu Locket):**
  - Viên thuốc **Tổng chi hôm nay** (ví dụ `Hôm nay: 800k`) — chạm vào mở **Màn hình Tổng kết**.
  - Nút **Cài đặt** (biểu tượng bánh răng) — mở **Màn hình Cài đặt & Sao lưu**.

---

## 2. Chi tiết 4 Màn hình Chức năng (100% Tiếng Việt)

### 2.1 Màn hình 1 — Chụp & Ghi nhanh (Mở app thấy ngay)
1. **Khung chụp vuông bo tròn lớn ở giữa:**
   - Gọi camera trực tiếp trên iPhone (`getUserMedia` / `<input capture>` fallback mượt trên iOS Safari).
   - Khi chạy trên máy tính không có camera hoặc trong môi trường kiểm thử tự động: hiển thị khung xem trước mẫu sắc nét + cho phép bấm chụp ảnh giả lập hoặc chọn ảnh từ máy để quy trình chụp chạy thông suốt 100%.
2. **Hàng nút chụp đáy (3 nút kiểu Locket):**
   - Trái: **Chọn ảnh có sẵn** trong thư viện máy.
   - Giữa: **Nút chụp tròn lớn** viền nổi bật.
   - Phải: **Đổi camera** (Trước/Sau) hoặc mở nhanh **Nhật ký ảnh**; bên dưới nút chụp có mũi tên nhắc **"Vuốt lên xem nhật ký"** + nút **Lưới ảnh**.
3. **Bước Chụp xong — Ghi tiền & Note ngay trên ảnh:**
   - Ngay sau khi chụp/chọn ảnh, khung vuông cho phép gõ trực tiếp **số tiền** + **ghi chú** lên trên ảnh giống `ref/mau_800k_ban_gai.jpg`.
   - **Chọn vị trí chữ trên ảnh:** **Giữa ảnh** (mặc định kiểu `800k` trong ảnh mẫu) hoặc **Góc dưới** (nhãn gọn có nền mờ).
   - **Hỗ trợ nhập tiền thông minh tiếng Việt (lúc mất mạng / gõ tay):**
     - `800k` → `800.000 đ` (`800000`)
     - `45.5k` hoặc `45,5k` → `45.500 đ` (`45500`)
     - `1.2tr`, `1,2tr`, `1m2` → `1.200.000 đ` (`1200000`)
     - Số nguyên `50000` → `50.000 đ` (`50000`)
     - Từ chối chuỗi rỗng, `<= 0` hoặc ký tự không hợp lệ (hiện nhắc nhẹ tiếng Việt).
   - **Chế độ Có mạng — Đọc hóa đơn tự động (`OCR`):**
     - Nút **Đọc hóa đơn (AI)**: khi có mạng và đã nhập mã Google Gemini miễn phí trong Cài đặt (hoặc trỏ qua `?ocrEndpoint=<url>` khi test cô lập), gửi ảnh lên API trích xuất `{ amount, note, category }` để tự điền vào ô tiền & ghi chú cho người dùng duyệt 1 chạm.
     - Nếu mất mạng, hết thời gian chờ (`< 1.5s`), hoặc chưa gắn mã: tự chuyển êm sang chế độ nhập tay kèm thông báo nhẹ (*"Đang ngoại tuyến — nhập tiền & ghi chú thủ công"*), không bao giờ treo hay chặn lưu.
   - **Chọn nhanh 5 nhóm chi tiêu:** *Ăn uống*, *Mua sắm*, *Đi lại*, *Trà sữa*, *Khác*.
   - **Nút hành động:** **Lưu chi tiêu** (lưu vào máy + cộng dồn ngay), **Lưu ảnh về máy** (tải ảnh JPG/PNG đã ghép số tiền & ghi chú để đăng story), **Chụp lại**.

### 2.2 Màn hình 2 — Nhật ký Ảnh (Không giới hạn số ảnh/ngày)
- **Không khóa 3 ảnh/ngày:** Ảnh tự cắt vuông & nén nhẹ (tối đa `720×720`, JPEG ~`0.78`, dung lượng ~`40–80 KB`) và lưu bền vững trong `IndexedDB` (tự dự phòng bộ nhớ an toàn).
- **2 cách xem kiểu Locket:**
  1. **Dòng thời gian vuốt dọc (Feed):** Vuốt lên từ màn hình chụp (hoặc bấm nút Lịch sử) để lướt từng tấm ảnh lớn kèm số tiền, ghi chú, nhóm và giờ chi.
  2. **Lưới ảnh (Grid):** Bấm nút **Lưới** để xem toàn bộ ảnh vuông theo từng ngày trong tháng; bấm vào bất kỳ ảnh nào để xem lớn, **Sửa** số tiền/ghi chú/nhóm, **Tải ảnh**, hoặc **Xóa**.

### 2.3 Màn hình 3 — Tổng kết Tự cộng dồn & Hạn mức
- Tự động tính tổng chi tiêu theo:
  - **Hôm nay**
  - **Tuần này** (từ Thứ 2 đến Chủ nhật)
  - **Tháng này**
- Thanh phân bổ chi tiêu theo **5 nhóm** (*Ăn uống, Mua sắm, Đi lại, Trà sữa, Khác*) kèm lọc xem theo nhóm/ngày.
- **Đặt hạn mức tháng (ví dụ 5.000.000 đ):**
  - Thanh tiến độ hiển thị % đã tiêu.
  - Đạt `>= 80%` và `< 100%`: nhắc màu vàng nhẹ (*"Sắp chạm hạn mức tháng"*).
  - Đạt `>= 100%`: cảnh báo rõ (*"Đã vượt hạn mức tháng"*).
- **Bổ sung theo `ref/sds.mp4` (Cảm xúc pastel & theo dõi nhịp thời gian):**
  - **Thanh 4 góc nhìn (`Hôm nay · Tuần · Tháng · Nhìn lại`):** Hỗ trợ chọn nhanh `Tuần 1..4`, xem **lưới lịch Trái Tim (`♥`)** theo ngày trong tuần & 31 ngày trong tháng (ngày có chi tiêu / giữ trong hạn mức sáng ô pastel có `♥`; chạm vào mở ảnh ngày đó).
  - **Thẻ "Tổng kết tháng" 2×2 + Chuỗi ngày giữ ví:** Hiển thị *Tổng chi tháng · Số ngày ghi chép · Số ngày trong hạn mức · Chuỗi giữ hạn mức dài nhất*.
  - **Góc cảm xúc tích cực:** Dòng câu nhắn động lực tự sửa được dưới tiêu đề tháng (`Tháng .. 🎀`) + ô nhập nhanh 1 chạm kèm nút `+` cho *"Chiến thắng nhỏ hôm nay"*, còn phần quản lý phụ thu gọn ở cuối trang.

### 2.4 Màn hình 4 — Cài đặt, Tùy biến Giao diện & Sao lưu 1 chạm
- **5 Bảng màu (hỗ trợ chuyển nhanh):**
  1. `DARK_LOCKET` (Mặc định — Nền tối Locket)
  2. `PASTEL_PINK` (Hồng Pastel dễ thương kiểu `sds.mp4` — nền hồng kem trắng sữa, thẻ bo góc lớn, điểm nhấn hồng phấn pha tím dịu, nơ `🎀`)
  3. `WARM_CREAM` (Kem Ấm)
  4. `MINT_FRESH` (Xanh Mint nhẹ)
  5. `SOFT_LAVENDER` (Tím Nhạt)
  *(Ánh xạ đồng bộ với bộ kiểm tra bảng màu `DAY` / `DUSK` / `NIGHT` qua thuộc tính giao diện để không sót kiểm thử).*
- **Hình nền riêng tùy ý:** Chọn ảnh từ máy làm hình nền app (tự phủ lớp tối/làm mờ nhẹ để chữ số luôn dễ đọc) + nút **Về nền mặc định**.
- **Mã Google đọc hóa đơn miễn phí:** Ô nhập/ẩn/xóa khóa API (lưu cục bộ trên máy người dùng, không gửi đi đâu ngoài Google/endpoint cấu hình).
- **Sao lưu & Khôi phục 1 chạm:**
  - **Xuất sao lưu (.json):** Đóng gói toàn bộ danh sách chi tiêu + ảnh + cài đặt tải thành file `.json` (trên iPhone lưu thẳng vào **Tệp / iCloud Drive** hoặc **Google Drive**).
  - **Khôi phục từ file (.json):** Nạp lại dữ liệu an toàn (chọn gộp thêm hoặc thay thế) kèm kiểm tra định dạng hợp lệ.
- **Hướng dẫn cài ra màn hình chính iPhone (3 bước ngắn gọn):** Chạm Chia sẻ trên Safari → *Thêm vào màn hình chính* → *Thêm*.

---

## 3. Ràng buộc Kỹ thuật & Hợp đồng Kiểm thử 6 Lớp
- **PWA / iOS Safari meta:** Khai báo `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `viewport-fit=cover` an toàn và vẫn đảm bảo bản đóng gói `dist/index.html` qua `vite-plugin-singlefile` mở trực tiếp bằng `file:///` không lỗi Console, `0` `<script src>` / `<link rel="stylesheet">` ngoài.
- **Telemetry kiểm thử bắt buộc trên `window`:**
  - `window.__SIM_STATE__`: `{ frameCount, audio: { beepCount, alarmActive }, activeView, theme, customBgActive, expensesCount, totals: { day, week, month }, monthlyBudget, budgetStatus, ocrStatus, online, simTime }`.
  - `window.__SIM_STEP__(deltaSeconds)`: tịnh tiến thời gian mô phỏng phục vụ kiểm thử động học/tổng kết theo ngày/tuần/tháng.
- **Toàn bộ nút thao tác chính gắn `data-key` đầy đủ** để kiểm thử tự động bấm thật 100% (`0` `outOfViewportKeys`, `0` `occludedKeys`).
- **No Scope Creep (Bản 1):** Không thêm đăng nhập tài khoản, không thêm server lưu trữ đám mây riêng, không thêm chia tiền nhiều người.
