/**
 * TaskManager 属性测试与单元测试
 * Property 5: 任务解析完整性与智能优先级推理
 * Property 6: 日程查询范围正确性
 * Property 7: 截止时间提醒触发
 * Property 8: 时间冲突检测
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { LocalDataStoreImpl } from '../../data/local-data-store.js';
import { TaskManagerImpl } from '../task-manager.js';
import type { Task, TaskHistory, Priority, DifficultyLevel } from '../../types/index.js';

let store: LocalDataStoreImpl;
let manager: TaskManagerImpl;
let tempDir: string;
const testKey = randomBytes(32);

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'sai-task-test-'));
  store = new LocalDataStoreImpl({ baseDir: tempDir, key: testKey });
  manager = new TaskManagerImpl({ store });
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ===== Unit Tests =====
describe('TaskManager 单元测试', () => {
  describe('parseTask', () => {
    it('应从中文描述中解析出标题和截止时间', () => {
      const task = manager.parseTask('明天完成项目报告');
      expect(task.title).toBeTruthy();
      expect(task.title.length).toBeGreaterThan(0);
      expect(task.deadline).not.toBeNull();
      expect(task.status).toBe('pending');
    });

    it('应识别紧急优先级关键词', () => {
      const task = manager.parseTask('紧急处理客户投诉');
      expect(task.priority).toBe('urgent');
      expect(task.prioritySource).toBe('user');
    });

    it('应识别重要优先级关键词', () => {
      const task = manager.parseTask('重要的战略规划会议');
      expect(task.priority).toBe('important');
      expect(task.prioritySource).toBe('user');
    });

    it('应识别紧急且重要的优先级', () => {
      const task = manager.parseTask('紧急且重要的系统修复');
      expect(task.priority).toBe('urgent_important');
      expect(task.prioritySource).toBe('user');
    });

    it('无优先级关键词时默认为 low 且 prioritySource 为 inferred', () => {
      const task = manager.parseTask('整理书桌');
      expect(task.priority).toBe('low');
      expect(task.prioritySource).toBe('inferred');
    });

    it('应识别英文日期模式 tomorrow', () => {
      const task = manager.parseTask('finish report tomorrow');
      expect(task.deadline).not.toBeNull();
    });

    it('应识别中文日期 X月X日', () => {
      const task = manager.parseTask('3月15日提交论文');
      expect(task.deadline).not.toBeNull();
    });

    it('应提取预估时长', () => {
      const task = manager.parseTask('写代码 2小时');
      expect(task.estimatedDuration).toBe(120);
    });
  });

  describe('addTask & getTasksByDateRange', () => {
    it('添加的任务应可通过日期范围查询到', () => {
      const task = manager.parseTask('明天完成报告');
      manager.addTask(task);

      const now = new Date();
      const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const tasks = manager.getTasksByDateRange(now, weekLater);
      expect(tasks.length).toBe(1);
      expect(tasks[0].id).toBe(task.id);
    });
  });

  describe('detectConflicts', () => {
    it('重叠的任务应检测到冲突', () => {
      const now = new Date();
      const task1: Task = {
        id: '1', title: 'Task A',
        deadline: new Date(now.getTime() + 2 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'user',
        estimatedDuration: 120, status: 'pending', createdAt: Date.now(),
      };
      const task2: Task = {
        id: '2', title: 'Task B',
        deadline: new Date(now.getTime() + 1.5 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'user',
        estimatedDuration: 120, status: 'pending', createdAt: Date.now(),
      };
      const conflicts = manager.detectConflicts(task2, [task1]);
      expect(conflicts.length).toBeGreaterThan(0);
      expect(conflicts[0].overlapMinutes).toBeGreaterThan(0);
    });

    it('不重叠的任务不应有冲突', () => {
      const now = new Date();
      const task1: Task = {
        id: '1', title: 'Task A',
        deadline: new Date(now.getTime() + 2 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'user',
        estimatedDuration: 60, status: 'pending', createdAt: Date.now(),
      };
      const task2: Task = {
        id: '2', title: 'Task B',
        deadline: new Date(now.getTime() + 10 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'user',
        estimatedDuration: 60, status: 'pending', createdAt: Date.now(),
      };
      const conflicts = manager.detectConflicts(task2, [task1]);
      expect(conflicts.length).toBe(0);
    });
  });

  describe('inferPriority', () => {
    it('应基于艾森豪威尔矩阵推理优先级', () => {
      const task: Task = {
        id: '1', title: 'Test',
        deadline: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12h from now
        priority: 'low', prioritySource: 'inferred',
        estimatedDifficulty: 'hard', estimatedDuration: 180,
        status: 'pending', createdAt: Date.now(),
      };
      const history: TaskHistory = { tasks: [], completionRate: 0, averageDuration: 60 };
      const result = manager.inferPriority(task, history);
      expect(result.priority).toBe('urgent_important');
      expect(result.difficulty).toBe('hard');
      expect(result.reasoning).toBeTruthy();
      expect(result.confidence).toBeGreaterThan(0);
    });
  });

  describe('checkDeadlineReminder', () => {
    it('截止时间在阈值内应生成提醒', () => {
      const now = new Date();
      const task: Task = {
        id: '1', title: '提交报告',
        deadline: new Date(now.getTime() + 12 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'inferred',
        status: 'pending', createdAt: Date.now(),
      };
      const reminder = manager.checkDeadlineReminder(task, now, 24);
      expect(reminder).not.toBeNull();
      expect(reminder).toContain('提交报告');
    });

    it('截止时间超出阈值不应生成提醒', () => {
      const now = new Date();
      const task: Task = {
        id: '1', title: '提交报告',
        deadline: new Date(now.getTime() + 72 * 60 * 60 * 1000),
        priority: 'low', prioritySource: 'inferred',
        status: 'pending', createdAt: Date.now(),
      };
      const reminder = manager.checkDeadlineReminder(task, now, 24);
      expect(reminder).toBeNull();
    });
  });

  describe('analyzeTimePatterns', () => {
    it('应分析任务历史的时间模式', () => {
      const tasks: Task[] = Array.from({ length: 5 }, (_, i) => ({
        id: String(i),
        title: `Task ${i}`,
        deadline: new Date(2024, 0, 1 + i, 10, 0),
        priority: 'low' as Priority,
        prioritySource: 'inferred' as const,
        estimatedDifficulty: 'medium' as DifficultyLevel,
        status: 'completed' as const,
        createdAt: Date.now(),
      }));
      const history: TaskHistory = { tasks, completionRate: 0.8, averageDuration: 60 };
      const patterns = manager.analyzeTimePatterns(history);
      expect(patterns.peakProductivityHours.length).toBeGreaterThan(0);
      expect(patterns.averageTasksPerDay).toBeGreaterThan(0);
      expect(patterns.commonCategories).toContain('medium');
    });
  });
});

// ===== Property 5: 任务解析完整性与智能优先级推理 =====
// Feature: super-personal-ai-assistant, Property 5: 任务解析完整性与智能优先级推理
// **Validates: Requirements 3.1**
describe('Property 5: 任务解析完整性与智能优先级推理', () => {
  const taskDescriptionArb = fc.constantFrom(
    '完成报告', '提交文档', '整理会议', '准备方案', '编写代码',
    '测试部署', '发布review', 'finish report', 'prepare meeting',
    'write code', 'deploy app', '完成项目', '提交作业',
  );

  it('parseTask 应返回包含非空标题的 Task 对象', () => {
    fc.assert(
      fc.property(taskDescriptionArb, (description) => {
        const task = manager.parseTask(description);
        expect(task.title).toBeTruthy();
        expect(task.title.length).toBeGreaterThan(0);
        expect(task.id).toBeTruthy();
        expect(task.status).toBe('pending');
        expect(task.createdAt).toBeGreaterThan(0);
        // priority should be a valid Priority value
        expect(['urgent_important', 'important', 'urgent', 'low']).toContain(task.priority);
        // prioritySource should be valid
        expect(['user', 'inferred']).toContain(task.prioritySource);
      }),
      { numRuns: 100 },
    );
  });

  it('未指定优先级时 inferPriority 返回有效 PriorityInference 且 prioritySource 为 inferred', () => {
    const noPriorityDescArb = fc.constantFrom(
      '完成报告', '提交文档', '整理会议', '准备方案', '编写代码',
      '测试部署', 'finish report', 'prepare meeting', 'write code',
      '完成项目', '提交作业', 'deploy app', 'review PR',
    );

    const historyArb = fc.record({
      tasks: fc.constant([] as Task[]),
      completionRate: fc.double({ min: 0, max: 1, noNaN: true }),
      averageDuration: fc.double({ min: 0, max: 480, noNaN: true }),
    });

    fc.assert(
      fc.property(noPriorityDescArb, historyArb, (description, history) => {
        const task = manager.parseTask(description);
        // When no priority keywords, prioritySource should be 'inferred'
        if (task.prioritySource === 'inferred') {
          const inference = manager.inferPriority(task, history);
          expect(['urgent_important', 'important', 'urgent', 'low']).toContain(inference.priority);
          expect(['easy', 'medium', 'hard', 'complex']).toContain(inference.difficulty);
          expect(inference.reasoning).toBeTruthy();
          expect(inference.reasoning.length).toBeGreaterThan(0);
          expect(inference.confidence).toBeGreaterThan(0);
          expect(inference.confidence).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// ===== Property 6: 日程查询范围正确性 =====
// Feature: super-personal-ai-assistant, Property 6: 日程查询范围正确性
// **Validates: Requirements 3.2**
describe('Property 6: 日程查询范围正确性', () => {
  it('getTasksByDateRange 返回的任务时间在 [start, end] 范围内且按时间升序', () => {
    // Generate a date range
    const dateArb = fc.integer({ min: 0, max: 4102444800000 }).map(n => new Date(n));

    const taskArb = fc.record({
      id: fc.uuid(),
      title: fc.string({ minLength: 1, maxLength: 30 }),
      deadline: fc.integer({ min: 0, max: 4102444800000 }).map(n => new Date(n)),
      priority: fc.constantFrom('urgent_important' as Priority, 'important' as Priority, 'urgent' as Priority, 'low' as Priority),
      prioritySource: fc.constantFrom('user' as const, 'inferred' as const),
      estimatedDuration: fc.option(fc.nat({ max: 480 }), { nil: undefined }),
      status: fc.constantFrom('pending' as const, 'in_progress' as const, 'completed' as const),
      createdAt: fc.nat(),
    });

    fc.assert(
      fc.property(
        fc.array(taskArb, { minLength: 1, maxLength: 10 }),
        dateArb,
        dateArb,
        (tasks, d1, d2) => {
          // Ensure start <= end
          const start = d1 < d2 ? d1 : d2;
          const end = d1 < d2 ? d2 : d1;

          // Create a fresh store for each run
          const runDir = mkdtempSync(join(tmpdir(), 'sai-p6-'));
          const runStore = new LocalDataStoreImpl({ baseDir: runDir, key: testKey });
          const runManager = new TaskManagerImpl({ store: runStore });

          try {
            // Add all tasks
            for (const task of tasks) {
              runManager.addTask(task);
            }

            const result = runManager.getTasksByDateRange(start, end);

            // All returned tasks should have deadline within [start, end]
            for (const task of result) {
              expect(task.deadline).not.toBeNull();
              const deadlineTime = new Date(task.deadline!).getTime();
              expect(deadlineTime).toBeGreaterThanOrEqual(start.getTime());
              expect(deadlineTime).toBeLessThanOrEqual(end.getTime());
            }

            // Results should be sorted by deadline ascending
            for (let i = 1; i < result.length; i++) {
              const prev = new Date(result[i - 1].deadline!).getTime();
              const curr = new Date(result[i].deadline!).getTime();
              expect(curr).toBeGreaterThanOrEqual(prev);
            }
          } finally {
            rmSync(runDir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===== Property 7: 截止时间提醒触发 =====
// Feature: super-personal-ai-assistant, Property 7: 截止时间提醒触发
// **Validates: Requirements 3.3**
describe('Property 7: 截止时间提醒触发', () => {
  it('当前时间距截止时间小于阈值时应生成提醒', () => {
    const thresholdHoursArb = fc.integer({ min: 1, max: 72 });
    const currentTimeArb = fc.integer({ min: 0, max: 4102444800000 }).map(n => new Date(n));

    fc.assert(
      fc.property(
        currentTimeArb,
        thresholdHoursArb,
        fc.integer({ min: 1, max: 100 }),
        (currentTime, thresholdHours, titleSeed) => {
          const thresholdMs = thresholdHours * 60 * 60 * 1000;

          // Case 1: deadline within threshold (should trigger reminder)
          const withinDeadline = new Date(currentTime.getTime() + Math.floor(thresholdMs * 0.5));
          const taskWithin: Task = {
            id: '1', title: `Task_${titleSeed}`,
            deadline: withinDeadline,
            priority: 'low', prioritySource: 'inferred',
            status: 'pending', createdAt: Date.now(),
          };
          const reminderWithin = manager.checkDeadlineReminder(taskWithin, currentTime, thresholdHours);
          expect(reminderWithin).not.toBeNull();

          // Case 2: deadline beyond threshold (should NOT trigger reminder)
          const beyondDeadline = new Date(currentTime.getTime() + thresholdMs * 2);
          const taskBeyond: Task = {
            id: '2', title: `Task_${titleSeed}`,
            deadline: beyondDeadline,
            priority: 'low', prioritySource: 'inferred',
            status: 'pending', createdAt: Date.now(),
          };
          const reminderBeyond = manager.checkDeadlineReminder(taskBeyond, currentTime, thresholdHours);
          expect(reminderBeyond).toBeNull();

          // Case 3: deadline already passed (should NOT trigger reminder)
          const pastDeadline = new Date(currentTime.getTime() - thresholdMs);
          const taskPast: Task = {
            id: '3', title: `Task_${titleSeed}`,
            deadline: pastDeadline,
            priority: 'low', prioritySource: 'inferred',
            status: 'pending', createdAt: Date.now(),
          };
          const reminderPast = manager.checkDeadlineReminder(taskPast, currentTime, thresholdHours);
          expect(reminderPast).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===== Property 8: 时间冲突检测 =====
// Feature: super-personal-ai-assistant, Property 8: 时间冲突检测
// **Validates: Requirements 3.4**
describe('Property 8: 时间冲突检测', () => {
  it('重叠的时间区间应检测到冲突，不重叠的无冲突', () => {
    // Generate time slots as (start timestamp, duration in minutes)
    const timeSlotArb = fc.record({
      start: fc.integer({ min: 0, max: 4102444800000 }),
      durationMinutes: fc.integer({ min: 1, max: 480 }),
    });

    fc.assert(
      fc.property(timeSlotArb, timeSlotArb, (slot1, slot2) => {
        const slot1Start = slot1.start;
        const slot1End = slot1.start + slot1.durationMinutes * 60 * 1000;
        const slot2Start = slot2.start;
        const slot2End = slot2.start + slot2.durationMinutes * 60 * 1000;

        // Create tasks where deadline = end of slot, duration = slot duration
        const task1: Task = {
          id: '1', title: 'Task A',
          deadline: new Date(slot1End),
          priority: 'low', prioritySource: 'user',
          estimatedDuration: slot1.durationMinutes,
          status: 'pending', createdAt: Date.now(),
        };
        const task2: Task = {
          id: '2', title: 'Task B',
          deadline: new Date(slot2End),
          priority: 'low', prioritySource: 'user',
          estimatedDuration: slot2.durationMinutes,
          status: 'pending', createdAt: Date.now(),
        };

        const conflicts = manager.detectConflicts(task2, [task1]);

        // Calculate actual overlap
        const overlapStart = Math.max(slot1Start, slot2Start);
        const overlapEnd = Math.min(slot1End, slot2End);
        const actualOverlapMs = Math.max(0, overlapEnd - overlapStart);
        const actualOverlapMinutes = Math.round(actualOverlapMs / (60 * 1000));

        if (slot1Start < slot2End && slot2Start < slot1End && actualOverlapMinutes > 0) {
          // Overlapping: should detect conflict
          expect(conflicts.length).toBeGreaterThan(0);
          expect(conflicts[0].overlapMinutes).toBe(actualOverlapMinutes);
        } else {
          // Non-overlapping: no conflict
          expect(conflicts.length).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
