#pragma once
#include "types.h"
#include "local_data_store.h"
#include <nlohmann/json.hpp>

class FinanceManager {
public:
    explicit FinanceManager(LocalDataStore& store);
    Transaction addTransaction(const Transaction& tx);
    FinanceReport generateReport(int64_t startMs, int64_t endMs);
    nlohmann::json detectAnomalies(int64_t startMs, int64_t endMs);
private:
    LocalDataStore& store_;
    void updateIndex(const std::string& txId);
    std::vector<Transaction> getTransactionsInRange(int64_t startMs, int64_t endMs);
};
