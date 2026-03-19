/**
 * 通用基础类型定义
 * 系统全局共享的枚举、基础类型和通用接口
 */

// ===== 领域类型 =====

export type DomainType =
  | 'time_management'
  | 'wealth_planning'
  | 'health_planning'
  | 'child_education'
  | 'academic_tutoring'
  | 'research_assistant'
  | 'professional_work';

// ===== 模态类型 =====

export type MessageModality = 'text' | 'image' | 'audio';

export type CapabilityType = 'text' | 'vision' | 'code' | 'math' | 'reasoning' | 'multilingual';

// ===== 消息与输入 =====

export interface ChatMessage {
  text?: string;
  image?: ImageInput;
  audio?: AudioInput;
  modality: MessageModality;
  requestVoiceOutput?: boolean;
}

export interface ImageInput {
  data: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName?: string;
}

export interface AudioInput {
  data: Buffer;
  mimeType: 'audio/wav' | 'audio/mp3' | 'audio/ogg' | 'audio/webm';
  durationSeconds?: number;
}
