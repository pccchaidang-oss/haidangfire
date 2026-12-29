# haidangfire

## lam-phu-de – Làm phụ đề ngay trong khung chat (cách chính)

Gửi video cho Claude -> nói "làm phụ đề" -> nhận video có phụ đề Việt và Anh. Quy trình: `.claude/skills/phu-de/SKILL.md`.

## phu-de – Lồng tiếng và phụ đề

App chạy trên trình duyệt, chỉ một file `phu-de/index.html`. Mở bằng Chrome hoặc Edge trên máy tính.

Mở video -> Thu từ vị trí này (nếu lồng tiếng) -> Tạo phụ đề tự động -> soát chữ -> Chép phụ đề cho Claude -> dán kết quả, Áp dụng -> Xuất video

- Video xử lý trên máy, không gửi lên mạng. Cần mạng để tải thư viện, font và bộ nghe tiếng Việt PhoWhisper (khoảng 250 MB, lần đầu).
- Phụ đề chỉ có một kiểu, sửa ở hằng số `STYLE` trong file.

## ban-dung – Bàn dựng video trong Claude

Trang trong Claude: thu giọng, kéo thả, cắt, phụ đề tự động, tiêu đề, xuất MP4. Cách dùng và cách sửa: `.claude/skills/phu-de/SKILL.md`.
