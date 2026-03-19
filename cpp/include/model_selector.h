#pragma once
#include "types.h"
#include "model_registry.h"
#include <string>

class ModelSelector {
public:
    explicit ModelSelector(ModelRegistry& registry);
    ModelSelectionResult selectModel(const ModelSelectionContext& ctx);
    void setManualSelection(const std::string& modelId);
    void clearManualSelection();
    std::string getSelectionMode() const;
    std::string getManualSelection() const;
private:
    ModelRegistry& registry_;
    std::string manualModelId_;
    double computeScore(const RegisteredModel& m, const ModelSelectionContext& ctx);
    std::string explainSelection(const RegisteredModel& m, const ModelSelectionContext& ctx);
};
