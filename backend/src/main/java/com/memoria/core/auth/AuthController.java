package com.memoria.core.auth;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final PremierAdminService premierAdminService;

    public AuthController(AuthService authService, PremierAdminService premierAdminService) {
        this.authService = authService;
        this.premierAdminService = premierAdminService;
    }

    @PostMapping("/inscription")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse inscrire(@Valid @RequestBody InscriptionRequest requete) {
        return authService.inscrire(requete.email(), requete.motDePasse(), requete.module());
    }

    @PostMapping("/connexion")
    public AuthResponse connecter(@Valid @RequestBody ConnexionRequest requete) {
        return authService.connecter(requete.email(), requete.motDePasse());
    }

    @GetMapping("/premier-admin")
    public PremierAdminDisponibleResponse premierAdminDisponible() {
        return new PremierAdminDisponibleResponse(premierAdminService.estDisponible());
    }

    @PostMapping("/premier-admin")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse creerPremierAdmin(@Valid @RequestBody PremierAdminRequest requete) {
        return premierAdminService.creer(requete.code(), requete.email(), requete.motDePasse());
    }
}
