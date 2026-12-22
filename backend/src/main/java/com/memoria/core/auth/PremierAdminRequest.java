package com.memoria.core.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PremierAdminRequest(
        @NotBlank String code,
        @NotBlank @Email String email,
        @NotBlank @Size(min = 8) String motDePasse
) {
}
