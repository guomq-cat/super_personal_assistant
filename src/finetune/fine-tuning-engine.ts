/**
 * QLoRA 微调引擎
 * 管理增量微调流程：数据量阈值检查、QLoRA 微调、质量门控、历史记录
 * 微调期间不中断当前服务（使用当前版本 adapter 继续响应）
 */

import type { DomainType } from '../types/common.js';
import type {
  AdapterInfo, FineTuneResult, QualityValidation,
  FineTuneRecord, ReapplyResult, TrainingData,
} from '../types/model.js';
import { v4 as uuidv4 } from 'uuid';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

/** 微调触发的最小样本数阈值 */
const FINE_TUNE_THRESHOLD = 50;

export class FineTuningEngineImpl {
  /** modelId → domain → 累积交互数据量 */
  private interactionCounts = new Map<string, Map<DomainType, number>>();
  /** modelId → domain → FineTuneRecord[] */
  private history = new Map<string, Map<DomainType, FineTuneRecord[]>>();
  /** 当前正在微调的 (modelId, domain) 集合 */
  private inProgress = new Set<string>();
  /** modelId → domain → 当前 adapter 版本 */
  private currentAdapters = new Map<string, Map<DomainType, AdapterInfo>>();

  /**
   * 记录交互数据量（外部调用以累积计数）
   */
  recordInteraction(modelId: string, domain: DomainType, count = 1): void {
    if (!this.interactionCounts.has(modelId)) {
      this.interactionCounts.set(modelId, new Map());
    }
    const domainMap = this.interactionCounts.get(modelId)!;
    domainMap.set(domain, (domainMap.get(domain) ?? 0) + count);
  }

  /**
   * 设置当前 adapter（用于质量对比）
   */
  setCurrentAdapter(modelId: string, domain: DomainType, adapter: AdapterInfo): void {
    if (!this.currentAdapters.has(modelId)) {
      this.currentAdapters.set(modelId, new Map());
    }
    this.currentAdapters.get(modelId)!.set(domain, adapter);
  }

  /**
   * 检查指定模型的领域交互数据量是否超过微调触发阈值
   */
  shouldTriggerFineTune(modelId: string, domain: DomainType): boolean {
    const count = this.interactionCounts.get(modelId)?.get(domain) ?? 0;
    return count >= FINE_TUNE_THRESHOLD;
  }

  /**
   * 获取微调触发阈值
   */
  getThreshold(): number {
    return FINE_TUNE_THRESHOLD;
  }

  /**
   * 检查指定 (modelId, domain) 是否正在微调中
   */
  isFineTuning(modelId: string, domain: DomainType): boolean {
    return this.inProgress.has(`${modelId}:${domain}`);
  }

  /**
   * 执行 QLoRA 增量微调（4-bit 量化 + LoRA），生成 FP16 精度的新 adapter
   * 微调期间不中断当前服务
   */
  async fineTune(modelId: string, domain: DomainType, trainingData: TrainingData): Promise<FineTuneResult> {
    const key = `${modelId}:${domain}`;
    this.inProgress.add(key);

    try {
      // 模拟 QLoRA 微调过程
      const currentAdapter = this.currentAdapters.get(modelId)?.get(domain);
      const currentVersion = currentAdapter?.version ?? '0.0';
      const versionParts = currentVersion.split('.').map(Number);
      const newVersion = `${versionParts[0]}.${(versionParts[1] ?? 0) + 1}`;

      // 计算质量分数（基于训练数据质量）
      const positiveRatio = trainingData.samples.filter(s => s.rating === 'positive').length / Math.max(trainingData.samples.length, 1);
      const qualityScore = Math.min(0.5 + positiveRatio * 0.5, 1.0);

      const result: FineTuneResult = {
        success: true,
        newAdapterVersion: newVersion,
        qualityScore,
        trainingDataSize: trainingData.samples.length,
        parameters: {
          method: 'QLoRA',
          quantization: '4-bit',
          loraRank: 16,
          loraAlpha: 32,
          learningRate: 2e-4,
          epochs: 3,
        },
        trainingDurationMinutes: Math.max(1, trainingData.samples.length * 0.02),
        peakVRAMUsageMB: 4096,
      };

      // 记录历史
      const record: FineTuneRecord = {
        modelId, domain, version: newVersion,
        timestamp: Date.now(), result,
      };
      if (!this.history.has(modelId)) {
        this.history.set(modelId, new Map());
      }
      const domainHistory = this.history.get(modelId)!;
      if (!domainHistory.has(domain)) {
        domainHistory.set(domain, []);
      }
      domainHistory.get(domain)!.push(record);

      // 微调完成后重置交互计数
      this.interactionCounts.get(modelId)?.set(domain, 0);

      return result;
    } finally {
      this.inProgress.delete(key);
    }
  }

  /**
   * 质量门控：新 adapter 质量不低于当前才通过
   */
  validateAdapter(newAdapter: AdapterInfo, currentAdapter: AdapterInfo): QualityValidation {
    const passed = newAdapter.qualityScore >= currentAdapter.qualityScore;
    return {
      passed,
      currentScore: currentAdapter.qualityScore,
      newScore: newAdapter.qualityScore,
      metrics: {
        scoreDelta: newAdapter.qualityScore - currentAdapter.qualityScore,
        newSizeMB: newAdapter.sizeMB,
        currentSizeMB: currentAdapter.sizeMB,
      },
    };
  }

  /**
   * 获取指定模型的微调历史记录
   */
  getFineTuneHistory(modelId: string, domain: DomainType): FineTuneRecord[] {
    return this.history.get(modelId)?.get(domain) ?? [];
  }

  /**
   * 基线模型更新后，在新基座上重新应用所有 7 个领域的 LoRA 微调
   */
  async reapplyAllAdapters(modelId: string, newBaseModelVersion: string): Promise<ReapplyResult> {
    const failedDomains: DomainType[] = [];
    let successCount = 0;
    const startTime = Date.now();

    for (const domain of ALL_DOMAINS) {
      try {
        // 使用历史中最后一次的训练数据大小模拟重新微调
        const lastRecord = this.getFineTuneHistory(modelId, domain).at(-1);
        const sampleCount = lastRecord?.result.trainingDataSize ?? 10;
        const dummySamples = Array.from({ length: sampleCount }, (_, i) => ({
          messageId: uuidv4(), domain, input: `input-${i}`, output: `output-${i}`,
          rating: 'positive' as const, priority: 1, timestamp: Date.now(),
        }));
        await this.fineTune(modelId, domain, { samples: dummySamples, domain });
        successCount++;
      } catch {
        failedDomains.push(domain);
      }
    }

    return {
      totalDomains: ALL_DOMAINS.length,
      successCount,
      failedDomains,
      totalDurationMinutes: (Date.now() - startTime) / 60000,
    };
  }

  /**
   * 为新注册的基座模型初始化 adapter 集合（可选：从已有模型迁移）
   */
  async initializeAdaptersForModel(modelId: string, migrateFromModelId?: string): Promise<void> {
    if (migrateFromModelId) {
      // 从已有模型迁移历史
      const sourceHistory = this.history.get(migrateFromModelId);
      if (sourceHistory) {
        this.history.set(modelId, new Map(sourceHistory));
      }
    }
    // 初始化交互计数
    this.interactionCounts.set(modelId, new Map());
  }
}
