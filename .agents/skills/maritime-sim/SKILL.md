---
name: maritime-sim
description: Chuyên gia xây dựng trình mô phỏng thiết bị hàng hải 2D/3D (GPS, AIS, Radar/ARPA, ECDIS, Echo Sounder, GMDSS) đạt chuẩn IMO/NMEA 0183, đóng gói 1 file HTML offline duy nhất.
---

# MARITIME EQUIPMENT SIMULATOR SKILL

Khi thiết kế, lập trình hoặc nâng cấp bất kỳ phần mềm mô phỏng thiết bị hàng hải nào, BẮT BUỘC tuân thủ toàn bộ 6 trụ cột kỹ thuật dưới đây:

## 1. Tech Stack & Đóng gói 1 file Offline duy nhất
- Sử dụng **HTML5 + TypeScript + Vite** (không phụ thuộc backend server).
- Bắt buộc cấu hình **`vite-plugin-singlefile`** trong `vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
  },
});
```

- Thành phẩm sau `npm run build` PHẢI là duy nhất 1 file `dist/index.html` chạy mượt trực tiếp qua `file:///`, 0 CDN font/script ngoài, không còn `<script src=...>` hay `<link rel="stylesheet" href=...>`.

## 2. Kiến trúc Giao diện 2 Lớp (Chân thực như máy thật trên buồng lái)
- **Lớp 1 — Vỏ máy CSS Skeuomorphic (Hardware Bezel):**
  - Mọi phím cứng trên mặt máy phải có **`data-key="<MA_PHIM>"`** (VD: `data-key="MENU"`, `data-key="ENT"`, `data-key="PWR"`, `data-key="DISP"`), hỗ trợ nhấn ngắn, nhấn giữ (`pointerdown`/`pointerup`) và phím bàn phím tương ứng.
  - Có núm xoay **Rotary Encoder** (kéo chuột, con lăn `wheel` hoặc nút bước), đèn **LED trạng thái** (Power, Alarm, TX/RX, Fix).
  - Tích hợp **Web Audio API** tạo tiếng `beep` ngắn khi nhấn phím hợp lệ, `double-beep` khi thao tác lỗi và còi **Alarm** liên hồi có thể tắt tiếng (`ACK/MUTE`) khi có báo động hàng hải; đồng bộ bộ đếm và trạng thái còi vào `window.__SIM_STATE__.audio`.
  - Toàn bộ mặt máy phải nằm gọn trong khung **`1366x768`** lẫn **`1920x1080`** (`0` tràn khung cuộn, `0` cắt nút, `0` che khuất phím cứng khi đóng Instructor Panel).
- **Lớp 2 — Màn hình hiển thị (Display Screen):**
  - Đặt `data-testid="lcd-screen"` trên phần tử màn hình chính (`Canvas 2D` / `SVG` / `WebGL`). Nếu dùng `WebGL`, BẮT BUỘC bật `preserveDrawingBuffer: true` để chụp ảnh màn hình không bị đen.
  - Chữ/số monospace kỹ thuật độ tương phản cao, kiểm soát chặt tọa độ dòng/cột để **tuyệt đối không đè chữ lên thanh hướng dẫn hoặc cắt chữ ở mép màn hình**.

## 3. Chuẩn Hiển thị & Đơn vị Hàng hải (IMO)
- Tọa độ địa lý: **`DD°MM.mmm' N/S`** (vĩ độ, đủ 2 chữ số độ & 2 chữ số phút nguyên, VD `20°45.120' N`) và **`DDD°MM.mmm' E/W`** (kinh độ, đủ 3 chữ số độ & 2 chữ số phút nguyên, VD `106°05.263' E`).
- Đơn vị bắt buộc: tốc độ **`kn`**, khoảng cách **`NM`**, hướng thật **`°T`** (`000°T`–`359°T`), thời gian **`UTC`**, mã **`MMSI`** đúng 9 chữ số.
- Bảng màu chuẩn **IMO** chuyển đổi tức thời: **`DAY`**, **`DUSK`**, **`NIGHT`** (`#05070a`, chữ đỏ/hổ phách dịu mắt).

## 4. Lõi NMEA 0183 (`src/sim/nmeaEngine.ts`) — 2 Chế độ Tự động Fallback & Cô lập Cổng Test
- Module `src/sim/nmeaEngine.ts` tách biệt khỏi UI:
  1. **Internal Sim (Mặc định):**
     - Mô phỏng động học tàu ta (`Ownship`: Lat, Lon, SOG, COG, HDG, ROT, Depth) và tối thiểu 3–6 tàu mục tiêu AIS/ARPA (`Target`: MMSI, Name, Lat, Lon, SOG, COG).
     - Tính vector **CPA (NM)** và **TCPA (phút)** theo công thức hàng hải thật.
     - Xuất câu NMEA 0183 có **Checksum XOR `*HH`** chuẩn 2 ký tự hex hoa (`$GPGGA`, `$GPRMC`, `$HEHDT`, `!AIVDM`, `$SDDBT` và các câu đặc thù thiết bị).
  2. **External Live NMEA (`ws://127.0.0.1:<wsPort>`):**
     - Đọc cổng WebSocket theo thứ tự ưu tiên: `new URLSearchParams(window.location.search).get('wsPort') || '8085'`. Mặc định kết nối **`ws://127.0.0.1:8085`** (cầu nối `nmea_bridge.js`), và khi chạy Playwright test song song sẽ nối vào `/?wsPort=<NMEA_WS_PORT>` riêng của dự án (`8101`/`8102`/`8103`) mà không đụng cổng.
     - **QUY ƯỚC PLAIN-TEXT:** Gửi/nhận chuỗi NMEA 0183 thuần từng dòng (`$...*HH` / `!...*HH`), **CẤM bọc JSON** (`JSON.parse`/`JSON.stringify`).
     - **CHỐNG LẶP GÓI TIN (NO ECHO):** Khi đang nhận câu NMEA từ WebSocket, CẤM gửi ngược (echo) lại chính câu vừa nhận lên WebSocket.
     - Nếu cầu nối chưa bật hoặc mất kết nối, **tự động fallback mượt về Internal Sim** sau 2 giây và báo trạng thái LED mà không ném Uncaught Error.

## 5. Instructor Panel (Bảng Giảng viên ẩn ở góc) — 2 Tab
- Đặt nút mở kín đáo (`data-testid="instructor-toggle"`), khi mở không che mất phím cần bấm của bài tập hoặc tự thu gọn gọn gàng trên màn `1366x768`, gồm 2 tab:
  1. **Tab 1 — Điều khiển Tình huống (`Scenario & Faults`):** Tình huống cắt mũi nguy hiểm (`CPA < 0.5 NM`, `TCPA < 10 min`), mất GPS Fix, nhiễu sóng/nước nông, chuyển nguồn NMEA (`Internal Sim` / `Live WebSocket`).
  2. **Tab 2 — Training Mode (`Bài tập Thực hành & Chấm điểm`):** Tối thiểu 2–3 bài tập thực tế, ghi mọi thao tác vào **`actionLog`**, chấm điểm tự động từng bước và trả kết quả **`PASS`** / **`FAIL`**.

## 6. Giao diện Tự động Hóa & Kiểm thử 6 Lớp (`window`)
- Luôn expose trên `window`:
  - **`window.__SIM_STATE__`**: BẮT BUỘC chứa tối thiểu:
    - `.training`: `{ active, scenarioId, score, status: 'IDLE' | 'RUNNING' | 'PASS' | 'FAIL', actionLog: [] }`
    - `.lastNmea`: `{ gga, rmc, hdt, aivdm, dbt, ... }`
    - `.targets`: danh sách mục tiêu kèm `{ mmsi, rangeNm, bearingDeg, cpaNm, tcpaMin }`
    - `.frameCount`: bộ đếm khung hình tăng liên tục
    - `.theme`: `'DAY' | 'DUSK' | 'NIGHT'`
    - `.ownship`: `{ lat, lon, sog, cog, hdg, depth, gpsFix }`
    - `.audio`: `{ alarmActive: boolean, muted: boolean, beepCount: number }`
  - **`window.__SIM_STEP__(deltaSeconds: number)`**: hàm tua nhanh thời gian mô phỏng **xác định (deterministic)** cập nhật ngay vị trí tàu, CPA/TCPA, câu NMEA và vẽ lại màn hình tức thời.
