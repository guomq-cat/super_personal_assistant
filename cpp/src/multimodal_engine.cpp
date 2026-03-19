#include "multimodal_engine.h"

nlohmann::json MultimodalEngine::understandImage(const std::string& mimeType, size_t dataSize, const std::string& prompt) {
    std::string desc = prompt.empty() ? "图片内容分析结果" : "基于提示\"" + prompt + "\"的图片分析结果";
    return {
        {"description", desc},
        {"detailedAnalysis", "图片格式: " + mimeType + ", 大小: " + std::to_string(dataSize) + " bytes"},
        {"detectedElements", {"object", "background", "text"}},
        {"confidence", 0.85}
    };
}
