#include "tts_engine.h"

nlohmann::json TTSEngine::synthesize(const std::string& text, double speed) {
    double duration = (text.size() * 0.1) / speed;
    return {
        {"mimeType", "audio/wav"},
        {"durationSeconds", duration}
    };
}

nlohmann::json TTSEngine::getAvailableVoices() const {
    return nlohmann::json::array({
        {{"id","zh-female-1"},{"name","晓晓"},{"language","zh"},{"gender","female"}},
        {{"id","zh-male-1"},{"name","云扬"},{"language","zh"},{"gender","male"}},
        {{"id","en-female-1"},{"name","Aria"},{"language","en"},{"gender","female"}},
        {{"id","en-male-1"},{"name","Guy"},{"language","en"},{"gender","male"}},
    });
}
