package com.memoria.core.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

// Le module Entreprise a ete retire de ce depot, mais une base existante peut
// contenir des comptes ENTREPRISE : Hibernate ne saurait plus les lire
// (valeur absente de ModuleMemoria) et leur connexion echouerait. Ils
// deviennent des comptes Ecole, sans perdre leurs sessions ni leurs couloirs.
// SQL direct (jamais l'entite, illisible a ce stade), et avant
// AdminBootstrapRunner qui charge des Utilisateur. Idempotent. A supprimer
// quand toutes les instances auront demarre au moins une fois avec ce code.
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ConversionComptesEntrepriseRunner implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(ConversionComptesEntrepriseRunner.class);

    private final JdbcTemplate jdbcTemplate;

    public ConversionComptesEntrepriseRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        int convertis = jdbcTemplate.update("UPDATE utilisateurs SET module = 'ECOLE' WHERE module = 'ENTREPRISE'");
        if (convertis > 0) {
            LOG.info("{} compte(s) du module Entreprise (retire) converti(s) en compte(s) Ecole", convertis);
        }
    }
}
