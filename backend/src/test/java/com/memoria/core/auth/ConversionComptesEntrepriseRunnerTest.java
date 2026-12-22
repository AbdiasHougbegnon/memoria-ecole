package com.memoria.core.auth;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.AnnotationAwareOrderComparator;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class ConversionComptesEntrepriseRunnerTest {

    private final JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);

    @Test
    void run_convertit_uniquement_les_comptes_entreprise() {
        new ConversionComptesEntrepriseRunner(jdbcTemplate).run(null);

        verify(jdbcTemplate).update("UPDATE utilisateurs SET module = 'ECOLE' WHERE module = 'ENTREPRISE'");
    }

    // AdminBootstrapRunner charge des Utilisateur : il echouerait sur un compte
    // ENTREPRISE pas encore converti.
    @Test
    void la_conversion_passe_avant_la_promotion_admin() {
        var conversion = new ConversionComptesEntrepriseRunner(jdbcTemplate);
        var admin = new AdminBootstrapRunner(mock(UtilisateurRepository.class), "");
        List<Object> runners = new ArrayList<>(List.of(admin, conversion));

        AnnotationAwareOrderComparator.sort(runners);

        assertThat(runners).containsExactly(conversion, admin);
    }
}
