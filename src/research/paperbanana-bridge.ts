/**
 * PaperBanana 集成桥接层
 * 调用本地安装的 paperbanana CLI 生成学术图表
 * 安装: pip install paperbanana
 */

import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, readFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);

export interface DiagramRequest {
  methodText: string;          // 方法描述文本
  caption: string;             // 图表标题/说明
  type: 'diagram' | 'plot';   // 方法论图 or 统计图
  optimize?: boolean;          // 是否启用输入优化
  autoRefine?: boolean;        // 是否自动迭代优化
  provider?: 'openai' | 'gemini'; // LLM 提供商
}

export interface DiagramResult {
  success: boolean;
  imagePath?: string;
  imageBase64?: string;
  runDir?: string;
  iterations?: number;
  error?: string;
  installHint?: string;
}

export interface PaperBananaStatus {
  installed: boolean;
  version?: string;
  pythonPath?: string;
  hasOpenAIKey: boolean;
  hasGeminiKey: boolean;
}

// 检查 paperbanana 是否已安装
export async function checkPaperBananaStatus(): Promise<PaperBananaStatus> {
  const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
  const hasGeminiKey = !!process.env.GOOGLE_API_KEY;

  try {
    const { stdout } = await execFileAsync('paperbanana', ['--version'], { timeout: 5000 });
    return { installed: true, version: stdout.trim(), hasOpenAIKey, hasGeminiKey };
  } catch {
    // Try python -m paperbanana
    try {
      const { stdout } = await execFileAsync('python3', ['-m', 'paperbanana', '--version'], { timeout: 5000 });
      return { installed: true, version: stdout.trim(), pythonPath: 'python3 -m paperbanana', hasOpenAIKey, hasGeminiKey };
    } catch {
      return { installed: false, hasOpenAIKey, hasGeminiKey };
    }
  }
}

// 生成学术图表
export async function generateDiagram(req: DiagramRequest): Promise<DiagramResult> {
  const status = await checkPaperBananaStatus();

  if (!status.installed) {
    return {
      success: false,
      error: 'PaperBanana 未安装',
      installHint: 'pip install paperbanana',
    };
  }

  if (!status.hasOpenAIKey && !status.hasGeminiKey) {
    return {
      success: false,
      error: '未配置 API Key',
      installHint: '请设置环境变量 OPENAI_API_KEY 或 GOOGLE_API_KEY',
    };
  }

  // 创建临时工作目录
  const workDir = path.join(os.tmpdir(), `paperbanana_${Date.now()}`);
  await mkdir(workDir, { recursive: true });

  // 写入方法文本
  const inputFile = path.join(workDir, 'input.txt');
  await writeFile(inputFile, req.methodText, 'utf-8');

  // 构建命令参数
  const cmd = status.pythonPath ? 'python3' : 'paperbanana';
  const baseArgs = status.pythonPath ? ['-m', 'paperbanana', 'generate'] : ['generate'];
  const args = [
    ...baseArgs,
    '--input', inputFile,
    '--caption', req.caption,
    '--output-dir', workDir,
  ];

  if (req.optimize) args.push('--optimize');
  if (req.autoRefine) args.push('--auto');
  if (req.provider === 'gemini') args.push('--provider', 'gemini');

  try {
    await execFileAsync(cmd, args, {
      timeout: 120000, // 2 min timeout
      env: { ...process.env },
      cwd: workDir,
    });

    // 找到生成的图片
    const files = await readdir(workDir).catch(() => []);
    const pngFiles = files.filter(f => f.endsWith('.png'));
    if (!pngFiles.length) {
      // Check subdirs
      const subdirs = files.filter(f => f.startsWith('run_'));
      for (const sub of subdirs) {
        const subFiles = await readdir(path.join(workDir, sub)).catch(() => []);
        const png = subFiles.find(f => f.includes('final') && f.endsWith('.png'));
        if (png) {
          const imgPath = path.join(workDir, sub, png);
          const imgData = await readFile(imgPath);
          return {
            success: true,
            imagePath: imgPath,
            imageBase64: imgData.toString('base64'),
            runDir: path.join(workDir, sub),
          };
        }
      }
      return { success: false, error: '未找到生成的图片文件' };
    }

    const imgPath = path.join(workDir, pngFiles[0]);
    const imgData = await readFile(imgPath);
    return {
      success: true,
      imagePath: imgPath,
      imageBase64: imgData.toString('base64'),
      runDir: workDir,
    };
  } catch (e: any) {
    return { success: false, error: e.stderr || e.message };
  }
}

// 生成统计图（Python matplotlib/seaborn 代码）
export async function generatePlotCode(description: string, data?: any): Promise<string> {
  // 返回可执行的 Python 绘图代码模板
  const dataStr = data ? JSON.stringify(data) : 'None';
  return `
import matplotlib.pyplot as plt
import numpy as np
import json

# 数据: ${description}
data = ${dataStr}

fig, ax = plt.subplots(figsize=(8, 5))
# TODO: 根据描述填充绘图逻辑
ax.set_title("${description.slice(0, 60)}")
plt.tight_layout()
plt.savefig("output.png", dpi=150, bbox_inches="tight")
print("图表已保存到 output.png")
`.trim();
}
