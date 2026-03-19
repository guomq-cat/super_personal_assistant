#include "model_registry.h"
#include "uuid.h"

ModelRegistry::ModelRegistry() { registerDefaults(); }

std::vector<RegisteredModel> ModelRegistry::listModels() const {
    std::vector<RegisteredModel> result;
    for (auto& [_, m] : models_) result.push_back(m);
    return result;
}

RegisteredModel* ModelRegistry::getModel(const std::string& id) {
    auto it = models_.find(id);
    return it != models_.end() ? &it->second : nullptr;
}

const RegisteredModel* ModelRegistry::getModel(const std::string& id) const {
    auto it = models_.find(id);
    return it != models_.end() ? &it->second : nullptr;
}

RegisteredModel* ModelRegistry::getActiveModel() {
    if (activeModelId_.empty()) return nullptr;
    return getModel(activeModelId_);
}

void ModelRegistry::loadModel(const std::string& id) {
    auto* m = getModel(id);
    if (!m) return;
    if (!activeModelId_.empty()) {
        auto* cur = getModel(activeModelId_);
        if (cur && cur->state != "cloud") cur->state = "unloaded";
    }
    m->state = "loaded";
    m->lastUsedAt = now_ms();
    activeModelId_ = id;
}

void ModelRegistry::unloadModel() {
    if (!activeModelId_.empty()) {
        auto* m = getModel(activeModelId_);
        if (m && m->state != "cloud") m->state = "unloaded";
        activeModelId_.clear();
    }
}

RegisteredModel ModelRegistry::registerModel(const RegisteredModel& config) {
    RegisteredModel m = config;
    m.id = generate_uuid();
    m.registeredAt = now_ms();
    models_[m.id] = m;
    return m;
}

void ModelRegistry::registerDefaults() {
    auto add = [&](const std::string& name, const std::string& path, const std::string& quant,
                   const std::string& params, std::vector<std::string> caps, ModelBenchmarks bench,
                   ModelResourceRequirements res, const std::string& desc) {
        RegisteredModel m;
        m.id = generate_uuid();
        m.name = name; m.filePath = path; m.quantization = quant;
        m.parameterCount = params; m.capabilities = caps; m.benchmarks = bench;
        m.resourceRequirements = res; m.description = desc;
        m.registeredAt = now_ms(); m.isDefault = models_.empty();
        m.state = "unloaded"; m.adapterCount = 7;
        models_[m.id] = m;
    };
    add("Qwen2.5-VL-7B", "models/qwen2.5-vl-7b-q4_k_m.gguf", "Q4_K_M", "7B",
        {"text","vision","reasoning","multilingual"},
        {82,78,0,0,80,85,81}, {5120,8192,5120},
        "通用 VLM，文本+图像理解，通用领域默认模型");
    add("ERNIE-4.5-VL-28B-A3B", "models/ernie-4.5-vl-28b-a3b-q4_k_m.gguf", "Q4_K_M", "28B-A3B",
        {"text","vision","reasoning"},
        {75,92,0,0,78,0,80}, {2048,4096,2048},
        "MoE VLM，视觉理解能力更强，图片理解任务首选");
    add("Qwen2.5-Coder-7B", "models/qwen2.5-coder-7b-q4_k_m.gguf", "Q4_K_M", "7B",
        {"text","code","math","reasoning"},
        {78,0,90,88,82,0,84}, {4608,8192,4608},
        "代码专用，代码生成和数学推理任务首选");
}
