package com.memoria.core.auth;

public class PremierAdminDejaCreeException extends RuntimeException {

    public PremierAdminDejaCreeException() {
        super("Un administrateur existe deja sur cette instance");
    }
}
