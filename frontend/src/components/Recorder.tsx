import { useEffect, useRef, useState } from 'react'
import { connecter, creerSession, envoyerChunk, ErreurApi, listerCouloirs, listerMatieresParCouloir, listerNumerosChunksRecus, obtenirSession, obtenirTranscriptions, rattacherMatiereSession, suspendreRedirectionConnexion, terminerSession } from '../api'
import { enregistrerSession, obtenirEmailConnecte, obtenirToken } from '../auth'
import { convertirBlobEnWav } from '../audioWav'
import { TranscriptionListe } from './TranscriptionListe'
import type { Couloir, Matiere, TranscriptionSegment } from '../types'

const DUREE_SEGMENT_MS = 30_000
const TYPE_MIME_PREFERE = 'audio/webm;codecs=opus'
const CLE_SESSION_ACTIVE = 'memoria_session_active'
const MAX_TENTATIVES_ENVOI = 5
const DELAIS_BACKOFF_MS = [1000, 2000, 4000, 8000, 16000]
const INTERVALLE_POLLING_TRANSCRIPTION_MS = 4000

interface RecorderProps {
  onSessionTerminee: (sessionId: string) => void
}

interface SessionActiveSauvegardee {
  sessionId: string
  titre: string
  couloirId: string | null
}

function lireSessionActiveSauvegardee(): SessionActiveSauvegardee | null {
  const brut = localStorage.getItem(CLE_SESSION_ACTIVE)
  if (!brut) return null
  try {
    return JSON.parse(brut) as SessionActiveSauvegardee
  } catch {
    return null
  }
}

// Un 401 recu avec un jeton deja remplace entre-temps n'est pas une expiration.
function estSessionExpiree(e: unknown, tokenUtilise: string | null): boolean {
  return e instanceof ErreurApi && e.status === 401 && obtenirToken() === tokenUtilise
}

export function Recorder({ onSessionTerminee }: RecorderProps) {
  const [enregistrement, setEnregistrement] = useState(false)
  const [titre, setTitre] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [couloirs, setCouloirs] = useState<Couloir[]>([])
  const [couloirId, setCouloirId] = useState('')
  const [matieres, setMatieres] = useState<Matiere[]>([])
  const [matiereId, setMatiereId] = useState('')
  const [consentementEnregistrement, setConsentementEnregistrement] = useState(false)
  const [connexionInstable, setConnexionInstable] = useState(false)
  const [sessionExpiree, setSessionExpiree] = useState(false)
  const [motDePasse, setMotDePasse] = useState('')
  const [erreurReconnexion, setErreurReconnexion] = useState<string | null>(null)
  const [sessionInterrompue, setSessionInterrompue] = useState<SessionActiveSauvegardee | null>(null)
  const [transcriptions, setTranscriptions] = useState<TranscriptionSegment[]>([])
  const derouleurTranscriptionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    listerCouloirs().then(setCouloirs).catch(() => {})
  }, [])

  // Les matieres importees (voir docs/phases/phase-17a-import-matieres.md) sont
  // deja disponibles des qu'un couloir est choisi, sans que l'etudiant n'ait a
  // les saisir.
  useEffect(() => {
    setMatiereId('')
    if (!couloirId) {
      setMatieres([])
      return
    }
    listerMatieresParCouloir(couloirId).then(setMatieres).catch(() => setMatieres([]))
  }, [couloirId])

  // Reprise apres fermeture d'onglet/navigateur : une session laissee EN_COURS
  // cote serveur (voir localStorage.setItem dans demarrer()) declenche une
  // proposition de reprise plutot qu'une perte silencieuse.
  useEffect(() => {
    const sauvegarde = lireSessionActiveSauvegardee()
    if (!sauvegarde) return
    obtenirSession(sauvegarde.sessionId)
      .then((session) => {
        if (session.statut === 'EN_COURS') {
          setSessionInterrompue(sauvegarde)
        } else {
          localStorage.removeItem(CLE_SESSION_ACTIVE)
        }
      })
      .catch(() => {
        localStorage.removeItem(CLE_SESSION_ACTIVE)
      })
  }, [])

  // Bandeau "connexion instable" pilote aussi par les evenements navigateur,
  // pas seulement par un echec d'envoi deja en cours de retry.
  useEffect(() => {
    const surHorsLigne = () => setConnexionInstable(true)
    const surEnLigne = () => setConnexionInstable(false)
    window.addEventListener('offline', surHorsLigne)
    window.addEventListener('online', surEnLigne)
    return () => {
      window.removeEventListener('offline', surHorsLigne)
      window.removeEventListener('online', surEnLigne)
    }
  }, [])

  const sessionIdRef = useRef<string | null>(null)
  const numeroChunkRef = useRef(0)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const minuteurRef = useRef<number | null>(null)
  const arretDemandeRef = useRef(false)
  const envoisRef = useRef<Promise<void>>(Promise.resolve())
  const attentesReconnexionRef = useRef<(() => void)[]>([])

  useEffect(() => () => suspendreRedirectionConnexion(false), [])

  // Affichage en direct : le moteur transcrit deja chaque chunk en tache de
  // fond des sa reception, on interroge donc periodiquement l'endpoint
  // existant plutot que d'attendre la fin de session pour tout afficher.
  useEffect(() => {
    if (!enregistrement) return
    const sessionId = sessionIdRef.current
    if (!sessionId) return

    let annule = false
    const charger = () => {
      const token = obtenirToken()
      obtenirTranscriptions(sessionId)
        .then((t) => {
          if (!annule) setTranscriptions(t)
        })
        .catch((e) => {
          if (!annule && estSessionExpiree(e, token)) setSessionExpiree(true)
        })
    }

    charger()
    const intervalle = window.setInterval(charger, INTERVALLE_POLLING_TRANSCRIPTION_MS)
    return () => {
      annule = true
      window.clearInterval(intervalle)
    }
  }, [enregistrement])

  useEffect(() => {
    const derouleur = derouleurTranscriptionRef.current
    if (derouleur) derouleur.scrollTop = derouleur.scrollHeight
  }, [transcriptions])

  async function attendreReconnexion(): Promise<void> {
    if (navigator.onLine) return
    await new Promise<void>((resolve) => {
      window.addEventListener('online', () => resolve(), { once: true })
    })
  }

  // Session de connexion expiree (24 h) en plein enregistrement : l'appel
  // patiente jusqu'a la reconnexion sur place, puis repart avec le nouveau jeton.
  async function avecReconnexion<T>(appel: () => Promise<T>): Promise<T> {
    for (;;) {
      const token = obtenirToken()
      try {
        return await appel()
      } catch (e) {
        if (!(e instanceof ErreurApi) || e.status !== 401) throw e
        if (estSessionExpiree(e, token)) {
          setSessionExpiree(true)
          await new Promise<void>((resolve) => attentesReconnexionRef.current.push(resolve))
        }
      }
    }
  }

  async function reconnecter(e: React.FormEvent) {
    e.preventDefault()
    setErreurReconnexion(null)
    try {
      enregistrerSession(await connecter(obtenirEmailConnecte() ?? '', motDePasse))
      setMotDePasse('')
      setSessionExpiree(false)
      attentesReconnexionRef.current.splice(0).forEach((reprendreAppel) => reprendreAppel())
    } catch (e) {
      setErreurReconnexion(
        e instanceof ErreurApi && e.status === 401 ? 'Mot de passe incorrect.' : 'Reconnexion impossible pour le moment. Reessaie.',
      )
    }
  }

  // Coupure reseau pendant une session : le segment patiente et est
  // retente avec un backoff exponentiel plutot que d'etre perdu
  // silencieusement (comportement precedent).
  async function envoyerChunkAvecRetry(sessionId: string, numero: number, audio: Blob): Promise<void> {
    for (let tentative = 0; tentative < MAX_TENTATIVES_ENVOI; tentative++) {
      await attendreReconnexion()
      try {
        await avecReconnexion(() => envoyerChunk(sessionId, numero, audio))
        setConnexionInstable(false)
        return
      } catch (e) {
        setConnexionInstable(true)
        if (tentative === MAX_TENTATIVES_ENVOI - 1) {
          console.error('Echec definitif de l\'envoi du chunk', numero, e)
          setErreur("Un segment audio n'a pas pu etre envoye.")
          return
        }
        await new Promise((resolve) => window.setTimeout(resolve, DELAIS_BACKOFF_MS[tentative]))
      }
    }
  }

  function demarrerNouveauSegment() {
    const stream = streamRef.current
    if (!stream) return

    const typeMime = MediaRecorder.isTypeSupported(TYPE_MIME_PREFERE)
      ? TYPE_MIME_PREFERE
      : undefined
    const recorder = new MediaRecorder(stream, typeMime ? { mimeType: typeMime } : undefined)
    recorderRef.current = recorder

    // Sans argument, start() ne declenche ondataavailable qu'a l'arret :
    // c'est voulu, chaque instance de MediaRecorder produit un fichier
    // audio complet et independant (voir explication plus haut).
    recorder.ondataavailable = (evenement) => {
      const sessionId = sessionIdRef.current
      if (evenement.data.size === 0 || !sessionId) return
      const numero = numeroChunkRef.current
      numeroChunkRef.current += 1
      const envoi = convertirBlobEnWav(evenement.data)
        .then((wav) => envoyerChunkAvecRetry(sessionId, numero, wav))
        .catch((e) => {
          console.error('Echec de la conversion du chunk', numero, e)
        })
      // Tous les envois, pas seulement le dernier : apres une attente, un
      // segment plus ancien peut arriver apres lui, et serait refuse si la
      // session etait deja terminee.
      envoisRef.current = Promise.all([envoisRef.current, envoi]).then(() => {})
    }

    recorder.onstop = () => {
      if (arretDemandeRef.current) {
        void finaliser()
      } else {
        demarrerNouveauSegment()
      }
    }

    recorder.start()
    minuteurRef.current = window.setTimeout(() => {
      recorder.stop()
    }, DUREE_SEGMENT_MS)
  }

  async function finaliser() {
    streamRef.current?.getTracks().forEach((piste) => piste.stop())
    streamRef.current = null

    const sessionId = sessionIdRef.current
    setEnregistrement(false)
    if (!sessionId) return

    await envoisRef.current
    try {
      await avecReconnexion(() => terminerSession(sessionId))
      localStorage.removeItem(CLE_SESSION_ACTIVE)
      onSessionTerminee(sessionId)
    } catch {
      setErreur('Impossible de terminer la session.')
    } finally {
      suspendreRedirectionConnexion(false)
    }
  }

  // Si l'utilisateur ne saisit pas de titre et choisit une matiere, on en
  // deduit un titre plus utile que le repli generique du backend ("Session du
  // <date>") -- le moteur (core/session) ne connait pas le concept de matiere
  // (Ecole), donc cette logique reste cote client plutot que de faire fuiter
  // du vocabulaire Ecole dans SessionService.
  function titreDepuisMatiere(): string {
    const matiere = matieres.find((m) => m.id === matiereId)
    if (!matiere) return ''
    return `${matiere.nom} — ${new Date().toLocaleDateString('fr-FR')}`
  }

  async function demarrer() {
    setErreur(null)
    if (!consentementEnregistrement) {
      setErreur("Confirme avoir informe les participants avant de demarrer l'enregistrement.")
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const titreFinal = titre.trim() || titreDepuisMatiere()
      const { id } = await creerSession(titreFinal, couloirId || undefined, consentementEnregistrement)
      if (matiereId) {
        rattacherMatiereSession(id, matiereId).catch(() => {})
      }
      localStorage.setItem(
        CLE_SESSION_ACTIVE,
        JSON.stringify({ sessionId: id, titre: titre.trim(), couloirId: couloirId || null }),
      )
      sessionIdRef.current = id
      numeroChunkRef.current = 0
      streamRef.current = stream
      envoisRef.current = Promise.resolve()
      suspendreRedirectionConnexion(true)
      arretDemandeRef.current = false
      setTranscriptions([])
      setEnregistrement(true)
      setConsentementEnregistrement(false)
      demarrerNouveauSegment()
    } catch {
      setErreur("Impossible d'acceder au microphone.")
    }
  }

  // Reprise d'une session laissee EN_COURS : repart juste apres le dernier
  // chunk reellement recu cote serveur (jamais depuis le compteur local, qui
  // peut avoir ete perdu avec l'onglet ferme).
  async function reprendre() {
    if (!sessionInterrompue) return
    const { sessionId, titre: titreSauve, couloirId: couloirSauve } = sessionInterrompue
    setErreur(null)
    try {
      const [numeros, transcriptionsExistantes] = await Promise.all([
        listerNumerosChunksRecus(sessionId),
        obtenirTranscriptions(sessionId),
      ])
      numeroChunkRef.current = numeros.length ? Math.max(...numeros) + 1 : 0
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      sessionIdRef.current = sessionId
      streamRef.current = stream
      envoisRef.current = Promise.resolve()
      suspendreRedirectionConnexion(true)
      arretDemandeRef.current = false
      setTitre(titreSauve)
      setCouloirId(couloirSauve ?? '')
      setSessionInterrompue(null)
      setTranscriptions(transcriptionsExistantes)
      setEnregistrement(true)
      demarrerNouveauSegment()
    } catch {
      setErreur("Impossible de reprendre l'enregistrement.")
    }
  }

  async function abandonner() {
    if (!sessionInterrompue) return
    try {
      await terminerSession(sessionInterrompue.sessionId)
    } catch {
      // On nettoie quand meme l'etat local : mieux vaut proposer une nouvelle
      // session que de rester bloque sur une bannière qui ne peut plus aboutir.
    } finally {
      localStorage.removeItem(CLE_SESSION_ACTIVE)
      setSessionInterrompue(null)
    }
  }

  function arreter() {
    arretDemandeRef.current = true
    if (minuteurRef.current) window.clearTimeout(minuteurRef.current)
    recorderRef.current?.stop()
  }

  return (
    <div className="rounded-2xl border bg-white p-5" style={{ borderColor: 'var(--color-border-soft)', boxShadow: '0 1px 3px rgba(20,18,15,.04)' }}>
      {sessionInterrompue && (
        <div
          className="mb-4 flex flex-col gap-2 rounded-lg border px-3.5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'var(--color-warn)', background: 'var(--color-warn-wash)' }}
        >
          <span>
            Une session enregistree (<strong>{sessionInterrompue.titre}</strong>) semble interrompue. Reprendre l&apos;enregistrement ?
          </span>
          <div className="flex gap-2">
            <button
              onClick={reprendre}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
              style={{ background: 'var(--color-brand)' }}
            >
              Reprendre
            </button>
            <button
              onClick={abandonner}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{ borderColor: 'var(--color-border-soft)' }}
            >
              Abandonner
            </button>
          </div>
        </div>
      )}
      {!enregistrement && (
        <>
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
              Titre de la session
            </label>
            <input
              type="text"
              placeholder="Optionnel -- genere automatiquement si laisse vide"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              className="w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none"
              style={{ borderColor: 'var(--color-border-soft)', background: '#FCFBF9' }}
            />
          </div>

          {(couloirs.length > 0 || matieres.length > 0) && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {couloirs.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                    Couloir
                  </label>
                  <select
                    value={couloirId}
                    onChange={(e) => setCouloirId(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                    style={{ borderColor: 'var(--color-border-soft)', background: '#FCFBF9' }}
                  >
                    <option value="">Aucun (personnel)</option>
                    {couloirs.map((couloir) => (
                      <option key={couloir.id} value={couloir.id}>
                        {couloir.nom}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {matieres.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                    Matiere
                  </label>
                  <select
                    value={matiereId}
                    onChange={(e) => setMatiereId(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                    style={{ borderColor: 'var(--color-border-soft)', background: '#FCFBF9' }}
                  >
                    <option value="">Aucune matiere</option>
                    {matieres.map((matiere) => (
                      <option key={matiere.id} value={matiere.id}>
                        {matiere.nom}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <label className="mt-3.5 flex items-start gap-2 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            <input
              type="checkbox"
              checked={consentementEnregistrement}
              onChange={(e) => setConsentementEnregistrement(e.target.checked)}
              className="mt-0.5"
            />
            <span>J'ai informe les participants que cette session sera enregistree.</span>
          </label>

          <button
            onClick={demarrer}
            disabled={!consentementEnregistrement}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'var(--color-brand)', boxShadow: '0 2px 10px rgba(75,70,214,.3)' }}
          >
            <span className="inline-block h-2 w-2 rounded-full bg-white" />
            Demarrer l'enregistrement
          </button>
        </>
      )}

      {enregistrement && (
        <button
          onClick={arreter}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white"
          style={{ background: 'var(--color-ink)' }}
        >
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--color-live)' }} />
          Terminer
        </button>
      )}
      {enregistrement && (
        <p className="mt-3 flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-live)' }}>
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: 'var(--color-live)', animation: 'mem-pulse 1.4s ease-in-out infinite' }} />
          Enregistrement en cours...
        </p>
      )}
      {enregistrement && connexionInstable && (
        <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--color-warn)' }}>
          Connexion instable - les segments sont mis en attente et seront renvoyes automatiquement.
        </p>
      )}
      {sessionExpiree && (
        <form
          onSubmit={reconnecter}
          className="mt-3 flex flex-col gap-2 rounded-lg border px-3.5 py-3 text-sm"
          style={{ borderColor: 'var(--color-warn)', background: 'var(--color-warn-wash)' }}
        >
          <span>
            Ta session de connexion a expire. L&apos;audio est garde en attente : ne ferme pas cette page et saisis
            ton mot de passe pour reprendre l&apos;envoi.
          </span>
          <div className="flex gap-2">
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Mot de passe"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              className="flex-1 rounded-lg border bg-white px-3 py-1.5 text-sm outline-none"
              style={{ borderColor: 'var(--color-border-soft)' }}
            />
            <button
              type="submit"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
              style={{ background: 'var(--color-brand)' }}
            >
              Se reconnecter
            </button>
          </div>
          {erreurReconnexion && <span style={{ color: '#B02631' }}>{erreurReconnexion}</span>}
        </form>
      )}
      {enregistrement && (
        <div ref={derouleurTranscriptionRef} className="mt-3 max-h-72 overflow-y-auto">
          {transcriptions.length === 0 ? (
            <p className="text-sm italic" style={{ color: 'var(--color-ink-muted)' }}>
              En attente de la premiere transcription...
            </p>
          ) : (
            <TranscriptionListe segments={transcriptions} />
          )}
        </div>
      )}
      {erreur && <p className="mt-2 text-sm" style={{ color: '#B02631' }}>{erreur}</p>}
    </div>
  )
}
