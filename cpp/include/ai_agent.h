#pragma once
#include "types.h"
#include "llm_provider.h"
#include <string>
#include <vector>

struct AgentContext {
    std::optional<DomainType> domain;
    double confidence = 0;
    std::vector<std::string> messageHistory; // alternating user/assistant texts
    std::vector<std::pair<std::string, double>> ragResults; // content, similarity
    std::string modelName;
};

struct AgentResponse {
    std::string content;
    bool usedLLM = false;
    int inputTokens = 0;
    int outputTokens = 0;
    int64_t latencyMs = 0;
};

class AIAgent {
public:
    AIAgent();
    void init();
    AgentResponse generate(const std::string& userMessage, const AgentContext& ctx);

    bool isLLMAvailable() const { return llm_.isAvailable(); }
    std::string getBackend() const { return llm_.getBackend(); }
    std::string getBaseUrl() const { return llm_.getBaseUrl(); }
    std::string getModel() const { return llm_.getModel(); }
    bool hasApiKey() const { return llm_.hasApiKey(); }

private:
    LLMProvider llm_;
    bool initialized_ = false;

    AgentResponse generateWithLLM(const std::string& userMessage, const AgentContext& ctx);
    AgentResponse generateFallback(const std::string& userMessage, const AgentContext& ctx);
    std::string getDomainSystemPrompt(DomainType domain);
    std::string getGeneralSystemPrompt();
    std::string getDomainFallback(const std::string& msg, DomainType domain, int ragCount);
    std::string getGeneralFallback(const std::string& msg, int ragCount);
};
