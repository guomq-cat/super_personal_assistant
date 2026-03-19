#pragma once
#include "types.h"
#include "model_selector.h"
#include "model_registry.h"
#include "lora_adapter_manager.h"
#include "rag_engine.h"
#include "speculative_decoder.h"
#include "ai_agent.h"

class DomainRouter {
public:
    DomainRouter(ModelSelector& sel, ModelRegistry& reg, LoraAdapterManager& lora,
                 RAGEngine& rag, SpeculativeDecoder& dec);
    void initAgent();
    DomainClassification classifyDomain(const ChatMessage& msg);
    AssistantResponse route(const ChatMessage& msg, const std::string& sessionId,
                           const std::vector<ChatMessage>& history,
                           const std::string& userPreferredModelId = "",
                           bool hybridMode = false);

    bool isLLMAvailable() const { return agent_.isLLMAvailable(); }
    std::string getLLMBackend() const { return agent_.getBackend(); }
    std::string getLLMBaseUrl() const { return agent_.getBaseUrl(); }
    std::string getLLMModel() const { return agent_.getModel(); }
    bool getLLMHasApiKey() const { return agent_.hasApiKey(); }

private:
    ModelSelector& selector_;
    ModelRegistry& registry_;
    LoraAdapterManager& lora_;
    RAGEngine& rag_;
    SpeculativeDecoder& decoder_;
    AIAgent agent_;
    static std::vector<std::string> inferCapabilities(const ChatMessage& msg);
};
