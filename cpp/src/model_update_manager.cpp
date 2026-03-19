#include "model_update_manager.h"

ModelUpdateManager::ModelUpdateManager(ModelRegistry& reg, FineTuningEngine& ft)
    : registry_(reg), fineTune_(ft) {
    for (auto& m : registry_.listModels()) versions_[m.id] = "1.0.0";
}

nlohmann::json ModelUpdateManager::checkForUpdates(const std::string& modelId) {
    return nlohmann::json::array(); // No updates available in simulation
}

std::string ModelUpdateManager::getModelVersion(const std::string& modelId) const {
    auto it = versions_.find(modelId);
    return it != versions_.end() ? it->second : "1.0.0";
}

bool ModelUpdateManager::hasBackup(const std::string& modelId) const {
    return false;
}
