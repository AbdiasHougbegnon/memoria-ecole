package com.memoria.core.auth;

// Produit auquel appartient un compte. Une seule valeur depuis le retrait du
// module Entreprise : conservee parce que la colonne utilisateurs.module est
// NOT NULL dans les bases existantes et que ddl-auto=update ne supprime jamais
// de colonne -- la retirer demande une vraie migration.
public enum ModuleMemoria {
    ECOLE
}
