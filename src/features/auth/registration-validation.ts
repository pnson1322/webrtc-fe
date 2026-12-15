import { ApiError } from '@/services/api-client';

import type { ContactMethod } from './auth-form';

const invalid = {
  email: 'Nhập email hợp lệ, ví dụ ban@email.com.',
  password: 'Mật khẩu phải có từ 8 đến 128 ký tự.',
  displayName: 'Tên hiển thị phải có từ 1 đến 50 ký tự.',
  username:
    'Dùng 3–30 ký tự, bắt đầu bằng chữ cái không dấu. Chỉ dùng chữ không dấu, số, dấu _ và dấu chấm.',
  phone: 'Dùng số điện thoại từ 10 đến 12 chữ số, bắt đầu bằng 0.',
};

type ServerField = keyof typeof invalid;
export type RegistrationValues = Record<ServerField | 'confirmation', string>;
export type RegistrationErrors = Partial<
  Record<keyof RegistrationValues | 'terms' | 'form', string>
>;

export function validateRegistration(
  values: RegistrationValues,
  method: ContactMethod,
  isApiMode: boolean,
  accepted: boolean,
): RegistrationErrors {
  const errors: RegistrationErrors = {};

  if (
    method === 'email' &&
    (!values.email || (isApiMode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)))
  ) {
    errors.email = invalid.email;
  }
  if (method === 'phone' && !values.phone) errors.phone = 'Nhập số điện thoại.';
  if (values.password.length < 8 || values.password.length > 128)
    errors.password = invalid.password;
  if (values.confirmation !== values.password || !values.confirmation) {
    errors.confirmation = values.confirmation
      ? 'Mật khẩu xác nhận chưa khớp.'
      : 'Nhập lại mật khẩu.';
  }
  if (isApiMode && method === 'email') {
    if (!values.displayName || values.displayName.length > 50) {
      errors.displayName = invalid.displayName;
    }
    if (!/^[a-z][a-z0-9_.]{2,29}$/.test(values.username)) errors.username = invalid.username;
    if (values.phone && !/^0\d{9,11}$/.test(values.phone.replace(/[\s-]/g, ''))) {
      errors.phone = invalid.phone;
    }
  }
  if (!accepted) errors.terms = 'Chọn đồng ý với điều khoản để tiếp tục.';

  return errors;
}

const conflictMessages = {
  email: 'Email này đã được đăng ký.',
  username: 'Tên người dùng này đã được sử dụng.',
  phone: 'Số điện thoại này đã được đăng ký.',
};

export function getRegistrationApiErrors(failure: ApiError): RegistrationErrors {
  if (failure.status === 409) {
    const fields = (Object.keys(conflictMessages) as (keyof typeof conflictMessages)[]).filter(
      (field) => new RegExp(`\\b${field}\\b`, 'i').test(failure.message),
    );
    if (fields.length === 1) return { [fields[0]]: conflictMessages[fields[0]] };
    return { form: 'Email, tên người dùng hoặc số điện thoại đã được đăng ký.' };
  }

  if (failure.status !== 400) return { form: failure.message };

  const errors: RegistrationErrors = {};
  const otherDetails: string[] = [];
  for (const detail of failure.details) {
    const field = detail.split(/\s+/, 1)[0];
    if (Object.hasOwn(invalid, field)) {
      errors[field as ServerField] = invalid[field as ServerField];
    } else {
      otherDetails.push(detail);
    }
  }
  if (otherDetails.length) errors.form = otherDetails.join('\n');
  if (!Object.keys(errors).length) {
    errors.form =
      failure.message === 'Validation failed'
        ? 'Thông tin đăng ký chưa hợp lệ. Hãy kiểm tra lại các trường rồi thử lại.'
        : failure.message;
  }
  return errors;
}
