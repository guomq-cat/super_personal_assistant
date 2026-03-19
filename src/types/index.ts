/**
 * 超级个人AI助理智能体 - 核心类型导出
 */

// 通用基础类型
export type { DomainType, MessageModality, CapabilityType, ChatMessage, ImageInput, AudioInput } from './common.js';

// 会话与响应
export type { Session, KnowledgeSourceRef, CloudUsageInfo, AssistantResponse, ResourceStatus, ErrorResponse } from './session.js';

// 领域路由与业务类型
export type {
  DomainClassification, SessionContext,
  Priority, DifficultyLevel, Task, TimeSlot, PriorityInference, Conflict, TaskHistory, TimePatternAnalysis,
  Transaction, FinanceReport, Anomaly, BudgetAlert,
  HealthRecord, HealthProfile, HealthReport, HealthAlert, HealthAdvice,
  ChildProfile, LearningRecord,
} from './domain.js';

// 模型注册、选择与推理
export type {
  BaseModelConfig, CloudModelConfig, RegisteredModel, ModelBenchmarks, ModelResourceRequirements, ModelFilter,
  ModelSelectionContext, ModelSelectionResult, AlternativeModel, ModelSelectionRecord,
  AdapterInfo, AdapterStatus,
  FineTuneResult, QualityValidation, FineTuneRecord, ReapplyResult, TrainingData, TrainingSample,
  UpdateInfo, DownloadResult,
  DecodingOptions, GenerationResult, DecodingStats,
} from './model.js';

// 云端 API 与隐私过滤
export type {
  CloudAPIRequest, CloudAPIResponse, CostSummary, CostLimits,
  SensitiveDataType, FilterResult, SensitiveMapping, CustomSensitivePattern, FilterStats,
} from './cloud.js';

// 安全审查与审计
export type {
  SafetyViolationType, SensitiveDomain, AgeMode, StrictnessLevel,
  SafetyReviewResult, SafetyViolation, OutputReviewResult, PromptInjectionResult, AgeCheckResult, SafetyContext, SafetyStats,
  SafetyRuleSet, ViolationPattern, BiasPattern, CustomSafetyRule,
  SafetyBlockEvent, SensitiveAdviceEvent, PromptInjectionEvent, AuditLogFilter, AuditLogEntry, AuditSummary,
} from './safety.js';

// 知识库与 RAG 检索
export type {
  KnowledgeBase, DocumentFormat, KnowledgeItemEntry, DocumentInput, ImageImportMetadata, AudioImportMetadata,
  KnowledgeImportResult, MultimodalImportResult,
  KnowledgeMetadata, KnowledgeItem, RetrievalOptions, RetrievalResult, VectorDBStats,
  KBSearchOptions, KBSearchResult, CrossModalSearchOptions, CrossModalSearchResult, KBItemFilter,
} from './knowledge.js';

// 资源管理与数据存储
export type { ResourceUsage, DegradationResult, CachePolicy, BackupInfo, SecurityEvent } from './resource.js';

// 多模态引擎
export type {
  ImageUnderstanding, DocumentVisualUnderstanding, ImageDescription,
  TranscriptionOptions, TranscriptionResult, TranscriptionSegment,
  SynthesisOptions, SynthesisResult, Voice,
} from './multimodal.js';

// 主动智能与进化追踪
export type {
  DailyBriefing, ProactiveNotification, NotificationPreferences,
  CrossDomainInsight, CrossDomainReport, CorrelationDimension,
  EvolutionReport, UserFeedback, SatisfactionTrend,
} from './proactive.js';
