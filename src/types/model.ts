/**
 * 模型注册、选择与推理相关类型定义
 */

import type { DomainType, CapabilityType, MessageModality } from './common.js';

// ===== 模型注册表 =====

export interface BaseModelConfig {
  name: string;
  filePath: string;
  quantization: string;
  parameterCount: string;
  capabilities: CapabilityType[];
  benchmarks: ModelBenchmarks;
  resourceRequirements: ModelResourceRequirements;
  description?: string;
  source?: string;
  isCloud?: boolean;
  cloudConfig?: CloudModelConfig;
}

export interface CloudModelConfig {
  provider: string;
  apiEndpoint: string;
  modelIdentifier: string;
  pricingPerInputToken: number;
  pricingPerOutputToken: number;
}

export interface RegisteredModel extends BaseModelConfig {
  id: string;
  registeredAt: number;
  lastUsedAt: number;
  adapterCount: number;
  isDefault: boolean;
  state: 'loaded' | 'unloaded' | 'cloud';
}

export interface ModelBenchmarks {
  textGeneration?: number;
  visionUnderstanding?: number;
  codeGeneration?: number;
  mathReasoning?: number;
  generalReasoning?: number;
  multilingualAbility?: number;
  overallScore?: number;
}

export interface ModelResourceRequirements {
  vramMB: number;
  ramMB: number;
  diskMB: number;
  minGPUCompute?: number;
}

export interface ModelFilter {
  capabilities?: CapabilityType[];
  minBenchmark?: Partial<ModelBenchmarks>;
  maxVRAMMB?: number;
  sortBy?: keyof ModelBenchmarks;
  sortOrder?: 'asc' | 'desc';
}

// ===== 模型选择 =====

export interface ModelSelectionContext {
  domain: DomainType | null;
  requiredCapabilities: CapabilityType[];
  messageModality: MessageModality;
  hasImage: boolean;
  hasAudio: boolean;
  availableVRAMMB: number;
  userPreferredModelId?: string;
  hybridModeEnabled: boolean;
  taskComplexityScore?: number;
}

export interface ModelSelectionResult {
  modelId: string;
  modelName: string;
  reason: string;
  selectionMode: 'manual' | 'auto';
  score: number;
  isCloud: boolean;
  alternativeModels?: AlternativeModel[];
}

export interface AlternativeModel {
  modelId: string;
  modelName: string;
  score: number;
  reason: string;
}

export interface ModelSelectionRecord {
  timestamp: number;
  context: ModelSelectionContext;
  result: ModelSelectionResult;
  userOverridden: boolean;
}

// ===== LoRA 适配器 =====

export interface AdapterInfo {
  modelId: string;
  domain: DomainType;
  version: string;
  baseModelVersion: string;
  lastFineTunedAt: number;
  qualityScore: number;
  sizeMB: number;
  precision: 'fp16';
}

export interface AdapterStatus {
  modelId: string;
  domain: DomainType;
  state: 'loaded' | 'cached' | 'unloaded';
  lastUsedAt: number;
  memorySizeMB: number;
}

// ===== 微调 =====

export interface FineTuneResult {
  success: boolean;
  newAdapterVersion: string;
  qualityScore: number;
  trainingDataSize: number;
  parameters: Record<string, unknown>;
  trainingDurationMinutes: number;
  peakVRAMUsageMB: number;
}

export interface QualityValidation {
  passed: boolean;
  currentScore: number;
  newScore: number;
  metrics: Record<string, number>;
}

export interface FineTuneRecord {
  modelId: string;
  domain: DomainType;
  version: string;
  timestamp: number;
  result: FineTuneResult;
}

export interface ReapplyResult {
  totalDomains: number;
  successCount: number;
  failedDomains: DomainType[];
  totalDurationMinutes: number;
}

export interface TrainingData {
  samples: TrainingSample[];
  domain: DomainType;
}

export interface TrainingSample {
  messageId: string;
  domain: DomainType;
  input: string;
  output: string;
  rating: 'positive' | 'negative';
  priority: number;
  timestamp: number;
}

// ===== 模型更新 =====

export interface UpdateInfo {
  modelId: string;
  modelName: string;
  currentVersion: string;
  newVersion: string;
  releaseNotes: string;
  downloadSizeMB: number;
  quantizationFormat: string;
}

export interface DownloadResult {
  success: boolean;
  filePath: string;
  sizeMB: number;
  durationSeconds: number;
}

// ===== 推测解码 =====

export interface DecodingOptions {
  maxTokens?: number;
  temperature?: number;
  specLookahead?: number;
}

export interface GenerationResult {
  text: string;
  tokensGenerated: number;
  tokensPerSecond: number;
  acceptanceRate: number;
}

export interface DecodingStats {
  averageAcceptanceRate: number;
  averageSpeedup: number;
  totalTokensGenerated: number;
}
