/**
 * 云端 API 与隐私过滤类型定义
 */

// ===== 云端 API =====

export interface CloudAPIRequest {
  messages: { role: string; content: string }[];
  maxTokens?: number;
  temperature?: number;
}

export interface CloudAPIResponse {
  content: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUSD: number;
  modelIdentifier: string;
  latencyMs: number;
}

export interface CostSummary {
  totalCostUSD: number;
  dailyCostUSD: number;
  monthlyCostUSD: number;
  callCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  perModelCosts: Record<string, number>;
}

export interface CostLimits {
  dailyLimitUSD: number | null;
  monthlyLimitUSD: number | null;
}

// ===== 隐私过滤 =====

export type SensitiveDataType =
  | 'name'
  | 'phone'
  | 'address'
  | 'id_card'
  | 'bank_card'
  | 'email'
  | 'custom';

export interface FilterResult {
  filteredText: string;
  mappings: SensitiveMapping[];
  detectedCount: number;
  detectedTypes: SensitiveDataType[];
}

export interface SensitiveMapping {
  placeholder: string;
  originalValue: string;
  type: SensitiveDataType;
  startIndex: number;
  endIndex: number;
}

export interface CustomSensitivePattern {
  name: string;
  regex: string;
  placeholder: string;
}

export interface FilterStats {
  totalFiltered: number;
  byType: Record<SensitiveDataType, number>;
}
