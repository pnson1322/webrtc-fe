# Module 1 và backend WebRTC

Swagger live có 6 endpoint xác thực và 2 endpoint hồ sơ dùng cho Module 1. Máy chủ còn cung cấp API chat, nhóm, gọi và hai namespace Socket.IO `/chat`, `/calls`. [Swagger](https://webrtc.nguyenhuy.id.vn/docs#/) · [OpenAPI JSON](https://webrtc.nguyenhuy.id.vn/docs-json) · [Figma Module 1](https://www.figma.com/design/0r0NgKHjmxTy9uHfdEWM0E/WebRTC-Mobile-App-%E2%80%93-Prototype?node-id=7-39)

## Đối chiếu Swagger ngày 15/12/2026

So với file `openapi.json` đã gửi ban đầu, số thao tác REST tăng từ 19 lên 31. Sáu endpoint xác thực và hai endpoint hồ sơ của Module 1 giữ nguyên đường dẫn, dữ liệu gửi và phản hồi được mô tả. [Swagger live](https://webrtc.nguyenhuy.id.vn/docs#/)

| Nhóm | Thao tác mới so với file ban đầu |
| --- | --- |
| Chat | 3 GET cho danh sách cuộc trò chuyện và lịch sử tin nhắn 1:1 hoặc nhóm. |
| Nhóm | 7 thao tác cho tạo, xem, đổi tên, xóa nhóm, thêm thành viên và xóa thành viên hoặc rời nhóm. |
| Cuộc gọi | 2 GET cho cấu hình STUN/TURN và cuộc gọi đang chạy của một nhóm. |

## Mở bản test

Đặt các giá trị sau trong `.env.local` hoặc `.env`. Dùng tên máy chủ gốc vì code đã thêm `/api` vào đường dẫn REST.

```dotenv
EXPO_PUBLIC_API_URL=https://webrtc.nguyenhuy.id.vn
EXPO_PUBLIC_WEB_API_PROXY=1
```

**Web** — Chạy `npx expo start --localhost --port 8083` rồi mở [màn Đăng nhập](http://localhost:8083/login). Metro chuyển tiếp request REST cùng origin lên backend. Tùy chọn này chỉ áp dụng cho Expo web development trên localhost. Trong lần đối chiếu live, backend trả `404` cho CORS preflight từ localhost. Bản web triển khai cần backend cho phép origin của bản đó hoặc reverse proxy ở môi trường triển khai.

**Android/iOS** — Chạy ứng dụng bằng development build tương thích SDK 58. Native gọi trực tiếp host HTTPS và yêu cầu quyền hệ điều hành ở bước thiết lập. Kiểm tra hộp thoại camera, micrô và thông báo trên thiết bị thật.

Expo Go trên Android vẫn dùng được quyền cho thông báo cục bộ. Khi mở màn Cấp quyền, Expo Go có thể cảnh báo về giới hạn push từ xa. Dùng development build để thử push từ xa khi backend có đăng ký token thiết bị. [Expo Notifications SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/)

**Demo** — Để trống `EXPO_PUBLIC_API_URL` và `API_URL` trong cấu hình đang được dùng, rồi khởi động lại Expo. OTP thử là `123456`. Khi đã vào app ở demo, dùng **Cá nhân → Cài đặt → Đăng xuất** để bắt đầu lại từ màn Đăng nhập.

## Checklist manual

Dùng một hộp thư thử mà bạn có quyền nhận OTP. Dùng email và username mới để thử Đăng ký, và một tài khoản đã xác minh để thử Đăng nhập.

| Màn                | Thao tác                                                                                                                                                                       | Kết quả mong đợi                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đăng nhập          | Thử mật khẩu sai, rồi đăng nhập bằng email đã xác minh. Đăng xuất, sau đó thử email chưa xác minh. Thử chọn Số điện thoại và Google ở chế độ API hoặc thử hai luồng đó ở demo. | Sai mật khẩu hiển thị lỗi. Email đã xác minh đi tới cấp quyền, email chưa xác minh đi tới OTP. Demo số điện thoại và Google đi qua OTP mẫu.                          |
| Đăng ký            | Kiểm tra placeholder ở Tên hiển thị, Tên người dùng và Số điện thoại. Nhập email sai, username có dấu hoặc số điện thoại bắt đầu bằng `+84`, rồi bấm Tạo tài khoản. Sửa từng trường, thử email trùng, rồi dùng email mới để tiếp tục. | `Nguyễn Văn A`, `minh_01` và `090 123 4567` hiện trong các ô còn trống. Lỗi hiện ở trường tương ứng. Tài khoản mới chuyển sang OTP. |
| Xác thực OTP       | Nhập mã sai, thử gửi lại khi nút mở, sau đó nhập mã nhận được qua email hoặc `123456` ở demo.                                                                                  | Mã sai giữ người dùng trên màn OTP. Gửi lại thành công hiển thị thông báo. Mã hợp lệ chuyển sang Thiết lập hồ sơ.                                                    |
| Quên mật khẩu      | Chọn Email hoặc Số điện thoại, điền dữ liệu thử rồi chọn Gửi mã xác nhận.                                                                                                      | Chuyển sang Đặt lại mật khẩu. Đây là luồng mô phỏng, kể cả khi đang kết nối backend.                                                                                 |
| Đặt lại mật khẩu   | Thử OTP sai hoặc mật khẩu xác nhận khác nhau. Sau đó dùng `123456` và mật khẩu thử đủ các tiêu chí trên màn.                                                                   | Hiển thị lỗi hoặc chặn gửi khi dữ liệu sai. Thành công quay về Đăng nhập. Mật khẩu backend giữ nguyên.                                                               |
| Thiết lập hồ sơ    | Đổi họ tên và username, chọn ảnh để xem trước rồi bấm Tiếp tục. Ở lượt khác, chọn Để sau.                                                                                      | API lưu họ tên và username, tab Cá nhân hiển thị dữ liệu đã lưu. Ảnh chỉ hiện xem trước. Để sau giữ hồ sơ hiện có.                                                   |
| Yêu cầu cấp quyền  | Cho phép từng quyền, nhất là Camera và Micro, rồi chọn Bắt đầu sử dụng. Thử cấp quyền Thông báo qua nút riêng.                                                                 | Các mục được cấp hiện dấu tích. App vào Trò chuyện và giữ nền tối suốt lúc chuyển màn. Mục Thông báo xác nhận quyền hệ điều hành. |
| Quyền bị từ chối   | Từ chối Camera hoặc Micro trong chế độ API. Trong demo, nhấn giữ nút Cho phép Microphone. Thử nút Mở Cài đặt và Để sau.                                                        | App hiển thị hướng dẫn theo quyền bị từ chối. Native mở Cài đặt ứng dụng, web hướng dẫn mở quyền của trang. Để sau vào Trò chuyện.                                   |
| Phiên và đăng xuất | Mở lại app sau khi đăng nhập, thử Đăng xuất trong Cài đặt và thử truy cập /chats khi đã đăng xuất.                                                                             | Native khôi phục phiên API hợp lệ. Web yêu cầu đăng nhập lại sau khi tải lại vì token API lưu trong bộ nhớ. Đăng xuất thu hồi refresh token và chuyển về Đăng nhập với nền tối. |

Username dùng 3–30 ký tự, bắt đầu bằng chữ cái không dấu và chỉ gồm chữ không dấu, số, `_` hoặc `.`. App bỏ `@` ở đầu và chuyển thành chữ thường trước khi gửi. Số điện thoại là tùy chọn. Sau khi bỏ khoảng trắng và dấu gạch ngang, số điện thoại phải có 10–12 chữ số và bắt đầu bằng `0`.

Khi test form, sửa ô đang báo lỗi và kiểm tra lỗi cập nhật theo dữ liệu mới. Với lỗi trả về từ lần gửi trước, thử sửa dữ liệu hoặc gửi lại. Bấm **Tiếp tục với Google** trong chế độ API và kiểm tra thông báo tự ẩn sau 5 giây. Thông báo gửi lại OTP cũng tự ẩn sau 5 giây.

## Phiên dùng chung cho REST và Socket.IO

`authenticatedApiClient` gọi REST có Bearer token. Khi backend báo `401`, client lấy token mới và thử lại request một lần. Hai namespace dùng `createAuthenticatedSocket('/chat')` hoặc `createAuthenticatedSocket('/calls')`. Feature đăng ký listener rồi gọi `connect()`, và gọi `dispose()` lúc rời màn hoặc kết thúc vòng đời client.

`connect_error` với message `unauthorized` dùng cùng cơ chế refresh của REST. Các request hoặc socket cùng bị từ chối ở một phiên bản token chia sẻ kết quả refresh, kể cả khi backend trả lại cùng chuỗi access token. Khi refresh bị từ chối hoặc đăng xuất thành công, app xóa phiên và đóng các socket thuộc phiên đó. Riêng `session:replaced` kết thúc socket `/calls` trên máy cũ, còn phiên REST và socket chat tiếp tục hoạt động.

Adapter cung cấp kết nối và xác thực cho Module 2 và 3. Hai module đó sẽ quyết định lúc mở socket, xử lý event nghiệp vụ và tải bù dữ liệu sau reconnect.

## Kết quả kiểm tra

- Ngày 15/12/2026, đã chạy lại cả tám màn demo trên web, gồm chọn ảnh xem trước, từ chối quyền và đặt lại mật khẩu. Form Đăng ký demo cũng được kiểm tra ở chiều rộng 320 px.
- Chạy lại luồng API trên web với backend thử nghiệm theo OpenAPI, gồm placeholder Đăng ký, cảnh báo Google, OTP, lưu hồ sơ, xoay vòng token và đăng xuất.
- Kiểm thử Socket.IO dùng máy chủ cục bộ. Hai namespace và các request REST đồng thời chỉ xoay vòng token một lần. Đã kiểm tra cả trường hợp token mới có cùng chuỗi access token và trường hợp refresh bị từ chối.
- Đã mở Đăng nhập ở chế độ API live và xác nhận request qua proxy tới `GET /api/users/me` trả `401` khi thiếu token.
- Đã xác nhận API live trả `400` cùng `details` cho dữ liệu đăng ký sai. Trên web với backend thử nghiệm, lỗi `400` và `409` hiển thị tại trường tương ứng. Nền giữ màu `#0B0C10` khi đi từ Cấp quyền vào Trò chuyện và từ Đăng xuất về Đăng nhập. Hai lần chuyển màn trên thiết bị thật cần kiểm tra theo checklist.
- Lint, typecheck và xuất bundle web, Android, iOS đều pass. Email OTP từ máy chủ live và các hộp thoại quyền trên thiết bị thật nằm trong checklist manual.

## API hoặc dữ liệu còn thiếu

| Màn               | Đang dùng                                                                                                  | Còn chờ                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Đăng nhập         | `POST /api/auth/sign-in`, `GET /api/users/me`                                                              | Đăng nhập số điện thoại, Google OAuth và OTP riêng nếu sản phẩm yêu cầu OTP sau mỗi lần đăng nhập. |
| Đăng ký           | `POST /api/auth/register` qua email. API yêu cầu họ tên và username ngay ở bước này.                       | Đăng ký qua SMS, link điều khoản thật và ghi nhận phiên bản đồng ý nếu sản phẩm yêu cầu.           |
| Xác thực OTP      | `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`. Đồng hồ gửi lại 45 giây nằm ở client. | SMS OTP, xác thực qua link email, TTL và thời điểm gửi lại từ server.                              |
| Quên mật khẩu     | Adapter demo cho email và số điện thoại. Mã demo hiệu lực 5 phút.                                          | Endpoint bắt đầu khôi phục và cơ chế gửi thực qua email/SMS.                                       |
| Đặt lại mật khẩu  | Xác minh mã demo và kiểm tra mật khẩu trên app.                                                            | Endpoint xác minh mã khôi phục và đặt mật khẩu mới.                                                |
| Thiết lập hồ sơ   | `PATCH /api/users/me` lưu họ tên và username. Giới thiệu lưu trong hồ sơ demo.                             | Upload ảnh đại diện, `avatarUrl`, trường giới thiệu và cờ hoàn tất onboarding giữa các thiết bị.   |
| Yêu cầu cấp quyền | API quyền hệ điều hành trong chế độ backend.                                                               | Đăng ký và thu hồi token thiết bị để nhận push, gồm cuộc gọi khi màn hình khóa.                    |
| Quyền bị từ chối  | Trạng thái cục bộ và hướng dẫn mở Cài đặt.                                                                 | Xử lý trên thiết bị.                                                                               |
| Phiên web         | `POST /api/auth/refresh`, `POST /api/auth/sign-out`                                                        | Cơ chế phiên bền vững do backend cấp nếu sản phẩm cần giữ đăng nhập qua lần tải lại trang.         |
