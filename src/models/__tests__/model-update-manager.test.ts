/**
 * 模型更新管理器 - 属性测试
 * Property 22: 模型更新通知完整性
 * Property 23: 基线模型更新触发全领域 LoRA 重新应用
 * Property 24: 模型版本回退备份
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { ModelUpdateManagerImpl } from '../model-update-manager.js';
import { ModelRegistryImpl } from '../model-registry.js';
import { FineTuningEngineImpl } from '../../finetune/fine-tuning-engine.js';
import type { UpdateInfo } from '../../types/model.js';

describe('ModelUpdateManager', () => {
  let registry: ModelRegistryImpl;
  let fineTuningEngine: FineTuningEngineImpl;
  let updateManager: ModelUpdateManagerImpl;

  beforeEach(() => {
    registry = new ModelRegistryImpl();
    fineTuningEngine = new FineTuningEngineImpl();
    updateManager = new ModelUpdateManagerImpl(registry, fineTuningEngine);
  });

  describe('Property 22: 模型更新通知完整性', () => {
    it('checkForUpdates 返回的 UpdateInfo 包含非空的必要字段', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 20 }),
          fc.string({ minLength: 1, maxLength: 10 }),
          fc.string({ minLength: 1, maxLength: 200 }),
          fc.double({ min: 1, max: 10000, noNaN: true }),
          async (newVersion, quantFormat, releaseNotes, downloadSize) => {
            const models = registry.listModels();
            if (models.length === 0) return;
            const model = models[0];

            const update: UpdateInfo = {
              modelId: model.id,
              modelName: model.name,
              currentVersion: '1.0.0',
              newVersion,
              releaseNotes,
              downloadSizeMB: downloadSize,
              quantizationFormat: quantFormat,
            };
            updateManager.setAvailableUpdate(model.id, update);

            const updates = await updateManager.checkForUpdates(model.id);
            expect(updates).toHaveLength(1);

            const info = updates[0];
            expect(info.modelId).toBe(model.id);
            expect(info.modelName.length).toBeGreaterThan(0);
            expect(info.currentVersion.length).toBeGreaterThan(0);
            expect(info.newVersion.length).toBeGreaterThan(0);
            expect(info.releaseNotes.length).toBeGreaterThan(0);
            expect(info.quantizationFormat.length).toBeGreaterThan(0);
          },
        ),
        { numRuns: 30 },
      );
    });
  });

  describe('Property 23: 基线模型更新触发全领域 LoRA 重新应用', () => {
    it('triggerReFineTune 为所有 7 个领域触发重新微调', async () => {
      const models = registry.listModels();
      if (models.length === 0) return;
      const model = models[0];

      // 先下载更新（创建备份）
      const update: UpdateInfo = {
        modelId: model.id, modelName: model.name,
        currentVersion: '1.0.0', newVersion: '2.0.0',
        releaseNotes: '新版本', downloadSizeMB: 5000,
        quantizationFormat: 'Q4_K_M',
      };
      updateManager.setAvailableUpdate(model.id, update);
      await updateManager.downloadBaseModel(model.id, '2.0.0');

      // 触发全领域重新微调
      await updateManager.triggerReFineTune(model.id);

      // 验证所有 7 个领域都有微调历史
      const ALL_DOMAINS = [
        'time_management', 'wealth_planning', 'health_planning',
        'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
      ] as const;

      let totalRecords = 0;
      for (const domain of ALL_DOMAINS) {
        const history = fineTuningEngine.getFineTuneHistory(model.id, domain);
        totalRecords += history.length;
      }
      expect(totalRecords).toBe(7); // 每个领域一条记录
    });
  });

  describe('Property 24: 模型版本回退备份', () => {
    it('更新后保留上一版本备份，rollback 可恢复', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 10 }),
          async (newVersion) => {
            const reg = new ModelRegistryImpl();
            const fte = new FineTuningEngineImpl();
            const mgr = new ModelUpdateManagerImpl(reg, fte);

            const models = reg.listModels();
            if (models.length === 0) return;
            const model = models[0];

            // 下载更新前无备份
            expect(mgr.hasBackup(model.id)).toBe(false);

            // 设置并下载更新
            mgr.setAvailableUpdate(model.id, {
              modelId: model.id, modelName: model.name,
              currentVersion: '1.0.0', newVersion,
              releaseNotes: 'test', downloadSizeMB: 100,
              quantizationFormat: 'Q4_K_M',
            });
            const result = await mgr.downloadBaseModel(model.id, newVersion);
            expect(result.success).toBe(true);

            // 更新后有备份
            expect(mgr.hasBackup(model.id)).toBe(true);

            // 回退
            await mgr.rollback(model.id);

            // 回退后备份已消费
            expect(mgr.hasBackup(model.id)).toBe(false);
          },
        ),
        { numRuns: 20 },
      );
    });
  });
});
