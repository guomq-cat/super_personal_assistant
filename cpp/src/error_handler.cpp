#include "error_handler.h"

ErrorResponse ErrorHandler::handleError(const std::string& message, const std::string& context) {
    if (message.find("offline") != std::string::npos || message.find("network") != std::string::npos)
        return {"NETWORK_OFFLINE", "网络离线，使用本地功能", true, true, "完全离线模式", ""};
    if (message.find("cost") != std::string::npos || message.find("limit") != std::string::npos)
        return {"COST_LIMIT_REACHED", "费用超限，回退本地模型", true, false, "本地模型", "调整费用上限"};
    if (context == "lora")
        return {"LORA_SWITCH_FAILED", "LoRA 切换失败，回退到基座模型", true, true, "无 adapter 基座模型", ""};
    if (context == "rag")
        return {"RAG_FAILED", "RAG 检索失败，跳过上下文增强", true, false, "无上下文模式", ""};
    return {"UNKNOWN", "未知错误", false, true, "", "请重试或联系支持"};
}

nlohmann::json ErrorHandler::toJson(const ErrorResponse& r) {
    return {{"code", r.code}, {"message", r.message}, {"recoverable", r.recoverable},
            {"retryable", r.retryable}, {"degradedMode", r.degradedMode}, {"suggestion", r.suggestion}};
}
