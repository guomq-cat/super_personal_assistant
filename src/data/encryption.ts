/**
 * AES-256-GCM 加密/解密模块
 * 所有用户数据在写入磁盘前经过加密，确保隐私安全
 */

import { randomBytes, createCipheriv, createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;       // GCM 推荐 12 字节 IV
const AUTH_TAG_LENGTH = 16;  // 128-bit 认证标签
const KEY_LENGTH = 32;       // 256-bit 密钥
const SALT_LENGTH = 32;
const PBKDF2_ITERATIONS = 100_000;

export interface EncryptedData {
  iv: string;         // hex 编码
  ciphertext: string; // hex 编码
  authTag: string;    // hex 编码
}

/**
 * 获取密钥存储目录
 */
function getKeyDir(): string {
  return join(homedir(), '.super-ai-assistant', 'keys');
}

/**
 * 获取或生成主密钥
 * 使用 PBKDF2 从随机 salt + 随机 secret 派生 256-bit 密钥
 */
export function getMasterKey(): Buffer {
  const keyDir = getKeyDir();
  const keyFile = join(keyDir, 'master.key');
  const saltFile = join(keyDir, 'master.salt');

  if (existsSync(keyFile) && existsSync(saltFile)) {
    const secret = readFileSync(keyFile);
    const salt = readFileSync(saltFile);
    return pbkdf2Sync(secret, salt, PBKDF2_ITERATIONS, KEY_LENGTH, 'sha512');
  }

  // 首次运行，生成新密钥
  mkdirSync(keyDir, { recursive: true });
  const secret = randomBytes(64);
  const salt = randomBytes(SALT_LENGTH);
  writeFileSync(keyFile, secret, { mode: 0o600 });
  writeFileSync(saltFile, salt, { mode: 0o600 });
  return pbkdf2Sync(secret, salt, PBKDF2_ITERATIONS, KEY_LENGTH, 'sha512');
}

/**
 * AES-256-GCM 加密
 */
export function encrypt(plaintext: string, key?: Buffer): EncryptedData {
  const masterKey = key ?? getMasterKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });

  let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
  ciphertext += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString('hex'),
    ciphertext,
    authTag: authTag.toString('hex'),
  };
}

/**
 * AES-256-GCM 解密
 */
export function decrypt(encrypted: EncryptedData, key?: Buffer): string {
  const masterKey = key ?? getMasterKey();
  const iv = Buffer.from(encrypted.iv, 'hex');
  const authTag = Buffer.from(encrypted.authTag, 'hex');

  const decipher = createDecipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);

  let plaintext = decipher.update(encrypted.ciphertext, 'hex', 'utf8');
  plaintext += decipher.final('utf8');
  return plaintext;
}

/**
 * 将加密数据序列化为存储格式: {iv}:{ciphertext}:{authTag}
 */
export function serializeEncrypted(data: EncryptedData): string {
  return `${data.iv}:${data.ciphertext}:${data.authTag}`;
}

/**
 * 从存储格式反序列化加密数据
 */
export function deserializeEncrypted(raw: string): EncryptedData {
  const parts = raw.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format: expected iv:ciphertext:authTag');
  }
  return {
    iv: parts[0],
    ciphertext: parts[1],
    authTag: parts[2],
  };
}
