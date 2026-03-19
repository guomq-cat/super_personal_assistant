/**
 * 专业工作辅助助理 - ProfessionalWorkAssistant
 * 首次使用引导配置、工作文档分析、专业文档生成、工作模式优化
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';

export interface ProfessionalWorkAssistantConfig {
  store: LocalDataStoreImpl;
}

export interface ProfessionalProfile {
  id: string;
  domain: string;
  role: string;
  workScenarios: string[];
  preferences: Record<string, string>;
  createdAt: number;
  updatedAt: number;
}

export interface ProfileSetupConfig {
  domain: string;
  role: string;
  workScenarios: string[];
  preferences?: Record<string, string>;
}

export interface DocumentAnalysis {
  id: string;
  type: string;
  summary: string;
  keyPoints: string[];
  improvements: string[];
  structureAssessment: string;
}

export type DocumentType = 'report' | 'proposal' | 'email' | 'memo' | 'presentation' | 'meeting_notes';

export interface DocumentContext {
  title: string;
  audience: string;
  purpose: string;
  keyPoints?: string[];
  tone?: string;
  details?: string;
}

export interface GeneratedDocument {
  id: string;
  type: DocumentType;
  title: string;
  content: string;
  metadata: { generatedAt: number; domain: string };
}

export interface WorkPatternInsight {
  totalDocuments: number;
  documentTypeDistribution: Record<string, number>;
  mostActiveHours: number[];
  commonTopics: string[];
  suggestions: string[];
}

export class ProfessionalWorkAssistantImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: ProfessionalWorkAssistantConfig) {
    this.store = config.store;
  }

  /**
   * 首次使用引导配置 - 设置专业领域和工作场景
   */
  setupProfile(config: ProfileSetupConfig): ProfessionalProfile {
    const profile: ProfessionalProfile = {
      id: uuidv4(),
      domain: config.domain,
      role: config.role,
      workScenarios: config.workScenarios,
      preferences: config.preferences ?? {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.store.save('professional_profile', profile);
    return profile;
  }

  /**
   * 获取当前专业配置
   */
  getProfile(): ProfessionalProfile | null {
    return this.store.load<ProfessionalProfile>('professional_profile');
  }

  /**
   * 更新专业配置
   */
  updateProfile(updates: Partial<ProfileSetupConfig>): ProfessionalProfile | null {
    const profile = this.getProfile();
    if (!profile) return null;

    const updated: ProfessionalProfile = {
      ...profile,
      ...updates,
      updatedAt: Date.now(),
    };
    this.store.save('professional_profile', updated);
    return updated;
  }

  /**
   * 工作文档分析、摘要和改进建议
   */
  analyzeDocument(content: string, type: string): DocumentAnalysis {
    const summary = this.generateSummary(content);
    const keyPoints = this.extractKeyPoints(content);
    const improvements = this.suggestImprovements(content, type);
    const structureAssessment = this.assessStructure(content, type);

    const analysis: DocumentAnalysis = {
      id: uuidv4(),
      type,
      summary,
      keyPoints,
      improvements,
      structureAssessment,
    };

    this.recordWorkActivity('analyze', type);
    return analysis;
  }

  /**
   * 生成专业文档（报告、方案、邮件）
   */
  generateDocument(type: DocumentType, context: DocumentContext): GeneratedDocument {
    const profile = this.getProfile();
    const domain = profile?.domain ?? '通用';
    const content = this.buildDocumentContent(type, context, domain);

    const doc: GeneratedDocument = {
      id: uuidv4(),
      type,
      title: context.title,
      content,
      metadata: { generatedAt: Date.now(), domain },
    };

    this.store.save(`doc_${doc.id}`, doc);
    this.recordWorkActivity('generate', type);
    return doc;
  }

  /**
   * 分析用户工作模式并提供优化建议
   */
  getWorkPatternInsights(): WorkPatternInsight {
    const activities = this.store.load<WorkActivity[]>('work_activities') ?? [];

    const typeDistribution: Record<string, number> = {};
    const hourCounts: Record<number, number> = {};
    const topics: Record<string, number> = {};

    for (const activity of activities) {
      typeDistribution[activity.type] = (typeDistribution[activity.type] ?? 0) + 1;

      const hour = new Date(activity.timestamp).getHours();
      hourCounts[hour] = (hourCounts[hour] ?? 0) + 1;

      if (activity.documentType) {
        topics[activity.documentType] = (topics[activity.documentType] ?? 0) + 1;
      }
    }

    const mostActiveHours = Object.entries(hourCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([h]) => Number(h));

    const commonTopics = Object.entries(topics)
      .sort(([, a], [, b]) => b - a)
      .map(([t]) => t);

    const suggestions = this.generatePatternSuggestions(activities, typeDistribution);

    return {
      totalDocuments: activities.length,
      documentTypeDistribution: typeDistribution,
      mostActiveHours,
      commonTopics,
      suggestions,
    };
  }

  // ===== Private helpers =====

  private generateSummary(content: string): string {
    const sentences = content.split(/[。.！!？?\n]+/).filter(s => s.trim().length > 0);
    if (sentences.length === 0) return '文档内容为空。';
    if (sentences.length <= 3) return sentences.join('。') + '。';

    // Take first and last sentences as summary
    const summary = [sentences[0], sentences[Math.floor(sentences.length / 2)], sentences[sentences.length - 1]];
    return summary.join('。') + '。';
  }

  private extractKeyPoints(content: string): string[] {
    const points: string[] = [];
    const sentences = content.split(/[。.！!？?\n]+/).filter(s => s.trim().length > 0);

    // Extract sentences with key indicators
    const keyIndicators = ['重要', '关键', '核心', '必须', '建议', '结论', '目标', 'important', 'key', 'must', 'conclusion'];

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();
      if (keyIndicators.some(k => lower.includes(k))) {
        points.push(sentence.trim());
      }
    }

    // If no key points found, take first few sentences
    if (points.length === 0 && sentences.length > 0) {
      points.push(...sentences.slice(0, Math.min(3, sentences.length)).map(s => s.trim()));
    }

    return points;
  }

  private suggestImprovements(content: string, type: string): string[] {
    const improvements: string[] = [];

    if (content.length < 100) {
      improvements.push('文档内容较短，建议补充更多细节和论据');
    }

    if (!content.includes('结论') && !content.includes('总结') && !content.includes('conclusion') && !content.includes('summary')) {
      improvements.push('建议添加总结或结论部分');
    }

    if (type === 'report' || type === '报告') {
      if (!content.includes('数据') && !content.includes('data') && !content.includes('统计')) {
        improvements.push('报告中建议加入数据支撑');
      }
    }

    if (type === 'proposal' || type === '方案') {
      if (!content.includes('预算') && !content.includes('budget') && !content.includes('成本')) {
        improvements.push('方案中建议加入预算或成本分析');
      }
      if (!content.includes('时间') && !content.includes('timeline') && !content.includes('进度')) {
        improvements.push('方案中建议加入时间规划');
      }
    }

    if (improvements.length === 0) {
      improvements.push('文档结构完整，建议进一步润色语言表达');
    }

    return improvements;
  }

  private assessStructure(content: string, type: string): string {
    const hasTitle = content.trim().split('\n')[0]?.length < 50;
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim().length > 0);
    const hasSections = paragraphs.length >= 3;

    if (hasSections && hasTitle) {
      return '文档结构良好，包含清晰的标题和多个段落。';
    }
    if (hasSections) {
      return '文档有多个段落，建议添加明确的标题和小标题。';
    }
    return '文档结构较为简单，建议分段组织内容，添加标题和小标题。';
  }

  private buildDocumentContent(type: DocumentType, context: DocumentContext, domain: string): string {
    switch (type) {
      case 'report':
        return this.buildReport(context, domain);
      case 'proposal':
        return this.buildProposal(context, domain);
      case 'email':
        return this.buildEmail(context, domain);
      case 'memo':
        return this.buildMemo(context, domain);
      case 'presentation':
        return this.buildPresentationOutline(context, domain);
      case 'meeting_notes':
        return this.buildMeetingNotes(context, domain);
      default:
        return this.buildGenericDocument(context, domain);
    }
  }

  private buildReport(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, keyPoints, details } = context;
    const points = keyPoints?.map((p, i) => `${i + 1}. ${p}`).join('\n') ?? '';

    return `# ${title}\n\n## 摘要\n\n本报告面向${audience}，${purpose}。\n\n## 背景\n\n${details ?? `关于${domain}领域的分析报告。`}\n\n## 主要发现\n\n${points || '（请补充主要发现）'}\n\n## 结论与建议\n\n基于以上分析，建议采取相应措施以达成目标。\n\n---\n报告生成时间：${new Date().toLocaleDateString('zh-CN')}`;
  }

  private buildProposal(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, keyPoints, details } = context;
    const points = keyPoints?.map((p, i) => `${i + 1}. ${p}`).join('\n') ?? '';

    return `# ${title}\n\n## 项目概述\n\n${purpose}\n\n## 目标受众\n\n${audience}\n\n## 方案详情\n\n${details ?? '（请补充方案详情）'}\n\n## 实施计划\n\n${points || '（请补充实施步骤）'}\n\n## 预期成果\n\n（请补充预期成果）\n\n## 预算估算\n\n（请补充预算信息）`;
  }

  private buildEmail(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, details } = context;
    const tone = context.tone ?? '专业';

    return `主题：${title}\n\n${audience}：\n\n您好！\n\n${purpose}。${details ? `\n\n${details}` : ''}\n\n如有任何问题，请随时联系我。\n\n此致\n敬礼`;
  }

  private buildMemo(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, keyPoints } = context;
    const points = keyPoints?.map(p => `- ${p}`).join('\n') ?? '';

    return `备忘录\n\n收件人：${audience}\n主题：${title}\n日期：${new Date().toLocaleDateString('zh-CN')}\n\n${purpose}\n\n${points || '（请补充要点）'}\n\n请知悉。`;
  }

  private buildPresentationOutline(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, keyPoints } = context;
    const slides = keyPoints?.map((p, i) => `### 幻灯片 ${i + 2}: ${p}\n- 要点说明\n- 数据支撑`) ?? [];

    return `# ${title}\n\n### 幻灯片 1: 封面\n- ${title}\n- 面向：${audience}\n\n${slides.join('\n\n')}\n\n### 总结幻灯片\n- ${purpose}\n- 下一步行动`;
  }

  private buildMeetingNotes(context: DocumentContext, domain: string): string {
    const { title, audience, purpose, keyPoints, details } = context;
    const points = keyPoints?.map(p => `- ${p}`).join('\n') ?? '';

    return `# 会议纪要：${title}\n\n日期：${new Date().toLocaleDateString('zh-CN')}\n参会人员：${audience}\n\n## 会议目的\n\n${purpose}\n\n## 讨论要点\n\n${points || '（请补充讨论要点）'}\n\n## 行动项\n\n${details ?? '（请补充行动项）'}\n\n## 下次会议\n\n待定`;
  }

  private buildGenericDocument(context: DocumentContext, domain: string): string {
    return `# ${context.title}\n\n${context.purpose}\n\n${context.details ?? ''}\n\n${context.keyPoints?.map(p => `- ${p}`).join('\n') ?? ''}`;
  }

  private recordWorkActivity(type: string, documentType: string): void {
    const activities = this.store.load<WorkActivity[]>('work_activities') ?? [];
    activities.push({
      id: uuidv4(),
      type,
      documentType,
      timestamp: Date.now(),
    });
    this.store.save('work_activities', activities);
  }

  private generatePatternSuggestions(activities: WorkActivity[], typeDistribution: Record<string, number>): string[] {
    const suggestions: string[] = [];

    if (activities.length === 0) {
      suggestions.push('开始使用工作助理，系统将逐步学习您的工作模式');
      return suggestions;
    }

    const totalAnalyze = typeDistribution['analyze'] ?? 0;
    const totalGenerate = typeDistribution['generate'] ?? 0;

    if (totalAnalyze > totalGenerate * 2) {
      suggestions.push('您经常分析文档，可以尝试使用文档生成功能提高效率');
    }
    if (totalGenerate > totalAnalyze * 2) {
      suggestions.push('您经常生成文档，建议定期回顾和分析已有文档以提升质量');
    }

    if (activities.length >= 10) {
      suggestions.push('基于您的使用模式，系统已开始优化响应的专业性和相关性');
    }

    return suggestions;
  }
}

interface WorkActivity {
  id: string;
  type: string;
  documentType: string;
  timestamp: number;
}
