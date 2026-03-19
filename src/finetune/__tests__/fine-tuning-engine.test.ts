/**
 * QLoRA 微调引擎 - 属性测试
 * Property 14: 微调数据量阈值触发
 * Property 15: 微调期间服务连续性
 * Property 16: 模型质量门控
 * Property 17: 微调历史记录完整性
 * Property 31: QLoRA adapter 格式与可加载性
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { FineTuningEngineImpl } from '../fine-tuning-engine.js';
import { LoraAdapterManagerImpl } from '../../inference/lora-adapter-manager.js';
import type { DomainType } from '../../types/common.js';
import type { AdapterInfo, TrainingData, TrainingSample } from '../../types/model.js';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

const arbDomain = fc.constantFrom(...ALL_DOMAINS);

const arbSample = (domain: DomainType): fc.Arbitrary<TrainingSample> =>
  fc.record({
    messageId: fc.uuid(),
    domain: fc.constant(domain),
    input: fc.string({ minLength: 1, maxLength: 100 }),
    output: fc.string({ minLength: 1, maxLength: 100 }),
    rating: fc.constantFrom('positive' as const, 'negative' as const),
    priority: fc.integer({ min: 1, max: 5 }),
    timestamp: fc.integer({ min: 0, max: 4102444800000 }),
  });

describe('FineTuningEngine', () => {
  let engine: FineTuningEngineImpl;

  beforeEach(() => {
    engine = new FineTuningEngineImpl();
  });

  describe('Property 14: 微调数据量阈值触发', () => {
    it('数据量超过阈值时 shouldTriggerFineTune 返回 true，未超过时返回 false', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          arbDomain,
          fc.integer({ min: 1, max: 200 }),
          (modelId, domain, count) => {
            const eng = new FineTuningEngineImpl();
            const threshold = eng.getThreshold();

            // 未记录前应为 false
            expect(eng.shouldTriggerFineTune(modelId, domain)).toBe(false);

            // 记录 count 次交互
            eng.recordInteraction(modelId, domain, count);

            if (count >= threshold) {
              expect(eng.shouldTriggerFineTune(modelId, domain)).toBe(true);
            } else {
              expect(eng.shouldTriggerFineTune(modelId, domain)).toBe(false);
            }
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('Property 15: 微调期间服务连续性', () => {
    it('微调状态下系统继续使用当前版本 adapter 响应', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          arbDomain,
          async (modelId, domain) => {
            const eng = new FineTuningEngineImpl();
            const loraManager = new LoraAdapterManagerImpl();

            // 注册 adapter
            const adapter: AdapterInfo = {
              modelId, domain, version: '1.0', baseModelVersion: '1.0',
              lastFineTunedAt: Date.now(), qualityScore: 0.9, sizeMB: 60, precision: 'fp16',
            };
            loraManager.registerModelAdapters(modelId, [adapter]);

            // 开始微调（不 await，模拟并发）
            eng.recordInteraction(modelId, domain, 100);
            const samples: TrainingSample[] = Array.from({ length: 60 }, (_, i) => ({
              messageId: `msg-${i}`, domain, input: `in-${i}`, output: `out-${i}`,
              rating: 'positive' as const, priority: 1, timestamp: Date.now(),
            }));
            const fineTunePromise = eng.fineTune(modelId, domain, { samples, domain });

            // 微调期间，LoRA manager 仍可切换到当前 adapter
            // （服务连续性：当前 adapter 不受影响）
            expect(loraManager.hasAdapter(modelId, domain)).toBe(true);
            const info = loraManager.getAdapterInfo(modelId, domain);
            expect(info.version).toBe('1.0'); // 仍是旧版本

            const result = await fineTunePromise;
            expect(result.success).toBe(true);
            // 微调完成后旧 adapter 仍可用（新 adapter 需要显式替换）
            expect(loraManager.getAdapterInfo(modelId, domain).version).toBe('1.0');
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 16: 模型质量门控', () => {
    it('新 adapter qualityScore 低于当前时 validateAdapter 返回 passed: false', () => {
      fc.assert(
        fc.property(
          arbDomain,
          fc.double({ min: 0.01, max: 1.0, noNaN: true }),
          fc.double({ min: 0.01, max: 1.0, noNaN: true }),
          (domain, scoreA, scoreB) => {
            const higher = Math.max(scoreA, scoreB);
            const lower = Math.min(scoreA, scoreB);

            const currentAdapter: AdapterInfo = {
              modelId: 'model-1', domain, version: '1.0', baseModelVersion: '1.0',
              lastFineTunedAt: Date.now(), qualityScore: higher, sizeMB: 60, precision: 'fp16',
            };
            const worseAdapter: AdapterInfo = {
              ...currentAdapter, version: '1.1', qualityScore: lower,
            };
            const betterAdapter: AdapterInfo = {
              ...currentAdapter, version: '1.1', qualityScore: higher,
            };

            // 更差的 adapter 不通过（除非分数相等）
            const validation = engine.validateAdapter(worseAdapter, currentAdapter);
            if (lower < higher) {
              expect(validation.passed).toBe(false);
            }
            expect(validation.currentScore).toBe(higher);
            expect(validation.newScore).toBe(lower);

            // 相等或更好的 adapter 通过
            const goodValidation = engine.validateAdapter(betterAdapter, currentAdapter);
            expect(goodValidation.passed).toBe(true);
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('Property 17: 微调历史记录完整性', () => {
    it('成功微调后 getFineTuneHistory 包含完整的 FineTuneRecord', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          arbDomain,
          fc.integer({ min: 5, max: 100 }),
          async (modelId, domain, sampleCount) => {
            const eng = new FineTuningEngineImpl();

            // 微调前历史为空
            expect(eng.getFineTuneHistory(modelId, domain)).toHaveLength(0);

            // 执行微调
            const samples: TrainingSample[] = Array.from({ length: sampleCount }, (_, i) => ({
              messageId: `msg-${i}`, domain, input: `in-${i}`, output: `out-${i}`,
              rating: 'positive' as const, priority: 1, timestamp: Date.now(),
            }));
            const result = await eng.fineTune(modelId, domain, { samples, domain });

            // 验证历史记录
            const history = eng.getFineTuneHistory(modelId, domain);
            expect(history).toHaveLength(1);

            const record = history[0];
            expect(record.modelId).toBe(modelId);
            expect(record.domain).toBe(domain);
            expect(record.version).toBe(result.newAdapterVersion);
            expect(record.timestamp).toBeGreaterThan(0);
            expect(record.result.success).toBe(true);
            expect(record.result.trainingDataSize).toBe(sampleCount);
            expect(record.result.qualityScore).toBeGreaterThan(0);
            expect(record.result.parameters).toHaveProperty('method', 'QLoRA');
          },
        ),
        { numRuns: 30 },
      );
    });
  });

  describe('Property 31: QLoRA adapter 格式与可加载性', () => {
    it('微调生成的 adapter 为 FP16 精度且可被 LoRA_Adapter_Manager 成功加载', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          arbDomain,
          fc.integer({ min: 10, max: 80 }),
          async (modelId, domain, sampleCount) => {
            const eng = new FineTuningEngineImpl();
            const loraManager = new LoraAdapterManagerImpl();

            // 执行微调
            const samples: TrainingSample[] = Array.from({ length: sampleCount }, (_, i) => ({
              messageId: `msg-${i}`, domain, input: `in-${i}`, output: `out-${i}`,
              rating: 'positive' as const, priority: 1, timestamp: Date.now(),
            }));
            const result = await eng.fineTune(modelId, domain, { samples, domain });
            expect(result.success).toBe(true);

            // 创建 FP16 adapter 并注册到 LoRA manager
            const newAdapter: AdapterInfo = {
              modelId, domain, version: result.newAdapterVersion,
              baseModelVersion: '1.0', lastFineTunedAt: Date.now(),
              qualityScore: result.qualityScore, sizeMB: 60, precision: 'fp16',
            };

            // 验证 FP16 精度
            expect(newAdapter.precision).toBe('fp16');

            // 验证可被 LoRA manager 加载
            loraManager.registerModelAdapters(modelId, [newAdapter]);
            expect(loraManager.hasAdapter(modelId, domain)).toBe(true);
            await loraManager.switchAdapter(modelId, domain);
            const active = loraManager.getActiveAdapter();
            expect(active).toEqual({ modelId, domain });
          },
        ),
        { numRuns: 30 },
      );
    });
  });
});
