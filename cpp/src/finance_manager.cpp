#include "finance_manager.h"
#include "uuid.h"

FinanceManager::FinanceManager(LocalDataStore& store) : store_(store) {}

Transaction FinanceManager::addTransaction(const Transaction& tx) {
    Transaction t = tx;
    if (t.id.empty()) t.id = generate_uuid();
    if (t.createdAt == 0) t.createdAt = now_ms();
    if (t.date == 0) t.date = now_ms();
    json j;
    j["id"] = t.id; j["type"] = t.type; j["amount"] = t.amount;
    j["category"] = t.category; j["description"] = t.description;
    j["date"] = t.date; j["createdAt"] = t.createdAt;
    store_.save("transaction_" + t.id, j);
    updateIndex(t.id);
    return t;
}

void FinanceManager::updateIndex(const std::string& txId) {
    auto idx = store_.load("transaction_index");
    std::vector<std::string> ids;
    if (idx.is_array()) for (auto& v : idx) ids.push_back(v.get<std::string>());
    ids.push_back(txId);
    store_.save("transaction_index", json(ids));
}

std::vector<Transaction> FinanceManager::getTransactionsInRange(int64_t startMs, int64_t endMs) {
    auto idx = store_.load("transaction_index");
    std::vector<Transaction> result;
    if (!idx.is_array()) return result;
    for (auto& v : idx) {
        auto j = store_.load("transaction_" + v.get<std::string>());
        if (j.is_null()) continue;
        int64_t date = j.value("date", (int64_t)0);
        if (date >= startMs && date <= endMs) {
            Transaction t;
            t.id = j.value("id", ""); t.type = j.value("type", "expense");
            t.amount = j.value("amount", 0.0); t.category = j.value("category", "");
            t.description = j.value("description", "");
            t.date = date; t.createdAt = j.value("createdAt", (int64_t)0);
            result.push_back(t);
        }
    }
    return result;
}

FinanceReport FinanceManager::generateReport(int64_t startMs, int64_t endMs) {
    auto txs = getTransactionsInRange(startMs, endMs);
    FinanceReport r;
    r.startDate = startMs; r.endDate = endMs;
    r.transactionCount = (int)txs.size();
    for (auto& tx : txs) {
        if (tx.type == "income") r.totalIncome += tx.amount;
        else r.totalExpense += tx.amount;
        r.categoryBreakdown[tx.category] += tx.amount;
    }
    r.netSavings = r.totalIncome - r.totalExpense;
    return r;
}

nlohmann::json FinanceManager::detectAnomalies(int64_t startMs, int64_t endMs) {
    auto txs = getTransactionsInRange(startMs, endMs);
    // Group by category
    std::map<std::string, std::vector<double>> catAmounts;
    for (auto& tx : txs) {
        if (tx.type == "expense") catAmounts[tx.category].push_back(tx.amount);
    }
    nlohmann::json anomalies = nlohmann::json::array();
    for (auto& [cat, amounts] : catAmounts) {
        if (amounts.size() < 2) continue;
        double sum = 0, sum2 = 0;
        for (auto a : amounts) { sum += a; sum2 += a * a; }
        double mean = sum / amounts.size();
        double variance = sum2 / amounts.size() - mean * mean;
        double stddev = std::sqrt(variance > 0 ? variance : 0);
        for (auto a : amounts) {
            double sigma = stddev > 0 ? std::abs(a - mean) / stddev : 0;
            if (sigma >= 2.0) {
                anomalies.push_back({
                    {"category", cat}, {"amount", a}, {"mean", mean},
                    {"stddev", stddev}, {"sigma", sigma},
                    {"severity", sigma >= 4.0 ? "critical" : sigma >= 3.0 ? "high" : "medium"}
                });
            }
        }
    }
    return anomalies;
}
