/**
 * Encryption Service
 *
 * Provides AES-256-CBC encryption for securely storing OAuth tokens in the database.
 * Each encryption uses a unique random IV (Initialization Vector) for enhanced security.
 * The encryption key is derived from a user-provided secret using PBKDF2.
 */
import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits

export class EncryptionService {
  private readonly key: Buffer;

  constructor(encryptionKey: string) {
    if (encryptionKey.length < 32) {
      throw new Error('Encryption key must be at least 32 characters long');
    }

    // Derive a 32-byte key from the provided secret using PBKDF2
    this.key = crypto.pbkdf2Sync(
      encryptionKey,
      'on-behalf-bot-salt-v1',
      100000,
      KEY_LENGTH,
      'sha256'
    );
  }

  /**
   * Encrypt a plaintext string using AES-256-CBC
   * Returns the encrypted text and a random IV (both as hex strings)
   */
  encrypt(plaintext: string): { encrypted: string; iv: string } {
    // Generate a random IV for each encryption
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, this.key, iv);

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    return {
      encrypted,
      iv: iv.toString('hex'),
    };
  }

  /**
   * Decrypt an encrypted string using AES-256-CBC
   */
  decrypt(encrypted: string, ivHex: string): string {
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, this.key, iv);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }
}

// Singleton instance - initialized in app.ts
let encryptionService: EncryptionService | null = null;

export function initEncryption(encryptionKey: string): EncryptionService {
  encryptionService = new EncryptionService(encryptionKey);
  return encryptionService;
}

export function getEncryption(): EncryptionService {
  if (!encryptionService) {
    throw new Error('Encryption service not initialized. Call initEncryption first.');
  }
  return encryptionService;
}
