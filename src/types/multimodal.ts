/**
 * 多模态引擎、STT/TTS 类型定义
 */

// ===== 图像理解 =====

export interface ImageUnderstanding {
  description: string;
  detailedAnalysis: string;
  detectedElements: string[];
  confidence: number;
}

export interface DocumentVisualUnderstanding {
  elementType: 'chart' | 'table' | 'formula' | 'diagram' | 'mixed';
  extractedText: string;
  structuredData?: Record<string, unknown>;
  description: string;
}

export interface ImageDescription {
  description: string;
  tags: string[];
  detectedObjects: string[];
}

// ===== 语音转文字 =====

export interface TranscriptionOptions {
  language?: string;
  timestamps?: boolean;
}

export interface TranscriptionResult {
  text: string;
  language: string;
  durationSeconds: number;
  segments?: TranscriptionSegment[];
  confidence: number;
}

export interface TranscriptionSegment {
  text: string;
  startTime: number;
  endTime: number;
}

// ===== 文字转语音 =====

export interface SynthesisOptions {
  voice?: string;
  speed?: number;
  language?: string;
}

export interface SynthesisResult {
  audio: Buffer;
  mimeType: string;
  durationSeconds: number;
}

export interface Voice {
  id: string;
  name: string;
  language: string;
  gender: 'male' | 'female' | 'neutral';
}
