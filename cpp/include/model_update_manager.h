#pragma once
#include "types.h"
#include "model_registry.h"
#include "fine_tuning_engine.h"
#include <map>
#include <nlohmann/json.hpp>

class ModelUpdateManager {
public:
    ModelUpdateManager(ModelRegistry& reg, FineTuningEngine& ft);
    nlohmann::json checkForUpdates(const std::string& modelId = "");
    std::string getModelVersion(const std::string& modelId) const;
    bool hasBackup(const std::string& modelId) const;
private:
    ModelRegistry& registry_;
    FineTuningEngine& fineTune_;
    std::map<std::string, std::string> versions_;
};
