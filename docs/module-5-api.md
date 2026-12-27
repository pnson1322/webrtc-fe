# Module 5: Hồ sơ và Cài đặt

Module 5 có 4 màn: Trang cá nhân, Cài đặt, Chỉnh sửa hồ sơ và Người đã chặn. Tài liệu này ghi lại phần nào đã gọi API, API nào còn thiếu, các quyết định đã chốt và việc cần làm trước khi phát hành.

[Swagger](https://webrtc.nguyenhuy.id.vn/docs#/) · [OpenAPI JSON](https://webrtc.nguyenhuy.id.vn/docs-json) · [Figma Module 5](https://www.figma.com/design/0r0NgKHjmxTy9uHfdEWM0E/WebRTC-Mobile-App-%E2%80%93-Prototype?node-id=11-163)

Đối chiếu với Swagger live ngày 17/12/2026. Phần ảnh đại diện đối chiếu lại ngày 27/12/2026.

## Trước khi phát hành

- [ ] **Xác thực 2 lớp:** dòng này luôn hiện "Đang bật" dù server chưa có chức năng. Nối API hoặc ẩn dòng này.
- [ ] **Quyền riêng tư:** ba công tắc chỉ lưu trên máy. Tắt "Cho phép tìm tôi" thì người khác vẫn tìm thấy. Nối API hoặc ẩn nhóm này.
- [ ] **Giới hạn đổi username và đổi email:** hai dòng hướng dẫn trong Chỉnh sửa hồ sơ nói về chức năng chưa có. Nối API hoặc bỏ hai dòng này.
- [ ] **`expo-asset`:** `expo-doctor` báo thiếu gói này, là peer dependency của `expo-audio`. App có thể crash ngoài Expo Go. Chạy `npx expo install expo-asset`.
- [ ] Chạy checklist ở cuối tài liệu trên điện thoại với server thật.

## Đã gọi API

| Màn | Chức năng | API |
| --- | --- | --- |
| Trang cá nhân | Họ tên, username, email, số điện thoại | `GET /api/users/me`, gọi khi đăng nhập và khi khôi phục phiên |
| Chỉnh sửa hồ sơ | Lưu họ tên, username | `PATCH /api/users/me` |
| Trang cá nhân, Chỉnh sửa hồ sơ, Thiết lập hồ sơ | Ảnh đại diện: hiện, đổi, xóa | Đọc `avatarUrl` trong `GET /api/users/me`. Đổi bằng `PUT /api/users/me/avatar` (multipart, trường `file`, JPEG 400 × 400). Xóa bằng `DELETE /api/users/me/avatar` |
| Cài đặt | Số người đã chặn | `GET /api/blocks?page=1&limit=1`, đọc `meta.pagination.total` |
| Cài đặt | Đăng xuất | `POST /api/auth/sign-out` |
| Người đã chặn | Danh sách, kèm ảnh đại diện | `GET /api/blocks` |
| Người đã chặn | Bỏ chặn | `DELETE /api/blocks/{userId}` |
| Module 4 sẽ dùng | Chặn | `PUT /api/blocks/{userId}`, đã viết sẵn trong `contactService.block` |

Module 5 không dùng WebSocket.

## API còn thiếu

Tên endpoint và tên trường trong cột "Cần thêm" là gợi ý, chưa thống nhất với backend.

| Ưu tiên | Màn | Phần trên giao diện | Cần thêm | App đang làm gì |
| --- | --- | --- | --- | --- |
| 1 | Trang cá nhân | "Xác thực 2 lớp: Đang bật" | Xem trạng thái, bật/tắt, và bước nhập mã khi đăng nhập | Chữ tĩnh |
| 1 | Cài đặt | Cho phép tìm tôi, Hiện trạng thái online, Thông báo đã xem | `GET` và `PATCH /api/users/me/settings`. Server phải áp dụng các lựa chọn này | Lưu trên máy |
| 2 | Trang cá nhân, Chỉnh sửa hồ sơ | Giới thiệu, tối đa 120 ký tự | Trường `bio` trong `GET` và `PATCH /api/users/me` | Lưu trên máy, người khác không thấy |
| 2 | Người đã chặn | "Đã chặn 12/10/2026" | Trường `blockedAt` trong `GET /api/blocks` | Hiện ngày nếu chặn từ máy này, còn lại hiện `@username` |
| 3 | Cài đặt | Tin nhắn mới, Cuộc gọi đến, Xem trước nội dung | Đăng ký và xóa token thiết bị để nhận push, kèm các tùy chọn này | Lưu trên máy, chưa có push |
| 4 | Trang cá nhân | "Đang hoạt động" | API hoặc event báo online/offline | Luôn coi mình là online, trừ khi tắt Hiện trạng thái online |
| 4 | Chỉnh sửa hồ sơ | "Chỉ đổi được 1 lần mỗi 30 ngày" | Server chặn đổi quá sớm và trả ngày được đổi tiếp | Chữ tĩnh |
| 4 | Chỉnh sửa hồ sơ | "Đổi email trong Cài đặt › Tài khoản" | Gửi mã tới email mới và xác nhận. Figma cũng chưa có màn đổi email | Chữ tĩnh |

Số thứ tự ưu tiên là đề xuất: mức 1 khiến người dùng tưởng mình được bảo vệ, mức 2 chủ yếu là thêm trường vào API có sẵn, mức 3 cần cho cuộc gọi đến khi app đang đóng.

### Chưa xong nhưng không cần API

- **Chỉ dùng HD khi có Wi-Fi:** lựa chọn đã được lưu, nhưng code gọi video của Module 3 chưa đọc `hdOnWifiOnly`.
- **Sửa số điện thoại:** `PATCH /api/users/me` đã nhận `phone`, nhưng Figma không có ô nhập.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Phần chưa có API vẫn làm theo Figma và không ghi trên giao diện rằng đó là bản thử. | Yêu cầu của dự án. Những chỗ này được theo dõi trong tài liệu này. |
| Ảnh đại diện và giới thiệu lưu bằng AsyncStorage, tách theo từng tài khoản. | `UserProfileDto` chưa có hai trường này. |
| Ảnh được cắt vuông, thu về 400 × 400 và lưu dạng JPEG base64. Thêm `expo-image-manipulator`. | Ảnh đủ nhỏ để lưu trong AsyncStorage và chạy được trên cả web. |
| Màn Thiết lập hồ sơ của Module 1 dùng chung `useProfile` và `pickAvatar`. Giới thiệu giảm từ 160 xuống 120 ký tự. | Ảnh và giới thiệu nhập lúc đăng ký sẽ hiện ở Trang cá nhân. Giới hạn 120 lấy từ Figma. |
| Không tạo ngày chặn giả khi không biết ngày. | API không trả ngày chặn. Ngày chặn lấy theo đồng hồ của máy lúc gọi `contactService.block`. |
| "Xem trước nội dung" và "Chỉ dùng HD khi có Wi-Fi" mặc định tắt. | Theo Figma. Máy đã lưu cài đặt cũ giữ nguyên lựa chọn cũ. |
| Thanh tab, avatar, công tắc và `SegmentedControl` dùng chung được chỉnh theo Figma. | Thay đổi này áp dụng cho mọi màn dùng các component đó. Kiểu nền lime của `SegmentedControl` chỉ bật khi truyền `variant="lime"`. |
| Nút Lưu mờ đi khi chưa có thay đổi hoặc dữ liệu chưa hợp lệ. | Tránh gửi request thừa. Figma chỉ vẽ trạng thái bấm được. |

## Phối hợp với Module 4

"Bạn bè của tôi" và "Chặn người dùng khác" đều mở `/contacts`. Module 4 cần thêm nút Chặn cho từng người trong Danh bạ và Tìm kiếm. Cho tới lúc đó, người dùng chưa chặn được ai từ trong app.

```ts
import { contactService } from '@/services/contact';

await contactService.block(userId); // userId là UUID từ API
await contactService.unblock(userId);
```

- Chặn sẽ hủy kết bạn và lời mời giữa hai người. Bỏ chặn không khôi phục lại. Nên hỏi xác nhận trước khi chặn và tải lại danh sách bạn bè sau đó.
- Cả hai hàm throw khi có lỗi.
- Màn Người đã chặn và số đếm trong Cài đặt tự tải lại mỗi lần mở.
- `listFriends`, `listRequests`, `searchUsers`, `sendRequest` và `respondRequest` vẫn trả lỗi `NotImplemented`, chờ Module 4 triển khai.

## File chính

| File | Nội dung |
| --- | --- |
| `src/features/settings/*-screen.tsx` | 4 màn |
| `src/features/settings/settings-layout.tsx` | Header, thẻ và dòng dùng chung |
| `src/features/settings/use-profile.ts` | Ghép hồ sơ từ API với giới thiệu lưu trên máy. Ở chế độ demo, ảnh cũng lưu trên máy |
| `src/features/settings/pick-avatar.ts` | Chọn, cắt và thu nhỏ ảnh |
| `src/services/api-auth-service.ts` | `setAvatar`: upload hoặc xóa ảnh, rồi lưu `avatarUrl` mới vào phiên |
| `src/features/settings/settings-store.ts` | Các công tắc và chất lượng video |
| `src/services/contact.ts` | Danh sách chặn, chặn, bỏ chặn và ngày chặn |
| `assets/settings/` | Icon tải từ Figma |

## Đã kiểm tra

- Typecheck và lint pass. Đã đóng gói được web, Android và iOS, trước đợt chỉnh giao diện cuối theo Figma.
- Đã chạy trên web ở chế độ demo: đổi ảnh và giới thiệu, tải lại trang, bỏ chặn, danh sách trống.
- Đã chạy trên web với backend giả viết theo Swagger: trùng username, 52 người bị chặn qua hai trang, lỗi 500 rồi thử lại, làm mới token khi gặp 401, bỏ chặn, đăng xuất.
- Đã chạy trên web với backend giả có API ảnh: upload ảnh, mở lại app và đăng nhập lại vẫn thấy ảnh, lỗi 413 hiện thông báo, xóa ảnh, ảnh trong danh sách chặn.
- Đã so ảnh chụp 4 màn trên web với Figma ở kích thước 390 × 844.

Chưa chạy với server thật và chưa chạy trên điện thoại.

## Checklist trên điện thoại

Chạy `npm ci` và tạo lại development build, vì `expo-image-manipulator` có code native.

| Màn | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| Chỉnh sửa hồ sơ | Đổi họ tên và username, bấm Lưu, rồi mở lại app | Thông tin mới vẫn còn |
| Chỉnh sửa hồ sơ | Nhập username đã có người dùng | Báo lỗi ngay dưới ô username |
| Chỉnh sửa hồ sơ | Chụp ảnh, chọn ảnh từ thư viện, từ chối quyền camera, rồi xóa ảnh | Ảnh vuông, vẫn còn sau khi mở lại app và hiện ở máy khác khi đăng nhập cùng tài khoản. Từ chối quyền thì có thông báo |
| Chỉnh sửa hồ sơ | Mở bàn phím ở ô Giới thiệu | Ô nhập không bị bàn phím che |
| Cài đặt | Đổi từng công tắc và chất lượng video, rồi mở lại app | Lựa chọn được giữ |
| Người đã chặn | Chặn một tài khoản thử qua Swagger, mở màn này, rồi bấm Bỏ chặn | Người đó hiện kèm `@username`, rồi biến mất. Số đếm trong Cài đặt giảm |
| Người đã chặn | Tắt mạng rồi mở màn | Hiện lỗi và nút Thử lại |
| Cài đặt | Đăng xuất, rồi đăng nhập tài khoản khác | Không thấy ảnh và giới thiệu của tài khoản trước |
| Thiết lập hồ sơ | Đăng ký tài khoản mới, chọn ảnh, bấm tiếp tục | Ảnh hiện ở Trang cá nhân |
