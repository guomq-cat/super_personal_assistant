/**
 * 智能资源管理器
 * 监控系统资源，管理 LoRA adapter 的 LRU 缓存，在资源不足时自动降级
 * 降级顺序：卸载 STT/TTS → 禁用推测解码 → 降低量化 → 切换更小模型
 */

import type { DomainType } from '../types/common.js';
import type { ResourceUsage, DegradationResult, CachePolicy } from '../types/resource.js';

/** 降级步骤定义（按优先级排序） */
const DEGRADATION_STEPS: Array<{
  action: DegradationResult['action'];
  description: string;
  freedMB: number;
}> = [
  { action: 'disable_speculative', description: '禁用推测解码', freedMB: 512 },
  { action: 'reduce_quantization', description: '降低量化精度 (FP16→Q8→Q4)', freedMB: 1024 },
  { action: 'reduce_model_size', description: '切换到更小模型', freedMB: 2048 },
];

export class ResourceManagerImpl {
  private usage: ResourceUsage;
  private cachePolicy: CachePolicy;
  private degradationIndex = 0;
  private degradationHistory: DegradationResult[] = [];

  constructor(opts?: {
    gpuMemoryTotalMB?: number;
    cpuMemoryTotalMB?: number;
  }) {
    this.usage = {
      gpuMemoryTotalMB: opts?.gpuMemoryTotalMB ?? 8192,
      gpuMemoryUsedMB: 0,
      cpuMemoryTotalMB: opts?.cpuMemoryTotalMB ?? 16384,
      cpuMemoryUsedMB: 0,
      gpuUtilizationPercent: 0,
      activeAdapterCount: 0,
    };
    this.cachePolicy = {
      maxCachedAdapters: 3,
      evictionStrategy: 'lru',
      preloadDomains: [],
    };
  }

  /**
   * 获取当前资源使用情况
   */
  getResourceUsage(): ResourceUsage {
    return { ...this.usage };
  }

  /**
   * 模拟设置资源使用（测试用）
   */
  setResourceUsage(partial: Partial<ResourceUsage>): void {
    Object.assign(this.usage, partial);
  }

  /**
   * 分配 GPU 内存
   */
  allocate(mb: number): boolean {
    if (!this.canAllocate(mb)) return false;
    this.usage.gpuMemoryUsedMB += mb;
    return true;
  }

  /**
   * 释放 GPU 内存
   */
  release(mb: number): void {
    this.usage.gpuMemoryUsedMB = Math.max(0, this.usage.gpuMemoryUsedMB - mb);
  }

  /**
   * 检查是否有足够资源执行操作
   */
  canAllocate(requiredMB: number): boolean {
    const available = this.usage.gpuMemoryTotalMB - this.usage.gpuMemoryUsedMB;
    return available >= requiredMB;
  }

  /**
   * 资源不足时自动降级策略
   * 按优先级顺序执行：禁用推测解码 → 降低量化 → 切换更小模型
   * 每次调用执行一步降级
   */
  applyDegradation(): DegradationResult {
    if (this.degradationIndex >= DEGRADATION_STEPS.length) {
      return { action: 'none', previousConfig: 'minimal', newConfig: 'minimal', freedMemoryMB: 0 };
    }

    const step = DEGRADATION_STEPS[this.degradationIndex];
    const previousConfig = this.degradationIndex === 0
      ? 'full'
      : DEGRADATION_STEPS[this.degradationIndex - 1].description;

    const result: DegradationResult = {
      action: step.action,
      previousConfig,
      newConfig: step.description,
      freedMemoryMB: step.freedMB,
    };

    // 释放内存
    this.usage.gpuMemoryUsedMB = Math.max(0, this.usage.gpuMemoryUsedMB - step.freedMB);
    this.degradationIndex++;
    this.degradationHistory.push(result);

    return result;
  }

  /**
   * 重置降级状态（例如资源恢复后）
   */
  resetDegradation(): void {
    this.degradationIndex = 0;
    this.degradationHistory = [];
  }

  /**
   * 获取降级历史
   */
  getDegradationHistory(): DegradationResult[] {
    return [...this.degradationHistory];
  }

  /**
   * 获取 LoRA adapter LRU 缓存策略
   */
  getAdapterCachePolicy(): CachePolicy {
    return { ...this.cachePolicy };
  }

  /**
   * 更新缓存策略
   */
  updateCachePolicy(policy: CachePolicy): void {
    this.cachePolicy = { ...policy };
  }

  /**
   * 获取可用 GPU 内存（供 Model_Selector 使用）
   */
  getAvailableVRAMMB(): number {
    return this.usage.gpuMemoryTotalMB - this.usage.gpuMemoryUsedMB;
  }
}
