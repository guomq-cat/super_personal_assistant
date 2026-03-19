#pragma once
#include "types.h"
#include <map>
#include <vector>
#include <string>
#include <optional>

class ModelRegistry {
public:
    ModelRegistry();
    std::vector<RegisteredModel> listModels() const;
    RegisteredModel* getModel(const std::string& id);
    const RegisteredModel* getModel(const std::string& id) const;
    RegisteredModel* getActiveModel();
    void loadModel(const std::string& id);
    void unloadModel();
    RegisteredModel registerModel(const RegisteredModel& config);
private:
    std::map<std::string, RegisteredModel> models_;
    std::string activeModelId_;
    void registerDefaults();
};
