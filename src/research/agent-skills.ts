/**
 * AgentSkills 系统 — 仿 OpenClaw 架构
 * 可扩展的工具调用框架，每个 Skill 是一个独立的原子能力单元
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const execFileAsync = promisify(execFile);

export interface SkillParam {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array';
  description: string;
  required?: boolean;
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  category: 'file' | 'shell' | 'web' | 'research' | 'plot' | 'memory' | 'system';
  params: SkillParam[];
  execute(args: Record<string, any>): Promise<SkillResult>;
}

export interface SkillResult {
  success: boolean;
  output?: any;
  error?: string;
  artifacts?: SkillArtifact[];
}

export interface SkillArtifact {
  type: 'text' | 'image' | 'file' | 'json';
  name: string;
  data: string; // base64 for binary, plain text otherwise
  mimeType?: string;
}

// ===== 内置 Skills =====

const readFileSkill: AgentSkill = {
  id: 'read_file',
  name: '读取文件',
  description: '读取本地文件内容',
  category: 'file',
  params: [{ name: 'path', type: 'string', description: '文件路径', required: true }],
  async execute({ path: filePath }) {
    try {
      const content = await readFile(filePath, 'utf-8');
      return { success: true, output: content };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },
};

const writeFileSkill: AgentSkill = {
  id: 'write_file',
  name: '写入文件',
  description: '将内容写入本地文件',
  category: 'file',
  params: [
    { name: 'path', type: 'string', description: '文件路径', required: true },
    { name: 'content', type: 'string', description: '文件内容', required: true },
  ],
  async execute({ path: filePath, content }) {
    try {
      await writeFile(filePath, content, 'utf-8');
      return { success: true, output: `已写入 ${filePath}` };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },
};

const listDirSkill: AgentSkill = {
  id: 'list_dir',
  name: '列出目录',
  description: '列出目录下的文件和子目录',
  category: 'file',
  params: [{ name: 'path', type: 'string', description: '目录路径', required: true }],
  async execute({ path: dirPath }) {
    try {
      const entries = await readdir(dirPath);
      const details = await Promise.all(entries.map(async e => {
        const s = await stat(path.join(dirPath, e)).catch(() => null);
        return { name: e, isDir: s?.isDirectory() ?? false, size: s?.size ?? 0 };
      }));
      return { success: true, output: details };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },
};

const runShellSkill: AgentSkill = {
  id: 'run_shell',
  name: '执行命令',
  description: '执行 Shell 命令（沙箱模式，禁止危险命令）',
  category: 'shell',
  params: [
    { name: 'command', type: 'string', description: '命令名称', required: true },
    { name: 'args', type: 'array', description: '命令参数列表' },
    { name: 'cwd', type: 'string', description: '工作目录' },
  ],
  async execute({ command, args = [], cwd }) {
    const BLOCKED = ['rm', 'rmdir', 'del', 'format', 'mkfs', 'dd', 'shutdown', 'reboot', 'kill', 'killall'];
    if (BLOCKED.includes(command.toLowerCase())) {
      return { success: false, error: `命令 "${command}" 被安全策略禁止` };
    }
    try {
      const { stdout, stderr } = await execFileAsync(command, args, {
        cwd, timeout: 30000, maxBuffer: 1024 * 1024,
      });
      return { success: true, output: stdout || stderr };
    } catch (e: any) {
      return { success: false, error: e.message, output: e.stdout };
    }
  },
};

const pythonSkill: AgentSkill = {
  id: 'run_python',
  name: '执行 Python',
  description: '执行 Python 代码片段',
  category: 'shell',
  params: [{ name: 'code', type: 'string', description: 'Python 代码', required: true }],
  async execute({ code }) {
    try {
      const { stdout, stderr } = await execFileAsync('python3', ['-c', code], {
        timeout: 30000, maxBuffer: 2 * 1024 * 1024,
      });
      return { success: true, output: stdout || stderr };
    } catch (e: any) {
      return { success: false, error: e.stderr || e.message };
    }
  },
};

// ===== Skill Registry =====

export class AgentSkillRegistry {
  private skills = new Map<string, AgentSkill>();

  constructor() {
    // 注册内置 Skills
    [readFileSkill, writeFileSkill, listDirSkill, runShellSkill, pythonSkill].forEach(s => this.register(s));
  }

  register(skill: AgentSkill): void {
    this.skills.set(skill.id, skill);
  }

  get(id: string): AgentSkill | undefined {
    return this.skills.get(id);
  }

  list(): AgentSkill[] {
    return Array.from(this.skills.values());
  }

  listByCategory(category: AgentSkill['category']): AgentSkill[] {
    return this.list().filter(s => s.category === category);
  }

  async execute(skillId: string, args: Record<string, any>): Promise<SkillResult> {
    const skill = this.skills.get(skillId);
    if (!skill) return { success: false, error: `Skill "${skillId}" 不存在` };
    // Validate required params
    for (const p of skill.params) {
      if (p.required && args[p.name] === undefined) {
        return { success: false, error: `缺少必填参数: ${p.name}` };
      }
    }
    return skill.execute(args);
  }
}
