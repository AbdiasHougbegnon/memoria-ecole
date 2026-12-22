package com.memoria.core.auth;

import com.memoria.core.resume.ResumeController;
import com.memoria.core.resume.ResumeNotFoundException;
import com.memoria.core.resume.ResumeService;
import com.memoria.core.resume.ResumeType;
import jakarta.servlet.DispatcherType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Contrairement a ResumeControllerTest, les filtres Spring Security sont actifs :
// c'est la distinction 401 (se reconnecter) / 403 (droit manquant) qui est testee.
@WebMvcTest(ResumeController.class)
@Import({SecurityConfig.class, JwtService.class})
@TestPropertySource(properties = {
        "memoria.jwt.secret=" + SecurityConfigTest.SECRET,
        "memoria.jwt.expiration-heures=24"
})
class SecurityConfigTest {

    static final String SECRET = "secret-de-test-suffisamment-long-pour-hmac";

    private static final UUID SESSION_ID = UUID.randomUUID();
    private static final String URL_PROTEGEE = "/api/v1/sessions/" + SESSION_ID + "/resumes/DETAILLE";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private ResumeService resumeService;

    private final Utilisateur eleve = new Utilisateur("eleve@memoria.fr", "hash", ModuleMemoria.ECOLE);

    @Test
    void sans_jeton_repond_401() throws Exception {
        mockMvc.perform(get(URL_PROTEGEE)).andExpect(status().isUnauthorized());
    }

    @Test
    void jeton_expire_repond_401() throws Exception {
        String expire = new JwtService(SECRET, -1).genererToken(eleve);

        mockMvc.perform(get(URL_PROTEGEE).header("Authorization", "Bearer " + expire))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void jeton_valide_atteint_le_controleur() throws Exception {
        when(resumeService.obtenirResume(SESSION_ID, ResumeType.DETAILLE)).thenThrow(new ResumeNotFoundException(SESSION_ID));

        mockMvc.perform(get(URL_PROTEGEE).header("Authorization", "Bearer " + jwtService.genererToken(eleve)))
                .andExpect(status().isNoContent());
    }

    @Test
    void compte_connecte_sans_le_role_admin_repond_403_et_non_401() throws Exception {
        mockMvc.perform(get("/api/v1/admin/journal-rgpd").header("Authorization", "Bearer " + jwtService.genererToken(eleve)))
                .andExpect(status().isForbidden());
    }

    // Une erreur 400/500 est rendue par une redirection interne vers /error, sans
    // identite : elle ne doit pas etre transformee en 401.
    @Test
    void une_erreur_serveur_nest_pas_transformee_en_401() throws Exception {
        mockMvc.perform(get("/error").with(requete -> {
            requete.setDispatcherType(DispatcherType.ERROR);
            requete.setAttribute("jakarta.servlet.error.status_code", 500);
            return requete;
        })).andExpect(status().isInternalServerError());
    }
}
