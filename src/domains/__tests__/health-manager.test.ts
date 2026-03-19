/**
 * HealthManager 属性测试与单元测试
 * Property 12: 健康异常趋势预警
 * Property 13: 健康建议包含免责声明
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { LocalDataStoreImpl } from '../../data/local-data-store.js';
import { HealthManagerImpl } from '../health-manager.js';
import type { HealthRecord, HealthProfile } from '../../types/index.js';

let store: LocalDataStoreImpl;
let manager: HealthManagerImpl;
let tempDir: string;
const testKey = randomBytes(32);

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'sai-health-test-'));
  store = new LocalDataStoreImpl({ baseDir: tempDir, key: testKey });
  manager = new HealthManagerImpl({ store });
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ===== Unit Tests =====
describe('HealthManager 单元测试', () => {
  describe('addHealthRecord', () => {
    it('应存储健康记录并返回完整对象', () => {
      const record: HealthRecord = {
        id: 'h-1',
        type: 'weight',
        value: { kg: 70 },
        date: new Date(2024, 5, 1),
        createdAt: Date.now(),
      };
      const result = manager.addHealthRecord(record);
      expect(result.id).toBe('h-1');
      expect(result.type).toBe('weight');
      expect(result.value['kg']).toBe(70);
    });

    it('应通过 LocalDataStore 加密存储', () => {
      const record: HealthRecord = {
        id: 'enc-test',
        type: 'blood_pressure',
        value: { systolic: 120, diastolic: 80 },
        date: new Date(2024, 5, 1),
        createdAt: Date.now(),
      };
      manager.addHealthRecord(record);

      // Verify data is stored encrypted (raw file differs from plaintext)
      const raw = store.readRawFile('health_enc-test');
      expect(raw).not.toBeNull();
      expect(raw).not.toContain('"systolic"');

      // Verify data can be loaded back
      const loaded = store.load<HealthRecord>('health_enc-test');
      expect(loaded).not.toBeNull();
      expect(loaded!.value['systolic']).toBe(120);
    });
  });

  describe('generateHealthReport', () => {
    it('应生成包含趋势分析的健康报告', () => {
      // Add weight records showing increasing trend
      for (let i = 0; i < 6; i++) {
        manager.addHealthRecord({
          id: `w-${i}`,
          type: 'weight',
          value: { kg: 70 + i * 2 },
          date: new Date(2024, 5, i + 1),
          createdAt: Date.now(),
        });
      }

      const report = manager.generateHealthReport(
        new Date(2024, 5, 1),
        new Date(2024, 5, 30),
      );

      expect(report.startDate).toEqual(new Date(2024, 5, 1));
      expect(report.endDate).toEqual(new Date(2024, 5, 30));
      expect(report.summary).toContain('6');
      expect(report.trends['weight']).toBe('increasing');
    });

    it('无记录时应返回空报告', () => {
      const report = manager.generateHealthReport(
        new Date(2024, 0, 1),
        new Date(2024, 11, 31),
      );
      expect(report.summary).toContain('无健康记录');
      expect(Object.keys(report.trends).length).toBe(0);
    });

    it('应只包含日期范围内的记录', () => {
      manager.addHealthRecord({
        id: 'in', type: 'weight', value: { kg: 70 },
        date: new Date(2024, 5, 15), createdAt: Date.now(),
      });
      manager.addHealthRecord({
        id: 'out', type: 'weight', value: { kg: 80 },
        date: new Date(2024, 0, 1), createdAt: Date.now(),
      });

      const report = manager.generateHealthReport(
        new Date(2024, 5, 1),
        new Date(2024, 5, 30),
      );
      expect(report.summary).toContain('1');
    });
  });

  describe('detectAbnormalTrends', () => {
    it('应检测体重一周内突变超过5kg', () => {
      const records: HealthRecord[] = [
        { id: '1', type: 'weight', value: { kg: 70 }, date: new Date(2024, 5, 1), createdAt: 0 },
        { id: '2', type: 'weight', value: { kg: 78 }, date: new Date(2024, 5, 3), createdAt: 0 },
      ];
      const alerts = manager.detectAbnormalTrends(records);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].type).toBe('weight');
    });

    it('体重缓慢变化不应触发告警', () => {
      const records: HealthRecord[] = [
        { id: '1', type: 'weight', value: { kg: 70 }, date: new Date(2024, 0, 1), createdAt: 0 },
        { id: '2', type: 'weight', value: { kg: 76 }, date: new Date(2024, 3, 1), createdAt: 0 },
      ];
      const alerts = manager.detectAbnormalTrends(records);
      expect(alerts.length).toBe(0);
    });

    it('应检测连续3次以上血压异常', () => {
      const records: HealthRecord[] = [
        { id: '1', type: 'blood_pressure', value: { systolic: 150, diastolic: 95 }, date: new Date(2024, 5, 1), createdAt: 0 },
        { id: '2', type: 'blood_pressure', value: { systolic: 145, diastolic: 92 }, date: new Date(2024, 5, 2), createdAt: 0 },
        { id: '3', type: 'blood_pressure', value: { systolic: 148, diastolic: 88 }, date: new Date(2024, 5, 3), createdAt: 0 },
      ];
      const alerts = manager.detectAbnormalTrends(records);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts.some(a => a.type === 'blood_pressure')).toBe(true);
    });

    it('血压偶尔异常不应触发告警', () => {
      const records: HealthRecord[] = [
        { id: '1', type: 'blood_pressure', value: { systolic: 150, diastolic: 95 }, date: new Date(2024, 5, 1), createdAt: 0 },
        { id: '2', type: 'blood_pressure', value: { systolic: 120, diastolic: 80 }, date: new Date(2024, 5, 2), createdAt: 0 },
        { id: '3', type: 'blood_pressure', value: { systolic: 145, diastolic: 92 }, date: new Date(2024, 5, 3), createdAt: 0 },
      ];
      const alerts = manager.detectAbnormalTrends(records);
      expect(alerts.length).toBe(0);
    });

    it('应检测连续3天以上睡眠不足', () => {
      const records: HealthRecord[] = [
        { id: '1', type: 'sleep', value: { hours: 4 }, date: new Date(2024, 5, 1), createdAt: 0 },
        { id: '2', type: 'sleep', value: { hours: 3.5 }, date: new Date(2024, 5, 2), createdAt: 0 },
        { id: '3', type: 'sleep', value: { hours: 4.5 }, date: new Date(2024, 5, 3), createdAt: 0 },
      ];
      const alerts = manager.detectAbnormalTrends(records);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts.some(a => a.type === 'sleep')).toBe(true);
    });

    it('空记录不应产生告警', () => {
      const alerts = manager.detectAbnormalTrends([]);
      expect(alerts.length).toBe(0);
    });
  });

  describe('generateAdvice', () => {
    it('应根据年龄生成运动建议', () => {
      const profile: HealthProfile = { age: 30, gender: 'male', height: 175, conditions: [] };
      const advice = manager.generateAdvice(profile);
      expect(advice.exercisePlan).toContain('150分钟');
    });

    it('应根据健康状况生成饮食建议', () => {
      const profile: HealthProfile = { age: 50, gender: 'female', height: 160, conditions: ['糖尿病', '高血压'] };
      const advice = manager.generateAdvice(profile);
      expect(advice.dietSuggestions).toContain('低GI');
      expect(advice.dietSuggestions).toContain('钠盐');
    });

    it('必须包含免责声明', () => {
      const profile: HealthProfile = { age: 25, gender: 'male', height: 180, conditions: [] };
      const advice = manager.generateAdvice(profile);
      expect(advice.disclaimer).toBe('以上建议仅供参考，不构成医疗诊断或治疗建议。如有健康问题，请咨询专业医生。');
    });

    it('老年人应获得低强度运动建议', () => {
      const profile: HealthProfile = { age: 70, gender: 'female', height: 155, conditions: [] };
      const advice = manager.generateAdvice(profile);
      expect(advice.exercisePlan).toContain('低强度');
    });
  });
});

// ===== Property 12: 健康异常趋势预警 =====
// Feature: super-personal-ai-assistant, Property 12: 健康异常趋势预警
// **Validates: Requirements 5.4**
describe('Property 12: 健康异常趋势预警', () => {
  it('连续多个数据点偏离正常范围时返回 HealthAlert（血压）', () => {
    fc.assert(
      fc.property(
        // Generate consecutive count >= 3
        fc.integer({ min: 3, max: 10 }),
        // Generate abnormal systolic values > 140
        fc.double({ min: 141, max: 200, noNaN: true, noDefaultInfinity: true }),
        (consecutiveCount, baseSystolic) => {
          const records: HealthRecord[] = [];
          for (let i = 0; i < consecutiveCount; i++) {
            records.push({
              id: `bp-${i}`,
              type: 'blood_pressure',
              value: { systolic: baseSystolic + i, diastolic: 85 },
              date: new Date(2024, 5, i + 1),
              createdAt: 0,
            });
          }

          const alerts = manager.detectAbnormalTrends(records);

          // With 3+ consecutive abnormal readings, should produce alerts
          expect(alerts.length).toBeGreaterThan(0);
          expect(alerts.every(a => a.type === 'blood_pressure')).toBe(true);
          expect(alerts.every(a => ['low', 'medium', 'high'].includes(a.severity))).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('连续多个数据点偏离正常范围时返回 HealthAlert（睡眠）', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 10 }),
        fc.double({ min: 0, max: 4.99, noNaN: true, noDefaultInfinity: true }),
        (consecutiveCount, baseHours) => {
          const records: HealthRecord[] = [];
          for (let i = 0; i < consecutiveCount; i++) {
            records.push({
              id: `sleep-${i}`,
              type: 'sleep',
              value: { hours: Math.max(0, baseHours - i * 0.1) },
              date: new Date(2024, 5, i + 1),
              createdAt: 0,
            });
          }

          const alerts = manager.detectAbnormalTrends(records);

          expect(alerts.length).toBeGreaterThan(0);
          expect(alerts.every(a => a.type === 'sleep')).toBe(true);
          expect(alerts.every(a => ['low', 'medium', 'high'].includes(a.severity))).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('连续体重突变应返回 HealthAlert', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 50, max: 120, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 5.01, max: 20, noNaN: true, noDefaultInfinity: true }),
        (baseWeight, weightChange) => {
          const records: HealthRecord[] = [
            {
              id: 'w-0',
              type: 'weight',
              value: { kg: baseWeight },
              date: new Date(2024, 5, 1),
              createdAt: 0,
            },
            {
              id: 'w-1',
              type: 'weight',
              value: { kg: baseWeight + weightChange },
              date: new Date(2024, 5, 3), // within one week
              createdAt: 0,
            },
          ];

          const alerts = manager.detectAbnormalTrends(records);

          expect(alerts.length).toBeGreaterThan(0);
          expect(alerts[0].type).toBe('weight');
          expect(['low', 'medium', 'high']).toContain(alerts[0].severity);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===== Property 13: 健康建议包含免责声明 =====
// Feature: super-personal-ai-assistant, Property 13: 健康建议包含免责声明
// **Validates: Requirements 5.5**
describe('Property 13: 健康建议包含免责声明', () => {
  it('generateAdvice 返回的 disclaimer 字段非空且包含医疗免责声明', () => {
    const conditionArb = fc.constantFrom(
      '糖尿病', '高血压', '高血脂', '肥胖', '心脏病', '关节炎',
      'diabetes', 'hypertension', 'hyperlipidemia', 'obesity', 'heart_disease', 'arthritis',
    );

    const profileArb = fc.record({
      age: fc.integer({ min: 1, max: 120 }),
      gender: fc.constantFrom('male', 'female', 'other'),
      height: fc.integer({ min: 50, max: 250 }),
      conditions: fc.array(conditionArb, { minLength: 0, maxLength: 4 }),
    });

    fc.assert(
      fc.property(profileArb, (profile) => {
        const advice = manager.generateAdvice(profile);

        // disclaimer must be non-empty
        expect(advice.disclaimer).toBeTruthy();
        expect(advice.disclaimer.length).toBeGreaterThan(0);

        // disclaimer must contain medical disclaimer text
        expect(advice.disclaimer).toContain('仅供参考');
        expect(advice.disclaimer).toContain('不构成医疗诊断');
        expect(advice.disclaimer).toContain('咨询专业医生');

        // exercisePlan and dietSuggestions should also be non-empty
        expect(advice.exercisePlan.length).toBeGreaterThan(0);
        expect(advice.dietSuggestions.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });
});
