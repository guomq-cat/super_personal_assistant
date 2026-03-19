#pragma once
#include "types.h"
#include "local_data_store.h"
#include <vector>

class TaskManager {
public:
    explicit TaskManager(LocalDataStore& store);
    Task parseTask(const std::string& description);
    Task addTask(const Task& task);
    std::vector<Task> getTasksByDateRange(int64_t startMs, int64_t endMs);
private:
    LocalDataStore& store_;
    std::string extractTitle(const std::string& desc);
    std::optional<int64_t> extractDeadline(const std::string& desc);
    std::string extractPriority(const std::string& desc);
};
