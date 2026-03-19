/**
 * 财富规划助理 - FinanceManager
 * 管理收支记录，生成财务报告，检测异常支出，预算阈值告警
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type { Transaction, FinanceReport, Anomaly, BudgetAlert } from '../types/index.js';

export interface FinanceManagerConfig {
  store: LocalDataStoreImpl;
}

export class FinanceManagerImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: FinanceManagerConfig) {
    this.store = config.store;
  }

  /**
   * 添加交易记录：分类存储收支记录
   * 存储 key: transaction_{id}，同时维护交易索引
   */
  addTransaction(transaction: Transaction): Transaction {
    const tx: Transaction = {
      ...transaction,
      id: transaction.id || uuidv4(),
      createdAt: transaction.createdAt || Date.now(),
    };
    this.store.save(`transaction_${tx.id}`, tx);
    this.updateTransactionIndex(tx.id);
    return tx;
  }

  /**
   * 生成收支分析报告
   * totalIncome = sum of all 'income' type transactions in range
   * totalExpense = sum of all 'expense' type transactions in range
   * netSavings = totalIncome - totalExpense
   * categoryBreakdown = sum per category
   */
  generateReport(startDate: Date, endDate: Date): FinanceReport {
    const transactions = this.getTransactionsInRange(startDate, endDate);

    let totalIncome = 0;
    let totalExpense = 0;
    const categoryBreakdown: Record<string, number> = {};

    for (const tx of transactions) {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
      } else {
        totalExpense += tx.amount;
      }
      categoryBreakdown[tx.category] = (categoryBreakdown[tx.category] ?? 0) + tx.amount;
    }

    return {
      startDate,
      endDate,
      totalIncome,
      totalExpense,
      netSavings: totalIncome - totalExpense,
      categoryBreakdown,
    };
  }

  /**
   * 检测异常支出
   * 计算每个类别的均值和标准差，标记偏离超过 2*stddev 的交易
   * severity: 'low' if > mean + 2*stddev, 'medium' if > mean + 3*stddev, 'high' if > mean + 4*stddev
   */
  detectAnomalies(transactions: Transaction[]): Anomaly[] {
    const anomalies: Anomaly[] = [];

    // Group expense transactions by category
    const categoryGroups: Record<string, number[]> = {};
    for (const tx of transactions) {
      if (tx.type === 'expense') {
        if (!categoryGroups[tx.category]) {
          categoryGroups[tx.category] = [];
        }
        categoryGroups[tx.category].push(tx.amount);
      }
    }

    // Compute mean and stddev per category, then flag anomalies
    const categoryStats: Record<string, { mean: number; stddev: number }> = {};
    for (const [category, amounts] of Object.entries(categoryGroups)) {
      if (amounts.length < 2) continue; // Need at least 2 data points
      const mean = amounts.reduce((s, v) => s + v, 0) / amounts.length;
      const variance = amounts.reduce((s, v) => s + (v - mean) ** 2, 0) / amounts.length;
      const stddev = Math.sqrt(variance);
      categoryStats[category] = { mean, stddev };
    }

    // Check each expense transaction against its category stats
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      const stats = categoryStats[tx.category];
      if (!stats || stats.stddev === 0) continue;

      const { mean, stddev } = stats;
      if (tx.amount > mean + 4 * stddev) {
        anomalies.push({
          transaction: tx,
          reason: `支出金额 ${tx.amount} 远超类别"${tx.category}"历史均值 ${mean.toFixed(2)}（超过4倍标准差）`,
          severity: 'high',
        });
      } else if (tx.amount > mean + 3 * stddev) {
        anomalies.push({
          transaction: tx,
          reason: `支出金额 ${tx.amount} 显著偏离类别"${tx.category}"历史均值 ${mean.toFixed(2)}（超过3倍标准差）`,
          severity: 'medium',
        });
      } else if (tx.amount > mean + 2 * stddev) {
        anomalies.push({
          transaction: tx,
          reason: `支出金额 ${tx.amount} 偏离类别"${tx.category}"历史均值 ${mean.toFixed(2)}（超过2倍标准差）`,
          severity: 'low',
        });
      }
    }

    return anomalies;
  }

  /**
   * 预算阈值告警
   * 检查指定类别的累计支出是否超过预算限制
   * 返回 BudgetAlert if percentUsed >= 80%
   */
  checkBudgetThreshold(category: string, amount: number): BudgetAlert | null {
    const budgetLimit = this.store.load<number>(`budget_${category}`);
    if (budgetLimit === null || budgetLimit <= 0) return null;

    // Calculate current spending in this category from stored transactions
    const currentSpending = this.getCategorySpending(category) + amount;
    const percentUsed = (currentSpending / budgetLimit) * 100;

    if (percentUsed >= 80) {
      return {
        category,
        budgetLimit,
        currentSpending,
        percentUsed,
      };
    }

    return null;
  }

  /**
   * 设置类别预算限制
   */
  setBudget(category: string, limit: number): void {
    this.store.save(`budget_${category}`, limit);
  }

  // ===== Private helpers =====

  /**
   * 维护交易 ID 索引
   */
  private updateTransactionIndex(transactionId: string): void {
    const index = this.store.load<string[]>('transaction_index') ?? [];
    index.push(transactionId);
    this.store.save('transaction_index', index);
  }

  /**
   * 获取指定日期范围内的所有交易
   */
  private getTransactionsInRange(startDate: Date, endDate: Date): Transaction[] {
    const index = this.store.load<string[]>('transaction_index') ?? [];
    const transactions: Transaction[] = [];

    for (const id of index) {
      const tx = this.store.load<Transaction>(`transaction_${id}`);
      if (tx) {
        const txDate = new Date(tx.date).getTime();
        if (txDate >= startDate.getTime() && txDate <= endDate.getTime()) {
          transactions.push(tx);
        }
      }
    }

    return transactions;
  }

  /**
   * 获取指定类别的累计支出
   */
  private getCategorySpending(category: string): number {
    const index = this.store.load<string[]>('transaction_index') ?? [];
    let total = 0;

    for (const id of index) {
      const tx = this.store.load<Transaction>(`transaction_${id}`);
      if (tx && tx.type === 'expense' && tx.category === category) {
        total += tx.amount;
      }
    }

    return total;
  }
}
