/**
 * Deterministic salted multi-round FNV-1a PIN hashing utility.
 * Synchronous so it works seamlessly across HTTPS, localhost, and static contexts.
 */
const PIN_SALT = 'mero-khata-personal-vault-v2';

export function hashPin(pin: string): string {
  const input = `${PIN_SALT}:${pin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;

  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i) ^ ((round * 31 + i) & 0xff);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (code + round) & 0xff;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
  }

  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function verifyPin(pin: string, storedHash: string | null): boolean {
  if (!storedHash) return true;
  if (!pin) return false;
  return hashPin(pin) === storedHash;
}

const GEMINI_KEY_STORAGE = 'mero_khata_device_gemini_key';

/**
 * Reads the user's device-only Gemini API key from localStorage.
 * Stored separately from AppSettings so it is never included in JSON backups or GitHub repos.
 */
export function getDeviceGeminiKey(): string {
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function setDeviceGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
    }
  } catch {
    // Ignore storage access errors
  }
}
