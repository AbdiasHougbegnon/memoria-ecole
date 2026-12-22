package com.memoria.core.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Locale;

// Premiere installation : l'inscription exige une classe deja importee, et
// l'import exige un compte. Tant qu'aucun administrateur n'existe, un code a
// usage unique est ecrit dans les journaux au demarrage ; il permet de creer le
// premier compte administrateur depuis l'ecran de connexion. Le code prouve
// l'acces au serveur : sans lui, le premier visiteur d'une instance neuve
// pourrait s'en emparer. Condition "aucun admin" plutot que "aucun compte" :
// un compte ordinaire cree entre-temps ne doit pas bloquer l'operateur.
// S'execute apres AdminBootstrapRunner (@Order), qui peut deja promouvoir un admin.
@Service
public class PremierAdminService implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(PremierAdminService.class);
    private static final int TAILLE_CODE_OCTETS = 10;
    private static final SecureRandom ALEATOIRE = new SecureRandom();

    private final UtilisateurRepository utilisateurRepository;
    private final AuthService authService;
    private final String code;

    public PremierAdminService(UtilisateurRepository utilisateurRepository, AuthService authService) {
        this.utilisateurRepository = utilisateurRepository;
        this.authService = authService;
        byte[] aleatoire = new byte[TAILLE_CODE_OCTETS];
        ALEATOIRE.nextBytes(aleatoire);
        this.code = HexFormat.of().formatHex(aleatoire);
    }

    @Override
    public void run(ApplicationArguments args) {
        if (estDisponible()) {
            LOG.warn("Aucun administrateur sur cette instance. Pour creer le premier compte, ouvrir "
                    + "l'ecran de connexion et saisir ce code d'installation : {}", code);
        }
    }

    public boolean estDisponible() {
        return !utilisateurRepository.existsByEstAdminTrue();
    }

    // synchronized : deux demandes simultanees ne doivent pas creer deux admins.
    public synchronized AuthResponse creer(String codeSaisi, String email, String motDePasse) {
        if (!estDisponible()) {
            throw new PremierAdminDejaCreeException();
        }
        byte[] attendu = code.getBytes(StandardCharsets.UTF_8);
        byte[] recu = codeSaisi.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(attendu, recu)) {
            throw new CodeInstallationInvalideException();
        }
        return authService.creerAdmin(email, motDePasse);
    }
}
