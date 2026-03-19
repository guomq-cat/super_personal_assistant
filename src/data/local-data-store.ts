/**
 * 本地数据存储 - 加密 CRUD 操作
 * 所有数据以 JSON 序列化 → AES-256-GCM 加密 → 写入本地文件
 */

import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync, readdirSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { encrypt, decrypt, serializeEncrypted, deserializeEncrypted } from './encryption.js';
import type { BackupInfo, SecurityEvent } from '../types/index.js';

export interface LocalDataStoreConfig {
  baseDir?: string;  // 可覆盖默认存储目录（测试用）
  key?: Buffer;      // 可覆盖默认密钥（测试用）
}

export class LocalDataStoreImpl {
  private readonly dataDir: string;
  private readonly backupDir: string;
  private readonly baseDir: string;
  private readonly key?: Buffer;
  private securityEvents: SecurityEvent[] = [];

  constructor(config?: LocalDataStoreConfig) {
    this.baseDir = config?.baseDir ?? join(homedir(), '.super-ai-assistant');
    this.dataDir = join(this.baseDir, 'data');
    this.backupDir = join(this.baseDir, 'backups');
    this.key = config?.key;
    mkdirSync(this.dataDir, { recursive: true });
    mkdirSync(this.backupDir, { recursive: true });
  }

  private filePath(key: string): string {
    // 将 key 中的非法文件名字符替换为下划线
    const safeKey = key.replace(/[/\\:*?"<>|]/g, '_');
    return join(this.dataDir, `${safeKey}.json.enc`);
  }

  /**
   * JSON 序列化，日期字段使用 ISO 8601
   * 注意：JSON.stringify 会先将 Date 转为 ISO string，
   * 所以需要在 replacer 中通过检查原始对象来识别 Date 字段
   */
  serialize<T>(data: T): string {
    return JSON.stringify(data, function (_key, value) {
      // `this[_key]` 是原始值（replacer 中 this 指向当前对象）
      const raw = this[_key];
      if (raw instanceof Date) {
        // 防御无效日期
        const iso = isNaN(raw.getTime()) ? null : raw.toISOString();
        return { __type: 'Date', value: iso };
      }
      return value;
    }, 2);
  }

  /**
   * JSON 反序列化，还原 Date 对象
   */
  deserialize<T>(json: string): T {
    return JSON.parse(json, (_key, value) => {
      if (value && typeof value === 'object' && value.__type === 'Date' && typeof value.value === 'string') {
        return new Date(value.value);
      }
      return value;
    }) as T;
  }

  /**
   * 保存数据：序列化 → 加密 → 写入文件
   */
  save<T>(key: string, data: T): void {
    const json = this.serialize(data);
    const encrypted = encrypt(json, this.key);
    const raw = serializeEncrypted(encrypted);
    writeFileSync(this.filePath(key), raw, 'utf8');
    this.logSecurityEvent('backup_created', `Data saved: ${key}`);
  }

  /**
   * 加载数据：读取文件 → 解密 → 反序列化
   */
  load<T>(key: string): T | null {
    const path = this.filePath(key);
    if (!existsSync(path)) {
      return null;
    }
    try {
      const raw = readFileSync(path, 'utf8');
      const encrypted = deserializeEncrypted(raw);
      const json = decrypt(encrypted, this.key);
      return this.deserialize<T>(json);
    } catch {
      this.logSecurityEvent('data_corruption', `Failed to load: ${key}`);
      return null;
    }
  }

  /**
   * 删除数据：删除文件，确保不可恢复
   */
  delete(key: string): void {
    const path = this.filePath(key);
    if (existsSync(path)) {
      // 先覆写再删除，防止数据恢复
      const size = readFileSync(path).length;
      const zeros = Buffer.alloc(size, 0);
      writeFileSync(path, zeros);
      unlinkSync(path);
      this.logSecurityEvent('data_deleted', `Data deleted: ${key}`);
    }
  }

  /**
   * 导出为 JSON：解密所有（或指定）key 并导出
   */
  exportToJSON(keys?: string[]): string {
    const result: Record<string, unknown> = {};
    const targetKeys = keys ?? this.listKeys();
    for (const key of targetKeys) {
      const data = this.load(key);
      if (data !== null) {
        result[key] = data;
      }
    }
    return JSON.stringify(result, null, 2);
  }

  /**
   * 创建增量备份
   */
  createIncrementalBackup(): BackupInfo {
    const timestamp = Date.now();
    const backupPath = join(this.backupDir, String(timestamp));
    mkdirSync(backupPath, { recursive: true });

    // 复制所有加密数据文件到备份目录
    const files = this.listEncryptedFiles();
    let totalSize = 0;
    for (const file of files) {
      const src = join(this.dataDir, file);
      const dest = join(backupPath, file);
      cpSync(src, dest);
      totalSize += readFileSync(src).length;
    }

    const info: BackupInfo = {
      id: String(timestamp),
      timestamp,
      sizeMB: totalSize / (1024 * 1024),
      itemCount: files.length,
    };

    // 保存备份元数据
    writeFileSync(join(backupPath, 'backup-info.json'), JSON.stringify(info), 'utf8');
    this.logSecurityEvent('backup_created', `Incremental backup created: ${timestamp}`);
    return info;
  }

  /**
   * 从备份恢复
   */
  restoreFromBackup(backupId: string): void {
    const backupPath = join(this.backupDir, backupId);
    if (!existsSync(backupPath)) {
      throw new Error(`Backup not found: ${backupId}`);
    }

    const files = readdirSync(backupPath).filter(f => f.endsWith('.json.enc'));
    for (const file of files) {
      const src = join(backupPath, file);
      const dest = join(this.dataDir, file);
      cpSync(src, dest);
    }
  }

  /**
   * 获取安全事件日志
   */
  getSecurityEvents(): SecurityEvent[] {
    return [...this.securityEvents];
  }

  /**
   * 列出所有存储的 key
   */
  listKeys(): string[] {
    return this.listEncryptedFiles().map(f => f.replace('.json.enc', ''));
  }

  /**
   * 读取磁盘上的原始加密内容（用于测试验证）
   */
  readRawFile(key: string): string | null {
    const path = this.filePath(key);
    if (!existsSync(path)) return null;
    return readFileSync(path, 'utf8');
  }

  /**
   * 检查文件是否存在
   */
  fileExists(key: string): boolean {
    return existsSync(this.filePath(key));
  }

  private listEncryptedFiles(): string[] {
    if (!existsSync(this.dataDir)) return [];
    return readdirSync(this.dataDir).filter(f => f.endsWith('.json.enc'));
  }

  private logSecurityEvent(type: SecurityEvent['type'], details: string): void {
    this.securityEvents.push({ type, timestamp: Date.now(), details });
  }
}
