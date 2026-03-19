#include "model_selector.h"
#include <algorithm>
#include <cmath>

ModelSelector::ModelSelector(ModelRegistry& registry) : registry_(registry) {}

ModelSelectionResult ModelSelector::selectModel(const ModelSelectionContext& ctx) {
    if (!manualModelId_.empty()) {
        auto* m = registry_.getModel(manualModelId_);
        if (m) return {m->id, m->name, "用户手动选择", "manual", 1.0, m->isCloud};
    }
    auto candidates = registry_.listModels();
    if (!ctx.hybridModeEnabled) {
        candidates.erase(std::remove_if(candidates.begin(), candidates.end(),
            [](const RegisteredModel& m) { return m.isCloud; }), candidates.end());
    }
    candidates.erase(std::remove_if(candidates.begin(), candidates.end(),
        [&](const RegisteredModel& m) { return !m.isCloud && m.resourceRequirements.vramMB > ctx.availableVRAMMB; }),
        candidates.end());
    if (candidates.empty()) return {"", "none", "No suitable model", "auto", 0, false};

    std::vector<std::pair<RegisteredModel, double>> scored;
    for (auto& m : candidates) scored.push_back({m, computeScore(m, ctx)});
    std::sort(scored.begin(), scored.end(), [](auto& a, auto& b) { return a.second > b.second; });

    auto& best = scored[0].first;
    return {best.id, best.name, explainSelection(best, ctx), "auto", scored[0].second, best.isCloud};
}

void ModelSelector::setManualSelection(const std::string& id) { manualModelId_ = id; }
void ModelSelector::clearManualSelection() { manualModelId_.clear(); }
std::string ModelSelector::getSelectionMode() const { return manualModelId_.empty() ? "auto" : "manual"; }
std::string ModelSelector::getManualSelection() const { return manualModelId_; }

double ModelSelector::computeScore(const RegisteredModel& m, const ModelSelectionContext& ctx) {
    double score = 0;
    auto& b = m.benchmarks;
    for (auto& cap : ctx.requiredCapabilities) {
        for (auto& mc : m.capabilities) {
            if (mc == cap) { score += 0.15; break; }
        }
    }
    if (ctx.hasImage) {
        bool hasVision = false;
        for (auto& c : m.capabilities) if (c == "vision") hasVision = true;
        if (hasVision) score += 0.2 * (b.visionUnderstanding / 100.0);
    }
    for (auto& c : ctx.requiredCapabilities) {
        if (c == "code") score += 0.2 * (b.codeGeneration / 100.0);
        if (c == "math") score += 0.15 * (b.mathReasoning / 100.0);
    }
    score += 0.2 * (b.overallScore / 100.0);
    if (!m.isCloud) {
        double eff = 1.0 - (double)m.resourceRequirements.vramMB / ctx.availableVRAMMB;
        score += 0.1 * std::max(0.0, eff);
    }
    return std::min(1.0, score);
}

std::string ModelSelector::explainSelection(const RegisteredModel& m, const ModelSelectionContext& ctx) {
    if (ctx.hasImage) return "选择 " + m.name + "：视觉理解能力评分 " + std::to_string(m.benchmarks.visionUnderstanding);
    for (auto& c : ctx.requiredCapabilities) {
        if (c == "code") return "选择 " + m.name + "：代码生成能力评分 " + std::to_string(m.benchmarks.codeGeneration);
    }
    return "选择 " + m.name + "：综合评分 " + std::to_string(m.benchmarks.overallScore);
}
