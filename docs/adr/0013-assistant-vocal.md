# ADR 0013 — Assistant vocal : compréhension par règles, écoute et voix par des modèles Hugging Face

**Statut :** accepté (26/12/2026).

## Contexte
L'éleveur a les mains prises et parle français ou wolof. L'assistant doit faire par la voix ce qui se fait à la main (noter la ponte, sortir des œufs, vendre, déclarer un décès…) et répondre aux questions sur l'élevage. Une erreur de quantité ou d'argent coûte cher, le réseau est irrégulier, et aucun téléphone ne propose de dictée ni de voix wolof.

## Décision
1. **Comprendre = règles fixes dans l'application** (`apps/web/src/app/features/assistant`), en français et en wolof. Une action déclare ses champs ; l'assistant pose les questions qui manquent, relit tout, puis utilise la même route API que l'écran. Il n'a donc aucun droit de plus que la personne, et le texte se comprend hors ligne.
2. **Rien n'est enregistré sans confirmation.** Les réglages (races, membres, paramètres) s'ouvrent à la voix mais se remplissent à l'écran.
3. **Écouter et parler = service Python `apps/voice`** avec des modèles ouverts Hugging Face, hébergé avec l'application. L'API le relaie (`/assistant/voice`, `/assistant/transcriptions`, `/assistant/speech`) : le téléphone ne le joint jamais directement.
4. **Service facultatif.** Sans lui, le français passe par la dictée et la voix du navigateur (sur Android, le son part alors chez Google), et le wolof s’écrit.
5. **Ni son ni texte conservés** : pas de fichier, pas de journal, et ces POST échappent à la mémoire des réponses (`@Stateless`).
6. **Éteint par défaut.** `ASSISTANT_ENABLED` (API) commande tout l'assistant ; l'application le lit dans `GET /me`.

## Choix des modèles
Essais du 26/12/2026 sur 4 cœurs sans carte graphique :

| Usage | Retenu | Constat |
| --- | --- | --- |
| Écouter le wolof | `KhayaAI/w2v-bert-hau_pcm_wol_en_fra`, poids 8 bits | une phrase courte en 0,3 à 0,7 s ; 20 % de lettres fausses sur 18 phrases de locuteurs de Dakar (orthographe rapprochée) ; écrit ce qu'il entend, sans inventer |
| Écouter le wolof | `M9and2M/whisper-small-wolof`, écarté | qualité voisine, plus lent, invente des phrases sur les sons courts |
| Écouter le français | `openai/whisper-small` | presque sans faute sur 11 phrases téléphoniques, là où le modèle wolof écrit « jemerai shanger dadresse » |
| Parler wolof | `bilalfaye/speecht5_tts-wolof-v0.2` | 1 à 2 s de calcul par phrase ; les nombres sont écrits en toutes lettres avant (`voice/wolof.py`) |

`wolof-ear.ts` ramène ensuite les mots mal écrits à ceux de l'élevage (« findal ñaa sukki neen » devient « bindal ñaar fukki neen »).

## Conséquences
- Le serveur a besoin d'environ 4 Go de mémoire et 6 Go de disque de plus si la voix est activée.
- Le modèle wolof a appris sur des lectures : bruit de poulailler, accents et nombres sont à mesurer sur le terrain. Un entraînement sur des phrases d'éleveurs, enregistrées avec leur accord, serait l'étape suivante.
- Les phrases wolof de l'interface sont à relire par un locuteur.
- Ajouter une action = la déclarer dans `data-access/actions`, avec ses phrases dans `i18n` et son essai dans `assistant.spec.ts`.
