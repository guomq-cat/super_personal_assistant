#pragma once
#include "types.h"
#include "local_data_store.h"

class HealthManager {
public:
    explicit HealthManager(LocalDataStore& store);
    HealthRecord addHealthRecord(const HealthRecord& rec);
private:
    LocalDataStore& store_;
    void updateIndex(const std::string& recId);
};
