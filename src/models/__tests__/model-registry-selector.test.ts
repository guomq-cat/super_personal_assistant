/**
 * Model Registry & Model Selector 属性测试
 * Property 41: 模型注册表完整性
 * Property 42: 智能模型选择正确性
 * Property 43: 用户手动选择优先级
 * Property 44: 模型选择资源约束
 * Property 46: 模型注册与移除一致性
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { ModelRegistryImpl } from '../model-registry.js';
import { ModelSelectorImpl } from '../model-selector.js';
import type { DomainType, CapabilityType } from '../../types/common.js';
import type { BaseModelConfig, ModelSelectionContext } from '../../types/model.js';

let registry: ModelRegistryImpl;
let selector: ModelSelectorImpl;

beforeEach(() => {
  registry = new ModelRegistryImpl();
  selector = new ModelSelectorImpl(registry);
});

const arbCapability = fc.constantFrom<CapabilityType>('text', 'vision', 'code', 'math', 'reasoning', 'multilingual');
const arbDomain = fc.constantFrom<DomainType>(
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
);

const arbModelConfig = fc.record({
  name: fc.string({ minLength: 1, maxLength: 30 }),
  filePath: fc.constant('models/test.gguf'),
  quantization: fc.constant('Q4_K_M'),
  parameterCount: fc.constant('7B'),
  capabilities: fc.uniqueArray(arbCapability, { minLength: 1, maxLength: 4 }),
  benchmarks: fc.record({
    textGeneration: fc.integer({ min: 0, max: 100 }),
    visionUnderstanding: fc.integer({ min: 0, max: 100 }),
    codeGeneration: fc.integer({ min: 0, max: 100 }),
    overallScore: fc.integer({ min: 0, max: 100 }),
  }),
  resourceRequirements: fc.record({
    vramMB: fc.integer({ min: 1000, max: 8000 }),
    ramMB: fc.integer({ min: 2000, max: 16000 }),
    diskMB: fc.integer({ min: 1000, max: 10000 }),
  }),
}) as fc.Arbitrary<BaseModelConfig>;

// ===== Property 41: 模型注册表完整性 =====
describe('Property 41: 模型注册表完整性', () => {
  it('注册模型后 listModels 应包含该模型', async () => {
    await fc.assert(
      fc.asyncProperty(arbModelConfig, async (config) => {
        const model = await registry.registerModel(config);
        const list = registry.listModels();
        expect(list.some(m => m.id === model.id)).toBe(true);
        const found = registry.getModel(model.id);
        expect(found).not.toBeNull();
        expect(found!.name).toBe(config.name);
        expect(found!.capabilities).toEqual(config.capabilities);
      }),
      { numRuns: 20 },
    );
  });

  it('默认应预装 3 个模型', () => {
    const models = registry.listModels();
    expect(models.length).toBe(3);
    expect(models.some(m => m.name === 'Qwen2.5-VL-7B')).toBe(true);
    expect(models.some(m => m.name === 'ERNIE-4.5-VL-28B-A3B')).toBe(true);
    expect(models.some(m => m.name === 'Qwen2.5-Coder-7B')).toBe(true);
  });
});

// ===== Property 42: 智能模型选择正确性 =====
describe('Property 42: 智能模型选择正确性', () => {
  it('图片任务应选择视觉能力最强的模型', () => {
    const context: ModelSelectionContext = {
      domain: 'professional_work',
      requiredCapabilities: ['vision'],
      messageModality: 'image',
      hasImage: true,
      hasAudio: false,
      availableVRAMMB: 16000,
      hybridModeEnabled: false,
    };
    const result = selector.selectModel(context);
    // ERNIE-4.5-VL 视觉评分 92，应该被选中
    expect(result.modelName).toBe('ERNIE-4.5-VL-28B-A3B');
    expect(result.selectionMode).toBe('auto');
  });

  it('代码任务应选择代码能力最强的模型', () => {
    const context: ModelSelectionContext = {
      domain: 'professional_work',
      requiredCapabilities: ['code'],
      messageModality: 'text',
      hasImage: false,
      hasAudio: false,
      availableVRAMMB: 16000,
      hybridModeEnabled: false,
    };
    const result = selector.selectModel(context);
    expect(result.modelName).toBe('Qwen2.5-Coder-7B');
  });
});

// ===== Property 43: 用户手动选择优先级 =====
describe('Property 43: 用户手动选择优先级', () => {
  it('设置手动选择后应始终返回该模型', () => {
    const models = registry.listModels();
    const targetModel = models[0];
    selector.setManualSelection(targetModel.id);

    fc.assert(
      fc.property(arbDomain, (domain) => {
        const context: ModelSelectionContext = {
          domain,
          requiredCapabilities: ['text'],
          messageModality: 'text',
          hasImage: false, hasAudio: false,
          availableVRAMMB: 16000,
          hybridModeEnabled: false,
        };
        const result = selector.selectModel(context);
        expect(result.modelId).toBe(targetModel.id);
        expect(result.selectionMode).toBe('manual');
      }),
      { numRuns: 20 },
    );
  });

  it('清除手动选择后应恢复自动选择', () => {
    const models = registry.listModels();
    selector.setManualSelection(models[0].id);
    selector.setManualSelection(null);
    expect(selector.getSelectionMode()).toBe('auto');
  });
});

// ===== Property 44: 模型选择资源约束 =====
describe('Property 44: 模型选择资源约束', () => {
  it('选定模型的 VRAM 需求不应超过可用量', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2000, max: 20000 }),
        (availableVRAM) => {
          const context: ModelSelectionContext = {
            domain: 'time_management',
            requiredCapabilities: ['text'],
            messageModality: 'text',
            hasImage: false, hasAudio: false,
            availableVRAMMB: availableVRAM,
            hybridModeEnabled: false,
          };
          try {
            const result = selector.selectModel(context);
            const model = registry.getModel(result.modelId);
            expect(model).not.toBeNull();
            if (!model!.isCloud) {
              expect(model!.resourceRequirements.vramMB).toBeLessThanOrEqual(availableVRAM);
            }
          } catch {
            // 如果没有合适的模型，应该抛出错误
            expect(availableVRAM).toBeLessThan(2048);
          }
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ===== Property 46: 模型注册与移除一致性 =====
describe('Property 46: 模型注册与移除一致性', () => {
  it('注册后存在，移除后不存在', async () => {
    await fc.assert(
      fc.asyncProperty(arbModelConfig, async (config) => {
        const model = await registry.registerModel(config);
        expect(registry.getModel(model.id)).not.toBeNull();

        await registry.unregisterModel(model.id);
        expect(registry.getModel(model.id)).toBeNull();
        expect(registry.listModels().every(m => m.id !== model.id)).toBe(true);
      }),
      { numRuns: 15 },
    );
  });

  it('加载和卸载模型状态正确', async () => {
    const models = registry.listModels();
    const model = models[0];

    await registry.loadModel(model.id);
    expect(registry.getActiveModel()?.id).toBe(model.id);
    expect(registry.getModel(model.id)?.state).toBe('loaded');

    await registry.unloadModel();
    expect(registry.getActiveModel()).toBeNull();
    expect(registry.getModel(model.id)?.state).toBe('unloaded');
  });
});
