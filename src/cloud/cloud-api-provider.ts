/**
 * 云端 API 提供者
 * 管理与云端大模型 API 的通信，处理 API 调用、Token 计量和费用追踪
 * 仅在用户主动启用 Hybrid_Mode 后可用，默认关闭
 */

import type {
  CloudAPIRequest, CloudAPIResponse, CostSummary, CostLimits,
} from '../types/cloud.js';
import type { LocalDataStoreImpl } from '../data/local-data-store.js';

interface UsageRecord {
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  costUSD: number;
  timestamp: number;
}

export class CloudAPIProviderImpl {
  private hybridMode = false;
  private apiKeys = new Map<string, string>();
  private usageRecords: UsageRecord[] = [];
  private costLimits: CostLimits = { dailyLimitUSD: null, monthlyLimitUSD: null };
  private online = true;

  constructor(private dataStore?: LocalDataStoreImpl) {}

  /**
   * 发送请求到云端 API 模型
   */
  async sendRequest(modelId: string, request: CloudAPIRequest): Promise<CloudAPIResponse> {
    if (!this.hybridMode) throw new Error('Hybrid mode is not enabled');
    if (!this.online) throw new Error('Network is offline');
    if (!this.isConfigured(modelId)) throw new Error(`API key not configured for model: ${modelId}`);
    if (this.isCostLimitReached(modelId)) throw new Error('Cost limit reached');

    // 模拟 API 调用
    const inputTokens = request.messages.reduce((sum, m) => sum + m.content.length / 4, 0);
    const outputTokens = (request.maxTokens ?? 100);
    const costUSD = inputTokens * 0.00001 + outputTokens * 0.00003;

    const record: UsageRecord = { modelId, inputTokens, outputTokens, costUSD, timestamp: Date.now() };
    this.usageRecords.push(record);

    return {
      content: `[Cloud Response] 模拟云端模型 ${modelId} 的响应`,
      inputTokens, outputTokens, estimatedCostUSD: costUSD,
      modelIdentifier: modelId, latencyMs: 200 + Math.random() * 300,
    };
  }

  isConfigured(modelId: string): boolean { return this.apiKeys.has(modelId); }

  async setAPIKey(modelId: string, apiKey: string): Promise<void> {
    this.apiKeys.set(modelId, apiKey);
    this.dataStore?.save(`cloud_api_key_${modelId}`, { encrypted: true });
  }

  async removeAPIKey(modelId: string): Promise<void> {
    this.apiKeys.delete(modelId);
    this.dataStore?.delete(`cloud_api_key_${modelId}`);
  }

  getCostSummary(modelId?: string): CostSummary {
    const now = Date.now();
    const dayStart = now - 24 * 60 * 60 * 1000;
    const monthStart = now - 30 * 24 * 60 * 60 * 1000;
    const records = modelId ? this.usageRecords.filter(r => r.modelId === modelId) : this.usageRecords;

    const perModelCosts: Record<string, number> = {};
    for (const r of records) {
      perModelCosts[r.modelId] = (perModelCosts[r.modelId] ?? 0) + r.costUSD;
    }

    return {
      totalCostUSD: records.reduce((s, r) => s + r.costUSD, 0),
      dailyCostUSD: records.filter(r => r.timestamp >= dayStart).reduce((s, r) => s + r.costUSD, 0),
      monthlyCostUSD: records.filter(r => r.timestamp >= monthStart).reduce((s, r) => s + r.costUSD, 0),
      callCount: records.length,
      totalInputTokens: records.reduce((s, r) => s + r.inputTokens, 0),
      totalOutputTokens: records.reduce((s, r) => s + r.outputTokens, 0),
      perModelCosts,
    };
  }

  setCostLimit(limits: CostLimits): void { this.costLimits = { ...limits }; }
  getCostLimits(): CostLimits { return { ...this.costLimits }; }

  isCostLimitReached(modelId?: string): boolean {
    const summary = this.getCostSummary(modelId);
    if (this.costLimits.dailyLimitUSD !== null && summary.dailyCostUSD >= this.costLimits.dailyLimitUSD) return true;
    if (this.costLimits.monthlyLimitUSD !== null && summary.monthlyCostUSD >= this.costLimits.monthlyLimitUSD) return true;
    return false;
  }

  setHybridMode(enabled: boolean): void { this.hybridMode = enabled; }
  isHybridModeEnabled(): boolean { return this.hybridMode; }
  setOnline(online: boolean): void { this.online = online; }
  isOnline(): boolean { return this.online; }
}
