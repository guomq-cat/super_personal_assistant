/**
 * 超级个人AI助理 - Web Server
 * Express API + 静态前端
 */

import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { createRequire } from 'node:module';
import { ModelRegistryImpl } from '../models/model-registry.js';
import { AgentSkillRegistry } from '../research/agent-skills.js';
import { searchArxiv, searchSemanticScholar, getPaperCitations, getPaperReferences, analyzeResearchTrends } from '../research/paper-search.js';
import { checkPaperBananaStatus, generateDiagram, generatePlotCode } from '../research/paperbanana-bridge.js';
import { ModelSelectorImpl } from '../models/model-selector.js';
import { LoraAdapterManagerImpl } from '../inference/lora-adapter-manager.js';
import { SpeculativeDecoderImpl } from '../inference/speculative-decoder.js';
import { RAGEngineImpl } from '../rag/rag-engine.js';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import { DomainRouterImpl } from '../routing/domain-router.js';
import { ChatInterfaceImpl } from '../chat/chat-interface.js';
import { TaskManagerImpl } from '../domains/task-manager.js';
import { FinanceManagerImpl } from '../domains/finance-manager.js';
import { HealthManagerImpl } from '../domains/health-manager.js';
import { ResourceManagerImpl } from '../system/resource-manager.js';
import { ProactiveEngineImpl } from '../proactive/proactive-engine.js';
import { CrossDomainAnalyzerImpl } from '../analysis/cross-domain-analyzer.js';
import { EvolutionTrackerImpl } from '../evolution/evolution-tracker.js';
import { ContentSafetyGuardImpl } from '../safety/content-safety-guard.js';
import { EthicalPolicyImpl } from '../safety/ethical-policy.js';
import { AuditLoggerImpl } from '../safety/audit-logger.js';
import { CloudAPIProviderImpl } from '../cloud/cloud-api-provider.js';
import { AIAgent } from '../llm/ai-agent.js';
import { AcademicTutorImpl } from '../domains/academic-tutor.js';
import { ChildEducationManagerImpl } from '../domains/child-education-manager.js';
import type { DomainType } from '../types/common.js';
import type { AdapterInfo } from '../types/model.js';
import type { UserFeedback } from '../types/proactive.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

function initSystem() {
  const dataStore = new LocalDataStoreImpl();
  const registry = new ModelRegistryImpl();
  const selector = new ModelSelectorImpl(registry);
  const loraManager = new LoraAdapterManagerImpl();
  const ragEngine = new RAGEngineImpl();
  const decoder = new SpeculativeDecoderImpl();
  const router = new DomainRouterImpl(selector, registry, loraManager, ragEngine, decoder);
  const chat = new ChatInterfaceImpl(router, registry, selector, loraManager, decoder, dataStore);
  const taskManager = new TaskManagerImpl({ store: dataStore });
  const financeManager = new FinanceManagerImpl({ store: dataStore });
  const healthManager = new HealthManagerImpl({ store: dataStore });
  const resourceManager = new ResourceManagerImpl();
  const proactiveEngine = new ProactiveEngineImpl();
  const crossDomainAnalyzer = new CrossDomainAnalyzerImpl();
  const evolutionTracker = new EvolutionTrackerImpl();
  const ethicalPolicy = new EthicalPolicyImpl();
  const safetyGuard = new ContentSafetyGuardImpl(ethicalPolicy);
  const auditLogger = new AuditLoggerImpl();
  const cloudProvider = new CloudAPIProviderImpl(dataStore);
  const aiAgent = new AIAgent();

  for (const model of registry.listModels()) {
    const adapters: AdapterInfo[] = ALL_DOMAINS.map(domain => ({
      modelId: model.id, domain, version: '1.0', baseModelVersion: '1.0',
      lastFineTunedAt: Date.now(), qualityScore: 0.9, sizeMB: 60, precision: 'fp16' as const,
    }));
    loraManager.registerModelAdapters(model.id, adapters);
  }

  return { chat, router, registry, selector, loraManager, decoder, ragEngine, dataStore,
           taskManager, financeManager, healthManager, resourceManager,
           proactiveEngine, crossDomainAnalyzer, evolutionTracker,
           ethicalPolicy, safetyGuard, auditLogger, cloudProvider, aiAgent,
           skillRegistry: new AgentSkillRegistry() };
}

const sys = initSystem();
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../public')));

// Init AI Agent on startup
sys.router.initAgent().catch(() => {});

// ===== Sessions =====
app.post('/api/sessions', (_req, res) => { res.json(sys.chat.createSession()); });
app.get('/api/sessions', (_req, res) => { res.json(sys.chat.listSessions()); });

// ===== Chat =====
app.post('/api/sessions/:id/messages', async (req, res) => {
  try {
    const { text, knowledgeBaseId } = req.body;
    const classification = sys.router.classifyDomain({ text, modality: 'text' });
    const response = await sys.chat.sendMessage(req.params.id, { text, modality: 'text' }, knowledgeBaseId);
    res.json({ ...response, classification });
  } catch (err: any) { res.status(400).json({ error: err.message }); }
});

// ===== Multimodal Chat (image/audio upload) =====
app.post('/api/sessions/:id/messages/multimodal', async (req: any, res: any) => {
  try {
    // Inline multer for this route (uploadMiddleware defined later but hoisted via closure)
    await new Promise<void>((resolve, reject) => {
      multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } })
        .array('files', 5)(req, res, (err: any) => { if (err) reject(err); else resolve(); });
    });
    const files: Express.Multer.File[] = req.files ?? [];
    const text: string = req.body.text || '';
    const sessionId = req.params.id;

    let imageInput: any = undefined;
    let audioInput: any = undefined;
    let modality: 'text' | 'image' | 'audio' = 'text';

    for (const file of files) {
      if (file.mimetype.startsWith('image/')) {
        imageInput = { data: file.buffer, mimeType: file.mimetype, fileName: file.originalname };
        modality = 'image';
      } else if (file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/')) {
        audioInput = { data: file.buffer, mimeType: file.mimetype };
        modality = 'audio';
      }
    }

    // If audio, transcribe first
    let transcribedText = text;
    if (audioInput) {
      try {
        const { STTEngineImpl } = await import('../multimodal/stt-engine.js');
        const stt = new STTEngineImpl();
        const result = await stt.transcribe(audioInput, { language: 'zh' });
        transcribedText = result.text + (text ? `\n${text}` : '');
      } catch (e: any) {
        transcribedText = text || '[语音转录失败]';
      }
    }

    const message = { text: transcribedText, image: imageInput, audio: audioInput, modality };
    const classification = sys.router.classifyDomain(message);
    const knowledgeBaseId: string | undefined = req.body.knowledgeBaseId || undefined;
    const response = await sys.chat.sendMessage(sessionId, message, knowledgeBaseId);
    res.json({ ...response, classification, transcribedText: audioInput ? transcribedText : undefined });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ===== Status =====
app.get('/api/status', (_req, res) => {
  res.json({ ...sys.chat.getResourceStatus(), llm: sys.router.getLLMStatus() });
});

// ===== Models =====
app.get('/api/models', (_req, res) => { res.json(sys.chat.getRegisteredModels()); });
app.get('/api/resources', (_req, res) => { res.json(sys.resourceManager.getResourceUsage()); });

// ===== LLM Config API =====
app.get('/api/llm/config', (_req, res) => {
  res.json(sys.router.getLLMStatus());
});

app.post('/api/llm/test', async (_req, res) => {
  try {
    const agent = sys.aiAgent;
    await agent.init();
    const cfg = agent.getLLMConfig();
    if (!agent.isLLMAvailable()) {
      return res.json({ ok: false, message: `LLM 未连接 [${cfg.backend}] ${cfg.baseUrl}`, config: cfg });
    }
    // Quick test call
    const testResp = await agent.generate('你好，请用一句话介绍自己。', {
      domain: null, confidence: 0, messageHistory: [], ragResults: [], modelName: cfg.model,
    });
    res.json({ ok: true, message: '连接成功', response: testResp.content.slice(0, 100), config: cfg });
  } catch (err: any) {
    res.json({ ok: false, message: err.message });
  }
});

// ===== Tasks =====
app.post('/api/tasks', (req, res) => {
  const task = sys.taskManager.parseTask(req.body.description);
  sys.taskManager.addTask(task);
  res.json(task);
});

app.get('/api/tasks', (_req, res) => {
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  res.json(sys.taskManager.getTasksByDateRange(now, weekLater));
});

// AI task advice
app.get('/api/tasks/advice', async (_req, res) => {
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const tasks = sys.taskManager.getTasksByDateRange(now, weekLater);
  const advice = await sys.aiAgent.getTaskAdvice(tasks.map(t => ({
    title: t.title, priority: t.priority,
    deadline: t.deadline ? new Date(t.deadline).toLocaleDateString('zh-CN') : undefined,
  })));
  res.json({ advice });
});

// ===== Finance =====
app.post('/api/finance/transactions', async (req, res) => {
  const { v4: uuidv4 } = await import('uuid');
  const { type, amount, category, description } = req.body;
  const tx = sys.financeManager.addTransaction({
    id: uuidv4(), type: type || 'expense', amount: Number(amount),
    category, description: description || category, date: new Date(), createdAt: Date.now(),
  });
  res.json(tx);
});

app.get('/api/finance/report', (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  res.json(sys.financeManager.generateReport(monthStart, monthEnd));
});

// AI finance advice
app.get('/api/finance/advice', async (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const report = sys.financeManager.generateReport(monthStart, monthEnd);
  const advice = await sys.aiAgent.getFinanceAdvice({
    totalIncome: report.totalIncome, totalExpense: report.totalExpense,
    netSavings: report.netSavings, categoryBreakdown: report.categoryBreakdown,
  });
  res.json({ advice });
});

// ===== Health =====
app.post('/api/health/records', async (req, res) => {
  const { v4: uuidv4 } = await import('uuid');
  const { type, value } = req.body;
  const record = sys.healthManager.addHealthRecord({
    id: uuidv4(), type, value, date: new Date(), createdAt: Date.now(),
  });
  res.json(record);
});

// AI health advice
app.get('/api/health/advice', async (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const report = sys.healthManager.generateHealthReport(monthStart, now);
  const advice = await sys.aiAgent.getHealthAdvice(report.summary, []);
  res.json({ advice });
});

// ===== Knowledge Base =====
app.post('/api/kb/ingest', async (req, res) => {
  const docId = await sys.ragEngine.ingest(req.body.content, {
    domain: 'professional_work', category: 'user_input', userId: 'default-user', timestamp: Date.now(),
  });
  res.json({ docId });
});

app.post('/api/kb/search', async (req, res) => {
  const results = await sys.ragEngine.retrieve(req.body.query, { topK: 5, minSimilarity: 0.1 });
  res.json(results);
});

// ===== Proactive (AI-powered) =====
app.get('/api/proactive/briefing', async (_req, res) => {
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const tasks = sys.taskManager.getTasksByDateRange(now, weekLater);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const financeReport = sys.financeManager.generateReport(monthStart, now);
  const healthReport = sys.healthManager.generateHealthReport(monthStart, now);

  const briefing = await sys.proactiveEngine.generateDailyBriefingAsync('default-user', {
    tasks: tasks.map(t => ({ title: t.title, deadline: t.deadline ?? undefined, priority: t.priority, status: t.status })),
    financeReport: { totalIncome: financeReport.totalIncome, totalExpense: financeReport.totalExpense, netSavings: financeReport.netSavings },
    healthSummary: healthReport.summary,
    healthAlerts: [],
  });
  res.json(briefing);
});

app.get('/api/proactive/notifications', (_req, res) => {
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const tasks = sys.taskManager.getTasksByDateRange(now, weekLater);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const financeReport = sys.financeManager.generateReport(monthStart, now);

  const notifications = sys.proactiveEngine.checkAndGenerateNotifications('default-user', {
    tasks: tasks.map(t => ({ title: t.title, deadline: t.deadline ?? undefined, priority: t.priority, status: t.status })),
    financeReport: { totalIncome: financeReport.totalIncome, totalExpense: financeReport.totalExpense, netSavings: financeReport.netSavings },
  });
  res.json(notifications);
});

// ===== Cross-domain Analysis (AI-powered) =====
app.get('/api/analysis/correlations', async (_req, res) => {
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const tasks = sys.taskManager.getTasksByDateRange(now, weekLater);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const financeReport = sys.financeManager.generateReport(monthStart, now);

  const insights = await sys.crossDomainAnalyzer.analyzeCorrelationsAsync('default-user', {
    taskCount: tasks.length,
    urgentTaskCount: tasks.filter(t => t.priority === 'urgent_important' || t.priority === 'urgent').length,
    financeNetSavings: financeReport.netSavings,
    financeExpenseRate: financeReport.totalIncome > 0 ? financeReport.totalExpense / financeReport.totalIncome : 0,
    healthAlerts: [],
    recentDomains: [],
  });
  res.json(insights);
});

app.get('/api/analysis/report', (_req, res) => {
  res.json(sys.crossDomainAnalyzer.generateMonthlyReport('default-user'));
});

// ===== Knowledge Base Management =====
app.get('/api/kb/bases', async (_req, res) => {
  res.json(await sys.ragEngine.listKnowledgeBases());
});

app.post('/api/kb/bases', async (req, res) => {
  const { name, description, domain } = req.body;
  if (!name) return res.status(400).json({ error: '知识库名称不能为空' });
  const kb = await sys.ragEngine.createKnowledgeBase(name, description || '', domain);
  res.json(kb);
});

app.get('/api/kb/bases/:id', async (req, res) => {
  const kb = await sys.ragEngine.getKnowledgeBase(req.params.id);
  if (!kb) return res.status(404).json({ error: '知识库不存在' });
  res.json(kb);
});

app.delete('/api/kb/bases/:id', async (req, res) => {
  await sys.ragEngine.deleteKnowledgeBase(req.params.id);
  res.json({ ok: true });
});

app.get('/api/kb/bases/:id/items', async (req, res) => {
  const items = await sys.ragEngine.listKnowledgeItems(req.params.id);
  res.json(items);
});

app.post('/api/kb/bases/:id/items', async (req, res) => {
  const { content, title, tags } = req.body;
  if (!content) return res.status(400).json({ error: '内容不能为空' });
  const result = await sys.ragEngine.importDocument(req.params.id, {
    name: title || `条目-${Date.now()}`,
    content,
    mimeType: 'text/plain',
  }, 'text');
  if (tags?.length) await sys.ragEngine.tagKnowledgeItem(result.itemId, tags);
  res.json(result);
});

app.delete('/api/kb/items/:itemId', async (req, res) => {
  await sys.ragEngine.deleteKnowledgeItem(req.params.itemId);
  res.json({ ok: true });
});

// ===== Multimodal / File Upload =====
const uploadMiddleware = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// Wrap multer in a promise so errors are catchable in Express 5
function runMulter(req: any, res: any): Promise<void> {
  return new Promise((resolve, reject) => {
    uploadMiddleware.array('files', 20)(req, res, (err: any) => {
      if (err) reject(err); else resolve();
    });
  });
}

async function processUploadedFile(kbId: string, file: Express.Multer.File, sys: any) {
  const mime = file.mimetype;
  const name = file.originalname;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';

  if (mime === 'application/pdf' || ext === 'pdf') {
    const require = createRequire(import.meta.url);
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: file.buffer });
    const result2 = await parser.getText();
    const text = (result2.text ?? '').trim();
    if (!text) throw new Error('PDF 无法提取文本（可能是扫描件）');
    const result = await sys.ragEngine.importDocument(kbId, { name, content: text, mimeType: 'text/plain' }, 'text');
    return { ...result, type: 'pdf', pages: result2.total, preview: text.slice(0, 100) };
  }

  if (mime.startsWith('image/')) {
    const result = await sys.ragEngine.importImage(kbId, file.buffer, {
      description: `图片文件：${name}`, tags: ['image', ext || 'img'],
    });
    return { ...result, type: 'image' };
  }

  if (mime.startsWith('audio/') || mime.startsWith('video/')) {
    const result = await sys.ragEngine.importAudio(kbId, file.buffer, {
      tags: ['audio', ext || 'audio'],
    });
    return { ...result, type: 'audio' };
  }

  // Plain text / code
  const text = file.buffer.toString('utf-8');
  const result = await sys.ragEngine.importDocument(kbId, { name, content: text, mimeType: mime }, 'text');
  return { ...result, type: 'text' };
}

app.post('/api/kb/bases/:id/upload', async (req: any, res: any) => {
  try {
    await runMulter(req, res);
    const kbId = req.params.id;
    const files: Express.Multer.File[] = req.files ?? [];
    if (!files.length) return res.status(400).json({ error: '未收到文件' });

    const results = await Promise.all(files.map(f => processUploadedFile(kbId, f, sys)));
    res.json({ ok: true, count: results.length, results });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/kb/bases/:id/export', async (req, res) => {
  const format = (req.query.format as 'json' | 'markdown') || 'json';
  const data = await sys.ragEngine.exportKnowledgeBase(req.params.id, format);
  res.setHeader('Content-Type', format === 'json' ? 'application/json' : 'text/markdown');
  res.send(data);
});

app.get('/api/kb/stats', (_req, res) => {
  res.json(sys.ragEngine.getStats());
});

// ===== Safety & Audit =====
app.get('/api/safety/stats', (_req, res) => {
  res.json(sys.safetyGuard.getStats());
});

app.get('/api/safety/age-mode', (_req, res) => {
  res.json({ ageMode: sys.ethicalPolicy.getAgeMode() });
});

app.post('/api/safety/age-mode', (req, res) => {
  const { ageMode } = req.body;
  if (ageMode !== 'adult' && ageMode !== 'child') return res.status(400).json({ error: '无效的年龄模式' });
  sys.ethicalPolicy.setAgeMode(ageMode);
  res.json({ ok: true, ageMode });
});

app.get('/api/safety/strictness', (_req, res) => {
  res.json({ strictness: sys.ethicalPolicy.getStrictness() });
});

app.post('/api/safety/strictness', (req, res) => {
  const { strictness } = req.body;
  if (!['low', 'medium', 'high'].includes(strictness)) return res.status(400).json({ error: '无效的严格程度' });
  sys.ethicalPolicy.setStrictness(strictness);
  res.json({ ok: true, strictness });
});

app.get('/api/safety/custom-rules', (_req, res) => {
  res.json(sys.ethicalPolicy.getCustomRules());
});

app.post('/api/safety/custom-rules', (req, res) => {
  const { name, pattern, action } = req.body;
  if (!name || !pattern) return res.status(400).json({ error: '规则名称和模式不能为空' });
  const rule = sys.ethicalPolicy.addCustomRule({ name, pattern, action: action || 'block' });
  res.json(rule);
});

app.delete('/api/safety/custom-rules/:id', (req, res) => {
  sys.ethicalPolicy.removeCustomRule(req.params.id);
  res.json({ ok: true });
});

app.get('/api/audit/logs', (req, res) => {
  const { eventType, sessionId } = req.query;
  const filter: any = {};
  if (eventType) filter.eventType = eventType;
  if (sessionId) filter.sessionId = sessionId;
  res.json(sys.auditLogger.queryLogs(filter));
});

app.get('/api/audit/summary', (_req, res) => {
  res.json(sys.auditLogger.getSummary());
});

// ===== Cloud / Hybrid Mode =====
app.get('/api/cloud/hybrid-mode', (_req, res) => {
  res.json({
    enabled: sys.cloudProvider.isHybridModeEnabled(),
    costSummary: sys.cloudProvider.getCostSummary(),
    costLimits: sys.cloudProvider.getCostLimits(),
  });
});

app.post('/api/cloud/hybrid-mode', (req, res) => {
  const { enabled } = req.body;
  sys.cloudProvider.setHybridMode(!!enabled);
  res.json({ ok: true, enabled: sys.cloudProvider.isHybridModeEnabled() });
});

app.post('/api/cloud/cost-limits', (req, res) => {
  const { dailyLimitUSD, monthlyLimitUSD } = req.body;
  sys.cloudProvider.setCostLimit({
    dailyLimitUSD: dailyLimitUSD ?? null,
    monthlyLimitUSD: monthlyLimitUSD ?? null,
  });
  res.json({ ok: true, limits: sys.cloudProvider.getCostLimits() });
});

// ===== Model Selection =====
app.get('/api/models/selection', (_req, res) => {
  res.json({
    mode: sys.selector.getSelectionMode(),
    manualModelId: sys.selector.getManualSelection(),
  });
});

app.post('/api/models/selection', (req, res) => {
  const { modelId } = req.body; // null to reset to auto
  sys.selector.setManualSelection(modelId ?? null);
  res.json({ ok: true, mode: sys.selector.getSelectionMode(), modelId: modelId ?? null });
});

// ===== Proactive Preferences =====
app.get('/api/proactive/preferences', (_req, res) => {
  res.json(sys.proactiveEngine.getNotificationPreferences('default-user'));
});

app.post('/api/proactive/preferences', (req, res) => {
  sys.proactiveEngine.setNotificationPreferences('default-user', req.body);
  res.json({ ok: true });
});

// ===== Health Report =====
app.get('/api/health/report', (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  res.json(sys.healthManager.generateHealthReport(monthStart, now));
});

// ===== Finance Anomalies =====
app.get('/api/finance/anomalies', (_req, res) => {
  const now = new Date();
  const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  // Use internal method to get transactions - access via store
  const store = (sys.financeManager as any).store;
  const index = store.load('transaction_index') ?? [];
  const transactions = index
    .map((id: string) => store.load(`transaction_${id}`))
    .filter((tx: any) => {
      if (!tx) return false;
      const d = new Date(tx.date).getTime();
      return d >= threeMonthsAgo.getTime() && d <= monthEnd.getTime();
    });
  const anomalies = sys.financeManager.detectAnomalies(transactions);
  res.json({ anomalies, count: anomalies.length });
});

// ===== Audit Export =====
app.get('/api/audit/export', (req, res) => {
  const format = (req.query.format as 'json' | 'csv') || 'json';
  const data = sys.auditLogger.exportLogs(format);
  res.setHeader('Content-Type', format === 'json' ? 'application/json' : 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="audit-logs.${format}"`);
  res.send(data);
});

// ===== Evolution Tracker =====
app.post('/api/evolution/feedback', async (req, res) => {
  const { v4: uuidv4 } = await import('uuid');
  const { messageId, domain, rating, comment } = req.body;
  const feedback: UserFeedback = {
    id: uuidv4(),
    messageId: messageId || `msg-${Date.now()}`,
    sessionId: 'default-session',
    domain: domain || 'professional_work',
    rating: rating === 'positive' ? 'positive' : 'negative',
    comment,
    timestamp: Date.now(),
  };
  sys.evolutionTracker.recordFeedback(feedback);
  res.json({ ok: true });
});

app.get('/api/evolution/report', (_req, res) => {
  res.json(sys.evolutionTracker.generateEvolutionReport('default-user'));
});

app.get('/api/evolution/satisfaction', (req, res) => {
  const domain = req.query.domain as DomainType | undefined;
  res.json(sys.evolutionTracker.getSatisfactionTrend('default-user', domain));
});

// ===== Research: AgentSkills (OpenClaw-style) =====
app.get('/api/skills', (_req, res) => {
  res.json(sys.skillRegistry.list().map(s => ({
    id: s.id, name: s.name, description: s.description,
    category: s.category, params: s.params,
  })));
});

app.post('/api/skills/:id/execute', async (req, res) => {
  const result = await sys.skillRegistry.execute(req.params.id, req.body ?? {});
  res.json(result);
});

// ===== Research: Paper Search (ScienceClaw-style) =====
app.get('/api/research/search', async (req: any, res: any) => {
  const { q, source = 'semantic_scholar', limit = '10' } = req.query;
  if (!q) return res.status(400).json({ error: '缺少搜索词 q' });
  try {
    const papers = source === 'arxiv'
      ? await searchArxiv(q, { limit: Number(limit) })
      : await searchSemanticScholar(q, { limit: Number(limit) });
    res.json(papers);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/research/paper/:id/citations', async (req, res) => {
  try {
    const papers = await getPaperCitations(req.params.id);
    res.json(papers);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/research/paper/:id/references', async (req, res) => {
  try {
    const papers = await getPaperReferences(req.params.id);
    res.json(papers);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/research/analyze', async (req, res) => {
  const { papers } = req.body;
  if (!Array.isArray(papers)) return res.status(400).json({ error: '需要 papers 数组' });
  try {
    const insights = await analyzeResearchTrends(papers);
    res.json(insights);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ===== Research: PaperBanana Integration =====
app.get('/api/research/paperbanana/status', async (_req, res) => {
  const status = await checkPaperBananaStatus();
  res.json(status);
});

app.post('/api/research/paperbanana/generate', async (req, res) => {
  const { methodText, caption, type = 'diagram', optimize, autoRefine, provider } = req.body;
  if (!methodText || !caption) return res.status(400).json({ error: '需要 methodText 和 caption' });
  try {
    const result = await generateDiagram({ methodText, caption, type, optimize, autoRefine, provider });
    // Don't send full base64 in error case
    if (!result.success) return res.status(500).json(result);
    res.json({ ...result, imageBase64: result.imageBase64 });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/research/paperbanana/plot-code', async (req, res) => {
  const { description, data } = req.body;
  if (!description) return res.status(400).json({ error: '需要 description' });
  try {
    const code = await generatePlotCode(description, data);
    res.json({ code });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ===== Tutor (知识导师) =====
app.post('/api/tutor/solve', (req, res) => {
  try {
    const tutor = new AcademicTutorImpl({ store: sys.dataStore });
    const { problem, subject = '通用' } = req.body;
    if (!problem) return res.status(400).json({ error: '缺少 problem' });
    res.json(tutor.solveProblem(problem, subject));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tutor/weak-points', (req, res) => {
  try {
    const tutor = new AcademicTutorImpl({ store: sys.dataStore });
    const { subject, weakPoints = [] } = req.body;
    if (!subject) return res.status(400).json({ error: '缺少 subject' });
    const records = [{ id: 'tmp', subject, weakPoints, score: 60, date: new Date(), childId: '' }];
    res.json(tutor.identifyWeakPoints(records));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.post('/api/tutor/plan', (req, res) => {
  try {
    const tutor = new AcademicTutorImpl({ store: sys.dataStore });
    const { name, grade = '', subjects = [] } = req.body;
    if (!name) return res.status(400).json({ error: '缺少 name' });
    const plan = tutor.generateLearningPlan({ name, grade, subjects }, []);
    res.json(plan);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ===== Child Education (儿童教育) =====
app.post('/api/child', (req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    const child = mgr.addChild(req.body);
    res.json(child);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/child/list', (_req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    const index: string[] = sys.dataStore.load<string[]>('child_index') ?? [];
    const children = index.map((id: string) => mgr.getChild(id)).filter(Boolean);
    res.json(children);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/child/:id', (req, res) => {
  try {
    sys.dataStore.delete(`child_${req.params.id}`);
    const index: string[] = sys.dataStore.load<string[]>('child_index') ?? [];
    sys.dataStore.save('child_index', index.filter((id: string) => id !== req.params.id));
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/child/:id/plan', (req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    const plan = mgr.generateEducationPlan(req.params.id);
    if (!plan) return res.status(404).json({ error: '未找到儿童档案' });
    res.json(plan);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/child/:id/milestones', (req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    res.json(mgr.getDevelopmentMilestones(req.params.id));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/child/:id/activities', (req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    res.json(mgr.recommendActivities(req.params.id));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.get('/api/child/:id/intelligence', (req, res) => {
  try {
    const mgr = new ChildEducationManagerImpl({ store: sys.dataStore });
    const child = mgr.getChild(req.params.id);
    if (!child) return res.status(404).json({ error: '未找到儿童档案' });
    res.json(mgr.assessMultipleIntelligences(child));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

app.post('/api/child/advice', async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: '缺少 question' });
    const agentResult = await sys.aiAgent.generate(question, {
      domain: 'child_education', confidence: 0.9,
      messageHistory: [], ragResults: [], modelName: '',
    });
    res.json({ advice: agentResult.content });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ===== SPA fallback =====
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, '../../public/index.html'));
});

const PORT = process.env.PORT || 3210;
app.listen(PORT, () => {
  console.log(`🤖 超级个人AI助理 Web UI: http://localhost:${PORT}`);
  console.log(`   LLM 配置: LLM_BACKEND=ollama|claude|deepseek|qwen|ernie|minimax LLM_API_KEY=xxx`);
});
