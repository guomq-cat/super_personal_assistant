#include "ai_agent.h"
#include <iostream>
#include <map>

static const std::string SYSTEM_BASE = R"(你是一个超级个人AI助理，具备多领域专业知识。你的回答应该：
- 简洁实用，直接给出建议和方案
- 使用用户的语言（中文或英文）回复
- 必要时使用结构化格式（列表、步骤等）
- 结合上下文给出个性化建议)";

AIAgent::AIAgent() {}

void AIAgent::init() {
    if (initialized_) return;
    llm_.checkAvailability();
    if (llm_.isAvailable()) {
        std::cout << "🧠 LLM 已连接: " << llm_.getBaseUrl()
                  << " (model: " << llm_.getModel() << ")" << std::endl;
    } else {
        std::cout << "⚠️  LLM 未连接 (" << llm_.getBaseUrl()
                  << ")，将使用规则引擎回退模式" << std::endl;
        std::cout << "   启动 LLM 服务后将自动切换到智能模式" << std::endl;
    }
    initialized_ = true;
}

AgentResponse AIAgent::generate(const std::string& userMessage, const AgentContext& ctx) {
    llm_.checkAvailability();
    if (llm_.isAvailable()) {
        try {
            return generateWithLLM(userMessage, ctx);
        } catch (const std::exception& e) {
            std::cerr << "LLM 调用失败，回退到规则引擎: " << e.what() << std::endl;
        }
    }
    return generateFallback(userMessage, ctx);
}

AgentResponse AIAgent::generateWithLLM(const std::string& userMessage, const AgentContext& ctx) {
    std::vector<LLMMessage> messages;

    // 1. System prompt
    std::string sysPrompt = ctx.domain ? getDomainSystemPrompt(*ctx.domain) : getGeneralSystemPrompt();
    messages.push_back({"system", sysPrompt});

    // 2. RAG knowledge injection
    if (!ctx.ragResults.empty()) {
        std::string knowledge;
        for (size_t i = 0; i < ctx.ragResults.size(); i++) {
            knowledge += "[知识" + std::to_string(i + 1) + "] " + ctx.ragResults[i].first + "\n";
        }
        messages.push_back({"system", "以下是从知识库中检索到的相关信息，请在回答时参考：\n" + knowledge});
    }

    // 3. Conversation history (last 20 messages = 10 rounds)
    size_t start = ctx.messageHistory.size() > 20 ? ctx.messageHistory.size() - 20 : 0;
    for (size_t i = start; i < ctx.messageHistory.size(); i++) {
        std::string role = ((i - start) % 2 == 0) ? "user" : "assistant";
        messages.push_back({role, ctx.messageHistory[i]});
    }

    // 4. Current user message
    messages.push_back({"user", userMessage});

    auto response = llm_.chat(messages, 0.7, 1024);

    return {
        response.content,
        true,
        response.inputTokens,
        response.outputTokens,
        response.latencyMs
    };
}

AgentResponse AIAgent::generateFallback(const std::string& userMessage, const AgentContext& ctx) {
    auto startTime = now_ms();
    std::string content;
    int ragCount = (int)ctx.ragResults.size();

    if (ctx.domain) {
        content = getDomainFallback(userMessage, *ctx.domain, ragCount);
    } else {
        content = getGeneralFallback(userMessage, ragCount);
    }

    return {content, false, 0, 0, now_ms() - startTime};
}

std::string AIAgent::getDomainSystemPrompt(DomainType domain) {
    static const std::map<DomainType, std::string> prompts = {
        {DomainType::time_management, SYSTEM_BASE + "\n\n你现在是时间管理专家。你擅长分析日程安排、任务优先级排序、时间块规划。"},
        {DomainType::wealth_planning, SYSTEM_BASE + "\n\n你现在是个人财务规划顾问。你擅长分析收支、制定预算、提供理财建议。"},
        {DomainType::health_planning, SYSTEM_BASE + "\n\n你现在是健康管理顾问。你擅长分析健康数据、提供运动饮食建议。"},
        {DomainType::child_education, SYSTEM_BASE + "\n\n你现在是儿童教育顾问。你擅长根据孩子年龄提供教育建议。"},
        {DomainType::academic_tutoring, SYSTEM_BASE + "\n\n你现在是学术辅导老师。你擅长解答各学科问题、讲解知识点。"},
        {DomainType::social_assistant, SYSTEM_BASE + "\n\n你现在是社交礼仪顾问。你擅长撰写社交文本、提供沟通建议。"},
        {DomainType::professional_work, SYSTEM_BASE + "\n\n你现在是职场工作助手。你擅长撰写文档、项目管理、技术问题解答。"},
    };
    auto it = prompts.find(domain);
    return it != prompts.end() ? it->second : prompts.at(DomainType::professional_work);
}

std::string AIAgent::getGeneralSystemPrompt() {
    return SYSTEM_BASE;
}

std::string AIAgent::getDomainFallback(const std::string& msg, DomainType domain, int ragCount) {
    std::string ragNote = ragCount > 0
        ? "\n\n📚 从知识库找到 " + std::to_string(ragCount) + " 条相关信息可供参考。"
        : "";

    static const std::map<DomainType, std::string> responses = {
        {DomainType::time_management, "📅 关于您的日程安排：\n\n我注意到您提到了时间管理相关的需求。建议：\n1. 使用任务面板添加具体任务，我会帮您按优先级排序\n2. 设置明确的截止时间有助于提高执行力\n3. 建议预留缓冲时间应对突发情况"},
        {DomainType::wealth_planning, "💰 关于您的财务问题：\n\n建议：\n1. 使用财务面板记录收支，我会自动生成分析报告\n2. 建议设定月度预算目标\n3. 定期回顾消费模式，优化支出结构"},
        {DomainType::health_planning, "🏥 关于您的健康管理：\n\n建议：\n1. 使用健康面板记录日常健康数据\n2. 保持规律的作息和运动习惯\n3. 定期关注健康指标的变化趋势"},
        {DomainType::child_education, "👶 关于儿童教育：\n\n建议：\n1. 关注孩子的兴趣和特长\n2. 平衡学习与玩耍的时间\n3. 创造积极的学习环境"},
        {DomainType::academic_tutoring, "📖 关于学习辅导：\n\n建议：\n1. 先理解基本概念，再做练习巩固\n2. 遇到难题时尝试分解问题\n3. 定期复习，建立知识体系"},
        {DomainType::social_assistant, "🤝 关于社交沟通：\n\n建议：\n1. 真诚表达，注意对方感受\n2. 根据场合选择合适的表达方式\n3. 倾听比说话更重要"},
        {DomainType::professional_work, "💼 关于工作事务：\n\n建议：\n1. 明确目标和优先级\n2. 将大任务拆解为可执行的小步骤\n3. 善用工具提高效率"},
    };

    auto it = responses.find(domain);
    std::string base = it != responses.end() ? it->second : responses.at(DomainType::professional_work);
    return base + ragNote;
}

std::string AIAgent::getGeneralFallback(const std::string& msg, int ragCount) {
    std::string ragNote = ragCount > 0
        ? "\n\n📚 从知识库找到 " + std::to_string(ragCount) + " 条相关信息可供参考。"
        : "";

    return "您好！我是您的超级个人AI助理。\n\n我可以帮您处理以下领域的事务：\n"
           "- 📅 时间管理与日程安排\n- 💰 财务规划与记账\n- 🏥 健康管理\n"
           "- 👶 儿童教育\n- 📖 学习辅导\n- 🤝 社交沟通\n- 💼 工作事务\n\n"
           "请告诉我您需要什么帮助？" + ragNote +
           "\n\n⚠️ 提示：当前未连接 LLM 服务，使用规则引擎模式。\n"
           "设置方法：LLM_BASE_URL=http://localhost:8080/v1 ./ai_assistant 3210 public";
}
