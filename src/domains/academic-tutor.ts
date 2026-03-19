/**
 * 学业辅导助理 - AcademicTutor
 * 提供分步骤解题思路、薄弱知识点识别、个性化学习方案、错误分析
 * 引导式教学：引导独立思考而非直接给答案
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type { LearningRecord } from '../types/index.js';

export interface AcademicTutorConfig {
  store: LocalDataStoreImpl;
}

export interface SolutionApproach {
  id: string;
  problem: string;
  subject: string;
  steps: SolutionStep[];
  hints: string[];
  guidingQuestions: string[];
}

export interface SolutionStep {
  stepNumber: number;
  description: string;
  hint: string;
  thinkingPrompt: string;
}

export interface WeakPointAnalysis {
  subject: string;
  weakPoints: string[];
  frequency: Record<string, number>;
  priority: string[];
}

export interface LearningPlan {
  id: string;
  studentName: string;
  duration: string;
  goals: string[];
  weeklySchedule: WeeklyPlanItem[];
  focusAreas: string[];
}

export interface WeeklyPlanItem {
  day: string;
  subject: string;
  topic: string;
  duration: number;
  activity: string;
}

export interface ErrorAnalysis {
  totalExercises: number;
  correctCount: number;
  errorCount: number;
  accuracy: number;
  errorPatterns: ErrorPattern[];
  improvements: string[];
}

export interface ErrorPattern {
  type: string;
  count: number;
  examples: string[];
  suggestion: string;
}

export interface Exercise {
  id: string;
  subject: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  errorType?: string;
}

export interface StudentProfile {
  name: string;
  grade: string;
  subjects: string[];
  goals?: string[];
}

export class AcademicTutorImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: AcademicTutorConfig) {
    this.store = config.store;
  }

  /**
   * 分步骤解题思路生成 - 引导式教学，不直接给答案
   */
  solveProblem(problem: string, subject: string): SolutionApproach {
    const steps = this.generateSteps(problem, subject);
    const hints = this.generateHints(problem, subject);
    const guidingQuestions = this.generateGuidingQuestions(problem, subject);

    const approach: SolutionApproach = {
      id: uuidv4(),
      problem,
      subject,
      steps,
      hints,
      guidingQuestions,
    };

    // Save for learning history
    this.store.save(`solution_${approach.id}`, approach);
    return approach;
  }

  /**
   * 识别薄弱知识点 - 分析学习记录找出薄弱领域
   */
  identifyWeakPoints(records: LearningRecord[]): WeakPointAnalysis[] {
    const bySubject: Record<string, LearningRecord[]> = {};
    for (const r of records) {
      if (!bySubject[r.subject]) bySubject[r.subject] = [];
      bySubject[r.subject].push(r);
    }

    const analyses: WeakPointAnalysis[] = [];

    for (const [subject, recs] of Object.entries(bySubject)) {
      const frequency: Record<string, number> = {};
      for (const r of recs) {
        for (const wp of r.weakPoints) {
          frequency[wp] = (frequency[wp] ?? 0) + 1;
        }
      }

      const weakPoints = Object.keys(frequency);
      // Priority: sort by frequency descending
      const priority = [...weakPoints].sort((a, b) => frequency[b] - frequency[a]);

      analyses.push({ subject, weakPoints, frequency, priority });
    }

    return analyses;
  }

  /**
   * 生成个性化学习方案
   */
  generateLearningPlan(studentProfile: StudentProfile, weakPoints: WeakPointAnalysis[]): LearningPlan {
    const focusAreas: string[] = [];
    for (const wp of weakPoints) {
      focusAreas.push(...wp.priority.slice(0, 3).map(p => `${wp.subject}: ${p}`));
    }

    const weeklySchedule = this.buildWeeklySchedule(studentProfile, weakPoints);
    const goals = this.generateGoals(studentProfile, weakPoints);

    const plan: LearningPlan = {
      id: uuidv4(),
      studentName: studentProfile.name,
      duration: '4周',
      goals,
      weeklySchedule,
      focusAreas,
    };

    this.store.save(`plan_${plan.id}`, plan);
    return plan;
  }

  /**
   * 练习完成后的错误分析和改进建议
   */
  analyzeErrors(exercises: Exercise[]): ErrorAnalysis {
    const correctCount = exercises.filter(e => e.isCorrect).length;
    const errorCount = exercises.length - correctCount;
    const accuracy = exercises.length > 0 ? correctCount / exercises.length : 0;

    const errorExercises = exercises.filter(e => !e.isCorrect);
    const errorPatterns = this.identifyErrorPatterns(errorExercises);
    const improvements = this.generateImprovements(errorPatterns, accuracy);

    return {
      totalExercises: exercises.length,
      correctCount,
      errorCount,
      accuracy: Math.round(accuracy * 10000) / 100,
      errorPatterns,
      improvements,
    };
  }

  // ===== Private helpers =====

  private generateSteps(problem: string, subject: string): SolutionStep[] {
    const steps: SolutionStep[] = [
      {
        stepNumber: 1,
        description: '理解题意：仔细阅读题目，找出已知条件和求解目标',
        hint: '试着用自己的话重新描述这道题',
        thinkingPrompt: '这道题给了你哪些信息？要求你求什么？',
      },
      {
        stepNumber: 2,
        description: '分析思路：思考可以使用哪些知识点或方法',
        hint: `这道${subject}题可能涉及哪些核心概念？`,
        thinkingPrompt: '你学过的哪些知识点可能和这道题有关？',
      },
      {
        stepNumber: 3,
        description: '制定计划：确定解题步骤和方法',
        hint: '把解题过程分成几个小步骤',
        thinkingPrompt: '如果把这道题分成几个小问题，你会怎么分？',
      },
      {
        stepNumber: 4,
        description: '执行求解：按照计划逐步求解',
        hint: '每完成一步都检查一下是否正确',
        thinkingPrompt: '你的每一步计算或推理是否合理？',
      },
      {
        stepNumber: 5,
        description: '验证答案：检查答案是否合理，回顾解题过程',
        hint: '可以用不同的方法验证答案',
        thinkingPrompt: '你的答案符合题目的要求吗？有没有其他方法可以验证？',
      },
    ];

    return steps;
  }

  private generateHints(problem: string, subject: string): string[] {
    const hints: string[] = [
      '不要急于求答案，先理清思路',
      '画图或列表可以帮助你更好地理解问题',
      '如果卡住了，试着从简单的情况开始思考',
    ];

    if (subject.includes('数学') || subject.toLowerCase().includes('math')) {
      hints.push('检查单位是否一致', '尝试用特殊值验证你的公式');
    }
    if (subject.includes('物理') || subject.toLowerCase().includes('physics')) {
      hints.push('画受力分析图', '注意物理量的方向和正负号');
    }
    if (subject.includes('化学') || subject.toLowerCase().includes('chemistry')) {
      hints.push('检查化学方程式是否配平', '注意反应条件');
    }

    return hints;
  }

  private generateGuidingQuestions(problem: string, subject: string): string[] {
    return [
      '你觉得这道题的关键信息是什么？',
      '这道题和你之前做过的哪道题类似？',
      '如果改变题目中的某个条件，答案会怎么变？',
      '你能用自己的话解释你的解题思路吗？',
    ];
  }

  private buildWeeklySchedule(profile: StudentProfile, weakPoints: WeakPointAnalysis[]): WeeklyPlanItem[] {
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const schedule: WeeklyPlanItem[] = [];

    const subjects = profile.subjects.length > 0 ? profile.subjects : weakPoints.map(w => w.subject);
    if (subjects.length === 0) return schedule;

    for (let i = 0; i < Math.min(days.length, 7); i++) {
      const subject = subjects[i % subjects.length];
      const wp = weakPoints.find(w => w.subject === subject);
      const topic = wp?.priority[0] ?? '综合复习';

      schedule.push({
        day: days[i],
        subject,
        topic,
        duration: i < 5 ? 60 : 90, // Weekdays 60min, weekends 90min
        activity: i < 5 ? '知识点复习 + 练习' : '综合测试 + 错题回顾',
      });
    }

    return schedule;
  }

  private generateGoals(profile: StudentProfile, weakPoints: WeakPointAnalysis[]): string[] {
    const goals: string[] = [];

    if (profile.goals && profile.goals.length > 0) {
      goals.push(...profile.goals);
    }

    for (const wp of weakPoints) {
      if (wp.priority.length > 0) {
        goals.push(`提升${wp.subject}中"${wp.priority[0]}"的掌握程度`);
      }
    }

    if (goals.length === 0) {
      goals.push('巩固各科基础知识', '培养良好的学习习惯');
    }

    return goals;
  }

  private identifyErrorPatterns(errors: Exercise[]): ErrorPattern[] {
    const typeGroups: Record<string, Exercise[]> = {};

    for (const e of errors) {
      const type = e.errorType ?? '未分类错误';
      if (!typeGroups[type]) typeGroups[type] = [];
      typeGroups[type].push(e);
    }

    return Object.entries(typeGroups).map(([type, exercises]) => ({
      type,
      count: exercises.length,
      examples: exercises.slice(0, 3).map(e => e.question),
      suggestion: this.getSuggestionForErrorType(type),
    }));
  }

  private getSuggestionForErrorType(type: string): string {
    const suggestions: Record<string, string> = {
      '计算错误': '建议加强计算练习，养成验算习惯',
      '概念理解错误': '建议重新学习相关概念，多做基础题巩固',
      '审题不仔细': '建议养成标注关键信息的习惯，做题前先通读全题',
      '方法选择错误': '建议整理不同题型的解题方法，建立知识框架',
      '粗心大意': '建议做完后逐步检查，培养细心的习惯',
    };
    return suggestions[type] ?? '建议针对该类型错误进行专项练习，总结规律';
  }

  private generateImprovements(patterns: ErrorPattern[], accuracy: number): string[] {
    const improvements: string[] = [];

    if (accuracy < 0.6) {
      improvements.push('正确率较低，建议回顾基础知识点，从简单题目开始练习');
    } else if (accuracy < 0.8) {
      improvements.push('正确率有提升空间，建议针对错误类型进行专项训练');
    } else {
      improvements.push('正确率良好，可以尝试更有挑战性的题目');
    }

    for (const pattern of patterns) {
      if (pattern.count >= 3) {
        improvements.push(`"${pattern.type}"出现${pattern.count}次，${pattern.suggestion}`);
      }
    }

    return improvements;
  }
}
