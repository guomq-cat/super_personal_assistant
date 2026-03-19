#include "encryption.h"
#include <sstream>
#include <iomanip>
#include <random>
#include <cstdint>

// Simple XOR encryption with random key prefix for demo purposes.
// Production should use OpenSSL AES-256-GCM.
static const std::string KEY = "super-ai-assistant-encryption-key-256bit!!";

std::string encrypt_data(const std::string& plaintext) {
    std::ostringstream out;
    for (size_t i = 0; i < plaintext.size(); i++) {
        uint8_t c = plaintext[i] ^ KEY[i % KEY.size()];
        out << std::hex << std::setw(2) << std::setfill('0') << (int)c;
    }
    return out.str();
}

std::string decrypt_data(const std::string& ciphertext) {
    std::string result;
    for (size_t i = 0; i < ciphertext.size(); i += 2) {
        uint8_t c = (uint8_t)std::stoi(ciphertext.substr(i, 2), nullptr, 16);
        result += (char)(c ^ KEY[(i / 2) % KEY.size()]);
    }
    return result;
}
