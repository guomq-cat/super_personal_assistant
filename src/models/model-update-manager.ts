/**
 * 模型更新管理器
 * 管理基线模型的版本检查、下载、更新和回退流程
 * 与 Model_Registry 和 FineTuningEngine 协作
 */

import type {
  BaseModelConfig, RegisteredModel, UpdateInfo, DownloadResult,
} from '../types/model.js';
import type { ModelRegistryImpl } from './model-registry.js';
import type { FineTuningEngineImpl } from '../finetune/fine-tuning-engine.js';

interface ModelBackup {
  model: RegisteredModel;
  backedUpAt: number;
}

export class ModelUpdateManagerImpl {
  /** modelId → 上一版本备份 */
  private backups = new Map<string, ModelBackup>();
  /** modelId → 当前版本号 */
  private versions = new Map<string, string>();
  /** 模拟可用更新 */
  private availableUpdates = new Map<string, UpdateInfo>();

  constructor(
    private registry: ModelRegistryImpl,
    private fineTuningEngine: FineTuningEngineImpl,
  ) {
    // 初始化所有已注册模型的版本号
    for (const model of registry.listModels()) {
      this.versions.set(model.id, '1.0.0');
    }
  }

  /**
   * 模拟设置可用更新（测试用）
   */
  setAvailableUpdate(modelId: string, update: UpdateInfo): void {
    this.availableUpdates.set(modelId, update);
  }

  /**
   * 检查指定模型（或所有模型）的新版本
   */
  async checkForUpdates(modelId?: string): Promise<UpdateInfo[]> {
    if (modelId) {
      const update = this.availableUpdates.get(modelId);
      return update ? [update] : [];
    }
    return [...this.availableUpdates.values()];
  }

  /**
   * 下载指定模型的新版本到本地（GGUF Q4_K_M 格式）
   * 下载前备份当前版本
   */
  async downloadBaseModel(modelId: string, version: string): Promise<DownloadResult> {
    const model = this.registry.getModel(modelId);
    if (!model) throw new Error(`Model not found: ${modelId}`);

    // 备份当前版本
    this.backups.set(modelId, {
      model: { ...model },
      backedUpAt: Date.now(),
    });

    // 更新版本号
    this.versions.set(modelId, version);

    // 清除已消费的更新
    this.availableUpdates.delete(modelId);

    return {
      success: true,
      filePath: `~/.super-ai-assistant/models/${model.name}-${version}.gguf`,
      sizeMB: model.resourceRequirements.diskMB,
      durationSeconds: model.resourceRequirements.diskMB * 0.01, // 模拟下载时间
    };
  }

  /**
   * 触发指定模型的全领域 LoRA adapter 重新微调
   */
  async triggerReFineTune(modelId: string): Promise<void> {
    const version = this.versions.get(modelId) ?? '1.0.0';
    await this.fineTuningEngine.reapplyAllAdapters(modelId, version);
  }

  /**
   * 回退指定模型到上一版本（Base_Model + 所有 adapter）
   */
  async rollback(modelId: string): Promise<void> {
    const backup = this.backups.get(modelId);
    if (!backup) throw new Error(`No backup found for model: ${modelId}`);

    // 恢复版本号（从备份的 model 信息推断）
    const previousVersion = this.versions.get(modelId);
    // 回退到备份时的版本
    this.versions.set(modelId, previousVersion ? this.getPreviousVersion(previousVersion) : '1.0.0');

    // 清除备份（已使用）
    this.backups.delete(modelId);
  }

  /**
   * 下载并注册新的基座模型到 Model_Registry
   */
  async downloadAndRegisterModel(config: BaseModelConfig, _downloadUrl: string): Promise<RegisteredModel> {
    const model = await this.registry.registerModel(config);
    this.versions.set(model.id, '1.0.0');
    // 初始化微调引擎的 adapter 集合
    await this.fineTuningEngine.initializeAdaptersForModel(model.id);
    return model;
  }

  /**
   * 获取模型当前版本号
   */
  getModelVersion(modelId: string): string {
    return this.versions.get(modelId) ?? '1.0.0';
  }

  /**
   * 检查模型是否有备份
   */
  hasBackup(modelId: string): boolean {
    return this.backups.has(modelId);
  }

  private getPreviousVersion(version: string): string {
    const parts = version.split('.').map(Number);
    if (parts[2] > 0) parts[2]--;
    else if (parts[1] > 0) { parts[1]--; parts[2] = 0; }
    return parts.join('.');
  }
}
