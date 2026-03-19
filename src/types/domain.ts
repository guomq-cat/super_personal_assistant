/**
 * 领域路由与分类类型定义
 */

import type { DomainType, CapabilityType, ChatMessage, MessageModality } from './common.js';

// ===== 领域分类 =====

export interface DomainClassification {
  primaryDomain: DomainType | null;
  confidence: number;
  relatedDomains: DomainType[];
  requiredCapabilities: CapabilityType[];
}

export interface SessionContext {
  sessionId: string;
  userId: string;
  messageHistory: ChatMessage[];
  currentDomain?: DomainType;
  hybridModeEnabled: boolean;
  userPreferredModelId?: string;
}

// ===== 时间管理 =====

export type Priority = 'urgent_important' | 'important' | 'urgent' | 'low';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'complex';

export interface Task {
  id: string;
  title: string;
  deadline: Date | null;
  priority: Priority;
  prioritySource: 'user' | 'inferred';
  estimatedDifficulty?: DifficultyLevel;
  estimatedDuration?: number;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: number;
}

export interface TimeSlot {
  start: Date;
  end: Date;
}

export interface PriorityInference {
  priority: Priority;
  difficulty: DifficultyLevel;
  reasoning: string;
  suggestedTimeSlot?: TimeSlot;
  confidence: number;
}

export interface Conflict {
  existingTask: Task;
  overlapMinutes: number;
  suggestion: string;
}

export interface TaskHistory {
  tasks: Task[];
  completionRate: number;
  averageDuration: number;
}

export interface TimePatternAnalysis {
  peakProductivityHours: number[];
  averageTasksPerDay: number;
  commonCategories: string[];
}

// ===== 财务管理 =====

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  date: Date;
  createdAt: number;
}

export interface FinanceReport {
  startDate: Date;
  endDate: Date;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  categoryBreakdown: Record<string, number>;
}

export interface Anomaly {
  transaction: Transaction;
  reason: string;
  severity: 'low' | 'medium' | 'high';
}

export interface BudgetAlert {
  category: string;
  budgetLimit: number;
  currentSpending: number;
  percentUsed: number;
}

// ===== 健康管理 =====

export interface HealthRecord {
  id: string;
  type: 'weight' | 'blood_pressure' | 'exercise' | 'diet' | 'sleep' | 'other';
  value: Record<string, number | string>;
  date: Date;
  createdAt: number;
}

export interface HealthProfile {
  age: number;
  gender: string;
  height: number;
  conditions: string[];
}

export interface HealthReport {
  startDate: Date;
  endDate: Date;
  summary: string;
  trends: Record<string, string>;
}

export interface HealthAlert {
  type: string;
  message: string;
  severity: 'low' | 'medium' | 'high';
}

export interface HealthAdvice {
  exercisePlan: string;
  dietSuggestions: string;
  disclaimer: string;
}

// ===== 儿童教育 =====

export interface ChildProfile {
  id: string;
  name: string;
  age: number;
  educationStage: string;
  interests: string[];
  strengths: string[];
}

export interface LearningRecord {
  id: string;
  childId: string;
  subject: string;
  score: number;
  weakPoints: string[];
  date: Date;
}
