#pragma once
#include <string>

// Simplified encryption for the C++ port (XOR-based for portability)
// In production, use OpenSSL or platform crypto APIs
std::string encrypt_data(const std::string& plaintext);
std::string decrypt_data(const std::string& ciphertext);
