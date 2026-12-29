// Mirrors Spring Boot UserCreateRequest constraints:
// fullName: 2..50, email: valid email, phoneNumber: ^[6-9]\d{9}$, password: 8..15
export const PHONE_REGEX = /^[6-9]\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const AMOUNT_STRING_REGEX = /^\d+(\.\d{1,2})?$/;

export function validateRegistration(values) {
  const errors = {};
  const fullName = (values.fullName || '').trim();
  const email = (values.email || '').trim();
  const phoneNumber = (values.phoneNumber || '').trim();
  const password = values.password || '';
  const confirmPassword = values.confirmPassword || '';

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 50) {
    errors.fullName = 'Full name must be between 2 and 50 characters.';
  }

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!phoneNumber) {
    errors.phoneNumber = 'Phone number is required.';
  } else if (!PHONE_REGEX.test(phoneNumber)) {
    errors.phoneNumber = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8 || password.length > 15) {
    errors.password = 'Password must be between 8 and 15 characters.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateLogin(values) {
  const errors = {};
  const email = (values.email || '').trim();
  const password = values.password || '';

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return errors;
}

export function validateAmount(rawAmount, { min = 0.01, max = Infinity, label = 'Amount' } = {}) {
  const str = String(rawAmount ?? '').trim();
  if (!str) return `${label} is required.`;
  if (!AMOUNT_STRING_REGEX.test(str)) {
    return `${label} must be a positive number with at most 2 decimal places.`;
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num < min) {
    return `${label} must be at least ₹${min.toFixed(2)}.`;
  }
  if (num > max) {
    return `${label} cannot exceed ₹${max.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`;
  }
  return null;
}

export function normalizeAmountString(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  return num.toFixed(2);
}
