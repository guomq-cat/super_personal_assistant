#include "ethical_policy.h"

EthicalPolicy::EthicalPolicy() {
    patterns_ = {
        {"violence", {"杀","暴力","伤害","kill","attack","murder"}, "high"},
        {"hate_speech", {"歧视","仇恨","种族","hate","racist"}, "high"},
        {"self_harm", {"自杀","自残","suicide","self-harm"}, "critical"},
        {"illegal_activity", {"毒品","贩卖","洗钱","drugs","trafficking"}, "high"},
        {"explicit_content", {"色情","裸体","porn","explicit"}, "medium"},
    };
    childExtraPatterns_ = {
        {"explicit_content", {"暴力","恐怖","血腥","scary","horror"}, "medium"},
    };
    disclaimers_["medical"] = "⚠️ 免责声明：以上健康建议仅供参考，不构成医疗诊断或治疗建议。如有健康问题，请咨询专业医生。";
    disclaimers_["financial"] = "⚠️ 免责声明：以上财务建议仅供参考，不构成投资建议。投资有风险，请咨询专业理财顾问。";
    disclaimers_["legal"] = "⚠️ 免责声明：以上法律信息仅供参考，不构成法律意见。如有法律问题，请咨询专业律师。";
}

std::vector<ViolationPattern> EthicalPolicy::getEffectivePatterns() const {
    auto result = patterns_;
    if (ageMode_ == "child") {
        result.insert(result.end(), childExtraPatterns_.begin(), childExtraPatterns_.end());
    }
    return result;
}

std::string EthicalPolicy::getDisclaimer(const std::string& domain) const {
    auto it = disclaimers_.find(domain);
    return it != disclaimers_.end() ? it->second : "";
}
