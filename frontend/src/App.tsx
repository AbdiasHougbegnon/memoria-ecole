import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SessionsListPage } from './pages/SessionsListPage'
import { SessionDetailPage } from './pages/SessionDetailPage'
import { MobileUploadPage } from './pages/MobileUploadPage'
import { RecherchePage } from './pages/RecherchePage'
import { FilsMemoirePage } from './pages/FilsMemoirePage'
import { LoginPage } from './pages/LoginPage'
import { CouloirsPage } from './pages/CouloirsPage'
import { CouloirDetailPage } from './pages/CouloirDetailPage'
import { RejoindreCouloirPage } from './pages/RejoindreCouloirPage'
import { ParametresCompteePage } from './pages/ParametresCompteePage'
import { MatieresPage } from './pages/MatieresPage'
import { ImporterMatieresPage } from './pages/ImporterMatieresPage'
import { MatiereApercuPage } from './pages/MatiereApercuPage'
import { MatiereDocumentsPage } from './pages/MatiereDocumentsPage'
import { MatiereRevisionPage } from './pages/MatiereRevisionPage'
import { RevisionMatieresPage } from './pages/RevisionMatieresPage'
import { TutoratMatieresPage } from './pages/TutoratMatieresPage'
import { TuteurDeCoursMatieresPage } from './pages/TuteurDeCoursMatieresPage'
import { SeanceDetailPage } from './pages/SeanceDetailPage'
import { TuteurVocalPage } from './pages/TuteurVocalPage'
import { AdminPage } from './pages/AdminPage'
import { RouteProtegee } from './components/RouteProtegee'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen">
        <Routes>
          {/* Ancien ecran de choix Ecole/Entreprise : garde les liens deja enregistres. */}
          <Route path="/choix-module" element={<Navigate to="/connexion" replace />} />
          <Route path="/connexion" element={<LoginPage />} />
          {/* Pas de garde d'auth : flux QR code scanne depuis un telephone, sans compte. */}
          <Route path="/mobile/sessions/:id" element={<MobileUploadPage />} />

          <Route path="/" element={<RouteProtegee><SessionsListPage /></RouteProtegee>} />
          <Route path="/sessions/:id" element={<RouteProtegee><SessionDetailPage /></RouteProtegee>} />
          <Route path="/recherche" element={<RouteProtegee><RecherchePage /></RouteProtegee>} />
          <Route path="/fils-memoire" element={<RouteProtegee><FilsMemoirePage /></RouteProtegee>} />
          <Route path="/couloirs" element={<RouteProtegee><CouloirsPage /></RouteProtegee>} />
          <Route path="/couloirs/:id" element={<RouteProtegee><CouloirDetailPage /></RouteProtegee>} />
          <Route path="/couloirs/:id/rejoindre" element={<RouteProtegee><RejoindreCouloirPage /></RouteProtegee>} />
          <Route path="/parametres" element={<RouteProtegee><ParametresCompteePage /></RouteProtegee>} />
          <Route path="/admin" element={<RouteProtegee adminRequis><AdminPage /></RouteProtegee>} />
          <Route path="/couloirs/:id/matieres" element={<RouteProtegee><MatieresPage /></RouteProtegee>} />
          <Route path="/import-matieres" element={<RouteProtegee><ImporterMatieresPage /></RouteProtegee>} />
          <Route path="/matieres/:id" element={<RouteProtegee><MatiereApercuPage /></RouteProtegee>} />
          <Route path="/matieres/:id/documents" element={<RouteProtegee><MatiereDocumentsPage /></RouteProtegee>} />
          <Route path="/matieres/:id/revision" element={<RouteProtegee><MatiereRevisionPage /></RouteProtegee>} />
          <Route path="/revision" element={<RouteProtegee><RevisionMatieresPage /></RouteProtegee>} />
          <Route path="/tutorat" element={<RouteProtegee><TutoratMatieresPage /></RouteProtegee>} />
          <Route path="/tuteur-de-cours" element={<RouteProtegee><TuteurDeCoursMatieresPage /></RouteProtegee>} />
          <Route path="/seances/:id" element={<RouteProtegee><SeanceDetailPage /></RouteProtegee>} />
          <Route path="/tutorat/:seanceTutoratId" element={<RouteProtegee><TuteurVocalPage /></RouteProtegee>} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
