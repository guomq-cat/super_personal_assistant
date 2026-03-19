/**
 * 模型注册表
 * 管理系统中所有已安装的本地基座模型和云端 API 模型
 */

import type { CapabilityType } from '../types/common.js';
import type {
  BaseModelConfig, RegisteredModel, ModelBenchmarks,
  ModelFilter, ModelResourceRequirements,
} from '../types/model.js';
import { v4 as uuidv4 } from 'uuid';

export class ModelRegistryImpl {
  private models = new Map<string, RegisteredModel>();
  private activeModelId: string | null = null;

  constructor() {
    this.registerDefaultModels();
  }

  async registerModel(config: BaseModelConfig): Promise<RegisteredModel> {
    if (config.isCloud && !config.cloudConfig) {
      throw new Error('Cloud model must have cloudConfig');
    }
    const model: RegisteredModel = {
      ...config,
      id: uuidv4(),
      registeredAt: Date.now(),
      lastUsedAt: 0,
      adapterCount: config.isCloud ? 0 : 7,
      isDefault: this.models.size === 0,
      state: config.isCloud ? 'cloud' : 'unloaded',
    };
    this.models.set(model.id, model);
    return model;
  }

  async unregisterModel(modelId: string): Promise<void> {
    if (this.activeModelId === modelId) {
      this.activeModelId = null;
    }
    this.models.delete(modelId);
  }

  listModels(): RegisteredModel[] {
    return [...this.models.values()];
  }

  getModel(modelId: string): RegisteredModel | null {
    return this.models.get(modelId) ?? null;
  }

  async updateBenchmarks(modelId: string, benchmarks: ModelBenchmarks): Promise<void> {
    const model = this.models.get(modelId);
    if (!model) throw new Error(`Model not found: ${modelId}`);
    model.benchmarks = { ...model.benchmarks, ...benchmarks };
  }

  queryModels(filter: ModelFilter): RegisteredModel[] {
    let results = [...this.models.values()];

    if (filter.capabilities?.length) {
      results = results.filter(m =>
        filter.capabilities!.every(c => m.capabilities.includes(c)),
      );
    }
    if (filter.maxVRAMMB !== undefined) {
      results = results.filter(m => m.resourceRequirements.vramMB <= filter.maxVRAMMB!);
    }
    if (filter.minBenchmark) {
      results = results.filter(m => {
        for (const [key, minVal] of Object.entries(filter.minBenchmark!)) {
          const actual = m.benchmarks[key as keyof ModelBenchmarks];
          if (actual !== undefined && minVal !== undefined && actual < minVal) return false;
        }
        return true;
      });
    }
    if (filter.sortBy) {
      const dir = filter.sortOrder === 'asc' ? 1 : -1;
      results.sort((a, b) => {
        const aVal = a.benchmarks[filter.sortBy!] ?? 0;
        const bVal = b.benchmarks[filter.sortBy!] ?? 0;
        return (aVal - bVal) * dir;
      });
    }
    return results;
  }

  getActiveModel(): RegisteredModel | null {
    if (!this.activeModelId) return null;
    return this.models.get(this.activeModelId) ?? null;
  }

  async loadModel(modelId: string): Promise<void> {
    const model = this.models.get(modelId);
    if (!model) throw new Error(`Model not found: ${modelId}`);
    if (model.isCloud) throw new Error('Cannot load cloud model into memory');

    // 卸载当前模型
    if (this.activeModelId) {
      const current = this.models.get(this.activeModelId);
      if (current && current.state !== 'cloud') current.state = 'unloaded';
    }

    model.state = 'loaded';
    model.lastUsedAt = Date.now();
    this.activeModelId = modelId;
  }

  async unloadModel(): Promise<void> {
    if (this.activeModelId) {
      const model = this.models.get(this.activeModelId);
      if (model && model.state !== 'cloud') model.state = 'unloaded';
      this.activeModelId = null;
    }
  }

  private registerDefaultModels(): void {
    const defaults: BaseModelConfig[] = [
      {
        name: 'Qwen2.5-VL-7B',
        filePath: 'models/qwen2.5-vl-7b-q4_k_m.gguf',
        quantization: 'Q4_K_M',
        parameterCount: '7B',
        capabilities: ['text', 'vision', 'reasoning', 'multilingual'],
        benchmarks: { textGeneration: 82, visionUnderstanding: 78, generalReasoning: 80, multilingualAbility: 85, overallScore: 81 },
        resourceRequirements: { vramMB: 5120, ramMB: 8192, diskMB: 5120 },
        description: '通用 VLM，文本+图像理解，通用领域默认模型',
      },
      {
        name: 'ERNIE-4.5-VL-28B-A3B',
        filePath: 'models/ernie-4.5-vl-28b-a3b-q4_k_m.gguf',
        quantization: 'Q4_K_M',
        parameterCount: '28B-A3B',
        capabilities: ['text', 'vision', 'reasoning'],
        benchmarks: { textGeneration: 75, visionUnderstanding: 92, generalReasoning: 78, overallScore: 80 },
        resourceRequirements: { vramMB: 2048, ramMB: 4096, diskMB: 2048 },
        description: 'MoE VLM，视觉理解能力更强，图片理解任务首选',
      },
      {
        name: 'Qwen2.5-Coder-7B',
        filePath: 'models/qwen2.5-coder-7b-q4_k_m.gguf',
        quantization: 'Q4_K_M',
        parameterCount: '7B',
        capabilities: ['text', 'code', 'math', 'reasoning'],
        benchmarks: { textGeneration: 78, codeGeneration: 90, mathReasoning: 88, generalReasoning: 82, overallScore: 84 },
        resourceRequirements: { vramMB: 4608, ramMB: 8192, diskMB: 4608 },
        description: '代码专用，代码生成和数学推理任务首选',
      },
    ];

    for (const config of defaults) {
      const model: RegisteredModel = {
        ...config,
        id: uuidv4(),
        registeredAt: Date.now(),
        lastUsedAt: 0,
        adapterCount: 7,
        isDefault: this.models.size === 0,
        state: 'unloaded',
      };
      this.models.set(model.id, model);
    }
  }
}
