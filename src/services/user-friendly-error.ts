import { ApiError } from './api-client';
import { CallsApiError } from './calls-api';
import { CallSocketError, getCallSocketErrorMessage } from './calls-socket';
import { ChatSocketError, getChatSocketErrorMessage } from './chat-socket';

const GENERIC_ERROR = 'Đã xảy ra lỗi. Vui lòng thử lại.';
const NETWORK_ERROR = 'Không thể kết nối mạng. Vui lòng kiểm tra kết nối rồi thử lại.';

const EXACT_MESSAGES: Record<string, string> = {
  'invalid email or password': 'Email hoặc mật khẩu chưa đúng.',
  'email not verified': 'Email chưa được xác minh. Vui lòng kiểm tra hộp thư.',
  'invalid or expired verification code': 'Mã xác minh không đúng hoặc đã hết hạn.',
  'too many verification attempts': 'Bạn đã thử quá nhiều lần. Vui lòng yêu cầu mã mới.',
  'email already verified': 'Email này đã được xác minh trước đó.',
  'email not registered': 'Email này chưa được đăng ký.',
  'validation failed': 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
  'already friends': 'Hai bạn đã là bạn bè.',
  'request already sent': 'Bạn đã gửi lời mời kết bạn trước đó.',
  'accept or decline their request': 'Người này đã gửi lời mời cho bạn. Hãy đồng ý hoặc từ chối.',
  'no pending friend request from this user': 'Không tìm thấy lời mời kết bạn đang chờ.',
  'no friend request to this user': 'Không tìm thấy lời mời kết bạn đã gửi.',
  'not friends': 'Hai bạn chưa là bạn bè.',
  'user not found': 'Không tìm thấy người dùng này.',
  'group not found': 'Không tìm thấy nhóm hoặc bạn không còn là thành viên.',
  'only the owner can change the group avatar': 'Chỉ trưởng nhóm mới có thể đổi ảnh đại diện nhóm.',
  'the image is larger than 5 mb': 'Ảnh lớn hơn 5 MB. Hãy chọn ảnh khác.',
  'avatars are not configured': 'Tính năng đổi ảnh tạm thời chưa sẵn sàng. Hãy thử lại sau.',
  'could not store the image': 'Chưa lưu được ảnh đại diện. Vui lòng thử lại.',
  'invalid query': 'Từ khoá tìm kiếm chưa hợp lệ.',
  'invalid cursor': 'Không tải thêm được dữ liệu. Hãy tải lại trang.',
  'unknown cursor': 'Không tải thêm được dữ liệu. Hãy tải lại trang.',
  'you cannot chat with yourself': 'Không thể bắt đầu trò chuyện với chính mình.',
};

const AVATAR_STATUS_MESSAGES: Record<number, string> = {
  400: 'Chỉ dùng được ảnh JPEG, PNG hoặc WebP.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  413: 'Ảnh lớn hơn 5 MB. Hãy chọn ảnh khác.',
  502: 'Chưa lưu được ảnh đại diện. Vui lòng thử lại.',
  503: 'Tính năng đổi ảnh tạm thời chưa sẵn sàng. Vui lòng thử lại sau.',
};

const HTTP_STATUS_MESSAGES: Record<number, string> = {
  400: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
  401: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy thông tin yêu cầu.',
  409: 'Thông tin bị trùng hoặc thao tác chưa phù hợp lúc này.',
  413: 'Dữ liệu quá lớn. Vui lòng chọn tệp nhỏ hơn.',
  429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  500: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  502: 'Không thể kết nối máy chủ lúc này. Vui lòng thử lại.',
  503: 'Dịch vụ tạm thời chưa sẵn sàng. Vui lòng thử lại sau.',
  504: 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.',
};

const TECHNICAL_PATTERNS = [
  /network request failed/i,
  /failed to fetch/i,
  /load failed/i,
  /api_url/i,
  /^http\s+\d{3}$/i,
  /json/i,
  /unexpected api response/i,
  /notimplemented/i,
  /socket/i,
  /endpoint mock/i,
  /uuid/i,
  /internal server error/i,
];

function isNetworkMessage(message: string): boolean {
  return /network request failed|failed to fetch|load failed|network error/i.test(message);
}

function containsVietnameseChars(message: string): boolean {
  return /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(
    message,
  );
}

/** Converts transport, backend, or runtime errors into user-friendly Vietnamese text. */
export function toUserFriendlyError(error: unknown, fallback = GENERIC_ERROR): string {
  if (error instanceof CallSocketError) {
    return getCallSocketErrorMessage(error.code);
  }
  if (error instanceof ChatSocketError) {
    return getChatSocketErrorMessage(error.code);
  }
  if (error instanceof ApiError || error instanceof CallsApiError) {
    const normalized = error.message.trim().toLowerCase();
    if (EXACT_MESSAGES[normalized]) return EXACT_MESSAGES[normalized];
    if (HTTP_STATUS_MESSAGES[error.status]) return HTTP_STATUS_MESSAGES[error.status];
    if (error.message && containsVietnameseChars(error.message) && !TECHNICAL_PATTERNS.some((p) => p.test(error.message))) {
      return error.message;
    }
    return fallback;
  }
  if (error instanceof Error) {
    const trimmed = error.message.trim();
    if (!trimmed) return fallback;
    if (isNetworkMessage(trimmed)) return NETWORK_ERROR;
    const normalized = trimmed.toLowerCase();
    if (EXACT_MESSAGES[normalized]) return EXACT_MESSAGES[normalized];
    if (TECHNICAL_PATTERNS.some((pattern) => pattern.test(trimmed))) return fallback;
    if (containsVietnameseChars(trimmed)) return trimmed;
    return fallback;
  }
  return fallback;
}

/** Converts avatar upload/delete errors into user-friendly Vietnamese text. */
export function toUserFriendlyAvatarError(
  error: unknown,
  fallback = 'Chưa cập nhật được ảnh đại diện. Vui lòng thử lại.',
): string {
  if (error instanceof ApiError && AVATAR_STATUS_MESSAGES[error.status]) {
    return AVATAR_STATUS_MESSAGES[error.status];
  }
  return toUserFriendlyError(error, fallback);
}
