#pragma once
#include "types.h"
#include "local_data_store.h"
#include <nlohmann/json.hpp>

class HealthManager {
public:
    explicit HealthManager(LocalDataStore& store);
    HealthRecord addHealthRecord(const HealthRecord& rec);
    nlohmann::json generateHealthReport(int64_t startMs, int64_t endMs);
private:
    LocalDataStore& store_;
    void updateIndex(const std::string& recId);
    std::vector<HealthRecord> getRecordsInRange(int64_t startMs, int64_t endMs);
};
