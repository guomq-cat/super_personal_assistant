/**
 * 时间管理助理 - TaskManager
 * 解析、存储和管理用户任务，提供智能优先级推理和冲突检测
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type {
  Task, Priority, DifficultyLevel, PriorityInference,
  Conflict, TaskHistory, TimePatternAnalysis, TimeSlot,
} from '../types/index.js';

export interface TaskManagerConfig {
  store: LocalDataStoreImpl;
}

export class TaskManagerImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: TaskManagerConfig) {
    this.store = config.store;
  }

  /**
   * 从自然语言描述解析为结构化 Task
   */
  parseTask(description: string): Task {
    const title = this.extractTitle(description);
    const deadline = this.extractDeadline(description);
    const { priority, prioritySource } = this.extractPriority(description);
    const estimatedDifficulty = this.extractDifficulty(description);
    const estimatedDuration = this.extractDuration(description);

    return {
      id: uuidv4(),
      title,
      deadline,
      priority,
      prioritySource,
      estimatedDifficulty,
      estimatedDuration,
      status: 'pending',
      createdAt: Date.now(),
    };
  }

  /**
   * 添加任务并通过 LocalDataStore 加密存储
   */
  addTask(task: Task): Task {
    this.store.save(`task_${task.id}`, task);
    return task;
  }

  /**
   * 获取指定日期范围内的任务，按截止时间升序排列
   */
  getTasksByDateRange(start: Date, end: Date): Task[] {
    const keys = this.store.listKeys().filter(k => k.startsWith('task_'));
    const tasks: Task[] = [];

    for (const key of keys) {
      const task = this.store.load<Task>(key);
      if (task && task.deadline) {
        const deadlineTime = new Date(task.deadline).getTime();
        if (deadlineTime >= start.getTime() && deadlineTime <= end.getTime()) {
          tasks.push(task);
        }
      }
    }

    return tasks.sort((a, b) => {
      const aTime = a.deadline ? new Date(a.deadline).getTime() : 0;
      const bTime = b.deadline ? new Date(b.deadline).getTime() : 0;
      return aTime - bTime;
    });
  }

  /**
   * 检测时间冲突
   * 两个时间区间重叠条件: slotA.start < slotB.end AND slotB.start < slotA.end
   */
  detectConflicts(newTask: Task, existingTasks: Task[]): Conflict[] {
    const conflicts: Conflict[] = [];
    const newSlot = this.getTaskTimeSlot(newTask);
    if (!newSlot) return conflicts;

    for (const existing of existingTasks) {
      const existingSlot = this.getTaskTimeSlot(existing);
      if (!existingSlot) continue;

      if (newSlot.start < existingSlot.end && existingSlot.start < newSlot.end) {
        const overlapStart = Math.max(newSlot.start.getTime(), existingSlot.start.getTime());
        const overlapEnd = Math.min(newSlot.end.getTime(), existingSlot.end.getTime());
        const overlapMinutes = Math.round((overlapEnd - overlapStart) / (1000 * 60));

        if (overlapMinutes > 0) {
          conflicts.push({
            existingTask: existing,
            overlapMinutes,
            suggestion: `任务"${newTask.title}"与"${existing.title}"存在${overlapMinutes}分钟的时间冲突，建议调整其中一个任务的时间安排。`,
          });
        }
      }
    }

    return conflicts;
  }

  /**
   * 智能优先级推理 - 基于艾森豪威尔矩阵
   * urgent_important: deadline within 24h AND high difficulty
   * important: high difficulty OR long estimated duration
   * urgent: deadline within 48h
   * low: everything else
   */
  inferPriority(task: Task, userHistory: TaskHistory): PriorityInference {
    const difficulty = this.assessDifficulty(task, userHistory);
    const isUrgent = this.isDeadlineUrgent(task, 48);
    const isVeryUrgent = this.isDeadlineUrgent(task, 24);
    const isHighDifficulty = difficulty === 'hard' || difficulty === 'complex';
    const isLongDuration = (task.estimatedDuration ?? 0) > 120;

    let priority: Priority;
    let reasoning: string;

    if (isVeryUrgent && isHighDifficulty) {
      priority = 'urgent_important';
      reasoning = '截止时间在24小时内且任务难度较高，属于紧急且重要的任务。';
    } else if (isHighDifficulty || isLongDuration) {
      priority = 'important';
      reasoning = isHighDifficulty
        ? '任务难度较高，属于重要任务。'
        : '预计耗时较长（超过2小时），属于重要任务。';
    } else if (isUrgent) {
      priority = 'urgent';
      reasoning = '截止时间在48小时内，属于紧急任务。';
    } else {
      priority = 'low';
      reasoning = '任务难度适中且无紧迫截止时间，优先级较低。';
    }

    const confidence = this.calculateConfidence(task, userHistory);

    return {
      priority,
      difficulty,
      reasoning,
      confidence,
    };
  }

  /**
   * 分析时间使用模式
   */
  analyzeTimePatterns(history: TaskHistory): TimePatternAnalysis {
    const hourCounts: Record<number, number> = {};
    const dayCounts: Record<string, number> = {};
    const categories: Record<string, number> = {};

    for (const task of history.tasks) {
      if (task.deadline) {
        const d = new Date(task.deadline);
        const hour = d.getHours();
        hourCounts[hour] = (hourCounts[hour] ?? 0) + 1;

        const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        dayCounts[dayKey] = (dayCounts[dayKey] ?? 0) + 1;
      }

      if (task.estimatedDifficulty) {
        categories[task.estimatedDifficulty] = (categories[task.estimatedDifficulty] ?? 0) + 1;
      }
    }

    // Find peak productivity hours (top 3)
    const peakProductivityHours = Object.entries(hourCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([h]) => Number(h));

    const dayValues = Object.values(dayCounts);
    const averageTasksPerDay = dayValues.length > 0
      ? dayValues.reduce((s, v) => s + v, 0) / dayValues.length
      : 0;

    const commonCategories = Object.entries(categories)
      .sort(([, a], [, b]) => b - a)
      .map(([cat]) => cat);

    return {
      peakProductivityHours,
      averageTasksPerDay,
      commonCategories,
    };
  }

  /**
   * 检查截止时间是否在指定小时数内生成提醒
   */
  checkDeadlineReminder(task: Task, currentTime: Date, thresholdHours: number = 24): string | null {
    if (!task.deadline) return null;
    const deadlineTime = new Date(task.deadline).getTime();
    const currentMs = currentTime.getTime();
    const thresholdMs = thresholdHours * 60 * 60 * 1000;

    if (deadlineTime > currentMs && (deadlineTime - currentMs) <= thresholdMs) {
      const hoursLeft = Math.round((deadlineTime - currentMs) / (1000 * 60 * 60));
      return `任务"${task.title}"将在${hoursLeft}小时后到期，请注意安排时间。`;
    }
    return null;
  }

  // ===== Private helpers =====

  private extractTitle(description: string): string {
    // Remove date/time patterns and priority keywords to get the core title
    let title = description
      .replace(/明天|后天|下周[一二三四五六日天]|今天|下个?月/g, '')
      .replace(/\d{1,2}月\d{1,2}[日号]/g, '')
      .replace(/\d{4}年/g, '')
      .replace(/tomorrow|next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/gi, '')
      .replace(/紧急|重要|urgent|important/gi, '')
      .replace(/[，,。.！!？?]/g, '')
      .trim();

    // If title is empty after stripping, use the original description
    if (!title) {
      title = description.trim();
    }

    // If still empty, provide a default
    if (!title) {
      title = '未命名任务';
    }

    return title;
  }

  private extractDeadline(description: string): Date | null {
    const now = new Date();

    // Chinese date patterns
    if (/今天/.test(description)) {
      const d = new Date(now);
      d.setHours(23, 59, 0, 0);
      return d;
    }
    if (/明天/.test(description)) {
      const d = new Date(now);
      d.setDate(d.getDate() + 1);
      d.setHours(23, 59, 0, 0);
      return d;
    }
    if (/后天/.test(description)) {
      const d = new Date(now);
      d.setDate(d.getDate() + 2);
      d.setHours(23, 59, 0, 0);
      return d;
    }

    // 下周X
    const weekdayMap: Record<string, number> = {
      '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 0, '天': 0,
    };
    const weekMatch = description.match(/下周([一二三四五六日天])/);
    if (weekMatch) {
      const targetDay = weekdayMap[weekMatch[1]];
      const d = new Date(now);
      const currentDay = d.getDay();
      const daysUntil = ((targetDay - currentDay + 7) % 7) + 7;
      d.setDate(d.getDate() + daysUntil);
      d.setHours(23, 59, 0, 0);
      return d;
    }

    // X月X日
    const dateMatch = description.match(/(\d{1,2})月(\d{1,2})[日号]/);
    if (dateMatch) {
      const month = parseInt(dateMatch[1], 10) - 1;
      const day = parseInt(dateMatch[2], 10);
      const d = new Date(now.getFullYear(), month, day, 23, 59, 0, 0);
      if (d < now) {
        d.setFullYear(d.getFullYear() + 1);
      }
      return d;
    }

    // English patterns
    if (/tomorrow/i.test(description)) {
      const d = new Date(now);
      d.setDate(d.getDate() + 1);
      d.setHours(23, 59, 0, 0);
      return d;
    }

    const engWeekMap: Record<string, number> = {
      'sunday': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3,
      'thursday': 4, 'friday': 5, 'saturday': 6,
    };
    const engWeekMatch = description.match(/next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i);
    if (engWeekMatch) {
      const targetDay = engWeekMap[engWeekMatch[1].toLowerCase()];
      const d = new Date(now);
      const currentDay = d.getDay();
      const daysUntil = ((targetDay - currentDay + 7) % 7) + 7;
      d.setDate(d.getDate() + daysUntil);
      d.setHours(23, 59, 0, 0);
      return d;
    }

    return null;
  }

  private extractPriority(description: string): { priority: Priority; prioritySource: 'user' | 'inferred' } {
    if (/紧急.*重要|重要.*紧急|urgent.*important|important.*urgent/i.test(description)) {
      return { priority: 'urgent_important', prioritySource: 'user' };
    }
    if (/紧急|urgent/i.test(description)) {
      return { priority: 'urgent', prioritySource: 'user' };
    }
    if (/重要|important/i.test(description)) {
      return { priority: 'important', prioritySource: 'user' };
    }
    return { priority: 'low', prioritySource: 'inferred' };
  }

  private extractDifficulty(description: string): DifficultyLevel | undefined {
    if (/复杂|complex/i.test(description)) return 'complex';
    if (/困难|难|hard|difficult/i.test(description)) return 'hard';
    if (/中等|medium|moderate/i.test(description)) return 'medium';
    if (/简单|容易|easy|simple/i.test(description)) return 'easy';
    return undefined;
  }

  private extractDuration(description: string): number | undefined {
    const hourMatch = description.match(/(\d+)\s*(?:小时|hours?|h)/i);
    if (hourMatch) return parseInt(hourMatch[1], 10) * 60;

    const minMatch = description.match(/(\d+)\s*(?:分钟|minutes?|min)/i);
    if (minMatch) return parseInt(minMatch[1], 10);

    return undefined;
  }

  private getTaskTimeSlot(task: Task): TimeSlot | null {
    if (!task.deadline) return null;
    const deadline = new Date(task.deadline);
    const duration = task.estimatedDuration ?? 60; // default 60 minutes
    const start = new Date(deadline.getTime() - duration * 60 * 1000);
    return { start, end: deadline };
  }

  private isDeadlineUrgent(task: Task, hours: number): boolean {
    if (!task.deadline) return false;
    const now = Date.now();
    const deadlineTime = new Date(task.deadline).getTime();
    return deadlineTime > now && (deadlineTime - now) <= hours * 60 * 60 * 1000;
  }

  private assessDifficulty(task: Task, userHistory: TaskHistory): DifficultyLevel {
    if (task.estimatedDifficulty) return task.estimatedDifficulty;

    // Infer from duration
    const duration = task.estimatedDuration ?? 0;
    if (duration > 240) return 'complex';
    if (duration > 120) return 'hard';
    if (duration > 60) return 'medium';

    // Infer from user history average
    if (userHistory.averageDuration > 0 && duration > userHistory.averageDuration * 1.5) {
      return 'hard';
    }

    return 'easy';
  }

  private calculateConfidence(task: Task, userHistory: TaskHistory): number {
    let confidence = 0.5;

    // More history data = higher confidence
    if (userHistory.tasks.length > 10) confidence += 0.2;
    else if (userHistory.tasks.length > 5) confidence += 0.1;

    // Explicit difficulty/duration = higher confidence
    if (task.estimatedDifficulty) confidence += 0.1;
    if (task.estimatedDuration) confidence += 0.1;
    if (task.deadline) confidence += 0.1;

    return Math.min(confidence, 1.0);
  }
}
