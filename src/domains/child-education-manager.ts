/**
 * 儿童教育规划助理 - ChildEducationManager
 * 管理儿童档案，生成适龄教育规划，推荐课外活动，生成评估报告，提醒教育节点
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type { ChildProfile, LearningRecord } from '../types/index.js';

export interface ChildEducationManagerConfig {
  store: LocalDataStoreImpl;
}

export interface EducationPlan {
  childId: string;
  stage: string;
  recommendations: string[];
  focusAreas: string[];
  suggestedSchedule: string;
}

export interface ActivityRecommendation {
  name: string;
  category: string;
  reason: string;
  ageAppropriate: boolean;
}

export interface AssessmentReport {
  childId: string;
  period: string;
  overallProgress: string;
  subjectSummaries: Record<string, { averageScore: number; trend: string; weakPoints: string[] }>;
  recommendations: string[];
}

export interface EducationMilestone {
  childId: string;
  milestone: string;
  targetAge: number;
  description: string;
  status: 'upcoming' | 'current' | 'passed';
}

export class ChildEducationManagerImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: ChildEducationManagerConfig) {
    this.store = config.store;
  }

  addChild(profile: Omit<ChildProfile, 'id'> & { id?: string }): ChildProfile {
    const child: ChildProfile = {
      ...profile,
      id: profile.id || uuidv4(),
    };
    this.store.save(`child_${child.id}`, child);
    this.updateChildIndex(child.id);
    return child;
  }

  getChild(childId: string): ChildProfile | null {
    return this.store.load<ChildProfile>(`child_${childId}`);
  }

  updateChild(childId: string, updates: Partial<Omit<ChildProfile, 'id'>>): ChildProfile | null {
    const child = this.getChild(childId);
    if (!child) return null;
    const updated: ChildProfile = { ...child, ...updates, id: childId };
    this.store.save(`child_${childId}`, updated);
    return updated;
  }

  generateEducationPlan(childId: string): EducationPlan | null {
    const child = this.getChild(childId);
    if (!child) return null;

    const recommendations = this.getStageRecommendations(child.educationStage, child.age);
    const focusAreas = this.getFocusAreas(child);

    return {
      childId,
      stage: child.educationStage,
      recommendations,
      focusAreas,
      suggestedSchedule: this.buildScheduleSuggestion(child),
    };
  }

  recommendActivities(childId: string): ActivityRecommendation[] {
    const child = this.getChild(childId);
    if (!child) return [];

    const activities: ActivityRecommendation[] = [];

    for (const interest of child.interests) {
      activities.push(...this.getActivitiesForInterest(interest, child.age));
    }

    for (const strength of child.strengths) {
      activities.push(...this.getActivitiesForStrength(strength, child.age));
    }

    // Add general age-appropriate activities
    activities.push(...this.getGeneralActivities(child.age));

    // Deduplicate by name
    const seen = new Set<string>();
    return activities.filter(a => {
      if (seen.has(a.name)) return false;
      seen.add(a.name);
      return true;
    });
  }

  generateAssessmentReport(childId: string, records: LearningRecord[]): AssessmentReport | null {
    const child = this.getChild(childId);
    if (!child) return null;

    const childRecords = records.filter(r => r.childId === childId);
    const subjectSummaries: AssessmentReport['subjectSummaries'] = {};

    // Group by subject
    const bySubject: Record<string, LearningRecord[]> = {};
    for (const r of childRecords) {
      if (!bySubject[r.subject]) bySubject[r.subject] = [];
      bySubject[r.subject].push(r);
    }

    for (const [subject, recs] of Object.entries(bySubject)) {
      const sorted = [...recs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const scores = sorted.map(r => r.score);
      const avg = scores.reduce((s, v) => s + v, 0) / scores.length;
      const trend = this.computeScoreTrend(scores);
      const allWeakPoints = sorted.flatMap(r => r.weakPoints);
      const uniqueWeakPoints = [...new Set(allWeakPoints)];

      subjectSummaries[subject] = {
        averageScore: Math.round(avg * 100) / 100,
        trend,
        weakPoints: uniqueWeakPoints,
      };
    }

    const recommendations = this.generateRecommendations(subjectSummaries, child);

    return {
      childId,
      period: `评估报告 - ${child.name}`,
      overallProgress: this.summarizeProgress(subjectSummaries),
      subjectSummaries,
      recommendations,
    };
  }

  getUpcomingMilestones(childId: string): EducationMilestone[] {
    const child = this.getChild(childId);
    if (!child) return [];

    const milestones: EducationMilestone[] = [
      { childId, milestone: '幼儿园入学', targetAge: 3, description: '准备幼儿园入学材料，培养基本自理能力', status: 'upcoming' },
      { childId, milestone: '小学入学', targetAge: 6, description: '准备小学入学，培养基础学习习惯和社交能力', status: 'upcoming' },
      { childId, milestone: '小升初', targetAge: 12, description: '初中升学规划，关注学业成绩和兴趣发展', status: 'upcoming' },
      { childId, milestone: '中考', targetAge: 15, description: '高中升学准备，明确学业方向', status: 'upcoming' },
      { childId, milestone: '高考', targetAge: 18, description: '大学升学准备，专业方向选择', status: 'upcoming' },
    ];

    return milestones.map(m => ({
      ...m,
      status: child.age >= m.targetAge ? 'passed' : (m.targetAge - child.age <= 1 ? 'current' : 'upcoming'),
    }));
  }

  // ===== Private helpers =====

  private updateChildIndex(childId: string): void {
    const index = this.store.load<string[]>('child_index') ?? [];
    if (!index.includes(childId)) {
      index.push(childId);
      this.store.save('child_index', index);
    }
  }

  private getStageRecommendations(stage: string, age: number): string[] {
    const recs: string[] = [];
    if (age <= 3) {
      recs.push('注重感官发展和语言启蒙', '通过游戏培养基本认知能力', '建立规律的作息习惯');
    } else if (age <= 6) {
      recs.push('培养基础识字和数学概念', '发展社交能力和团队合作', '鼓励创造性游戏和艺术表达');
    } else if (age <= 12) {
      recs.push('建立良好的学习习惯和时间管理', '培养阅读兴趣和自主学习能力', '适当参加课外活动发展特长');
    } else if (age <= 15) {
      recs.push('加强学科基础，关注薄弱科目', '培养批判性思维和问题解决能力', '开始职业兴趣探索');
    } else {
      recs.push('明确学业目标和专业方向', '加强综合素质和实践能力', '做好升学或职业规划');
    }
    return recs;
  }

  private getFocusAreas(child: ChildProfile): string[] {
    const areas: string[] = [];
    if (child.age <= 6) areas.push('语言发展', '社交能力', '身体协调');
    else if (child.age <= 12) areas.push('学习习惯', '阅读能力', '逻辑思维');
    else areas.push('学科成绩', '综合素质', '升学准备');

    for (const strength of child.strengths) {
      areas.push(`特长发展：${strength}`);
    }
    return areas;
  }

  private buildScheduleSuggestion(child: ChildProfile): string {
    if (child.age <= 6) return '建议每天安排1-2小时学习活动，以游戏和互动为主，保证充足的户外活动时间。';
    if (child.age <= 12) return '建议每天安排2-3小时学习时间，课后适当安排1-2项课外活动，保证充足睡眠。';
    return '建议每天安排3-4小时学习时间，合理分配各科目，每周保留运动和休息时间。';
  }

  private getActivitiesForInterest(interest: string, age: number): ActivityRecommendation[] {
    const activities: ActivityRecommendation[] = [];
    const lowerInterest = interest.toLowerCase();

    if (lowerInterest.includes('音乐') || lowerInterest.includes('music')) {
      activities.push({ name: '乐器学习', category: '艺术', reason: `基于兴趣"${interest}"推荐`, ageAppropriate: age >= 4 });
    }
    if (lowerInterest.includes('绘画') || lowerInterest.includes('art') || lowerInterest.includes('画')) {
      activities.push({ name: '美术课程', category: '艺术', reason: `基于兴趣"${interest}"推荐`, ageAppropriate: age >= 3 });
    }
    if (lowerInterest.includes('运动') || lowerInterest.includes('sport') || lowerInterest.includes('体育')) {
      activities.push({ name: '体育训练', category: '运动', reason: `基于兴趣"${interest}"推荐`, ageAppropriate: age >= 4 });
    }
    if (lowerInterest.includes('编程') || lowerInterest.includes('coding') || lowerInterest.includes('计算机')) {
      activities.push({ name: '少儿编程', category: '科技', reason: `基于兴趣"${interest}"推荐`, ageAppropriate: age >= 6 });
    }
    if (lowerInterest.includes('阅读') || lowerInterest.includes('reading') || lowerInterest.includes('书')) {
      activities.push({ name: '阅读俱乐部', category: '文学', reason: `基于兴趣"${interest}"推荐`, ageAppropriate: age >= 5 });
    }

    return activities;
  }

  private getActivitiesForStrength(strength: string, age: number): ActivityRecommendation[] {
    const activities: ActivityRecommendation[] = [];
    const lower = strength.toLowerCase();

    if (lower.includes('数学') || lower.includes('math') || lower.includes('逻辑')) {
      activities.push({ name: '数学竞赛培训', category: '学术', reason: `基于特长"${strength}"推荐`, ageAppropriate: age >= 8 });
    }
    if (lower.includes('语言') || lower.includes('英语') || lower.includes('language')) {
      activities.push({ name: '外语强化课程', category: '语言', reason: `基于特长"${strength}"推荐`, ageAppropriate: age >= 6 });
    }

    return activities;
  }

  private getGeneralActivities(age: number): ActivityRecommendation[] {
    if (age <= 6) {
      return [
        { name: '亲子阅读', category: '教育', reason: '适龄通用推荐', ageAppropriate: true },
        { name: '户外探索', category: '运动', reason: '适龄通用推荐', ageAppropriate: true },
      ];
    }
    if (age <= 12) {
      return [
        { name: '课外阅读', category: '教育', reason: '适龄通用推荐', ageAppropriate: true },
        { name: '团队运动', category: '运动', reason: '适龄通用推荐', ageAppropriate: true },
      ];
    }
    return [
      { name: '学科竞赛', category: '学术', reason: '适龄通用推荐', ageAppropriate: true },
      { name: '社会实践', category: '综合', reason: '适龄通用推荐', ageAppropriate: true },
    ];
  }

  private computeScoreTrend(scores: number[]): string {
    if (scores.length < 2) return 'stable';
    const mid = Math.floor(scores.length / 2);
    const firstAvg = scores.slice(0, mid).reduce((s, v) => s + v, 0) / mid;
    const secondAvg = scores.slice(mid).reduce((s, v) => s + v, 0) / (scores.length - mid);
    const diff = secondAvg - firstAvg;
    if (diff > 5) return 'improving';
    if (diff < -5) return 'declining';
    return 'stable';
  }

  private summarizeProgress(summaries: AssessmentReport['subjectSummaries']): string {
    const subjects = Object.entries(summaries);
    if (subjects.length === 0) return '暂无学习记录。';

    const improving = subjects.filter(([, s]) => s.trend === 'improving').map(([name]) => name);
    const declining = subjects.filter(([, s]) => s.trend === 'declining').map(([name]) => name);

    const parts: string[] = [`共${subjects.length}个科目的学习记录`];
    if (improving.length > 0) parts.push(`${improving.join('、')}呈上升趋势`);
    if (declining.length > 0) parts.push(`${declining.join('、')}需要加强`);
    if (improving.length === 0 && declining.length === 0) parts.push('整体表现稳定');

    return parts.join('，') + '。';
  }

  private generateRecommendations(summaries: AssessmentReport['subjectSummaries'], child: ChildProfile): string[] {
    const recs: string[] = [];

    for (const [subject, summary] of Object.entries(summaries)) {
      if (summary.trend === 'declining') {
        recs.push(`${subject}成绩呈下降趋势，建议加强练习并关注薄弱知识点：${summary.weakPoints.join('、') || '无'}`);
      }
      if (summary.averageScore < 60) {
        recs.push(`${subject}平均分较低（${summary.averageScore}），建议安排针对性辅导`);
      }
    }

    if (recs.length === 0) {
      recs.push('各科目表现良好，建议继续保持学习节奏，适当拓展课外知识');
    }

    return recs;
  }
}
