package com.memoria.core.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith({MockitoExtension.class, OutputCaptureExtension.class})
class PremierAdminServiceTest {

    @Mock
    private UtilisateurRepository utilisateurRepository;

    @Mock
    private AuthService authService;

    private PremierAdminService service;

    @BeforeEach
    void setUp() {
        service = new PremierAdminService(utilisateurRepository, authService);
    }

    @Test
    void creer_accepte_le_code_ecrit_dans_les_journaux(CapturedOutput sortie) {
        AuthResponse attendu = new AuthResponse("jwt", UUID.randomUUID(), "admin@memoria.fr", ModuleMemoria.ECOLE, true);
        when(authService.creerAdmin("admin@memoria.fr", "motdepasse123")).thenReturn(attendu);
        service.run(null);

        AuthResponse reponse = service.creer(" " + codeJournalise(sortie).toUpperCase() + " ", "admin@memoria.fr", "motdepasse123");

        assertThat(reponse).isEqualTo(attendu);
    }

    @Test
    void creer_refuse_un_mauvais_code() {
        assertThatThrownBy(() -> service.creer("mauvais-code", "admin@memoria.fr", "motdepasse123"))
                .isInstanceOf(CodeInstallationInvalideException.class);
        verifyNoInteractions(authService);
    }

    @Test
    void creer_est_refuse_des_quun_admin_existe_meme_avec_le_bon_code(CapturedOutput sortie) {
        service.run(null);
        String code = codeJournalise(sortie);
        when(utilisateurRepository.existsByEstAdminTrue()).thenReturn(true);

        assertThatThrownBy(() -> service.creer(code, "admin@memoria.fr", "motdepasse123"))
                .isInstanceOf(PremierAdminDejaCreeException.class);
        verifyNoInteractions(authService);
    }

    @Test
    void run_necrit_aucun_code_quand_un_admin_existe(CapturedOutput sortie) {
        when(utilisateurRepository.existsByEstAdminTrue()).thenReturn(true);

        service.run(null);

        assertThat(sortie.getOut()).doesNotContain("code d'installation");
    }

    private static String codeJournalise(CapturedOutput sortie) {
        Matcher matcher = Pattern.compile("code d'installation : ([0-9a-f]{20})").matcher(sortie.getOut());
        assertThat(matcher.find()).isTrue();
        return matcher.group(1);
    }
}
