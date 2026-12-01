---
name: desktop-local-app
description: Khuôn mẫu xây dựng phần mềm máy tính Windows chạy Offline (Single-File HTML App, Tauri v2 .exe hoặc Electron) có lưu trữ dữ liệu cục bộ bền vững (SQLite / IndexedDB), xác thực schema bằng Zod và xuất/nhập sao lưu Excel/JSON an toàn.
---

# OFFLINE DESKTOP & LOCAL-FIRST APPLICATION SKILL

Kích hoạt skill này khi xây dựng các phần mềm cài đặt/chạy trên máy tính Windows không phụ thuộc Internet (phần mềm quản lý học viên, chấm điểm phòng máy, quản lý thiết bị/kho, công cụ kỹ thuật nội bộ).

## 1. Lựa chọn Kiến trúc Đóng gói phù hợp theo quy mô
- **Mức Gọn nhẹ (< 5 MB, 0 cần cài đặt):** Dùng **Vite + TypeScript + `vite-plugin-singlefile`** xuất ra 1 tệp `dist/index.html` duy nhất mở thẳng trên mọi trình duyệt (lưu dữ liệu qua `IndexedDB` + chức năng Xuất/Nhập tệp `.json`/`.xlsx` ra ổ cứng hoặc dùng `File System Access API`).
- **Mức Phần mềm Hệ thống `.exe` độc lập (5–15 MB, cần đọc/ghi ổ đĩa, cổng COM/Serial/UDP hoặc SQLite lớn):** Dùng **Tauri v2** (Frontend Vite + TypeScript, Core Rust siêu nhẹ) kết hợp `@tauri-apps/plugin-sql` (SQLite cục bộ). Chỉ dùng Electron khi bắt buộc cần thư viện Node.js native đặc thù không có trên Rust/Web.

## 2. Quản trị Dữ liệu Cục bộ An toàn (Zero Data Loss)
- **Schema & Migration rõ ràng:** Mọi bảng SQLite hoặc kho `IndexedDB` phải có trường `schemaVersion`. Khi nâng cấp phiên bản mới, viết hàm migration nâng phiên bản mượt mà, tuyệt đối không xóa trắng dữ liệu cũ của người dùng.
- **Xác thực bằng `zod`:** Mọi tệp dữ liệu người dùng nhập vào (`Import JSON/CSV/Excel`) phải được kiểm tra qua `zod.safeParse()` trước khi ghi vào cơ sở dữ liệu; báo lỗi tiếng Việt rõ dòng/trường bị sai thay vì làm treo ứng dụng.
- **Cơ chế Sao lưu 1 chạm (Backup / Restore):** Mọi phần mềm quản lý offline BẮT BUỘC có nút **Sao lưu dữ liệu (`.json` / `.sqlite`)** và **Khôi phục dữ liệu** ngay trong phần Cài đặt để người dùng chép sang USB/ổ `Z:\` an toàn.

## 3. Trải nghiệm Giao diện Chuẩn Phần mềm Máy tính (Desktop UX)
- Hỗ trợ đầy đủ phím tắt bàn phím chuẩn (`Ctrl+S` lưu, `Ctrl+F` tìm kiếm nhanh, `Esc` đóng hộp thoại, `Enter` xác nhận, `Tab` di chuyển tuần tự giữa các ô nhập).
- Bố cục co giãn mượt ở cả màn hình Laptop `1366x768` và Desktop `1920x1080`, có chế độ Sáng/Tối rõ nét, bảng dữ liệu lớn dùng phân trang hoặc cuộn ảo (virtualized list) đảm bảo cuộn mượt 60fps với > 10.000 dòng.
- Kiểm thử đầu-cuối tuân thủ đầy đủ skill **`general-app-qa`** (6 lớp + quay video `.webm` + kiểm chứng `reload()` giữ nguyên dữ liệu đã lưu).
