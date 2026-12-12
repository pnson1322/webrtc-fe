import { currentUser } from '@/mocks';
import type { Credentials, MockAuthChallenge, VerifyOtpResult } from '@/services/auth-contract';
import type { ApiAdapter } from '@/services/api-client';

export const DEMO_OTP = '123456';
const resetToken = 'mock-password-reset';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const authMockAdapter: ApiAdapter = async (path, { body }) => {
  await new Promise<void>((resolve) => setTimeout(resolve, 400));
  const payload = typeof body === 'string' ? JSON.parse(body) : {};

  switch (path) {
    case '/auth/login':
    case '/auth/register': {
      const { password, ...identifier } = payload as Credentials;
      const contact = 'email' in identifier ? identifier.email : identifier.phone;
      if (!contact?.trim() || password?.length < 8 || !password) {
        return json(
          { message: 'Nhập email hoặc số điện thoại và mật khẩu có ít nhất 8 ký tự.' },
          400,
        );
      }
      return json({
        purpose: 'sign-in',
        user: { ...currentUser, ...identifier },
      } satisfies MockAuthChallenge);
    }
    case '/auth/google':
      return json({ purpose: 'sign-in', user: currentUser } satisfies MockAuthChallenge);
    case '/auth/reset-code':
      if (!payload.contact?.trim()) return json({ message: 'Nhập email hoặc số điện thoại.' }, 400);
      return json({
        purpose: 'reset',
        contact: payload.contact,
        expiresAt: Date.now() + 5 * 60_000,
      } satisfies MockAuthChallenge);
    case '/auth/verify-otp': {
      const { challenge, code } = payload as { challenge: MockAuthChallenge; code: string };
      if (code !== DEMO_OTP) return json({ message: 'Mã OTP không đúng.' }, 400);
      if (challenge.purpose === 'reset') {
        if (challenge.expiresAt <= Date.now()) {
          return json({ message: 'Mã đã hết hạn. Hãy quay lại để gửi mã mới.' }, 400);
        }
        return json({ purpose: 'reset', resetToken } satisfies VerifyOtpResult);
      }
      return json({
        purpose: 'sign-in',
        session: {
          token: 'mock-session',
          user: challenge.user,
          hasProfile: false,
          hasCompletedPermissions: false,
        },
      } satisfies VerifyOtpResult);
    }
    case '/auth/reset-password':
      if (payload.resetToken !== resetToken)
        return json({ message: 'Hãy xác thực lại mã OTP.' }, 400);
      if (typeof payload.password !== 'string' || payload.password.length < 8) {
        return json({ message: 'Mật khẩu cần ít nhất 8 ký tự.' }, 400);
      }
      return new Response(null, { status: 204 });
    case '/auth/logout':
      return new Response(null, { status: 204 });
    default:
      return json({ message: 'Không tìm thấy endpoint mock.' }, 404);
  }
};
