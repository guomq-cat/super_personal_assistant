/**
 * 儿童教育规划助理 - ChildEducationManager
 * 基于多元智能理论（Gardner）、发展里程碑、正向教育最佳实践
 * 参考：《园丁与木匠》《正面管教》《全脑教养法》等权威理论
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type { ChildProfile, LearningRecord } from '../types/index.js';

export interface ChildEducationManagerConfig {
  store: LocalDataStoreImpl;
}

/** 加德纳多元智能类型 */
export type IntelligenceType =
  | 'linguistic'       // 语言智能
  | 'logical_math'     // 逻辑数学智能
  | 'spatial'          // 空间智能
  | 'musical'          // 音乐智能
  | 'bodily_kinesthetic' // 身体运动智能
  | 'interpersonal'    // 人际智能
  | 'intrapersonal'    // 自我认知智能
  | 'naturalist';      // 自然探索智能

/** 发展里程碑 */
export interface DevelopmentMilestone {
  childId: string;
  domain: 'cognitive' | 'language' | 'social_emotional' | 'physical' | 'self_care';
  milestone: string;
  targetAgeMonths: number;
  description: string;
  activities: string[];
  status: 'upcoming' | 'current' | 'achieved' | 'concern';
}

/** 多元智能评估 */
export interface MultipleIntelligenceProfile {
  childId: string;
  assessedAt: number;
  scores: Record<IntelligenceType, number>; // 0-10
  dominantIntelligences: IntelligenceType[];
  learningStyleSuggestions: string[];
  careerPathHints: string[];
}

/** 教育规划 */
export interface EducationPlan {
  childId: string;
  stage: string;
  developmentGoals: DevelopmentGoal[];
  weeklySchedule: WeeklyBlock[];
  parentingTips: string[];
  redFlags: string[];
  suggestedSchedule: string;
  recommendations: string[];
  focusAreas: string[];
}

export interface DevelopmentGoal {
  domain: string;
  goal: string;
  strategies: string[];
  timeframe: string;
  successIndicators: string[];
}

export interface WeeklyBlock {
  day: string;
  timeSlot: string;
  activity: string;
  intelligenceTargeted: IntelligenceType[];
  duration: number;
  materials?: string[];
}

/** 活动推荐 */
export interface ActivityRecommendation {
  name: string;
  category: string;
  reason: string;
  ageAppropriate: boolean;
  intelligenceType?: IntelligenceType;
  developmentBenefit?: string;
}

/** 评估报告 */
export interface AssessmentReport {
  childId: string;
  period: string;
  overallProgress: string;
  subjectSummaries: Record<string, { averageScore: number; trend: string; weakPoints: string[] }>;
  intelligenceProfile?: MultipleIntelligenceProfile;
  recommendations: string[];
  parentActionItems: string[];
}

/** 教育节点 */
export interface EducationMilestone {
  childId: string;
  milestone: string;
  targetAge: number;
  description: string;
  status: 'upcoming' | 'current' | 'passed';
  preparationTips: string[];
}

// ===== 多元智能关键词映射 =====
const INTELLIGENCE_KEYWORDS: Record<IntelligenceType, string[]> = {
  linguistic:          ['阅读', '写作', '讲故事', '语言', '诗歌', '辩论'],
  logical_math:        ['数学', '逻辑', '编程', '科学实验', '推理', '棋类'],
  spatial:             ['绘画', '积木', '地图', '设计', '雕塑', '摄影'],
  musical:             ['音乐', '唱歌', '乐器', '节奏', '舞蹈', '韵律'],
  bodily_kinesthetic:  ['运动', '舞蹈', '手工', '体育', '武术', '游泳'],
  interpersonal:       ['团队', '社交', '领导', '合作', '沟通', '朋友'],
  intrapersonal:       ['日记', '冥想', '独处', '自我反思', '目标设定'],
  naturalist:          ['自然', '动植物', '户外', '环保', '科学', '观察'],
};

// ===== 各年龄段发展里程碑数据库 =====
const MILESTONES_DB: Omit<DevelopmentMilestone, 'childId' | 'status'>[] = [
  // 0-12个月
  { domain: 'cognitive', milestone: '物体永久性', targetAgeMonths: 9,
    description: '理解物体即使看不见也依然存在', activities: ['躲猫猫游戏', '藏玩具游戏'] },
  { domain: 'language', milestone: '牙牙学语', targetAgeMonths: 6,
    description: '发出辅音+元音组合音节', activities: ['模仿发音', '唱儿歌', '多说话'] },
  // 1-3岁
  { domain: 'language', milestone: '双词句', targetAgeMonths: 24,
    description: '能说出"妈妈抱""要水"等双词组合', activities: ['绘本阅读', '命名游戏', '角色扮演'] },
  { domain: 'social_emotional', milestone: '平行游戏', targetAgeMonths: 24,
    description: '在其他孩子旁边玩耍但不互动', activities: ['亲子游戏', '小组活动'] },
  { domain: 'physical', milestone: '独立行走', targetAgeMonths: 12,
    description: '能独立稳定行走', activities: ['爬行练习', '扶走练习', '户外活动'] },
  // 3-6岁
  { domain: 'cognitive', milestone: '心理理论', targetAgeMonths: 48,
    description: '理解他人有不同于自己的想法和感受', activities: ['角色扮演', '绘本讨论', '情绪卡片'] },
  { domain: 'language', milestone: '复杂句子', targetAgeMonths: 48,
    description: '使用"因为""所以""如果"等连接词', activities: ['讲故事', '问答游戏', '日记'] },
  { domain: 'self_care', milestone: '独立如厕', targetAgeMonths: 36,
    description: '能独立完成如厕全过程', activities: ['如厕训练', '正向强化'] },
  // 6-12岁
  { domain: 'cognitive', milestone: '逻辑运算', targetAgeMonths: 84,
    description: '理解守恒概念，能进行逻辑推理', activities: ['数学游戏', '科学实验', '棋类'] },
  { domain: 'social_emotional', milestone: '友谊建立', targetAgeMonths: 96,
    description: '能建立并维持真正的友谊', activities: ['团队运动', '合作项目', '社交技能训练'] },
];

export class ChildEducationManagerImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: ChildEducationManagerConfig) {
    this.store = config.store;
  }

  addChild(profile: Omit<ChildProfile, 'id'> & { id?: string }): ChildProfile {
    const child: ChildProfile = { ...profile, id: profile.id || uuidv4() };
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

  /**
   * 生成基于多元智能理论的教育规划
   */
  generateEducationPlan(childId: string): EducationPlan | null {
    const child = this.getChild(childId);
    if (!child) return null;

    const intelligenceProfile = this.assessMultipleIntelligences(child);
    const developmentGoals = this.buildDevelopmentGoals(child, intelligenceProfile);
    const weeklySchedule = this.buildIntelligenceBasedSchedule(child, intelligenceProfile);
    const parentingTips = this.getPositiveDisciplineTips(child.age);
    const redFlags = this.checkDevelopmentRedFlags(child);

    return {
      childId,
      stage: this.getEducationStage(child.age),
      developmentGoals,
      weeklySchedule,
      parentingTips,
      redFlags,
      suggestedSchedule: this.buildScheduleSuggestion(child),
      recommendations: this.getStageRecommendations(child.educationStage, child.age),
      focusAreas: this.getFocusAreas(child, intelligenceProfile),
    };
  }

  /**
   * 多元智能评估（基于兴趣和特长推断）
   */
  assessMultipleIntelligences(child: ChildProfile): MultipleIntelligenceProfile {
    const scores: Record<IntelligenceType, number> = {
      linguistic: 5, logical_math: 5, spatial: 5, musical: 5,
      bodily_kinesthetic: 5, interpersonal: 5, intrapersonal: 5, naturalist: 5,
    };

    // 根据兴趣和特长调整分数
    const allTraits = [...(child.interests || []), ...(child.strengths || [])];
    for (const trait of allTraits) {
      const lower = trait.toLowerCase();
      for (const [intel, keywords] of Object.entries(INTELLIGENCE_KEYWORDS) as [IntelligenceType, string[]][]) {
        if (keywords.some(kw => lower.includes(kw))) {
          scores[intel] = Math.min(10, scores[intel] + 1.5);
        }
      }
    }

    const sorted = (Object.entries(scores) as [IntelligenceType, number][])
      .sort((a, b) => b[1] - a[1]);
    const dominantIntelligences = sorted.slice(0, 3).map(([k]) => k);

    return {
      childId: child.id,
      assessedAt: Date.now(),
      scores,
      dominantIntelligences,
      learningStyleSuggestions: this.getLearningStyleSuggestions(dominantIntelligences),
      careerPathHints: this.getCareerPathHints(dominantIntelligences, child.age),
    };
  }

  /**
   * 获取发展里程碑（含状态判断和准备建议）
   */
  getDevelopmentMilestones(childId: string): DevelopmentMilestone[] {
    const child = this.getChild(childId);
    if (!child) return [];
    const ageMonths = child.age * 12;

    return MILESTONES_DB.map(m => ({
      ...m,
      childId,
      status: ageMonths > m.targetAgeMonths + 6 ? 'achieved'
            : ageMonths >= m.targetAgeMonths - 3 ? 'current'
            : ageMonths >= m.targetAgeMonths - 12 ? 'upcoming'
            : 'upcoming',
    }));
  }

  recommendActivities(childId: string): ActivityRecommendation[] {
    const child = this.getChild(childId);
    if (!child) return [];
    const profile = this.assessMultipleIntelligences(child);
    const activities: ActivityRecommendation[] = [];

    for (const intel of profile.dominantIntelligences) {
      activities.push(...this.getActivitiesForIntelligence(intel, child.age));
    }
    for (const interest of child.interests) {
      activities.push(...this.getActivitiesForInterest(interest, child.age));
    }
    activities.push(...this.getGeneralActivities(child.age));

    const seen = new Set<string>();
    return activities.filter(a => { if (seen.has(a.name)) return false; seen.add(a.name); return true; });
  }

  generateAssessmentReport(childId: string, records: LearningRecord[]): AssessmentReport | null {
    const child = this.getChild(childId);
    if (!child) return null;

    const childRecords = records.filter(r => r.childId === childId);
    const subjectSummaries: AssessmentReport['subjectSummaries'] = {};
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
      subjectSummaries[subject] = {
        averageScore: Math.round(avg * 100) / 100,
        trend,
        weakPoints: [...new Set(allWeakPoints)],
      };
    }

    const intelligenceProfile = this.assessMultipleIntelligences(child);
    const recommendations = this.generateRecommendations(subjectSummaries, child);
    const parentActionItems = this.getParentActionItems(child, subjectSummaries);

    return {
      childId,
      period: `评估报告 - ${child.name}`,
      overallProgress: this.summarizeProgress(subjectSummaries),
      subjectSummaries,
      intelligenceProfile,
      recommendations,
      parentActionItems,
    };
  }

  getUpcomingMilestones(childId: string): EducationMilestone[] {
    const child = this.getChild(childId);
    if (!child) return [];

    const milestones = [
      { milestone: '幼儿园入学', targetAge: 3,
        description: '准备幼儿园入学，培养基本自理能力和社交技能',
        preparationTips: ['练习独立如厕', '培养分离焦虑适应', '学习基本礼貌用语'] },
      { milestone: '小学入学', targetAge: 6,
        description: '小学入学准备，建立学习习惯和专注力',
        preparationTips: ['培养20分钟专注力', '学习握笔写字', '建立作息规律'] },
      { milestone: '小升初', targetAge: 12,
        description: '初中升学规划，学业与兴趣双轨发展',
        preparationTips: ['制定学习计划', '发展特长项目', '培养自主学习能力'] },
      { milestone: '中考', targetAge: 15,
        description: '高中升学准备，明确学业方向',
        preparationTips: ['分析优势学科', '制定冲刺计划', '关注心理健康'] },
      { milestone: '高考', targetAge: 18,
        description: '大学升学准备，专业方向选择',
        preparationTips: ['职业兴趣测评', '了解目标专业', '备考心理调适'] },
    ];

    return milestones.map(m => ({
      ...m,
      childId,
      status: child.age >= m.targetAge ? 'passed'
            : m.targetAge - child.age <= 1 ? 'current'
            : 'upcoming',
    }));
  }

  // ===== Private helpers =====

  private updateChildIndex(childId: string): void {
    const index = this.store.load<string[]>('child_index') ?? [];
    if (!index.includes(childId)) { index.push(childId); this.store.save('child_index', index); }
  }

  private getEducationStage(age: number): string {
    if (age < 3) return '婴幼儿期（0-3岁）';
    if (age < 6) return '学前期（3-6岁）';
    if (age < 12) return '小学阶段（6-12岁）';
    if (age < 15) return '初中阶段（12-15岁）';
    return '高中阶段（15-18岁）';
  }

  private buildDevelopmentGoals(child: ChildProfile, profile: MultipleIntelligenceProfile): DevelopmentGoal[] {
    const goals: DevelopmentGoal[] = [];
    for (const intel of profile.dominantIntelligences.slice(0, 2)) {
      goals.push({
        domain: this.intelligenceLabel(intel),
        goal: `深化${this.intelligenceLabel(intel)}优势，建立自信`,
        strategies: INTELLIGENCE_KEYWORDS[intel].slice(0, 3).map(k => `通过${k}活动强化`),
        timeframe: '3个月',
        successIndicators: [`能独立完成${this.intelligenceLabel(intel)}相关任务`, '表现出主动兴趣'],
      });
    }
    if (child.age >= 6) {
      goals.push({
        domain: '学习习惯',
        goal: '建立自主学习和时间管理能力',
        strategies: ['番茄工作法（25分钟专注）', '每日复盘习惯', '错题本整理'],
        timeframe: '1个月',
        successIndicators: ['能独立完成作业', '主动预习新内容'],
      });
    }
    return goals;
  }

  private buildIntelligenceBasedSchedule(child: ChildProfile, profile: MultipleIntelligenceProfile): WeeklyBlock[] {
    const schedule: WeeklyBlock[] = [];
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const dominant = profile.dominantIntelligences;

    for (let i = 0; i < 7; i++) {
      const intel = dominant[i % dominant.length];
      const isWeekend = i >= 5;
      schedule.push({
        day: days[i],
        timeSlot: isWeekend ? '10:00-11:30' : '16:00-17:00',
        activity: this.getActivityForIntelligence(intel, child.age),
        intelligenceTargeted: [intel],
        duration: isWeekend ? 90 : 60,
        materials: INTELLIGENCE_KEYWORDS[intel].slice(0, 2),
      });
    }
    return schedule;
  }

  private getPositiveDisciplineTips(age: number): string[] {
    const base = [
      '用"我注意到…"代替"你总是…"，描述行为而非评判人格',
      '提供有限选择（"你想先做作业还是先吃饭？"）增强自主感',
      '关注进步而非完美，用成长型思维语言鼓励',
    ];
    if (age <= 6) base.push('情绪命名：帮助孩子识别和表达情绪，"你看起来很沮丧"');
    if (age > 6) base.push('家庭会议：每周一次，让孩子参与家庭决策，培养责任感');
    if (age > 10) base.push('自然后果法：让孩子体验选择的自然结果，而非人为惩罚');
    return base;
  }

  private checkDevelopmentRedFlags(child: ChildProfile): string[] {
    const flags: string[] = [];
    const ageMonths = child.age * 12;
    if (ageMonths >= 18 && !child.interests?.length) {
      flags.push('建议观察孩子是否有明显兴趣爱好，若无可咨询儿科医生');
    }
    return flags;
  }

  private getLearningStyleSuggestions(dominants: IntelligenceType[]): string[] {
    const map: Record<IntelligenceType, string> = {
      linguistic: '通过阅读、讲故事、写作来学习效果最佳',
      logical_math: '喜欢找规律、做实验、解谜题，适合项目式学习',
      spatial: '用思维导图、图表、视觉化工具辅助记忆',
      musical: '背诵时配合节奏或旋律，用音乐辅助记忆',
      bodily_kinesthetic: '边动边学，角色扮演和实操练习效果好',
      interpersonal: '小组学习、讨论、教别人是最佳学习方式',
      intrapersonal: '需要独处思考时间，日记和自我反思很有效',
      naturalist: '联系自然现象学习，户外探索激发学习兴趣',
    };
    return dominants.map(d => map[d]);
  }

  private getCareerPathHints(dominants: IntelligenceType[], age: number): string[] {
    if (age < 10) return ['现在重点是探索兴趣，不必过早定向'];
    const map: Record<IntelligenceType, string> = {
      linguistic: '作家、记者、律师、教师、翻译',
      logical_math: '工程师、科学家、程序员、数学家、分析师',
      spatial: '建筑师、设计师、艺术家、外科医生、飞行员',
      musical: '音乐家、作曲家、音乐治疗师、音效设计师',
      bodily_kinesthetic: '运动员、舞蹈家、外科医生、工匠、演员',
      interpersonal: '管理者、心理咨询师、教师、销售、社工',
      intrapersonal: '心理学家、哲学家、作家、研究员、创业者',
      naturalist: '生物学家、环保工作者、农学家、兽医、地质学家',
    };
    return dominants.slice(0, 2).map(d => `${this.intelligenceLabel(d)}方向：${map[d]}`);
  }

  private intelligenceLabel(intel: IntelligenceType): string {
    const labels: Record<IntelligenceType, string> = {
      linguistic: '语言', logical_math: '逻辑数学', spatial: '空间',
      musical: '音乐', bodily_kinesthetic: '身体运动',
      interpersonal: '人际', intrapersonal: '自我认知', naturalist: '自然探索',
    };
    return labels[intel];
  }

  private getActivityForIntelligence(intel: IntelligenceType, age: number): string {
    const activities: Record<IntelligenceType, string[]> = {
      linguistic: ['亲子阅读', '讲故事比赛', '写日记', '辩论练习'],
      logical_math: ['数独游戏', '科学实验', '编程入门', '逻辑谜题'],
      spatial: ['乐高积木', '绘画创作', '思维导图', '3D建模'],
      musical: ['乐器练习', '音乐欣赏', '节奏游戏', '合唱'],
      bodily_kinesthetic: ['体育运动', '舞蹈课', '手工制作', '武术'],
      interpersonal: ['团队游戏', '志愿服务', '小组项目', '角色扮演'],
      intrapersonal: ['冥想练习', '写日记', '目标设定', '独立阅读'],
      naturalist: ['自然观察', '植物种植', '昆虫观察', '户外探索'],
    };
    const list = activities[intel];
    return list[Math.floor(age / 3) % list.length];
  }

  private getActivitiesForIntelligence(intel: IntelligenceType, age: number): ActivityRecommendation[] {
    return [{
      name: this.getActivityForIntelligence(intel, age),
      category: this.intelligenceLabel(intel),
      reason: `基于多元智能评估，${this.intelligenceLabel(intel)}智能突出`,
      ageAppropriate: true,
      intelligenceType: intel,
      developmentBenefit: `强化${this.intelligenceLabel(intel)}智能，建立学习自信`,
    }];
  }

  private getActivitiesForInterest(interest: string, age: number): ActivityRecommendation[] {
    const activities: ActivityRecommendation[] = [];
    const lower = interest.toLowerCase();
    if (lower.includes('音乐') || lower.includes('music')) {
      activities.push({ name: '乐器学习', category: '艺术', reason: `基于兴趣"${interest}"`, ageAppropriate: age >= 4, intelligenceType: 'musical' });
    }
    if (lower.includes('绘画') || lower.includes('art')) {
      activities.push({ name: '美术课程', category: '艺术', reason: `基于兴趣"${interest}"`, ageAppropriate: age >= 3, intelligenceType: 'spatial' });
    }
    if (lower.includes('运动') || lower.includes('sport')) {
      activities.push({ name: '体育训练', category: '运动', reason: `基于兴趣"${interest}"`, ageAppropriate: age >= 4, intelligenceType: 'bodily_kinesthetic' });
    }
    if (lower.includes('编程') || lower.includes('coding')) {
      activities.push({ name: '少儿编程', category: '科技', reason: `基于兴趣"${interest}"`, ageAppropriate: age >= 6, intelligenceType: 'logical_math' });
    }
    return activities;
  }

  private getGeneralActivities(age: number): ActivityRecommendation[] {
    if (age <= 6) return [
      { name: '亲子阅读', category: '教育', reason: '适龄通用推荐', ageAppropriate: true, developmentBenefit: '语言发展和亲子依恋' },
      { name: '户外自由玩耍', category: '运动', reason: '适龄通用推荐', ageAppropriate: true, developmentBenefit: '身体发展和创造力' },
    ];
    if (age <= 12) return [
      { name: '课外阅读', category: '教育', reason: '适龄通用推荐', ageAppropriate: true },
      { name: '团队运动', category: '运动', reason: '适龄通用推荐', ageAppropriate: true, intelligenceType: 'interpersonal' },
    ];
    return [
      { name: '学科竞赛', category: '学术', reason: '适龄通用推荐', ageAppropriate: true },
      { name: '社会实践', category: '综合', reason: '适龄通用推荐', ageAppropriate: true, intelligenceType: 'interpersonal' },
    ];
  }

  private getStageRecommendations(stage: string, age: number): string[] {
    if (age <= 3) return ['注重感官发展和语言启蒙', '通过游戏培养基本认知能力', '建立安全依恋关系'];
    if (age <= 6) return ['培养基础识字和数学概念', '发展社交能力和情绪管理', '鼓励创造性游戏和艺术表达'];
    if (age <= 12) return ['建立良好的学习习惯和时间管理', '培养阅读兴趣和自主学习能力', '适当参加课外活动发展特长'];
    if (age <= 15) return ['加强学科基础，关注薄弱科目', '培养批判性思维和问题解决能力', '开始职业兴趣探索'];
    return ['明确学业目标和专业方向', '加强综合素质和实践能力', '做好升学或职业规划'];
  }

  private getFocusAreas(child: ChildProfile, profile: MultipleIntelligenceProfile): string[] {
    const areas: string[] = profile.dominantIntelligences.slice(0, 2).map(i => `${this.intelligenceLabel(i)}智能发展`);
    if (child.age <= 6) areas.push('情绪调节能力', '社交技能');
    else if (child.age <= 12) areas.push('学习习惯', '阅读能力');
    else areas.push('学科成绩', '升学准备');
    return areas;
  }

  private buildScheduleSuggestion(child: ChildProfile): string {
    if (child.age <= 6) return '建议每天安排1-2小时结构化活动，以游戏为主，保证充足户外时间和睡眠（10-13小时）。';
    if (child.age <= 12) return '建议每天安排2-3小时学习，1小时课外活动，保证9-11小时睡眠，避免过度安排。';
    return '建议每天安排3-4小时学习，合理分配各科，每周保留运动和休息时间，保证8-10小时睡眠。';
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
    const improving = subjects.filter(([, s]) => s.trend === 'improving').map(([n]) => n);
    const declining = subjects.filter(([, s]) => s.trend === 'declining').map(([n]) => n);
    const parts = [`共${subjects.length}个科目`];
    if (improving.length > 0) parts.push(`${improving.join('、')}呈上升趋势`);
    if (declining.length > 0) parts.push(`${declining.join('、')}需要加强`);
    if (!improving.length && !declining.length) parts.push('整体表现稳定');
    return parts.join('，') + '。';
  }

  private generateRecommendations(summaries: AssessmentReport['subjectSummaries'], child: ChildProfile): string[] {
    const recs: string[] = [];
    for (const [subject, summary] of Object.entries(summaries)) {
      if (summary.trend === 'declining') recs.push(`${subject}成绩下降，建议针对薄弱点：${summary.weakPoints.join('、') || '无'}`);
      if (summary.averageScore < 60) recs.push(`${subject}平均分较低（${summary.averageScore}），建议安排针对性辅导`);
    }
    if (recs.length === 0) recs.push('各科表现良好，建议继续保持，适当拓展课外知识');
    return recs;
  }

  private getParentActionItems(child: ChildProfile, summaries: AssessmentReport['subjectSummaries']): string[] {
    const items = [
      '每天15分钟亲子阅读或交流，了解孩子的想法和感受',
      '关注孩子的情绪状态，而非只关注成绩',
    ];
    const declining = Object.entries(summaries).filter(([, s]) => s.trend === 'declining').map(([n]) => n);
    if (declining.length > 0) items.push(`重点关注${declining.join('、')}，可考虑寻求专业辅导`);
    if (child.age >= 10) items.push('与孩子一起制定学习目标，培养自主学习意识');
    return items;
  }
}
