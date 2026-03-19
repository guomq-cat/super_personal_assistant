/**
 * 智能模型选择器
 * 根据任务类型、领域特征、模态需求和资源约束
 * 从 Model_Registry 中智能选择最合适的基座模型
 */

import type { CapabilityType } from '../types/common.js';
import type {
  ModelSelectionContext, ModelSelectionResult, AlternativeModel,
  ModelSelectionRecord, RegisteredModel, ModelBenchmarks,
} from '../types/model.js';
import { ModelRegistryImpl } from './model-registry.js';

export class ModelSelectorImpl {
  private manualModelId: string | null = null;
  private selectionHistory: ModelSelectionRecord[] = [];

  constructor(private registry: ModelRegistryImpl) {}

  /**
   * 根据任务需求自动选择最佳基座模型
   */
  selectModel(context: ModelSelectionContext): ModelSelectionResult {
    // 用户手动选择优先级最高
    if (this.manualModelId) {
      const model = this.registry.getModel(this.manualModelId);
      if (model) {
        const result: ModelSelectionResult = {
          modelId: model.id,
          modelName: model.name,
          reason: '用户手动选择',
          selectionMode: 'manual',
          score: 1.0,
          isCloud: model.isCloud ?? false,
        };
        this.recordSelection(context, result, false);
        return result;
      }
    }

    // 获取候选模型
    let candidates = this.registry.listModels();

    // Hybrid_Mode 过滤：未启用时仅选择本地模型
    if (!context.hybridModeEnabled) {
      candidates = candidates.filter(m => !m.isCloud);
    }

    // 资源约束过滤
    candidates = candidates.filter(m =>
      m.isCloud || m.resourceRequirements.vramMB <= context.availableVRAMMB,
    );

    if (candidates.length === 0) {
      throw new Error('No suitable model available for the given constraints');
    }

    // 计算每个候选模型的匹配得分
    const scored = candidates.map(m => ({
      model: m,
      score: this.computeScore(m, context),
    }));

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
    const alternatives: AlternativeModel[] = scored.slice(1, 4).map(s => ({
      modelId: s.model.id,
      modelName: s.model.name,
      score: s.score,
      reason: this.explainAlternative(s.model, best.model),
    }));

    const result: ModelSelectionResult = {
      modelId: best.model.id,
      modelName: best.model.name,
      reason: this.explainSelection(best.model, context),
      selectionMode: 'auto',
      score: best.score,
      isCloud: best.model.isCloud ?? false,
      alternativeModels: alternatives,
    };

    this.recordSelection(context, result, false);
    return result;
  }

  setManualSelection(modelId: string | null): void {
    this.manualModelId = modelId;
  }

  getSelectionMode(): 'manual' | 'auto' {
    return this.manualModelId ? 'manual' : 'auto';
  }

  getManualSelection(): string | null {
    return this.manualModelId;
  }

  recordUserPreference(context: ModelSelectionContext, chosenModelId: string): void {
    const model = this.registry.getModel(chosenModelId);
    if (!model) return;
    const result: ModelSelectionResult = {
      modelId: chosenModelId, modelName: model.name,
      reason: '用户偏好', selectionMode: 'manual',
      score: 1.0, isCloud: model.isCloud ?? false,
    };
    this.recordSelection(context, result, true);
  }

  getSelectionHistory(limit?: number): ModelSelectionRecord[] {
    const history = [...this.selectionHistory].reverse();
    return limit ? history.slice(0, limit) : history;
  }

  private computeScore(model: RegisteredModel, context: ModelSelectionContext): number {
    let score = 0;
    const b = model.benchmarks;

    // 能力匹配
    for (const cap of context.requiredCapabilities) {
      if (model.capabilities.includes(cap)) score += 0.15;
    }

    // 模态匹配
    if (context.hasImage && model.capabilities.includes('vision')) {
      score += 0.2 * ((b.visionUnderstanding ?? 0) / 100);
    }
    if (context.requiredCapabilities.includes('code')) {
      score += 0.2 * ((b.codeGeneration ?? 0) / 100);
    }
    if (context.requiredCapabilities.includes('math')) {
      score += 0.15 * ((b.mathReasoning ?? 0) / 100);
    }

    // 通用能力
    score += 0.2 * ((b.overallScore ?? 0) / 100);

    // 资源效率（更小的模型在资源受限时得分更高）
    if (!model.isCloud) {
      const efficiency = 1 - (model.resourceRequirements.vramMB / context.availableVRAMMB);
      score += 0.1 * Math.max(0, efficiency);
    }

    return Math.min(1, score);
  }

  private explainSelection(model: RegisteredModel, context: ModelSelectionContext): string {
    if (context.hasImage) return `选择 ${model.name}：视觉理解能力评分 ${model.benchmarks.visionUnderstanding ?? 'N/A'}`;
    if (context.requiredCapabilities.includes('code')) return `选择 ${model.name}：代码生成能力评分 ${model.benchmarks.codeGeneration ?? 'N/A'}`;
    return `选择 ${model.name}：综合评分 ${model.benchmarks.overallScore ?? 'N/A'}`;
  }

  private explainAlternative(alt: RegisteredModel, best: RegisteredModel): string {
    return `${alt.name} 综合评分低于 ${best.name}`;
  }

  private recordSelection(context: ModelSelectionContext, result: ModelSelectionResult, overridden: boolean): void {
    this.selectionHistory.push({
      timestamp: Date.now(),
      context,
      result,
      userOverridden: overridden,
    });
  }
}
