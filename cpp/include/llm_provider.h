#pragma once
#include <string>
#include <vector>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

struct LLMMessage {
    std::string role; // system, user, assistant
    std::string content;
};

struct LLMResponse {
    std::string content;
    int inputTokens = 0;
    int outputTokens = 0;
    int totalTokens = 0;
    std::string model;
    std::string finishReason;
    int64_t latencyMs = 0;
};

/**
 * LLM 提供者 - 统一多后端大模型调用
 *
 * 支持后端（通过 LLM_BACKEND 环境变量配置）：
 *   local   - Ollama（OpenAI 兼容，默认 http://localhost:11434/v1）
 *   claude  - Anthropic Claude（claude-sonnet-4-5 等）
 *   deepseek- DeepSeek（deepseek-chat）
 *   qwen    - 通义千问（qwen-max，DashScope OpenAI 兼容接口）
 *   ernie   - 文心一言（需要 ERNIE_API_KEY + ERNIE_SECRET_KEY）
 *   minimax - MiniMax（abab6.5s-chat）
 *   openai  - OpenAI 兼容（任意 OpenAI 格式 API）
 */
class LLMProvider {
public:
    LLMProvider();

    bool checkAvailability();
    LLMResponse chat(const std::vector<LLMMessage>& messages,
                     double temperature = 0.7, int maxTokens = 1024);

    bool isAvailable() const { return available_; }
    std::string getBackend() const { return backend_; }
    std::string getBaseUrl() const { return baseUrl_; }
    std::string getModel() const { return model_; }
    bool hasApiKey() const { return !apiKey_.empty(); }

private:
    std::string backend_;
    std::string baseUrl_;
    std::string apiKey_;
    std::string ernieSecretKey_;
    std::string ernieAccessToken_;
    int64_t ernieTokenExpiry_ = 0;
    std::string model_;
    bool available_ = false;
    int64_t lastCheckTime_ = 0;

    // Backend-specific callers
    LLMResponse callOpenAICompat(const std::vector<LLMMessage>& messages, double temp, int maxTok);
    LLMResponse callClaude(const std::vector<LLMMessage>& messages, double temp, int maxTok);
    LLMResponse callErnie(const std::vector<LLMMessage>& messages, double temp, int maxTok);
    std::string getErnieAccessToken();

    // HTTP helpers
    static std::pair<std::string, std::string> parseHostPath(const std::string& url);
    static bool isHttps(const std::string& url);
    json buildOpenAIHeaders() const;
};
