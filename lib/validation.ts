// Validation utilities — shared between client and server

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+?[\d\s\-()]{7,20}$/;
export const MAX_NAME = 100;
export const MAX_EMAIL = 254;
export const MAX_PHONE = 20;
export const MAX_MESSAGE = 5000;
export const MAX_SUBJECT = 200;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return "Email is required.";
  if (trimmed.length > MAX_EMAIL) return `Email must be at most ${MAX_EMAIL} characters.`;
  if (!EMAIL_RE.test(trimmed)) return "Please enter a valid email address.";
  return null;
}

export function validatePhone(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) return "Phone number is required.";
  if (trimmed.length > MAX_PHONE) return `Phone must be at most ${MAX_PHONE} characters.`;
  if (!PHONE_RE.test(trimmed)) return "Please enter a valid phone number.";
  return null;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Name is required.";
  if (trimmed.length > MAX_NAME) return `Name must be at most ${MAX_NAME} characters.`;
  return null;
}

export function validateMessage(message: string): string | null {
  const trimmed = message.trim();
  if (!trimmed) return "Message is required.";
  if (trimmed.length < 10) return "Message must be at least 10 characters.";
  if (trimmed.length > MAX_MESSAGE) return `Message must be at most ${MAX_MESSAGE} characters.`;
  return null;
}

export function validateSubject(subject: string): string | null {
  const trimmed = subject.trim();
  if (!trimmed) return "Subject is required.";
  if (trimmed.length > MAX_SUBJECT) return `Subject must be at most ${MAX_SUBJECT} characters.`;
  return null;
}
