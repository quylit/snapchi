# DEVICE SPEC — ỨNG DỤNG NHẬT KÝ CHI TIÊU QUA ẢNH `MAILOCKET` (iOS SAFARI / WEB APP — V1.2)

> **Tham chiếu giao diện (`ref/`):**
> - `ref/mau_800k_ban_gai.jpg`: Ảnh mẫu thực tế kiểu Locket — ảnh chụp đời thường kèm nhãn số tiền trắng nổi bật ở giữa (`800k`).
> - `ref/locket_ref_1.jpg` .. `ref/locket_ref_5.jpg`: Giao diện chính thức Locket Widget trên iOS App Store (khung chụp vuông bo tròn giữa màn hình, nút chụp tròn lớn ở đáy, 2 nút phụ hai bên gồm chọn ảnh thư viện & đổi camera, thanh trên tối giản, vuốt dọc xem dòng thời gian, lưới ảnh lịch sử theo tháng).
> - `ref/sds.mp4`: Video mẫu giao diện phong cách bánh bèo pastel dễ thương (nơ hồng `🎀`, thẻ bo góc lớn nền trắng sữa/hồng kem, thanh pill 4 góc nhìn `Hôm nay · Tuần · Tháng · Nhìn lại`, lưới lịch theo tuần & tháng, thẻ tổng kết 2×2 kèm chuỗi ngày giữ thói quen, câu quote động lực tự sửa và mục *Chiến thắng nhỏ hôm nay* nhập nhanh kèm nút `+`).

---

## 1. Tổng quan & Bố cục Khung hình
- **Thiết kế Mobile-First kiểu Locket:**
  - Trên màn hình điện thoại (`390×844`): chiếm trọn khung dọc với `safe-area` chuẩn iPhone.
  - Trên máy tính (`1366×768` & `1920×1080`): đặt khung iPhone gọn ở trung tâm (không tràn chiều cao `768px`, `0` thanh cuộn dọc/ngang), kèm thanh công cụ nhẹ hoặc ngăn phụ đặt cạnh theo chuẩn **Docked Flex Panel** (tuyệt đối không đè lên bất kỳ nút `[data-key]` nào).
- **Ngôn ngữ linh hoạt (`CR-11`):** Mặc định **100% Tiếng Việt**, hỗ trợ chuyển đổi 1 chạm sang **English** trong Cài đặt (`Tiếng Việt` ↔ `English`), giữ nguyên tên các nhóm chi tiêu người dùng tự đặt.
- **Thành phần thanh trên (Top Bar — Tối giản kiểu Locket):**
  - Viên thuốc **Tổng chi hôm nay** (`Hôm nay: ...` / `Today: ...`) — chạm vào mở **Màn hình Tổng kết**.
  - Nút **Đổi màu nhanh**, nút **Cài đặt** (bánh răng) và nút **Mẹo / Hướng dẫn**.

---

## 2. Chi tiết 4 Màn hình Chức năng (Song ngữ Việt / Anh)

### 2.1 Màn hình 1 — Chụp & Ghi nhanh (Mở app thấy ngay)
1. **Khung chụp vuông bo tròn lớn ở giữa:**
   - Gọi camera trực tiếp trên iPhone (`getUserMedia` / `<input capture>` fallback mượt trên iOS Safari).
   - Khi chạy trên máy tính không có camera hoặc trong môi trường kiểm thử tự động: hiển thị khung xem trước mẫu sắc nét + cho phép bấm chụp ảnh giả lập hoặc chọn ảnh từ máy để quy trình chụp chạy thông suốt 100%.
2. **Hàng nút chụp đáy (3 nút kiểu Locket):**
   - Trái: **Chọn ảnh có sẵn** trong thư viện máy.
   - Giữa: **Nút chụp tròn lớn** viền nổi bật.
   - Phải: **Đổi camera** (Trước/Sau); bên dưới nút chụp có nút nhắc **"Vuốt lên xem nhật ký"** + nút **Lưới ảnh**.
3. **Bước Chụp xong — Ghi tiền & Note ngay trên ảnh:**
   - Ngay sau khi chụp/chọn ảnh, khung vuông cho phép gõ trực tiếp **số tiền** + **ghi chú** lên trên ảnh giống `ref/mau_800k_ban_gai.jpg`.
   - **Ô nhập số tiền tối giản (`CR-12`):** Bỏ hoàn toàn chữ ví dụ (`"vd: 800k..."`), chỉ hiển thị nhãn gọn **`"Nhập số tiền"`** (hoặc **`"Amount"`** khi ở tiếng Anh).
   - **Chọn vị trí chữ trên ảnh:** **Giữa ảnh** (mặc định kiểu `800k` trong ảnh mẫu) hoặc **Góc dưới** (nhãn gọn có nền mờ).
   - **Hỗ trợ nhập tiền thông minh tiếng Việt (lúc mất mạng / gõ tay):**
     - `800k` → `800.000 đ` (`800000`)
     - `45.5k` hoặc `45,5k` → `45.500 đ` (`45500`)
     - `1.2tr`, `1,2tr`, `1m2` → `1.200.000 đ` (`1200000`)
     - Số nguyên `50000` → `50.000 đ` (`50000`)
     - Từ chối chuỗi rỗng, `<= 0` hoặc ký tự không hợp lệ.
   - **Chế độ Có mạng — Đọc hóa đơn tự động (`OCR`):**
     - Nút **Đọc hóa đơn (AI)**: hỗ trợ gắn mã AI miễn phí **Groq** (`gsk_...`) và/hoặc **Google Gemini** trong Cài đặt để chạy song song dự phòng (hoặc trỏ qua `?ocrEndpoint=<url>` khi test cô lập), gửi ảnh trích xuất `{ amount, note, category }` để tự điền vào ô tiền & ghi chú cho người dùng duyệt 1 chạm.
     - Với `?ocrEndpoint=<url>` khi test cô lập: ngắt cứng `< 1.5s` (`1200ms`); với API AI trực tuyến thực tế (Groq / Google Gemini): chờ tối đa `15s` (`15000ms`), nếu mất mạng, hết thời gian chờ hoặc chưa gắn mã thì tự chuyển êm sang chế độ nhập tay, không bao giờ treo hay chặn lưu.
   - **Chọn nhanh nhóm chi tiêu tùy chỉnh (`CR-10`):** Mặc định 5 nhóm (*Ăn uống, Mua sắm, Đi lại, Trà sữa, Khác* ↔ *Food, Shopping, Transport, Bubble Tea, Other*), hỗ trợ tự thêm/sửa/đổi icon/xóa tới tối đa `12` nhóm trong Cài đặt.
   - **Nút hành động:** **Lưu chi tiêu** (lưu vào máy + cộng dồn ngay), **Lưu ảnh về máy** (tải ảnh JPG đã ghép số tiền & ghi chú để đăng story), **Chụp lại**.

### 2.2 Màn hình 2 — Nhật ký Ảnh (Không giới hạn số ảnh/ngày)
- **Không khóa 3 ảnh/ngày:** Ảnh tự cắt vuông & nén nhẹ (tối đa `720×720`, JPEG ~`0.78`, dung lượng ~`40–80 KB`) và lưu bền vững trong `IndexedDB` (tự dự phòng `localStorage` / bộ nhớ an toàn).
- **2 cách xem kiểu Locket:**
  1. **Dòng thời gian vuốt dọc (Feed):** Vuốt lên từ màn hình chụp (hoặc bấm nút Lịch sử) để lướt từng tấm ảnh lớn kèm số tiền, ghi chú, nhóm (cùng icon & tên nhóm hiện tại), giờ chi.
  2. **Lưới ảnh (Grid):** Bấm nút **Lưới** để xem toàn bộ ảnh vuông theo từng ngày trong tháng/kỳ; bấm vào bất kỳ ảnh nào để xem lớn, **Sửa** số tiền/ghi chú/nhóm, **Tải ảnh**, hoặc **Xóa**.

### 2.3 Màn hình 3 — Tổng kết Tự cộng dồn, Chu kỳ Tùy chỉnh & Lịch Thực tế (`V1.2`)
- Tự động tính tổng chi tiêu theo:
  - **Hôm nay**
  - **Tuần này** (chuẩn Thứ Hai → Chủ Nhật thực tế)
  - **Kỳ chi tiêu này** (mặc định từ ngày `1` đến cuối tháng; nếu đặt ngày đầu kỳ từ `1..28`, ví dụ `10`, thì kỳ tính `10/12 → 09/01` hoặc `10/11 → 09/12`, đồng bộ cho Tổng chi kỳ, Hạn mức kỳ, Thống kê toàn bộ nhóm và Lịch kỳ).
- Thanh phân bổ chi tiêu theo **danh sách nhóm hiện có** (tối đa `12` nhóm) hiển thị đồng bộ icon & tên nhóm, kèm lọc xem theo nhóm / hôm nay.
- **Đặt hạn mức kỳ & ngày đầu kỳ (`1..28`):**
  - Thanh tiến độ hiển thị % đã tiêu trong kỳ.
  - Đạt `>= 80%` và `< 100%`: nhắc màu vàng nhẹ (*"Sắp chạm hạn mức kỳ"*).
  - Đạt `>= 100%`: cảnh báo rõ (*"Đã vượt hạn mức kỳ"*).
- **Lịch thực tế `T2 → CN` / `Mon → Sun`, Chấm ngày đèn đỏ `❤️` & Biểu tượng tùy chỉnh (`CR-06..CR-09`):**
  - **Thanh 4 góc nhìn (`Hôm nay · Tuần · Tháng · Nhìn lại` ↔ `Today · Week · Month · Review`):**
    - Góc nhìn **Tuần** mặc định mở đúng tuần thực tế chứa ngày hôm nay (`T2 → CN` / `Mon → Sun`, tô nổi hôm nay), có nút **Tuần trước / Tuần này / Tuần sau** để chuyển mượt giữa các tuần.
    - Góc nhìn **Tháng/Kỳ** hiển thị đủ các ngày trong kỳ căn đúng cột Thứ thực tế, tô nổi ngày hôm nay và hỗ trợ chuyển kỳ trước/sau.
  - **Đánh dấu ngày đèn đỏ 1 chạm (`❤️`):** Công tắc bật chế độ **Chấm ngày đèn đỏ** ngay trên lịch (`RED_DAY_MODE_TOGGLE`); khi bật, chạm vào ô ngày bất kỳ để bật/tắt dấu trái tim đỏ **`❤️`** tách biệt hoàn toàn với dấu chi tiêu (không dự đoán hay tự đếm ngày). Khi tắt công tắc, chạm ô ngày mở ngay ảnh chi tiêu ngày đó.
  - **Biểu tượng ngày chi tiêu tùy chỉnh (`●` mặc định):** Ngày có chi tiêu / giữ ví trên lịch mặc định dùng **chấm tròn pastel (`●`)** để không trùng với `❤️`, và đổi được trong Cài đặt sang `●`, `★`, `✿`, `✦`, `🎀` (ngày trống hiển thị `○`).
  - **Thẻ "Tổng kết kỳ/tháng" 2×2 + Chuỗi ngày giữ ví:** Hiển thị *Tổng chi kỳ · Số ngày ghi chép · Số ngày trong hạn mức · Chuỗi giữ hạn mức dài nhất*.
  - **Góc cảm xúc tích cực:** Dòng câu nhắn động lực tự sửa được dưới tiêu đề kỳ/tháng (`Tháng .. 🎀`) + ô nhập nhanh 1 chạm kèm nút `+` cho *"Chiến thắng nhỏ hôm nay"*, còn phần quản lý hạn mức, đổi ngày đầu kỳ & lọc phụ thu gọn ở cuối trang (`SUMMARY_MORE_TOGGLE`).

### 2.4 Màn hình 4 — Cài đặt, Tùy biến Giao diện, Nhóm & Sao lưu (`V1.2`)
- Chia gọn thành **3 ngăn con (`Hiển thị & Lịch`, `Nhóm chi tiêu`, `AI, Sao lưu & iPhone`)** giúp thao tác rõ ràng và luôn vừa khít chiều cao `768px`.
- **Ngăn `Hiển thị & Lịch` (`Display & Calendar`):**
  - **Chuyển ngôn ngữ (`CR-11`):** Nút **`Tiếng Việt`** / **`English`** (mặc định Tiếng Việt).
  - **5 Bảng màu:** `DARK_LOCKET` (mặc định), `PASTEL_PINK`, `WARM_CREAM`, `MINT_FRESH`, `SOFT_LAVENDER` (ánh xạ đồng bộ `DAY`/`DUSK`/`NIGHT`).
  - **Hình nền riêng tùy ý:** Chọn ảnh từ máy làm hình nền app (tự phủ lớp làm mờ dịu) + nút **Về nền mặc định**.
  - **Ngày bắt đầu chu kỳ chi tiêu (`1..28`):** Đặt ngày đầu kỳ (mặc định `1`) đồng bộ với Tổng kết.
  - **Biểu tượng ngày chi tiêu trên lịch:** Chọn giữa `●` (mặc định), `★`, `✿`, `✦`, `🎀`.
- **Ngăn `Nhóm chi tiêu` (`Categories` — `CR-10`):**
  - Quản lý tối đa **`12` nhóm chi tiêu**: chọn nhóm để **đổi tên**, **chọn biểu tượng** từ bộ `12` icon (`🍜`, `🧋`, `🛍️`, `🛵`, `☕`, `📚`, `💄`, `🎁`, `●`, `★`, `♡`, `✿`), **thêm nhóm mới**, **xóa bớt nhóm** (luôn giữ nhóm *Khác* / *Other*; khi xóa nhóm khác, mọi khoản chi cũ tự chuyển an toàn về *Khác* để không mất dữ liệu) và nút **Khôi phục 5 nhóm mặc định**.
- **Ngăn `AI, Sao lưu & iPhone` (`AI, Backup & iPhone`):**
  - **Mã AI đọc hóa đơn miễn phí (Groq + Google):** Ô nhập/ẩn/lưu/xóa khóa API (lưu cục bộ trên máy người dùng, hỗ trợ lưu song song cả mã Groq và Google).
  - **Sao lưu & Khôi phục 1 chạm:** Xuất `.json` (gồm chi tiêu, ảnh, cài đặt ngôn ngữ/nhóm/chu kỳ/icon, Chiến thắng nhỏ và danh sách ngày đèn đỏ `redDays`) và Khôi phục từ `.json` (chọn *Gộp thêm* hoặc *Thay thế toàn bộ*, tương thích ngược 100% file sao lưu V1.0/V1.1/V1.2 cũ không mất ảnh hay chi tiêu nào).
  - **Hướng dẫn cài ra màn hình chính iPhone (3 bước ngắn gọn):** Chạm Chia sẻ trên Safari → *Thêm vào màn hình chính* → *Thêm*.

---

## 3. Ràng buộc Kỹ thuật & Hợp đồng Kiểm thử 6 Lớp
- **PWA / iOS Safari meta:** Khai báo `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `viewport-fit=cover` an toàn và vẫn đảm bảo bản đóng gói `dist/index.html` qua `vite-plugin-singlefile` mở trực tiếp bằng `file:///` không lỗi Console, `0` `<script src>` / `<link rel="stylesheet">` ngoài.
- **Telemetry kiểm thử bắt buộc trên `window`:**
  - `window.__SIM_STATE__`: `{ frameCount, audio: { beepCount, alarmActive }, activeView, summarySubView, settingsSubTab, language, viewedWeekStartDateKey, viewedMonthKey, cycleStartDay, redDayMarkMode, redDaysCount, spendingMarker, categoriesCount, categoryLabels, editingCategoryId, historyFilterDate, summaryMoreOpen, captureStage, theme, paletteMode, customBgActive, guideOpen, expensesCount, smallWinsCount, mottoVi, habitStats, totals: { day, week, month }, monthlyBudget, budgetStatus, ocrStatus, online, simTime, selectedCategory, filterCategory, filterTodayOnly, captionPosition, cameraFacing, lastToastVi }`.
  - `window.__SIM_STEP__(deltaSeconds)`: tịnh tiến thời gian mô phỏng phục vụ kiểm thử động học/tổng kết theo ngày/tuần/chu kỳ.
- **Toàn bộ nút thao tác chính gắn `data-key` đầy đủ (`180` phím)** để kiểm thử tự động bấm thật 100% (`0` `outOfViewportKeys`, `0` `occludedKeys`).
- **No Scope Creep (V1.2):** Không thêm đăng nhập tài khoản, không thêm server lưu trữ đám mây riêng, không thêm chia tiền nhiều người, và tuyệt đối không thêm dự đoán hay đếm ngày đèn đỏ tự động.
