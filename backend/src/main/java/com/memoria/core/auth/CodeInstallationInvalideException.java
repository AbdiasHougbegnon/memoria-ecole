package com.memoria.core.auth;

public class CodeInstallationInvalideException extends RuntimeException {

    public CodeInstallationInvalideException() {
        super("Code d'installation invalide");
    }
}
