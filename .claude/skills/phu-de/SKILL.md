---
name: phu-de
description: Làm phụ đề song ngữ cho video @haidangfire của anh Đăng ngay trong khung chat. Dùng khi anh gửi video hoặc file ghi âm và nói "làm phụ đề", "lồng tiếng", "ghép giọng", "chú thích", "dịch phụ đề"; hoặc khi anh nhắc "bàn dựng", "soát phụ đề", "thêm tiêu đề".
---

# Phụ đề và lồng tiếng trong chat (cách chính)

Anh thu giọng trong CapCut rồi gửi video (hoặc video + file ghi âm riêng). Em nghe, sửa chữ, ngắt câu, dịch, dựng, trả video. Xưng em, gọi anh. Không giọng AI, không giả giọng.

`L=lam-phu-de`, `PY=~/.cache/phu-de/v/bin/python`. Làm trong thư mục scratchpad.

1. `bash L/cai.sh` một lần mỗi phiên (tải khoảng 6 GB, 2–3 phút, chạy nền).
2. `PY L/nghe.py FILE tu.json` (chạy nền; mất khoảng 4 lần độ dài phần nói). Có file ghi âm riêng thì nghe file ghi âm.
   In hai bản nghe: V chuẩn hơn ở tiếng Việt thuần, C nghe được tiếng Anh nói chen. Có dòng CHÚ Ý thì nghe lại đoạn đó, không bỏ qua.
3. Đối chiếu V với C, xem vài khung hình (chữ trên màn hình tủ, tên thiết bị), rồi viết `cau.txt`, mỗi dòng `tiếng Việt | English`:
   - Giữ đúng lời anh nói, kể cả "ha", "nha", "thì"; bỏ tiếng ậm ừ và chữ nói lặp. Không thêm ý.
   - **Ngắt theo ý**: mỗi dòng trọn một cụm nghĩa. Ý ngắn 3–4 chữ cũng được, đoạn nói nhiều thì tới 8–9 chữ một hàng. Không cắt đôi từ ghép, tên thiết bị, số với đơn vị; không để "thì, là, và, của" lẻ cuối dòng.
   - **Tiếng Anh**: đủ mọi câu, tối đa khoảng 45 ký tự, đúng nghĩa kỹ thuật, tên nút giữ như trên thiết bị. Luôn 1 hàng, nhỏ hơn và nằm dưới tiếng Việt.
   - Từ hay nghe sai: "kẹt mạng" = cạc mạng, "hojiki latitu" = Hochiki Latitude, "cổ khóa" = ổ khóa, "modun" = module.
   - Số, mã, tên không chắc thì để theo máy nghe và liệt kê mốc giây cho anh, không đoán.
4. `PY L/dung.py VIDEO tu.json cau.txt RA.mp4 --thu` để xem mốc giây, câu quá dài và các dòng CHÚ Ý (sót lời). Câu 2 hàng bị xuống hàng giữa từ ghép thì tự đặt ` / ` ở chỗ muốn xuống, ví dụ `là hình ảnh trên / siêu âm Doppler màu`. Xong bỏ `--thu` để dựng.
   - Ghi âm riêng: `--giong FILE --tai GIÂY` (giây bắt đầu giọng), `--goc 0.35` là âm lượng tiếng gốc.
   - Tiêu đề góc trái trên: `--tieu-de "Dòng lớn|Dòng phụ|English"`. Chỉ thêm khi video chưa có.
   - Vị trí: mặc định giữa, phía dưới. Phụ đề che mặt hoặc che thiết bị thì đổi `--x`, `--y` (tỉ lệ 0–1, `--y` là đáy chữ Việt). Cỡ chữ Việt `--co 11`.
5. Trích vài khung hình để xem: chữ có che mặt không, có chồng phụ đề in sẵn của CapCut/TikTok không (có thì báo anh gửi bản chưa có phụ đề). Gửi video bằng SendUserFile kèm danh sách chỗ chưa chắc.
6. Anh báo sửa thì sửa `cau.txt` rồi dựng lại, không cần nghe lại.

Ảnh bìa, caption: theo skill `haidangfire`.

# Trang "Bàn dựng video" (cách phụ, anh thấy bất tiện hơn)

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
- Phụ đề ngắt theo ý; tiếng Anh nhỏ bằng 70% tiếng Việt và luôn 1 hàng.
- Soát chính tả, tên thiết bị, số; giữ nguyên lời anh nói. Không chắc thì hỏi.
- Đơn giản, như người thật làm. Không giọng AI, không khẩu hiệu bán hàng, không tự thêm cảnh báo an toàn. Theo skill `haidangfire`.
- Tiếng Anh: dịch đủ mọi câu, một dòng, đặt `en: true`.

## Sửa trang
Sửa trong `ban-dung/`, đăng lại `index.html`, `app.js`, `nghe.js` bằng `publish_files` (chế độ patch). KHÔNG xóa thư mục `m/`: đó là bộ nghe PhoWhisper-small, chỉ có trên trang, sát giới hạn 256 MiB. Dựng lại: tải `huuquyet/PhoWhisper-small` (bản quantized), cắt từng khúc 30 MB thành `enc0-2.bin`, `dec0-4.bin`; nén gzip `ort-wasm-simd-threaded.asyncify.wasm` của onnxruntime-web đi kèm transformers 4.3.2 thành `ort.bin`; kèm 5 file json cấu hình.
