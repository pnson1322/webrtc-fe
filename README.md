# WebRTC Mobile

Khung phát triển ứng dụng nhắn tin và gọi thoại/video. Repo dùng Expo SDK 58, React Native, TypeScript strict và Expo Router.

## Chạy dự án

```sh
npm ci
npx expo start
```

Nhấn `w` để mở bản web hoặc quét mã QR bằng Expo Go tương thích SDK 58.

```sh
npx expo lint
npx tsc --noEmit
npm run format
```

Expo tạo kiểu route trong `.expo/types/` khi khởi động. Chạy lại Expo sau khi thêm route nếu TypeScript còn dùng danh sách cũ.

## Kết nối backend

Sao chép `.env.example` sang `.env`, đặt `EXPO_PUBLIC_API_URL` bằng địa chỉ gốc của backend và khởi động lại Expo. Ví dụ, với endpoint `https://api.example.com/api/auth/sign-in`, hãy đặt `EXPO_PUBLIC_API_URL=https://api.example.com`. Các đường dẫn trong code đã có tiền tố `/api`. Khi chạy web, backend cần cho phép origin của Expo qua CORS. Khi chạy trên thiết bị, dùng địa chỉ mà thiết bị có thể truy cập.

Expo đưa `EXPO_PUBLIC_API_URL` vào bundle web và native. `app.config.ts` cũng ghi URL vào `extra` và nhận `API_URL` cũ làm giá trị dự phòng. `SIGNALING_URL` và `TURN_URL` vẫn được đọc qua `extra`. Giữ bí mật và token phía máy chủ ngoài các biến cấu hình được đóng gói vào ứng dụng. Khi URL API trống, app chạy chế độ mock. Để test với backend hiện tại trên Expo web localhost, dùng `EXPO_PUBLIC_API_URL=https://webrtc.nguyenhuy.id.vn` và `EXPO_PUBLIC_WEB_API_PROXY=1`.

Chế độ API dùng đăng nhập email, đăng ký, xác minh và gửi lại mã email, lấy và cập nhật hồ sơ, refresh và đăng xuất. `auth-api.ts` khai báo hợp đồng từng endpoint. `api-auth-service.ts` quản lý phiên, lưu token mới sau khi refresh và thử lại một lần với request hồ sơ bị 401. Native giữ phiên API bằng SecureStore. Web chỉ giữ token API trong bộ nhớ nên cần đăng nhập lại sau khi tải lại trang.

Xem [checklist test manual và bảng API còn thiếu](docs/module-1-api.md).

## Firebase cho Android

`google-services.json` không nằm trong Git. Tải file từ Firebase Console (app `com.webrtcfe.app`) và đặt ở thư mục gốc để build trên máy. File chỉ cần khi build Android, không cần khi chạy `npx expo start`.

EAS Build không nhận file bị gitignore. Người có quyền trên project EAS chạy lệnh sau một lần cho mỗi môi trường `development`, `preview` và `production`:

```bash
npx eas-cli@latest env:set preview --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility sensitive
```

## Thử luồng mock

1. Đăng nhập bằng email hoặc số điện thoại bất kỳ và mật khẩu từ 8 ký tự. Có thể thử Đăng ký (nhập lại mật khẩu và chọn đồng ý) hoặc Tiếp tục với Google để vào cùng luồng OTP.
2. Điền `123456` ở màn Xác thực OTP. Chọn tên hiển thị ở Thiết lập hồ sơ.
3. Chọn **Bắt đầu sử dụng** để vào Trò chuyện. Nhấn giữ **Cho phép Microphone** để thử màn Quyền bị từ chối, rồi chọn **Để sau** để tiếp tục.
4. Từ Trò chuyện, mở hội thoại Lan Anh hoặc Nhóm Dự án Q4. Tab Cuộc gọi có các điểm vào mô phỏng cuộc gọi đi, đến và nhóm. Các màn gọi mở toàn màn hình.
5. Vào **Cá nhân → Cài đặt → Đăng xuất** để quay lại Đăng nhập. Có thể mở `/dev/components` trước khi đăng nhập để xem bộ component.
6. Ở Đăng nhập, chọn **Quên mật khẩu? → Gửi mã xác nhận**. Nhập OTP `123456` và mật khẩu thử có chữ hoa, chữ thường, cùng số hoặc ký tự đặc biệt rồi chọn **Đổi mật khẩu**.

Mock auth phản hồi sau 400 ms. Native lưu phiên bằng SecureStore, còn web lưu phiên demo bằng localStorage. OTP đang chờ chỉ tồn tại trong bộ nhớ. Tiến độ sau OTP được lưu cùng phiên để có thể tiếp tục thiết lập sau khi mở lại app. Các màn Module 1 dùng tên tạm **WebRTC**. [Prototype Module 1 trong Figma](https://www.figma.com/design/0r0NgKHjmxTy9uHfdEWM0E/WebRTC-Mobile-App-%E2%80%93-Prototype?node-id=7-39)

## Cấu trúc và file bàn giao

```text
.env.example
.prettierrc.json
app.config.ts
eslint.config.js
assets/login/
  inner-ring.svg, outer-ring.svg, waves.svg
assets/auth/
  artwork và icon SVG tải từ Figma
src/
  app/
    _layout.tsx, index.tsx
    (auth)/
      _layout.tsx, login.tsx, register.tsx, otp.tsx
      forgot-password.tsx, reset-password.tsx, profile-setup.tsx
      permissions.tsx, permission-denied.tsx
    (tabs)/
      _layout.tsx, chats/index.tsx, calls/index.tsx, contacts/index.tsx, me/index.tsx
    chat/
      new.tsx, [id]/index.tsx, [id]/info.tsx
    user-search.tsx
    profile/edit.tsx
    settings/index.tsx, settings/blocked.tsx
    call/
      _layout.tsx, outgoing.tsx, incoming.tsx, voice.tsx, video.tsx
      group.tsx, reconnecting.tsx, screen-share.tsx, ended.tsx
    dev/components.tsx
  components/
    placeholder-screen.tsx
    ui/
      index.ts, avatar.tsx, button.tsx, card.tsx, chip.tsx, empty-state.tsx
      header.tsx, icon-button.tsx, list-row.tsx, screen-container.tsx
      segmented-control.tsx, text-field.tsx, toggle.tsx
  config/env.ts
  features/
    auth/
      auth-layout.tsx, auth-provider.tsx, auth-form.tsx, auth-navigation.tsx
      login-screen.tsx, register-screen.tsx, otp-screen.tsx, otp-input.tsx
      forgot-password-screen.tsx, reset-password-screen.tsx, password-strength.tsx
      profile-setup-screen.tsx, permissions-screen.tsx, permission-denied-screen.tsx
      device-permissions.ts, device-permissions.web.ts, device-permissions.types.ts
      use-auth-action.ts
    call/call-layout.tsx, call/screens.tsx
    call-history/calls-screen.tsx
    chat/screens.tsx
    contacts/screens.tsx
    foundation/
      root-layout.tsx, tabs-layout.tsx, component-gallery-screen.tsx
    settings/
      me-screen.tsx, edit-profile-screen.tsx, settings-screen.tsx, blocked-users-screen.tsx
      settings-layout.tsx, settings-store.ts, use-profile.ts, pick-avatar.ts
  mocks/index.ts, mocks/auth-adapter.ts
  services/
    api-client.ts, auth-contract.ts, auth.ts, auth-api.ts
    api-auth-service.ts, mock-auth-service.ts, session-storage.ts, session-storage.web.ts
    chat.ts, contact.ts, call.ts, not-implemented.ts
  theme/index.ts
  types/index.ts
```

`src/app/` chứa các route và layout, mỗi file chỉ re-export component từ feature tương ứng. `src/types/` chứa hợp đồng dữ liệu chung. `src/services/api-client.ts` cung cấp `apiClient` dùng fetch và `createApiClient(adapter)` để dùng mock. `chatService`, `callService` và phần bạn bè của `contactService` khai báo điểm tích hợp và trả lỗi `NotImplemented`. Riêng `contactService.listBlocked`, `countBlocked`, `block` và `unblock` đã gọi `/api/blocks`. Dữ liệu demo nằm trong `src/mocks/`. `app.json`, `package.json`, `package-lock.json` và `.gitignore` được cập nhật từ scaffold Expo.

## Phân công và phần triển khai tiếp

| Người | Thư mục feature                               | Phần triển khai tiếp                                                                                                                                                                                    |
| ----- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | `call/`, `call-history/`                      | Module 3 và lịch sử cuộc gọi. Hoàn thiện UI các trạng thái gọi, cài `callService`, nối signaling/WebRTC, điều khiển media, chia sẻ màn hình và tải lịch sử từ dịch vụ.                                  |
| B     | `chat/`, `contacts/`                          | Module 2 và Danh bạ của Module 4. Hoàn thiện inbox, khung chat, thông tin hội thoại, danh bạ và tìm kiếm. Cài `chatService` và `contactService` cho tin nhắn, subscription, lời mời và chặn người dùng. |
| C     | `auth/`, `settings/` và phần khung dùng chung | Module 1 và 5. Tích hợp auth, Google, OTP và reset mật khẩu thật. Triển khai quyền hệ điều hành, chỉnh sửa hồ sơ, danh sách chặn và các điều khiển cài đặt còn lại.                                     |

Mỗi người sửa feature được giao và route tương ứng. Tách PR riêng khi thay đổi `src/types/`, `src/theme/` hoặc `src/components/ui/` để cả nhóm cùng review.

## Module 5 · Hồ sơ và cài đặt

Họ tên, username, danh sách chặn và đăng xuất dùng API. Ảnh đại diện, giới thiệu và các công tắc cài đặt đang lưu trên thiết bị. Một số dòng như "Xác thực 2 lớp: Đang bật" là chữ tĩnh, cần nối API hoặc ẩn trước khi phát hành.

Xem [API còn thiếu, quyết định và checklist của Module 5](docs/module-5-api.md).

## Thêm màn hình

1. Tạo component trong `src/features/<module>/`. Dùng PascalCase cho component và type, camelCase cho hàm và state, kebab-case cho file và route. Hook bắt đầu bằng `use`.
2. Tạo route chỉ re-export component, ví dụ `export { MyScreen as default } from '@/features/my-module/my-screen';`. Dùng `Link`, `router` hoặc `useLocalSearchParams` từ `expo-router`. Với màn thuộc stack được bảo vệ, khai báo route trong `Stack.Protected` tương ứng.
3. Dùng token và component chung từ `@/theme` và `@/components/ui`. Có thể bắt đầu với `PlaceholderScreen` cùng tiêu đề tiếng Việt, module, người phụ trách và các đường dẫn liên quan.
4. Chạy lint và typecheck trước khi mở PR.

## Nhánh và commit

Luồng merge là `main ← dev ← feature/<tên>`. Tạo nhánh feature từ `dev`, mở PR về `dev` và gom các thay đổi ổn định để merge vào `main`. Commit theo Conventional Commits, ví dụ `feat(chat): add conversation list` hoặc `fix(auth): restore onboarding session`.

## Phụ thuộc

`@expo-google-fonts/inter` cung cấp năm weight Inter cho `expo-font`. `react-native-svg` là peer dependency của Lucide. AsyncStorage lưu cài đặt với Zustand persist, còn Expo SecureStore lưu phiên mock trên native. `eslint-config-expo` cung cấp cấu hình lint phù hợp SDK. `expo-image` có sẵn từ scaffold và hiển thị các SVG đã tải từ Figma.
