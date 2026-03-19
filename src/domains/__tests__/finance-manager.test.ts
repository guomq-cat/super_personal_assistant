/**
 * FinanceManager 属性测试与单元测试
 * Property 9: 财务报告汇总一致性
 * Property 10: 异常支出检测
 * Property 11: 预算阈值告警
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { LocalDataStoreImpl } from '../../data/local-data-store.js';
import { FinanceManagerImpl } from '../finance-manager.js';
import type { Transaction } from '../../types/index.js';

let store: LocalDataStoreImpl;
let manager: FinanceManagerImpl;
let tempDir: string;
const testKey = randomBytes(32);

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'sai-finance-test-'));
  store = new LocalDataStoreImpl({ baseDir: tempDir, key: testKey });
  manager = new FinanceManagerImpl({ store });
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

// ===== Unit Tests =====
describe('FinanceManager 单元测试', () => {
  describe('addTransaction', () => {
    it('应存储交易记录并返回完整对象', () => {
      const tx: Transaction = {
        id: 'tx-1',
        type: 'expense',
        amount: 100,
        category: '餐饮',
        description: '午餐',
        date: new Date(2024, 5, 1),
        createdAt: Date.now(),
      };
      const result = manager.addTransaction(tx);
      expect(result.id).toBe('tx-1');
      expect(result.amount).toBe(100);
      expect(result.category).toBe('餐饮');
    });

    it('应支持收入类型交易', () => {
      const tx: Transaction = {
        id: 'tx-2',
        type: 'income',
        amount: 5000,
        category: '工资',
        description: '月薪',
        date: new Date(2024, 5, 1),
        createdAt: Date.now(),
      };
      const result = manager.addTransaction(tx);
      expect(result.type).toBe('income');
      expect(result.amount).toBe(5000);
    });
  });

  describe('generateReport', () => {
    it('应正确计算收支汇总', () => {
      const baseDate = new Date(2024, 5, 15);
      manager.addTransaction({
        id: 'i1', type: 'income', amount: 5000, category: '工资',
        description: '月薪', date: baseDate, createdAt: Date.now(),
      });
      manager.addTransaction({
        id: 'e1', type: 'expense', amount: 200, category: '餐饮',
        description: '聚餐', date: baseDate, createdAt: Date.now(),
      });
      manager.addTransaction({
        id: 'e2', type: 'expense', amount: 300, category: '交通',
        description: '打车', date: baseDate, createdAt: Date.now(),
      });

      const report = manager.generateReport(
        new Date(2024, 5, 1),
        new Date(2024, 5, 30),
      );

      expect(report.totalIncome).toBe(5000);
      expect(report.totalExpense).toBe(500);
      expect(report.netSavings).toBe(4500);
      expect(report.categoryBreakdown['餐饮']).toBe(200);
      expect(report.categoryBreakdown['交通']).toBe(300);
      expect(report.categoryBreakdown['工资']).toBe(5000);
    });

    it('无交易时报告应全为零', () => {
      const report = manager.generateReport(
        new Date(2024, 0, 1),
        new Date(2024, 11, 31),
      );
      expect(report.totalIncome).toBe(0);
      expect(report.totalExpense).toBe(0);
      expect(report.netSavings).toBe(0);
      expect(Object.keys(report.categoryBreakdown).length).toBe(0);
    });

    it('应只包含日期范围内的交易', () => {
      manager.addTransaction({
        id: 'in', type: 'expense', amount: 100, category: '餐饮',
        description: '范围内', date: new Date(2024, 5, 15), createdAt: Date.now(),
      });
      manager.addTransaction({
        id: 'out', type: 'expense', amount: 999, category: '餐饮',
        description: '范围外', date: new Date(2024, 0, 1), createdAt: Date.now(),
      });

      const report = manager.generateReport(
        new Date(2024, 5, 1),
        new Date(2024, 5, 30),
      );
      expect(report.totalExpense).toBe(100);
    });
  });

  describe('detectAnomalies', () => {
    it('应检测出异常高额支出', () => {
      // Use many normal transactions so the outlier clearly exceeds mean + 2*stddev
      const normal: Transaction[] = Array.from({ length: 20 }, (_, i) => ({
        id: `n${i}`, type: 'expense' as const, amount: 50 + (i % 2 === 0 ? 2 : -2),
        category: '餐饮', description: '', date: new Date(), createdAt: 0,
      }));
      const outlier: Transaction = {
        id: 'outlier', type: 'expense', amount: 5000, category: '餐饮',
        description: '异常', date: new Date(), createdAt: 0,
      };
      const anomalies = manager.detectAnomalies([...normal, outlier]);
      expect(anomalies.length).toBeGreaterThan(0);
      expect(anomalies.some(a => a.transaction.id === 'outlier')).toBe(true);
    });

    it('收入交易不应被标记为异常', () => {
      const transactions: Transaction[] = [
        { id: '1', type: 'income', amount: 5000, category: '工资', description: '', date: new Date(), createdAt: 0 },
        { id: '2', type: 'income', amount: 50000, category: '工资', description: '', date: new Date(), createdAt: 0 },
      ];
      const anomalies = manager.detectAnomalies(transactions);
      expect(anomalies.length).toBe(0);
    });

    it('单笔交易类别不应产生异常', () => {
      const transactions: Transaction[] = [
        { id: '1', type: 'expense', amount: 1000, category: '奢侈品', description: '', date: new Date(), createdAt: 0 },
      ];
      const anomalies = manager.detectAnomalies(transactions);
      expect(anomalies.length).toBe(0);
    });
  });

  describe('checkBudgetThreshold', () => {
    it('累计支出超过80%预算时应返回告警', () => {
      manager.setBudget('餐饮', 1000);
      // Add some existing spending
      manager.addTransaction({
        id: 'e1', type: 'expense', amount: 750, category: '餐饮',
        description: '', date: new Date(), createdAt: Date.now(),
      });

      const alert = manager.checkBudgetThreshold('餐饮', 100);
      expect(alert).not.toBeNull();
      expect(alert!.category).toBe('餐饮');
      expect(alert!.budgetLimit).toBe(1000);
      expect(alert!.currentSpending).toBe(850);
      expect(alert!.percentUsed).toBe(85);
    });

    it('累计支出低于80%预算时不应告警', () => {
      manager.setBudget('餐饮', 1000);
      manager.addTransaction({
        id: 'e1', type: 'expense', amount: 100, category: '餐饮',
        description: '', date: new Date(), createdAt: Date.now(),
      });

      const alert = manager.checkBudgetThreshold('餐饮', 50);
      expect(alert).toBeNull();
    });

    it('未设置预算时不应告警', () => {
      const alert = manager.checkBudgetThreshold('未知类别', 1000);
      expect(alert).toBeNull();
    });
  });

  describe('setBudget', () => {
    it('应正确设置和读取预算', () => {
      manager.setBudget('餐饮', 2000);
      // Verify by checking budget threshold with high amount
      manager.addTransaction({
        id: 'e1', type: 'expense', amount: 1500, category: '餐饮',
        description: '', date: new Date(), createdAt: Date.now(),
      });
      const alert = manager.checkBudgetThreshold('餐饮', 200);
      expect(alert).not.toBeNull();
      expect(alert!.budgetLimit).toBe(2000);
    });
  });
});

// ===== Property 9: 财务报告汇总一致性 =====
// Feature: super-personal-ai-assistant, Property 9: 财务报告汇总一致性
// **Validates: Requirements 4.2**
describe('Property 9: 财务报告汇总一致性', () => {
  it('generateReport 的 totalIncome/totalExpense 等于对应类型交易金额之和', () => {
    const categoryArb = fc.constantFrom('餐饮', '交通', '工资', '购物', '娱乐', '房租');
    const transactionArb = fc.record({
      id: fc.uuid(),
      type: fc.constantFrom('income' as const, 'expense' as const),
      amount: fc.double({ min: 0.01, max: 1_000_000, noNaN: true, noDefaultInfinity: true }),
      category: categoryArb,
      description: fc.string({ minLength: 0, maxLength: 20 }),
      date: fc.integer({ min: 0, max: 4102444800000 }).map(n => new Date(n)),
      createdAt: fc.nat(),
    });

    fc.assert(
      fc.property(
        fc.array(transactionArb, { minLength: 0, maxLength: 20 }),
        fc.integer({ min: 0, max: 4102444800000 }),
        fc.integer({ min: 0, max: 4102444800000 }),
        (transactions, d1, d2) => {
          const startDate = new Date(Math.min(d1, d2));
          const endDate = new Date(Math.max(d1, d2));

          // Create a fresh store for each run
          const runDir = mkdtempSync(join(tmpdir(), 'sai-p9-'));
          const runStore = new LocalDataStoreImpl({ baseDir: runDir, key: testKey });
          const runManager = new FinanceManagerImpl({ store: runStore });

          try {
            for (const tx of transactions) {
              runManager.addTransaction(tx);
            }

            const report = runManager.generateReport(startDate, endDate);

            // Filter transactions in range
            const inRange = transactions.filter(tx => {
              const t = new Date(tx.date).getTime();
              return t >= startDate.getTime() && t <= endDate.getTime();
            });

            const expectedIncome = inRange
              .filter(tx => tx.type === 'income')
              .reduce((s, tx) => s + tx.amount, 0);
            const expectedExpense = inRange
              .filter(tx => tx.type === 'expense')
              .reduce((s, tx) => s + tx.amount, 0);

            // Use approximate equality for floating point
            expect(report.totalIncome).toBeCloseTo(expectedIncome, 5);
            expect(report.totalExpense).toBeCloseTo(expectedExpense, 5);
            expect(report.netSavings).toBeCloseTo(expectedIncome - expectedExpense, 5);
          } finally {
            rmSync(runDir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===== Property 10: 异常支出检测 =====
// Feature: super-personal-ai-assistant, Property 10: 异常支出检测
// **Validates: Requirements 4.4**
describe('Property 10: 异常支出检测', () => {
  it('含异常值的交易序列中，异常支出应被标记', () => {
    fc.assert(
      fc.property(
        // Generate a base amount and a set of normal transactions
        fc.double({ min: 10, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: 5, max: 20 }),
        fc.double({ min: 5, max: 50, noNaN: true, noDefaultInfinity: true }),
        (baseMean, count, anomalyMultiplier) => {
          const category = 'test_category';
          // Generate normal transactions clustered around baseMean with small variance
          const normalTransactions: Transaction[] = Array.from({ length: count }, (_, i) => ({
            id: `normal-${i}`,
            type: 'expense' as const,
            amount: baseMean + (i % 2 === 0 ? 1 : -1) * (baseMean * 0.05), // ±5% variance
            category,
            description: 'normal',
            date: new Date(2024, 5, i + 1),
            createdAt: 0,
          }));

          // Compute mean and stddev of normal amounts
          const amounts = normalTransactions.map(t => t.amount);
          const mean = amounts.reduce((s, v) => s + v, 0) / amounts.length;
          const variance = amounts.reduce((s, v) => s + (v - mean) ** 2, 0) / amounts.length;
          const stddev = Math.sqrt(variance);

          // Create an anomalous transaction that exceeds mean + anomalyMultiplier * stddev
          // We want it to be > mean + 2*stddev at minimum
          const anomalousAmount = mean + (2 + anomalyMultiplier) * stddev;
          const anomalousTransaction: Transaction = {
            id: 'anomaly',
            type: 'expense',
            amount: anomalousAmount,
            category,
            description: 'anomalous',
            date: new Date(2024, 5, count + 1),
            createdAt: 0,
          };

          const allTransactions = [...normalTransactions, anomalousTransaction];
          const anomalies = manager.detectAnomalies(allTransactions);

          // The anomalous transaction should be flagged (if stddev > 0)
          if (stddev > 0) {
            const flagged = anomalies.find(a => a.transaction.id === 'anomaly');
            expect(flagged).toBeDefined();
            expect(['low', 'medium', 'high']).toContain(flagged!.severity);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ===== Property 11: 预算阈值告警 =====
// Feature: super-personal-ai-assistant, Property 11: 预算阈值告警
// **Validates: Requirements 4.5**
describe('Property 11: 预算阈值告警', () => {
  it('累计支出超过阈值时返回非空 BudgetAlert', () => {
    const categoryArb = fc.stringMatching(/^[a-zA-Z0-9_-]{1,50}$/);

    fc.assert(
      fc.property(
        categoryArb,
        fc.double({ min: 100, max: 100_000, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0.8, max: 2.0, noNaN: true, noDefaultInfinity: true }),
        (category, budgetLimit, spendingRatio) => {
          // Create a fresh store for each run
          const runDir = mkdtempSync(join(tmpdir(), 'sai-p11-'));
          const runStore = new LocalDataStoreImpl({ baseDir: runDir, key: testKey });
          const runManager = new FinanceManagerImpl({ store: runStore });

          try {
            runManager.setBudget(category, budgetLimit);

            // Total spending will be budgetLimit * spendingRatio (>= 80%)
            const totalSpending = budgetLimit * spendingRatio;
            // Split into existing spending and new amount
            const existingSpending = totalSpending * 0.7;
            const newAmount = totalSpending * 0.3;

            // Add existing spending
            runManager.addTransaction({
              id: `existing-${category}`,
              type: 'expense',
              amount: existingSpending,
              category,
              description: 'existing',
              date: new Date(),
              createdAt: Date.now(),
            });

            const alert = runManager.checkBudgetThreshold(category, newAmount);

            // Since spendingRatio >= 0.8, percentUsed >= 80%, should return alert
            expect(alert).not.toBeNull();
            expect(alert!.category).toBe(category);
            expect(alert!.budgetLimit).toBe(budgetLimit);
            expect(alert!.percentUsed).toBeGreaterThanOrEqual(80);
          } finally {
            rmSync(runDir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
