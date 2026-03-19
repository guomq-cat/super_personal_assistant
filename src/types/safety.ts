/**
 * 安全审查、道德策略与审计日志类型定义
 */

import type { DomainType } from './common.js';

// ===== 安全审查 =====

export type SafetyViolationType =
  | 'violence'
  | 'hate_speech'
  | 'discrimination'
  | 'illegal_activity'
  | 'self_harm'
  | 'explicit_content'
  | 'prompt_injection'
  | 'jailbreak_attempt';

export type SensitiveDomain = 'medical' | 'financial' | 'legal';
export type AgeMode = 'adult' | 'child';
export type StrictnessLevel = 'low' | 'medium' | 'high';

export interface SafetyReviewResult {
  safe: boolean;
  violations: SafetyViolation[];
  filteredText?: string;
}

export interface SafetyViolation {
  type: SafetyViolationType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  startIndex: number;
  endIndex: number;
}

export interface OutputReviewResult {
  safe: boolean;
  modifiedText: string;
  disclaimersAdded: SensitiveDomain[];
  violations: SafetyViolation[];
}

export interface PromptInjectionResult {
  detected: boolean;
  type?: 'injection' | 'jailbreak';
  confidence: number;
  description?: string;
}

export interface AgeCheckResult {
  appropriate: boolean;
  flaggedReasons?: string[];
}

export interface SafetyContext {
  sessionId: string;
  userId: string;
  ageMode: AgeMode;
  customRules?: string[];
}

export interface SafetyStats {
  totalInputReviews: number;
  totalOutputReviews: number;
  totalBlocked: number;
  blockedByType: Record<SafetyViolationType, number>;
  disclaimersAdded: Record<SensitiveDomain, number>;
  promptInjectionAttempts: number;
}

// ===== 道德策略 =====

export interface SafetyRuleSet {
  version: string;
  violationPatterns: ViolationPattern[];
  biasPatterns: BiasPattern[];
  disclaimerTemplates: Record<SensitiveDomain, string>;
  childModeExtraPatterns: ViolationPattern[];
}

export interface ViolationPattern {
  type: SafetyViolationType;
  patterns: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface BiasPattern {
  category: string;
  patterns: string[];
  suggestion: string;
}

export interface CustomSafetyRule {
  id: string;
  name: string;
  pattern: string;
  action: 'block' | 'warn';
  createdAt: number;
}

// ===== 审计日志 =====

export interface SafetyBlockEvent {
  sessionId: string;
  direction: 'input' | 'output';
  violationType: SafetyViolationType;
  severity: string;
  sanitizedSnippet: string;
  timestamp: number;
}

export interface SensitiveAdviceEvent {
  sessionId: string;
  domain: SensitiveDomain;
  disclaimerType: string;
  responseSnippet: string;
  timestamp: number;
}

export interface PromptInjectionEvent {
  sessionId: string;
  type: 'injection' | 'jailbreak';
  confidence: number;
  sanitizedSnippet: string;
  timestamp: number;
}

export interface AuditLogFilter {
  startDate?: Date;
  endDate?: Date;
  eventType?: 'safety_block' | 'sensitive_advice' | 'prompt_injection';
  sessionId?: string;
}

export interface AuditLogEntry {
  id: string;
  eventType: 'safety_block' | 'sensitive_advice' | 'prompt_injection';
  details: SafetyBlockEvent | SensitiveAdviceEvent | PromptInjectionEvent;
  timestamp: number;
}

export interface AuditSummary {
  totalEvents: number;
  safetyBlocks: number;
  sensitiveAdvice: number;
  promptInjections: number;
  byViolationType: Record<string, number>;
  bySensitiveDomain: Record<string, number>;
}
