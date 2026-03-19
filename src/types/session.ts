/**
 * 会话与响应类型定义
 */

import type { DomainType, MessageModality } from './common.js';

// ===== 会话 =====

export interface Session {
  id: string;
  userId: string;
  title: string;
  lastDomain: DomainType | null;
  createdAt: number;
  updatedAt: number;
}

// ===== 知识来源引用 =====

export interface KnowledgeSourceRef {
  itemId: string;
  knowledgeBaseName: string;
  title: string;
  snippet: string;
  modality: 'text' | 'image' | 'audio';
  thumbnailData?: Buffer;
}

// ===== 云端使用信息 =====

export interface CloudUsageInfo {
  provider: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUSD: number;
}

// ===== 助理响应 =====

export interface AssistantResponse {
  content: string;
  domainLabel: DomainType;
  relatedDomains?: DomainType[];
  timestamp: number;
  ragSourceCount?: number;
  knowledgeSourceRefs?: KnowledgeSourceRef[];
  imageUnderstanding?: string;
  audioTranscription?: string;
  voiceOutput?: Buffer;
  modelId: string;
  modelName: string;
  modelSelectionReason?: string;
  isCloudModel?: boolean;
  cloudUsage?: CloudUsageInfo;
  /** 是否使用了真实 LLM 生成回复 */
  usedLLM?: boolean;
  /** 生成延迟（毫秒） */
  latencyMs?: number;
}

// ===== 资源状态 =====

export interface ResourceStatus {
  gpuUsagePercent: number;
  memoryUsageMB: number;
  activeBaseModel: string;
  activeBaseModelId: string;
  activeLoraAdapter: string;
  baseModelQuantization: string;
  modelSelectionMode: 'manual' | 'auto';
  speculativeDecodingEnabled: boolean;
  tokensPerSecond: number;
  vlmLoaded: boolean;
  clipLoaded: boolean;
  sttLoaded: boolean;
  ttsLoaded: boolean;
  registeredModelCount: number;
}

// ===== 错误响应 =====

export interface ErrorResponse {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  timestamp: number;
}
