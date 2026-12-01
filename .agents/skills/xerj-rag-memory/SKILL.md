---
name: xerj-rag-memory
description: Tra cứu tài liệu PDF/Markdown/Log ngữ nghĩa lai (BM25 + Vector) và lưu trữ Sổ tay Kinh nghiệm Liên Dự Án hoàn toàn offline bằng động cơ Rust xerj.exe trên Z:\AI_System.
---

# XERJ HYBRID SEARCH & AGENT MEMORY SKILL (OFFLINE LOCAL)

Sử dụng công cụ `xerj` (`Z:\AI_System\tools_cache\npm-global\xerj.exe`, đã có sẵn trong `PATH` với `XERJ_DISABLE_FEEDBACK=true` bảo mật 100% cục bộ) khi cần đánh chỉ mục và tìm kiếm ngữ nghĩa trên kho PDF/Markdown/Code/Log lớn hoặc lưu/truy xuất kinh nghiệm kỹ thuật mà không làm phình cửa sổ ngữ cảnh.

## 1. Khởi chạy Trạm XERJ Cục bộ (Chỉ lắng nghe `127.0.0.1`)
- Khởi chạy nền kho dữ liệu chung của hệ thống (nằm ngoài `workspace\` để không bị quét nhầm):
  ```powershell
  xerj --detach --insecure --disable-feedback --data-dir "Z:\AI_System\data\xerj"
  ```
- Mặc định dùng `--embed-mode lexical` (0 tải mạng, tức thì). Khi xây dựng ứng dụng RAG chuyên sâu tiếng Việt/đa ngôn ngữ, có thể dùng `--embed-mode neural` (BERT cục bộ) hoặc nối `--embed-mode proxy` qua Ollama Local (`http://127.0.0.1:11434/v1`).

## 2. Lập chỉ mục & Tìm kiếm Tài liệu / Mã nguồn Không Tốn Token
- Lập chỉ mục tự động một thư mục tài liệu (`docs/`, `donor_repos/<ten>`):
  ```powershell
  xerj autoindex "<duong-dan-thu-muc>" --prefix "<ten-kho>" --disable-feedback
  ```
- Xem bản đồ dữ liệu đã lập chỉ mục:
  ```powershell
  xerj autoindex map --disable-feedback
  ```
- Tìm kiếm kết hợp BM25 + Vector (lọc kết quả ngắn gọn tại biên trước khi đưa vào ngữ cảnh theo nguyên lý Code-Execution MCP):
  - Qua CLI hoặc REST API tương thích Elasticsearch trên cổng cục bộ (`POST /<index>/_search`).

## 3. Ranh giới Cô lập Bắt buộc
- Trong **Pha 3 (`@qa-runner`)** và **Pha 4 (`@auditor`)**: CẤM dùng `xerj` để truy vấn mã nguồn `src/` của dự án đang kiểm định.
- Luôn giữ biến môi trường `XERJ_DISABLE_FEEDBACK=true` (đã nạp sẵn trong `scripts\z_env.cmd`).
