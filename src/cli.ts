#!/usr/bin/env node
/**
 * 超级个人AI助理 - CLI Demo
 * 交互式命令行界面，演示已实现的核心功能
 */

import * as readline from 'node:readline';
import { ModelRegistryImpl } from './models/model-registry.js';
import { ModelSelectorImpl } from './models/model-selector.js';
import { LoraAdapterManagerImpl } from './inference/lora-adapter-manager.js';
import { SpeculativeDecoderImpl } from './inference/speculative-decoder.js';
import { RAGEngineImpl } from './rag/rag-engine.js';
import { LocalDataStoreImpl } from './data/local-data-store.js';
import { DomainRouterImpl } from './routing/domain-router.js';
import { ChatInterfaceImpl } from './chat/chat-interface.js';
import { TaskManagerImpl } from './domains/task-manager.js';
import { FinanceManagerImpl } from './domains/finance-manager.js';
import { HealthManagerImpl } from './domains/health-manager.js';
import type { DomainType } from './types/common.js';
import type { AdapterInfo } from './types/model.js';

// ===== 颜色工具 =====
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
};

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

const DOMAIN_LABELS: Record<DomainType, string> = {
  time_management: '⏰ 时间管理',
  wealth_planning: '💰 财富规划',
  health_planning: '🏥 健康规划',
  child_education: '👶 儿童教育',
  academic_tutoring: '📚 学业辅导',
  research_assistant: '🔬 科研助手',
  professional_work: '💼 专业工作',
};

// ===== 初始化系统 =====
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

  // 为所有默认模型注册 LoRA adapters
  for (const model of registry.listModels()) {
    const adapters: AdapterInfo[] = ALL_DOMAINS.map(domain => ({
      modelId: model.id, domain, version: '1.0', baseModelVersion: '1.0',
      lastFineTunedAt: Date.now(), qualityScore: 0.9, sizeMB: 60, precision: 'fp16' as const,
    }));
    loraManager.registerModelAdapters(model.id, adapters);
  }

  return { chat, router, registry, selector, loraManager, decoder, ragEngine, dataStore, taskManager, financeManager, healthManager };
}

// ===== 打印工具 =====
function print(msg: string) { process.stdout.write(msg + '\n'); }
function printHeader() {
  print('');
  print(`${c.bold}${c.cyan}╔══════════════════════════════════════════════════╗${c.reset}`);
  print(`${c.bold}${c.cyan}║     🤖 超级个人AI助理 - CLI Demo v0.1.0        ║${c.reset}`);
  print(`${c.bold}${c.cyan}║     本地优先 · 隐私安全 · 多领域智能           ║${c.reset}`);
  print(`${c.bold}${c.cyan}╚══════════════════════════════════════════════════╝${c.reset}`);
  print('');
}

function printHelp() {
  print(`${c.bold}可用命令：${c.reset}`);
  print(`  ${c.green}/help${c.reset}          显示帮助信息`);
  print(`  ${c.green}/status${c.reset}        查看系统资源状态`);
  print(`  ${c.green}/models${c.reset}        查看已注册模型列表`);
  print(`  ${c.green}/sessions${c.reset}      查看会话列表`);
  print(`  ${c.green}/new${c.reset}           创建新会话`);
  print(`  ${c.green}/switch <id>${c.reset}   切换到指定会话（输入 ID 前几位即可）`);
  print(`  ${c.green}/task <描述>${c.reset}   添加任务（如: /task 明天下午3点开会 紧急）`);
  print(`  ${c.green}/tasks${c.reset}         查看本周任务`);
  print(`  ${c.green}/finance <金额> <类别>${c.reset}  记录支出（如: /finance 200 餐饮）`);
  print(`  ${c.green}/report${c.reset}        查看本月财务报告`);
  print(`  ${c.green}/health <类型> <值>${c.reset}    记录健康数据（如: /health weight 70）`);
  print(`  ${c.green}/kb ingest <内容>${c.reset}      导入知识到 RAG`);
  print(`  ${c.green}/kb search <查询>${c.reset}      搜索知识库`);
  print(`  ${c.green}/quit${c.reset}          退出`);
  print('');
  print(`${c.dim}直接输入文字即可与AI助理对话，系统会自动识别领域并路由。${c.reset}`);
  print('');
}

// ===== 命令处理 =====
async function handleCommand(input: string, sys: ReturnType<typeof initSystem>, sessionId: string): Promise<string | null> {
  const trimmed = input.trim();
  if (!trimmed) return sessionId;

  // 命令处理
  if (trimmed.startsWith('/')) {
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1).join(' ');

    switch (cmd) {
      case '/help':
        printHelp();
        return sessionId;

      case '/quit':
      case '/exit':
        return null;

      case '/status': {
        const status = sys.chat.getResourceStatus();
        print(`\n${c.bold}📊 系统状态${c.reset}`);
        print(`  活跃模型: ${c.cyan}${status.activeBaseModel}${c.reset} (${status.baseModelQuantization})`);
        print(`  活跃 LoRA: ${c.magenta}${status.activeLoraAdapter}${c.reset}`);
        print(`  选择模式: ${status.modelSelectionMode === 'auto' ? `${c.green}自动${c.reset}` : `${c.yellow}手动${c.reset}`}`);
        print(`  推测解码: ${status.speculativeDecodingEnabled ? `${c.green}已启用${c.reset}` : `${c.red}已禁用${c.reset}`}`);
        print(`  已注册模型: ${c.cyan}${status.registeredModelCount}${c.reset} 个`);
        print(`  推理速度: ${c.cyan}${status.tokensPerSecond.toFixed(1)}${c.reset} tokens/s`);
        print('');
        return sessionId;
      }

      case '/models': {
        const models = sys.chat.getRegisteredModels();
        print(`\n${c.bold}🧠 已注册模型 (${models.length})${c.reset}`);
        for (const m of models) {
          const state = m.state === 'loaded' ? `${c.green}已加载${c.reset}` : m.state === 'cloud' ? `${c.blue}云端${c.reset}` : `${c.dim}未加载${c.reset}`;
          const caps = m.capabilities.map(cap => `${c.dim}${cap}${c.reset}`).join(' ');
          print(`  ${c.cyan}${m.name}${c.reset} [${state}] ${m.parameterCount} ${m.quantization}`);
          print(`    能力: ${caps}  综合评分: ${c.yellow}${m.benchmarks.overallScore ?? 'N/A'}${c.reset}`);
          print(`    VRAM: ${m.resourceRequirements.vramMB}MB  ID: ${c.dim}${m.id.slice(0, 8)}...${c.reset}`);
        }
        print('');
        return sessionId;
      }

      case '/sessions': {
        const sessions = sys.chat.listSessions();
        if (sessions.length === 0) {
          print(`\n${c.dim}暂无会话${c.reset}\n`);
        } else {
          print(`\n${c.bold}💬 会话列表 (${sessions.length})${c.reset}`);
          for (const s of sessions) {
            const active = s.id === sessionId ? ` ${c.green}← 当前${c.reset}` : '';
            const domain = s.lastDomain ? DOMAIN_LABELS[s.lastDomain] : '未分类';
            print(`  ${c.dim}${s.id.slice(0, 8)}${c.reset} ${s.title} [${domain}]${active}`);
          }
        }
        print('');
        return sessionId;
      }

      case '/new': {
        const session = sys.chat.createSession();
        print(`\n${c.green}✓ 新会话已创建${c.reset}: ${c.dim}${session.id.slice(0, 8)}...${c.reset}\n`);
        return session.id;
      }

      case '/switch': {
        if (!args) { print(`${c.red}用法: /switch <会话ID前缀>${c.reset}`); return sessionId; }
        const sessions = sys.chat.listSessions();
        const match = sessions.find(s => s.id.startsWith(args));
        if (!match) { print(`${c.red}未找到匹配的会话${c.reset}`); return sessionId; }
        print(`\n${c.green}✓ 已切换到会话${c.reset}: ${c.dim}${match.id.slice(0, 8)}...${c.reset} ${match.title}\n`);
        return match.id;
      }

      case '/task': {
        if (!args) { print(`${c.red}用法: /task <任务描述>${c.reset}`); return sessionId; }
        const task = sys.taskManager.parseTask(args);
        sys.taskManager.addTask(task);
        print(`\n${c.green}✓ 任务已添加${c.reset}`);
        print(`  标题: ${c.cyan}${task.title}${c.reset}`);
        print(`  优先级: ${c.yellow}${task.priority}${c.reset} (${task.prioritySource})`);
        print(`  截止: ${task.deadline ? task.deadline.toLocaleString('zh-CN') : '无'}`);
        if (task.estimatedDuration) print(`  预估时长: ${task.estimatedDuration} 分钟`);
        print('');
        return sessionId;
      }

      case '/tasks': {
        const now = new Date();
        const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const tasks = sys.taskManager.getTasksByDateRange(now, weekLater);
        if (tasks.length === 0) {
          print(`\n${c.dim}本周暂无任务${c.reset}\n`);
        } else {
          print(`\n${c.bold}📋 本周任务 (${tasks.length})${c.reset}`);
          for (const t of tasks) {
            const pri = t.priority === 'urgent_important' ? `${c.red}紧急重要${c.reset}` :
              t.priority === 'urgent' ? `${c.yellow}紧急${c.reset}` :
              t.priority === 'important' ? `${c.magenta}重要${c.reset}` : `${c.dim}普通${c.reset}`;
            const dl = t.deadline ? new Date(t.deadline).toLocaleString('zh-CN') : '无截止';
            print(`  [${pri}] ${c.cyan}${t.title}${c.reset} - ${dl}`);
          }
        }
        print('');
        return sessionId;
      }

      case '/finance': {
        const fParts = args.split(/\s+/);
        if (fParts.length < 2) { print(`${c.red}用法: /finance <金额> <类别> [描述]${c.reset}`); return sessionId; }
        const amount = parseFloat(fParts[0]);
        if (isNaN(amount)) { print(`${c.red}金额无效${c.reset}`); return sessionId; }
        const category = fParts[1];
        const desc = fParts.slice(2).join(' ') || category;
        const { v4: uuidv4 } = await import('uuid');
        sys.financeManager.addTransaction({
          id: uuidv4(), type: 'expense', amount, category, description: desc,
          date: new Date(), createdAt: Date.now(),
        });
        print(`\n${c.green}✓ 支出已记录${c.reset}: ${c.yellow}¥${amount}${c.reset} [${category}] ${desc}\n`);
        return sessionId;
      }

      case '/income': {
        const iParts = args.split(/\s+/);
        if (iParts.length < 2) { print(`${c.red}用法: /income <金额> <类别> [描述]${c.reset}`); return sessionId; }
        const amount = parseFloat(iParts[0]);
        if (isNaN(amount)) { print(`${c.red}金额无效${c.reset}`); return sessionId; }
        const category = iParts[1];
        const desc = iParts.slice(2).join(' ') || category;
        const { v4: uuidv4 } = await import('uuid');
        sys.financeManager.addTransaction({
          id: uuidv4(), type: 'income', amount, category, description: desc,
          date: new Date(), createdAt: Date.now(),
        });
        print(`\n${c.green}✓ 收入已记录${c.reset}: ${c.green}¥${amount}${c.reset} [${category}] ${desc}\n`);
        return sessionId;
      }

      case '/report': {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        const report = sys.financeManager.generateReport(monthStart, monthEnd);
        print(`\n${c.bold}💰 本月财务报告${c.reset}`);
        print(`  总收入: ${c.green}¥${report.totalIncome.toFixed(2)}${c.reset}`);
        print(`  总支出: ${c.red}¥${report.totalExpense.toFixed(2)}${c.reset}`);
        print(`  净储蓄: ${report.netSavings >= 0 ? c.green : c.red}¥${report.netSavings.toFixed(2)}${c.reset}`);
        if (Object.keys(report.categoryBreakdown).length > 0) {
          print(`  ${c.bold}分类明细:${c.reset}`);
          for (const [cat, amt] of Object.entries(report.categoryBreakdown)) {
            print(`    ${cat}: ¥${amt.toFixed(2)}`);
          }
        }
        print('');
        return sessionId;
      }

      case '/health': {
        const hParts = args.split(/\s+/);
        if (hParts.length < 2) {
          print(`${c.red}用法: /health <类型> <值>${c.reset}`);
          print(`  类型: weight, sleep, blood_pressure`);
          print(`  示例: /health weight 70`);
          print(`  示例: /health sleep 7.5`);
          print(`  示例: /health blood_pressure 120/80`);
          return sessionId;
        }
        const type = hParts[0] as 'weight' | 'blood_pressure' | 'sleep';
        const { v4: uuidv4 } = await import('uuid');
        let value: Record<string, number | string> = {};
        if (type === 'weight') {
          value = { kg: parseFloat(hParts[1]) };
        } else if (type === 'sleep') {
          value = { hours: parseFloat(hParts[1]) };
        } else if (type === 'blood_pressure') {
          const [sys, dia] = hParts[1].split('/').map(Number);
          value = { systolic: sys, diastolic: dia };
        } else {
          value = { value: hParts[1] };
        }
        sys.healthManager.addHealthRecord({
          id: uuidv4(), type, value, date: new Date(), createdAt: Date.now(),
        });
        print(`\n${c.green}✓ 健康数据已记录${c.reset}: ${type} = ${JSON.stringify(value)}\n`);
        return sessionId;
      }

      case '/kb': {
        const kbParts = args.split(/\s+/);
        const subCmd = kbParts[0];
        const kbArgs = kbParts.slice(1).join(' ');
        if (subCmd === 'ingest' && kbArgs) {
          const docId = await sys.ragEngine.ingest(kbArgs, {
            domain: 'professional_work', category: 'user_input',
            userId: 'default-user', timestamp: Date.now(),
          });
          print(`\n${c.green}✓ 知识已导入${c.reset}: ${c.dim}${docId.slice(0, 8)}...${c.reset}\n`);
        } else if (subCmd === 'search' && kbArgs) {
          const results = await sys.ragEngine.retrieve(kbArgs, { topK: 3, minSimilarity: 0.1 });
          if (results.length === 0) {
            print(`\n${c.dim}未找到相关知识${c.reset}\n`);
          } else {
            print(`\n${c.bold}🔍 检索结果 (${results.length})${c.reset}`);
            for (const r of results) {
              print(`  ${c.cyan}[${(r.similarity * 100).toFixed(1)}%]${c.reset} ${r.content.slice(0, 80)}...`);
            }
            print('');
          }
        } else {
          print(`${c.red}用法: /kb ingest <内容> 或 /kb search <查询>${c.reset}`);
        }
        return sessionId;
      }

      default:
        print(`${c.red}未知命令: ${cmd}${c.reset}，输入 ${c.green}/help${c.reset} 查看帮助`);
        return sessionId;
    }
  }

  // 普通对话消息
  const classification = sys.router.classifyDomain({ text: trimmed, modality: 'text' });
  const domainInfo = classification.primaryDomain
    ? `${DOMAIN_LABELS[classification.primaryDomain]} (${(classification.confidence * 100).toFixed(0)}%)`
    : `${c.dim}通用${c.reset}`;

  print(`${c.dim}领域识别: ${domainInfo}${c.reset}`);

  try {
    const response = await sys.chat.sendMessage(sessionId, { text: trimmed, modality: 'text' });
    print('');
    print(`${c.bold}${c.green}🤖 助理${c.reset} ${c.dim}[${response.modelName} · ${DOMAIN_LABELS[response.domainLabel] ?? response.domainLabel}]${c.reset}`);
    print(`${response.content}`);
    if (response.modelSelectionReason) {
      print(`${c.dim}模型选择: ${response.modelSelectionReason}${c.reset}`);
    }
    if (response.ragSourceCount && response.ragSourceCount > 0) {
      print(`${c.dim}RAG 命中: ${response.ragSourceCount} 条知识${c.reset}`);
    }
    print('');
  } catch (err: any) {
    print(`${c.red}错误: ${err.message}${c.reset}\n`);
  }

  return sessionId;
}

// ===== 主入口 =====
async function main() {
  const sys = initSystem();
  printHeader();
  printHelp();

  const session = sys.chat.createSession();
  let currentSessionId: string | null = session.id;
  print(`${c.green}✓ 会话已创建${c.reset}: ${c.dim}${session.id.slice(0, 8)}...${c.reset}\n`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const prompt = () => {
    rl.question(`${c.cyan}你${c.reset} ${c.dim}›${c.reset} `, async (line) => {
      currentSessionId = await handleCommand(line, sys, currentSessionId!);
      if (currentSessionId === null) {
        print(`\n${c.dim}再见！👋${c.reset}\n`);
        rl.close();
        process.exit(0);
      }
      prompt();
    });
  };

  prompt();
}

main().catch((err) => {
  console.error('启动失败:', err);
  process.exit(1);
});
