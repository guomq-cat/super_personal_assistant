#pragma once
#include "types.h"
#include "domain_router.h"
#include "model_registry.h"
#include "model_selector.h"
#include "lora_adapter_manager.h"
#include "speculative_decoder.h"
#include "local_data_store.h"
#include <map>
#include <vector>

class ChatInterface {
public:
    ChatInterface(DomainRouter& router, ModelRegistry& reg, ModelSelector& sel,
                  LoraAdapterManager& lora, SpeculativeDecoder& dec, LocalDataStore& store);
    Session createSession();
    std::vector<Session> listSessions() const;
    AssistantResponse sendMessage(const std::string& sessionId, const ChatMessage& msg);
    ResourceStatus getResourceStatus() const;
    std::vector<RegisteredModel> getRegisteredModels() const;
private:
    DomainRouter& router_;
    ModelRegistry& registry_;
    ModelSelector& selector_;
    LoraAdapterManager& lora_;
    SpeculativeDecoder& decoder_;
    LocalDataStore& store_;

    struct SessionData {
        Session session;
        std::vector<ChatMessage> messageHistory;
        std::vector<AssistantResponse> responses;
    };
    std::map<std::string, SessionData> sessions_;
    std::vector<std::string> sessionOrder_;
};
