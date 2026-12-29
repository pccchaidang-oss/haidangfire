---
name: phu-de
description: Làm việc với "Bàn dựng video" của anh Đăng trên Claude (lồng tiếng, phụ đề, tiêu đề cho video @haidangfire). Dùng khi anh nói "bàn dựng", "thêm tiêu đề", "soát phụ đề", "sửa phụ đề", "dịch phụ đề", hoặc báo đã gửi hình trong bàn dựng.
---

# Bàn dựng video

Trang: https://claude.ai/artifact/LAaUbk2obggSSRfzLc8sgv (slug `9b33f56c-d96b-479f-9ec1-5358fe50b67b`). Mã nguồn: `ban-dung/`. Xưng em, gọi anh.

Anh mở video, tự thu giọng, kéo thả, tạo phụ đề, xuất file ngay trên trang. Claude đọc và sửa chữ qua cơ sở dữ liệu của trang; trang đang mở tự cập nhật, anh bấm Hoàn tác được. Video và giọng thu nằm trên máy anh, Claude không đọc được.

## Đọc
`db_list` tập `duan`, lấy bản có `at` mới nhất (hoặc đúng `name` anh nói). Có `anh` thì xem hình bằng `read_asset` (12 hình trong video, có mốc giây). Có `nen` thì `nen.id` là khung hình sạch cỡ 1080 anh chọn làm nền ảnh bìa, `nen.t` là giây; làm ảnh bìa theo skill `haidangfire`. `mic` ghi lỗi micro gần nhất nếu có.

`S` gồm:
- `subs`: `{id, a, b, vi, en, x?, y?}`. `a`, `b` là giây. `x` là tâm khung, `y` là mép dưới khung Việt, tính theo tỉ lệ 0–1.
- `titles`: `{id, a, b, l1, l2, l3, sig, x, y}`. `l1` tên thiết bị, `l2` câu hỏi "… làm sao?", `l3` tiếng Anh có "?", `sig` kèm @haidangfire. Vị trí mặc định x 0.0417, y 0.1052.
- `clips`: các đoạn giọng. `en`: có hiện tiếng Anh không. `x`, `y`: vị trí phụ đề chung. `size`: cỡ chữ phụ đề, anh dùng 11. `bg`: nền mờ sau chữ (mặc định tắt, giống CapCut của anh). Câu có `ngo: true` là Claude trên trang chưa chắc, cần soát kỹ.

## Ghi
1. Đọc lại ngay trước khi ghi, lấy `version`.
2. `db_write` với `op: "merge"`, `ifVersion`, dữ liệu `{by: "claude", rev: <chuỗi mới>, note: "<một câu báo anh>", S: {<chỉ phần sửa, ví dụ titles>}}`. `subs` và `titles` phải ghi đủ cả danh sách, giữ nguyên `id`. Không sửa `clips` trừ khi anh nhờ.
3. Thiếu `rev` mới thì trang không nhận.

## Nội dung
- Trang có khung chat "Nhờ Claude": Claude trong trang sửa thẳng phụ đề, tiêu đề, giọng. Claude đó không thấy cuộc trò chuyện bên ngoài. Ảnh bìa làm ở khung chat ngoài, sau khi anh bấm "Gửi hình cho ảnh bìa" (trong Nhờ Claude).
- Trang tự nhờ Claude soát ngay sau khi tạo phụ đề (kèm 4 hình trong video, danh sách từ hay dùng, chỗ anh từng sửa tay). Máy nghe hay sai từ tiếng Anh: "kẹt mạng" = cạc mạng, "hojiki latitu" = Hochiki Latitude.
- Tiêu đề: `l1` Lora 66 (có thể có \n), `l2` Inter 40, `l3` tiếng Anh Inter nghiêng 33, góc trái trên; `size` là hệ số 0.6–1.6.
- Phụ đề Việt tối đa 6 chữ một hàng (trang tự xuống hàng nếu dài hơn).
- Soát chính tả, tên thiết bị, số; giữ nguyên lời anh nói. Không chắc thì hỏi.
- Đơn giản, như người thật làm. Không giọng AI, không khẩu hiệu bán hàng, không tự thêm cảnh báo an toàn. Theo skill `haidangfire`.
- Tiếng Anh: dịch đủ mọi câu, một dòng, đặt `en: true`.

## Sửa trang
Sửa trong `ban-dung/`, đăng lại `index.html`, `app.js`, `nghe.js` bằng `publish_files` (chế độ patch). KHÔNG xóa thư mục `m/`: đó là bộ nghe PhoWhisper-small, chỉ có trên trang, sát giới hạn 256 MiB. Dựng lại: tải `huuquyet/PhoWhisper-small` (bản quantized), cắt từng khúc 30 MB thành `enc0-2.bin`, `dec0-4.bin`; nén gzip `ort-wasm-simd-threaded.asyncify.wasm` của onnxruntime-web đi kèm transformers 4.3.2 thành `ort.bin`; kèm 5 file json cấu hình.
