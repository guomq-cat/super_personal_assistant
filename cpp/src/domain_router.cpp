#include "domain_router.h"
#include <algorithm>
#include <map>
#include <regex>

static const std::map<DomainType, std::vector<std::string>> DOMAIN_KEYWORDS = {
    {DomainType::time_management, {"日程","会议","提醒","任务","截止","安排","schedule","meeting","task","deadline","remind"}},
    {DomainType::wealth_planning, {"财务","投资","预算","支出","收入","理财","finance","budget","invest","expense","income"}},
    {DomainType::health_planning, {"健康","运动","饮食","体重","血压","睡眠","health","exercise","diet","weight","sleep"}},
    {DomainType::child_education, {"孩子","教育","学校","课外","兴趣","成长","child","education","school","parenting"}},
    {DomainType::academic_tutoring, {"学习","作业","考试","数学","物理","解题","study","homework","exam","math","physics"}},
    {DomainType::social_assistant, {"社交","邀请","感谢","道歉","礼仪","social","invitation","thank","apology","etiquette"}},
    {DomainType::professional_work, {"工作","项目","报告","演示","代码","work","project","report","presentation","code"}},
};

DomainRouter::DomainRouter(ModelSelector& sel, ModelRegistry& reg, LoraAdapterManager& lora,
                           RAGEngine& rag, SpeculativeDecoder& dec)
    : selector_(sel), registry_(reg), lora_(lora), rag_(rag), decoder_(dec) {}

void DomainRouter::initAgent() {
    agent_.init();
}

std::vector<std::string> DomainRouter::inferCapabilities(const ChatMessage& msg) {
    std::vector<std::string> caps = {"text"};
    if (msg.hasImage) caps.push_back("vision");
    std::string lower = msg.text;
    std::transform(lower.begin(), lower.end(), lower.begin(), ::tolower);
    if (lower.find("代码") != std::string::npos || lower.find("code") != std::string::npos) caps.push_back("code");
    if (lower.find("数学") != std::string::npos || lower.find("math") != std::string::npos) caps.push_back("math");
    if (lower.find("推理") != std::string::npos || lower.find("reason") != std::string::npos) caps.push_back("reasoning");
    return caps;
}

DomainClassification DomainRouter::classifyDomain(const ChatMessage& msg) {
    std::string text = msg.text;
    std::transform(text.begin(), text.end(), text.begin(), ::tolower);
    auto caps = inferCapabilities(msg);

    struct Score { DomainType domain; int hits; };
    std::vector<Score> scores;
    for (auto& [domain, keywords] : DOMAIN_KEYWORDS) {
        int hits = 0;
        for (auto& kw : keywords) {
            std::string lkw = kw;
            std::transform(lkw.begin(), lkw.end(), lkw.begin(), ::tolower);
            if (text.find(lkw) != std::string::npos) hits++;
        }
        if (hits > 0) scores.push_back({domain, hits});
    }

    if (scores.empty()) return {std::nullopt, 0, {}, caps};

    std::sort(scores.begin(), scores.end(), [](auto& a, auto& b) { return a.hits > b.hits; });
    int topHits = scores[0].hits;
    int totalKw = (int)DOMAIN_KEYWORDS.at(scores[0].domain).size();
    double confidence = std::min(1.0, (double)topHits / totalKw + 0.2);

    std::optional<DomainType> primary;
    if (confidence >= 0.3) primary = scores[0].domain;

    std::vector<DomainType> related;
    for (size_t i = 1; i < scores.size(); i++) related.push_back(scores[i].domain);

    return {primary, confidence, related, caps};
}

AssistantResponse DomainRouter::route(const ChatMessage& msg, const std::string& sessionId,
    const std::vector<ChatMessage>& history, const std::string& userPreferredModelId, bool hybridMode) {
    auto classification = classifyDomain(msg);

    ModelSelectionContext selCtx;
    selCtx.domain = classification.primaryDomain;
    selCtx.requiredCapabilities = classification.requiredCapabilities;
    selCtx.messageModality = msg.modality;
    selCtx.hasImage = msg.hasImage;
    selCtx.hasAudio = msg.hasAudio;
    selCtx.availableVRAMMB = 8192;
    selCtx.userPreferredModelId = userPreferredModelId;
    selCtx.hybridModeEnabled = hybridMode;

    auto selection = selector_.selectModel(selCtx);

    // Load model if needed
    auto* active = registry_.getActiveModel();
    if (!active || active->id != selection.modelId) {
        auto* m = registry_.getModel(selection.modelId);
        if (m && !m->isCloud) registry_.loadModel(selection.modelId);
    }

    // Switch LoRA
    if (classification.primaryDomain && classification.confidence >= 0.3) {
        if (lora_.hasAdapter(selection.modelId, *classification.primaryDomain)) {
            lora_.switchAdapter(selection.modelId, *classification.primaryDomain);
        }
    }

    // RAG retrieve
    auto ragResults = msg.text.empty() ? std::vector<RetrievalResult>{}
        : rag_.retrieve(msg.text, 5, 0.5, classification.primaryDomain);

    // Build agent context with message history
    AgentContext agentCtx;
    agentCtx.domain = classification.primaryDomain;
    agentCtx.confidence = classification.confidence;
    for (auto& h : history) {
        if (!h.text.empty()) agentCtx.messageHistory.push_back(h.text);
    }
    for (auto& r : ragResults) {
        agentCtx.ragResults.push_back({r.content, r.similarity});
    }
    agentCtx.modelName = selection.modelName;

    // Generate response via AI Agent (LLM or fallback)
    auto agentResult = agent_.generate(msg.text, agentCtx);

    DomainType domainLabel = classification.primaryDomain.value_or(DomainType::professional_work);
    std::vector<DomainType> related;
    for (auto& d : classification.relatedDomains) if (d != domainLabel) related.push_back(d);

    AssistantResponse resp;
    resp.content = agentResult.content;
    resp.domainLabel = domainLabel;
    resp.relatedDomains = related;
    resp.timestamp = now_ms();
    resp.ragSourceCount = (int)ragResults.size();
    resp.modelId = selection.modelId;
    resp.modelName = selection.modelName;
    resp.modelSelectionReason = selection.selectionMode == "auto" ? selection.reason : "";
    resp.isCloudModel = selection.isCloud;
    resp.usedLLM = agentResult.usedLLM;
    resp.latencyMs = agentResult.latencyMs;
    return resp;
}
