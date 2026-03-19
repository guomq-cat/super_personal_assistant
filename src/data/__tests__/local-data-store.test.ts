/**
 * LocalDataStore 属性测试
 * Property 18: 数据加密存储
 * Property 19: 数据删除不可恢复
 * Property 20: 数据导出完整性
 * Property 21: 序列化往返一致性
 * Property 26: 数据变更触发增量备份
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { LocalDataStoreImpl } from '../local-data-store.js';

let store: LocalDataStoreImpl;
let tempDir: string;
const testKey = randomBytes(32);

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'sai-test-'));
  store = new LocalDataStoreImpl({ baseDir: tempDir, key: testKey });
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// fast-check arbitrary 生成器
const arbTask = fc.record({
  id: fc.uuid(),
  title: fc.string({ minLength: 1, maxLength: 100 }),
  deadline: fc.oneof(fc.integer({ min: 0, max: 4102444800000 }).map(n => new Date(n)), fc.constant(null)),
  priority: fc.constantFrom('urgent_important', 'important', 'urgent', 'low'),
  prioritySource: fc.constantFrom('user', 'inferred'),
  estimatedDuration: fc.option(fc.nat({ max: 480 }), { nil: undefined }),
  status: fc.constantFrom('pending', 'in_progress', 'completed'),
  createdAt: fc.nat(),
});

const arbTransaction = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('income', 'expense'),
  amount: fc.double({ min: 0, max: 1_000_000, noNaN: true }),
  category: fc.string({ minLength: 1, maxLength: 50 }),
  description: fc.string({ maxLength: 200 }),
  date: fc.date({ min: new Date('1970-01-01'), max: new Date('2100-01-01') }),
  createdAt: fc.nat(),
});

const arbHealthRecord = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('weight', 'blood_pressure', 'exercise', 'diet', 'sleep', 'other'),
  value: fc.dictionary(fc.string({ minLength: 1, maxLength: 20 }), fc.oneof(
    fc.double({ noNaN: true, min: -1000, max: 1000 }),
    fc.string({ maxLength: 50 }),
  )),
  date: fc.date({ min: new Date('1970-01-01'), max: new Date('2100-01-01') }),
  createdAt: fc.nat(),
});

const arbAdapterInfo = fc.record({
  modelId: fc.uuid(),
  domain: fc.constantFrom(
    'time_management', 'wealth_planning', 'health_planning',
    'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
  ),
  version: fc.string({ minLength: 1, maxLength: 20 }),
  baseModelVersion: fc.string({ minLength: 1, maxLength: 20 }),
  lastFineTunedAt: fc.nat(),
  qualityScore: fc.double({ min: 0, max: 1, noNaN: true }),
  sizeMB: fc.double({ min: 50, max: 85, noNaN: true }),
  precision: fc.constant('fp16' as const),
});

// ===== Property 21: 序列化往返一致性 =====
describe('Property 21: 序列化往返一致性', () => {
  it('Task 对象序列化后反序列化应深度相等', () => {
    fc.assert(
      fc.property(arbTask, (task) => {
        const json = store.serialize(task);
        const restored = store.deserialize<typeof task>(json);
        // 比较非 Date 字段
        expect(restored.id).toBe(task.id);
        expect(restored.title).toBe(task.title);
        expect(restored.priority).toBe(task.priority);
        expect(restored.status).toBe(task.status);
        expect(restored.createdAt).toBe(task.createdAt);
        // Date 字段特殊处理
        if (task.deadline !== null) {
          expect((restored.deadline as Date).getTime()).toBe(task.deadline.getTime());
        } else {
          expect(restored.deadline).toBeNull();
        }
      }),
      { numRuns: 50 },
    );
  });

  it('Transaction 对象序列化后反序列化应深度相等', () => {
    fc.assert(
      fc.property(arbTransaction, (tx) => {
        const json = store.serialize(tx);
        const restored = store.deserialize<typeof tx>(json);
        expect(restored.id).toBe(tx.id);
        expect(restored.type).toBe(tx.type);
        expect(restored.amount).toBe(tx.amount);
        expect(restored.category).toBe(tx.category);
        expect((restored.date as Date).getTime()).toBe(tx.date.getTime());
      }),
      { numRuns: 50 },
    );
  });

  it('HealthRecord 对象序列化后反序列化应深度相等', () => {
    fc.assert(
      fc.property(arbHealthRecord, (record) => {
        const json = store.serialize(record);
        const restored = store.deserialize<typeof record>(json);
        expect(restored.id).toBe(record.id);
        expect(restored.type).toBe(record.type);
        expect((restored.date as Date).getTime()).toBe(record.date.getTime());
      }),
      { numRuns: 50 },
    );
  });

  it('AdapterInfo 对象序列化后反序列化应深度相等', () => {
    fc.assert(
      fc.property(arbAdapterInfo, (info) => {
        const json = store.serialize(info);
        const restored = store.deserialize<typeof info>(json);
        expect(restored.modelId).toBe(info.modelId);
        expect(restored.domain).toBe(info.domain);
        expect(restored.version).toBe(info.version);
        expect(restored.precision).toBe('fp16');
      }),
      { numRuns: 50 },
    );
  });
});

// ===== Property 18: 数据加密存储 =====
describe('Property 18: 数据加密存储', () => {
  it('写入磁盘的文件内容应与原始明文不同，且包含 IV 和认证标签', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 200 }),
        fc.stringMatching(/^[a-zA-Z0-9_-]{1,50}$/),
        (data, key) => {
          store.save(key, { content: data });
          const raw = store.readRawFile(key);
          expect(raw).not.toBeNull();

          // 原始文件内容不应包含明文数据（除非数据极短可能碰巧出现在 hex 中）
          const plainJson = store.serialize({ content: data });
          expect(raw).not.toBe(plainJson);

          // 格式应为 iv:ciphertext:authTag
          const parts = raw!.split(':');
          expect(parts.length).toBe(3);
          // IV 应为 24 个 hex 字符 (12 bytes)
          expect(parts[0].length).toBe(24);
          // AuthTag 应为 32 个 hex 字符 (16 bytes)
          expect(parts[2].length).toBe(32);
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ===== Property 19: 数据删除不可恢复 =====
describe('Property 19: 数据删除不可恢复', () => {
  it('存储数据后删除，load 应返回 null 且磁盘文件不存在', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        fc.stringMatching(/^[a-zA-Z0-9_-]{1,30}$/),
        (data, key) => {
          // 存储
          store.save(key, { value: data });
          expect(store.load(key)).not.toBeNull();
          expect(store.fileExists(key)).toBe(true);

          // 删除
          store.delete(key);
          expect(store.load(key)).toBeNull();
          expect(store.fileExists(key)).toBe(false);
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ===== Property 20: 数据导出完整性 =====
describe('Property 20: 数据导出完整性', () => {
  it('exportToJSON 输出应为有效 JSON 且包含所有原始数据', () => {
    // 存储多条数据
    const items = { alpha: { x: 1 }, beta: { y: 'hello' }, gamma: { z: true } };
    for (const [k, v] of Object.entries(items)) {
      store.save(k, v);
    }

    const exported = store.exportToJSON();
    expect(() => JSON.parse(exported)).not.toThrow();

    const parsed = JSON.parse(exported);
    expect(parsed.alpha).toEqual({ x: 1 });
    expect(parsed.beta).toEqual({ y: 'hello' });
    expect(parsed.gamma).toEqual({ z: true });
  });

  it('exportToJSON 指定 keys 时只导出指定数据', () => {
    store.save('a', { v: 1 });
    store.save('b', { v: 2 });
    store.save('c', { v: 3 });

    const exported = store.exportToJSON(['a', 'c']);
    const parsed = JSON.parse(exported);
    expect(Object.keys(parsed)).toHaveLength(2);
    expect(parsed.a).toEqual({ v: 1 });
    expect(parsed.c).toEqual({ v: 3 });
    expect(parsed.b).toBeUndefined();
  });
});

// ===== Property 26: 数据变更触发增量备份 =====
describe('Property 26: 数据变更触发增量备份', () => {
  it('save 后 createIncrementalBackup 应包含已保存的数据', () => {
    store.save('test-key', { data: 'test-value' });
    const backup = store.createIncrementalBackup();

    expect(backup.itemCount).toBeGreaterThanOrEqual(1);
    expect(backup.sizeMB).toBeGreaterThan(0);
    expect(backup.id).toBeTruthy();
  });

  it('备份恢复后数据应与原始一致', () => {
    const original = { name: 'test', value: 42 };
    store.save('restore-test', original);
    const backup = store.createIncrementalBackup();

    // 删除原始数据
    store.delete('restore-test');
    expect(store.load('restore-test')).toBeNull();

    // 从备份恢复
    store.restoreFromBackup(backup.id);
    const restored = store.load<typeof original>('restore-test');
    expect(restored).toEqual(original);
  });

  it('安全事件日志应记录 save 和 delete 操作', () => {
    store.save('event-test', { x: 1 });
    store.delete('event-test');

    const events = store.getSecurityEvents();
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events.some(e => e.type === 'backup_created')).toBe(true);
    expect(events.some(e => e.type === 'data_deleted')).toBe(true);
  });
});
