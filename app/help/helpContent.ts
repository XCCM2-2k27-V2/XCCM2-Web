/**
 * Documentation utilisateur du centre d'aide XCCM 2.
 * Langage orienté interface (boutons, menus), sans chemins techniques.
 */

export type HelpLocale = 'fr' | 'en';

export type HelpArticle = {
  title: string;
  content?: string;
  isForm?: boolean;
};

export type HelpContentMap = Record<string, Record<string, HelpArticle>>;

const fr: HelpContentMap = {
  documentation: {
    intro: {
      title: 'Qu’est-ce que XCCM 2 ?',
      content: `XCCM 2 vous aide à créer des cours structurés, à collaborer avec d’autres auteurs, et à les partager avec vos élèves — directement sur la plateforme ou depuis Moodle.

Avec XCCM 2, vous pouvez :
• Concevoir un cours en Parties, Chapitres, Paragraphes et Notions
• Rédiger dans un éditeur de texte riche (mise en forme, images, formules)
• Travailler à plusieurs en même temps sur le même projet
• Vous faire aider par l’assistant IA pour rédiger ou guider les apprenants
• Animer des classes (annonces, devoirs, exercices)
• Publier des contenus dans la bibliothèque ou les réutiliser via la marketplace
• Ouvrir l’éditeur depuis une activité Moodle, sans quitter votre cours

Vos projets restent votre espace de création. Les classes, la bibliothèque et Moodle servent à diffuser le contenu aux apprenants.`,
    },
    demarrage: {
      title: 'Premiers pas',
      content: `1. Créez votre compte
Cliquez sur « S’inscrire », renseignez votre email, votre nom et un mot de passe, puis validez. Vous pourrez ensuite vous connecter avec « Se connecter ».

2. Créez un projet
Une fois connecté, vous arrivez sur la liste de vos projets. Cliquez sur « Nouveau projet », donnez-lui un nom clair (par exemple le titre du cours), puis ouvrez-le.

3. Construisez le plan du cours
À gauche, la table des matières permet d’ajouter des Parties, puis des Chapitres, des Paragraphes et des Notions. Cliquez sur une notion pour écrire dans la zone centrale.

4. Explorez le panneau de droite
Vous y trouverez l’import de fichiers, la marketplace, votre coffre-fort, l’assistant IA, les commentaires, les exercices, les paramètres du projet et un tutoriel.

5. Enregistrez et regardez le résultat
Utilisez le bouton « Enregistrer » (ou le raccourci clavier indiqué dans l’éditeur). « Aperçu » montre le rendu pour les lecteurs. « Partager » invite des co-auteurs.

Astuce : la première fois, un petit tour guidé vous présente l’éditeur.`,
    },
    fonctionnalites: {
      title: 'Ce que propose XCCM 2',
      content: `Éditeur de cours
• Plan en quatre niveaux : Partie, Chapitre, Paragraphe, Notion
• Mise en forme du texte, listes, images, formules
• Mode Zen pour écrire sans distraction
• Import de documents (PDF, Word) découpés automatiquement en plan de cours
• Annuler / rétablir les actions sur la structure

Travail en équipe
• Invitation de co-auteurs par email
• Voir qui est connecté en même temps que vous
• Commentaires sur le projet
• Mises à jour visibles en direct

Assistant IA
• Aide à la rédaction et à la reformulation dans l’éditeur
• Pour les élèves : questions guidantes (méthode socratique), sans donner la réponse toute faite

Classes
• Créer une classe et inviter les élèves avec un code
• Annonces, devoirs (texte ou fichier), suivi des rendus
• Lier un projet à une classe et le mettre à jour pour les élèves
• Exercices liés aux notions (QCM, questions ouvertes, etc.)
• Statistiques de suivi

Bibliothèque et partage
• Publier un cours consultable
• Partager ou récupérer des briques de contenu dans la marketplace
• Garder vos éléments favoris dans le coffre-fort

Moodle
• Activité XCCM 2 dans un cours Moodle
• Connexion automatique : l’éditeur s’ouvre dans la page Moodle
• Le projet est préparé pour vous dès la première ouverture`,
    },
    interface: {
      title: 'L’écran d’édition',
      content: `Quand vous ouvrez un projet, l’écran se divise en trois zones.

À gauche — Table des matières
• Le plan complet de votre cours
• Ajouter, renommer, réordonner ou déplacer les éléments
• Sur mobile, ouvrez-la avec le bouton menu

Au centre — Zone d’écriture
• En haut : nom du projet, où vous vous trouvez dans le plan, collègues connectés, bouton Enregistrer
• Barre d’outils de mise en forme et mode Zen
• Zone de texte pour la notion (ou l’introduction de partie) sélectionnée

À droite — Outils
• Importer un fichier
• Marketplace
• Coffre-fort
• Assistant IA
• Commentaires
• Informations du projet
• Paramètres
• Exercices
• Tutoriel

Si vous travaillez depuis Moodle, certains boutons inutiles dans ce contexte (retour à la liste des projets, aperçu externe, partage web) sont masqués pour que vous restiez dans votre activité Moodle.`,
    },
    structure: {
      title: 'Comment est organisé un cours',
      content: `Chaque projet suit le même plan :

Partie
  └─ Chapitre
       └─ Paragraphe
            └─ Notion  ← c’est ici que vous rédigez le contenu principal

À retenir
• Une Partie peut aussi avoir une courte introduction
• Les exercices se rattachent à la notion que vous avez sélectionnée
• Le nom du projet doit être unique parmi vos projets (quelques caractères minimum, pas de symboles exotiques)

Conseils de nommage
• Parties : grands thèmes (« Algèbre linéaire »)
• Chapitres : séquences (« Matrices et déterminants »)
• Notions : un objectif précis (« Calculer un déterminant 2×2 »)`,
    },
    collaboration: {
      title: 'Travailler à plusieurs',
      content: `Inviter quelqu’un
1. Ouvrez le projet
2. Cliquez sur « Partager »
3. Saisissez l’email de la personne
4. Elle reçoit une invitation à accepter

Pendant le travail
• Les avatars des personnes connectées apparaissent en haut de l’éditeur
• Les changements de plan se mettent à jour pour tout le monde
• Les commentaires servent à discuter sans quitter la page

Rôles
• Le propriétaire gère le projet, les invitations et la suppression
• Les co-auteurs invités peuvent contribuer selon les droits accordés

Si la connexion en direct se coupe, un indicateur apparaît en haut de l’écran : vous pourrez vous reconnecter depuis là.`,
    },
    ia: {
      title: 'L’assistant IA',
      content: `Dans l’éditeur
Ouvrez le panneau IA à droite (icône en forme d’étincelles). L’assistant s’appuie sur la notion en cours pour vous aider à :
• Rédiger ou reformuler un passage
• Clarifier une explication
• Structurer une idée

Pour les élèves
Dans le parcours de lecture, l’aide IA pose des questions pour faire réfléchir, plutôt que de livrer la réponse complète. Elle connaît le contenu de la notion affichée.

Conseils
• Sélectionnez d’abord la bonne notion
• Relisez toujours ce que propose l’IA avant d’enregistrer ou de publier
• L’IA est un assistant, pas un auteur à votre place`,
    },
    classes: {
      title: 'Classes et élèves',
      content: `Projets et classes, deux usages différents
• Le projet : vous créez et modifiez le cours
• La classe : vous le diffusez à des élèves, avec annonces et devoirs

Créer une classe
1. Allez dans « Classes », puis « Nouvelle classe »
2. Donnez un nom et notez le code d’invitation
3. Transmettez ce code aux élèves : ils le saisissent dans « Rejoindre une classe »

Ajouter un cours à la classe
Liez l’un de vos projets à la classe, puis synchronisez pour que les élèves voient la version à jour.

Devoirs
Créez un devoir en réponse texte ou en dépôt de fichier, avec une date limite si besoin. Suivez les rendus dans l’onglet dédié.

Exercices dans le cours
Dans l’éditeur, panneau « Exercices » : créez des activités liées à une notion. Les élèves les retrouvent dans leur parcours.`,
    },
    moodle: {
      title: 'Utiliser XCCM 2 dans Moodle',
      content: `Si votre établissement a installé l’activité XCCM 2 dans Moodle, vous pouvez éditer un cours sans quitter Moodle.

Pour l’enseignant dans Moodle
1. Dans un cours Moodle, ajoutez une activité « XCCM 2 »
2. Indiquez le nom du projet (celui qui apparaîtra dans XCCM)
3. Enregistrez l’activité

Pour l’utilisateur qui ouvre l’activité
• Vous êtes reconnu automatiquement (pas besoin de vous reconnecter à la main)
• L’éditeur XCCM s’affiche dans la page Moodle
• Au premier accès, le projet est créé pour vous s’il n’existait pas encore
• Vous restez dans Moodle pendant toute l’édition

En cas de message d’erreur de session
Rechargez simplement l’activité depuis Moodle (menu du cours), pour obtenir une nouvelle connexion.

Bon à savoir
Le compte utilisé depuis Moodle est lié à votre adresse email Moodle. Ce n’est pas forcément le même compte que celui créé à la main sur le site XCCM, sauf si vous utilisez le même email.`,
    },
    publication: {
      title: 'Publier et partager',
      content: `Aperçu
Le bouton « Aperçu » montre le cours tel qu’un lecteur le verra.

Bibliothèque
Vous pouvez publier un document pour le rendre consultable selon les options de visibilité choisies.

Marketplace
Partagez une partie de votre cours (une brique de contenu) pour la réutiliser plus tard, ou importez des briques proposées par d’autres auteurs depuis le panneau Marketplace.

Export
Exportez votre projet (par exemple en PDF) depuis les options d’export disponibles dans l’éditeur.

Pour une classe
Préférez lier le projet à la classe et synchroniser, plutôt que de seulement partager un lien public.`,
    },
    shortcuts: {
      title: 'Raccourcis clavier utiles',
      content: `Dans l’éditeur
• Enregistrer : Ctrl + S (Cmd + S sur Mac)
• Gras / Italique / Souligné : Ctrl + B / I / U
• Mode Zen : Alt + Z
• Fermer un menu ou une fenêtre : Échap

Les raccourcis d’aperçu ou de retour à la liste des projets ne s’appliquent pas lorsque vous travaillez depuis Moodle (pour rester dans l’activité).`,
    },
    'slash-commands': {
      title: 'Le menu « / » dans le texte',
      content: `Dans la zone d’écriture, tapez le caractère / pour ouvrir un menu d’actions rapides, par exemple :
• créer une partie, un chapitre, un paragraphe ou une notion
• insérer une image
• ouvrir l’assistant IA
• ajouter une formule ou une note

Pour un gros cours, il est souvent plus simple de construire le plan depuis la table des matières à gauche.`,
    },
  },

  faq: {
    compte: {
      title: 'Compte et connexion',
      content: `Q : Comment créer un compte ?
R : Cliquez sur « S’inscrire », remplissez le formulaire, puis connectez-vous avec « Se connecter ».

Q : J’ai oublié mon mot de passe
R : Sur la page de connexion, utilisez « Mot de passe oublié ». Un email vous indiquera la marche à suivre.

Q : Où modifier mon profil ?
R : Dans « Compte » ou « Paramètres » (nom, photo, préférences).

Q : Moodle et le site XCCM, est-ce le même compte ?
R : Moodle ouvre XCCM avec l’email de votre compte Moodle. Si vous vous êtes inscrit à la main avec un autre email, ce sont deux comptes différents.`,
    },
    editeur: {
      title: 'Éditeur et projets',
      content: `Q : Combien de projets puis-je avoir ?
R : Autant que vous voulez. Chaque projet doit avoir un nom différent parmi les vôtres.

Q : Message « impossible de récupérer le projet »
R : Soit le projet n’existe pas encore pour votre compte, soit votre session a expiré. Depuis Moodle, rechargez l’activité. Depuis le site, créez le projet dans votre liste ou vérifiez le nom.

Q : Faut-il enregistrer à la main ?
R : Oui, utilisez le bouton « Enregistrer ». Ne fermez pas la page s’il reste des modifications non enregistrées (indiquées en haut de l’éditeur).

Q : Puis-je travailler sans Internet ?
R : Non, une connexion est nécessaire.`,
    },
    classes: {
      title: 'Classes et élèves',
      content: `Q : Comment un élève rejoint-il ma classe ?
R : Donnez-lui le code d’invitation. Il le saisit dans « Classes », puis « Rejoindre ».

Q : Les élèves voient-ils mes brouillons ?
R : Non. Ils voient uniquement ce qui est lié et synchronisé dans la classe.

Q : J’ai modifié mon cours, les élèves ne voient rien
R : Ouvrez la classe et lancez la synchronisation du projet lié.`,
    },
    moodle: {
      title: 'Moodle',
      content: `Q : Message de session invalide dans Moodle
R : Rouvrez l’activité depuis le cours Moodle pour vous reconnecter automatiquement.

Q : Le projet est vide au premier accès
R : C’est normal : XCCM prépare le projet pour vous. Vérifiez le nom du projet dans les paramètres de l’activité Moodle.

Q : Je me retrouve sur la liste des projets dans Moodle
R : Rechargez l’activité Moodle. L’éditeur doit rester affiché dans la page du cours.

Q : Qui configure le lien entre Moodle et XCCM ?
R : L’administrateur Moodle de votre établissement, dans les réglages du plugin.`,
    },
    problemes: {
      title: 'Problèmes fréquents',
      content: `Q : L’éditeur ne répond plus
R : Actualisez la page, puis enregistrez à nouveau.

Q : La page charge en boucle
R : Déconnectez-vous, reconnectez-vous. Si le problème continue, signalez-le via le formulaire de contact.

Q : L’aperçu ne correspond pas à ce que j’ai écrit
R : Enregistrez d’abord, puis rouvrez l’aperçu.

Q : L’import d’un document est incomplet
R : Vérifiez le format (PDF ou Word) et la taille. Réessayez, ou découpez le document en plusieurs fichiers.`,
    },
    securite: {
      title: 'Confidentialité',
      content: `Q : Qui voit mes projets non publiés ?
R : Uniquement vous et les personnes que vous avez invitées.

Q : Mes échanges sont-ils protégés ?
R : Oui, la connexion au site utilise une liaison sécurisée (cadenas dans le navigateur).

Q : Puis-je supprimer mon compte ?
R : Oui, contactez-nous via le formulaire de cette page (vous devez être connecté).`,
    },
  },

  guide: {
    'premier-projet': {
      title: 'Créer votre premier projet',
      content: `1. Connectez-vous
2. Dans la liste de vos projets, cliquez sur « Nouveau projet »
3. Donnez un nom clair (ex. « Analyse 1 — semestre A »)
4. Ajoutez une Partie et une Notion dans la table des matières
5. Rédigez le contenu de la notion
6. Cliquez sur « Enregistrer »
7. Ouvrez « Aperçu » pour vérifier le rendu
8. (Optionnel) Invitez un collègue avec « Partager »

Commencez par un petit plan avant d’écrire tout le cours d’un coup.`,
    },
    structuration: {
      title: 'Bien structurer un cours',
      content: `Méthode simple
1. Découpez le programme en Parties (grands modules)
2. Chaque Partie : quelques Chapitres
3. Chaque Chapitre : des Paragraphes thématiques
4. Chaque Paragraphe : des Notions courtes (une idée claire par notion)

À éviter
• Une seule notion très longue
• Des titres vagues (« Suite », « Suite 2 »)
• Mélanger théorie et exercices sans les séparer

Exercices
Attachez chaque exercice à la notion concernée (panneau « Exercices »), pour que le parcours des élèves reste logique.`,
    },
    exercices: {
      title: 'Ajouter des exercices',
      content: `1. Sélectionnez une notion dans la table des matières
2. Ouvrez le panneau « Exercices » à droite
3. Créez un exercice (QCM, question ouverte, etc.)
4. Enregistrez le projet

Les élèves rencontrent ces exercices dans leur parcours de lecture ou dans la classe, selon la façon dont le cours est diffusé.`,
    },
    'classes-guide': {
      title: 'Animer une classe',
      content: `1. Créez la classe et partagez le code d’invitation
2. Liez un projet déjà bien avancé
3. Synchronisez après chaque mise à jour importante
4. Publiez des annonces pour les échéances
5. Créez des devoirs avec date limite
6. Consultez les statistiques pour repérer les notions difficiles

Gardez à l’esprit : le projet est votre atelier ; la classe est ce que voient les élèves après synchronisation.`,
    },
    collaboration: {
      title: 'Travailler en équipe',
      content: `• Un propriétaire par projet, des co-auteurs invités
• Répartissez les Parties entre vous pour limiter les conflits
• Utilisez les commentaires pour les relectures
• Mettez-vous d’accord sur les titres avant d’écrire
• Faites un aperçu commun avant de publier ou de synchroniser une classe`,
    },
    'bonnes-pratiques': {
      title: 'Bonnes pratiques',
      content: `• Une notion = un objectif d’apprentissage clair
• Alternez courte explication et exercice
• Relisez toujours le texte proposé par l’IA
• Si vous utilisez Moodle, testez l’activité avec un compte élève
• Choisissez des noms de projets stables : ils servent aussi dans Moodle`,
    },
  },

  support: {
    contact: {
      title: 'Nous contacter',
      isForm: true,
    },
    'bug-report': {
      title: 'Signaler un problème',
      content: `Utilisez le formulaire de contact en indiquant :

• Votre navigateur (Chrome, Firefox, Edge, Safari…)
• Votre ordinateur (Windows, Mac, Linux…) ou téléphone
• Où le problème apparaît (liste des projets, éditeur, classe, activité Moodle…)
• Ce que vous avez fait juste avant
• Le message d’erreur affiché, s’il y en a un
• Une capture d’écran si possible

Exemple
« Navigateur : Firefox, Windows
Lieu : activité XCCM dans mon cours Moodle
Actions : j’ouvre l’activité et un message de session s’affiche
Attendu : l’éditeur du cours
Obtenu : message d’erreur »

Plus votre description est précise, plus nous pourrons vous aider rapidement.`,
    },
    compatibilite: {
      title: 'Navigateurs et appareils',
      content: `Navigateurs recommandés
• Google Chrome (recommandé)
• Microsoft Edge
• Mozilla Firefox
• Safari (versions récentes)

Pour bien travailler
• JavaScript activé (réglage par défaut des navigateurs modernes)
• Autoriser le site à mémoriser votre connexion
• Un écran assez large pour voir la table des matières et le panneau d’outils en même temps

Dans Moodle
• L’éditeur s’affiche dans la page du cours : une hauteur confortable est recommandée
• Utilisez de préférence une connexion sécurisée (cadenas dans la barre d’adresse)

Non supporté
• Internet Explorer et navigateurs très anciens`,
    },
    api: {
      title: 'Connecter XCCM à d’autres outils',
      content: `XCCM 2 peut s’ouvrir depuis d’autres plateformes pédagogiques, en particulier Moodle.

Pour les enseignants
• Demandez à votre administrateur d’activer l’activité XCCM 2 dans Moodle
• Ajoutez ensuite l’activité dans votre cours et indiquez le nom du projet
• Vos étudiants ouvrent l’éditeur directement dans Moodle

Pour les établissements
• L’administrateur configure une seule fois le lien entre Moodle et XCCM (adresse du service et clé secrète partagée)
• Aucune installation n’est demandée aux enseignants au quotidien

Si vous développez votre propre outil
• Un kit d’intégration permet d’afficher l’éditeur dans une autre application
• Contactez l’équipe via le formulaire pour obtenir les informations d’intégration adaptées à votre cas`,
    },
    'moodle-admin': {
      title: 'Configurer Moodle (administrateurs)',
      content: `Installation (une fois)
1. Installez le plugin d’activité XCCM 2 dans Moodle
2. Dans les réglages du plugin, renseignez :
   • l’adresse du site XCCM fournie par votre équipe technique
   • la clé secrète partagée (la même que côté XCCM)
3. Enregistrez

Pour les enseignants
Ils ajoutent une activité « XCCM 2 » dans un cours, indiquent le nom du projet et, si besoin, une hauteur d’affichage confortable.

Vérifications rapides
• Ouvrir l’activité affiche l’éditeur sans message d’erreur
• Au premier accès, le projet apparaît pour l’utilisateur
• En cas d’échec de connexion, vérifiez que l’adresse du site et la clé secrète sont identiques des deux côtés

En cas de doute, contactez l’équipe XCCM via le formulaire de support.`,
    },
  },
};

const en: HelpContentMap = {
  documentation: {
    intro: {
      title: 'What is XCCM 2?',
      content: `XCCM 2 helps you build structured courses, collaborate with other authors, and share them with your learners — on the platform itself or from Moodle.

With XCCM 2, you can:
• Design a course in Parts, Chapters, Paragraphs and Notions
• Write in a rich text editor (formatting, images, formulas)
• Work with several people at the same time on the same project
• Get help from the AI assistant to write content or guide learners
• Run classes (announcements, assignments, exercises)
• Publish content to the library or reuse it through the marketplace
• Open the editor from a Moodle activity, without leaving your course

Your projects remain your authoring space. Classes, the library and Moodle are how you deliver the content to learners.`,
    },
    demarrage: {
      title: 'Getting started',
      content: `1. Create your account
Click “Register”, enter your email, your name and a password, then confirm. You can then sign in with “Login”.

2. Create a project
Once signed in, you land on the list of your projects. Click “New project”, give it a clear name (for example the course title), then open it.

3. Build the course outline
On the left, the table of contents lets you add Parts, then Chapters, Paragraphs and Notions. Click a notion to write in the central area.

4. Explore the right-hand panel
It contains file import, the marketplace, your vault, the AI assistant, comments, exercises, project settings and a tutorial.

5. Save and check the result
Use the “Save” button (or the keyboard shortcut shown in the editor). “Preview” shows what readers will see. “Share” invites co-authors.

Tip: the first time, a short guided tour introduces the editor.`,
    },
    fonctionnalites: {
      title: 'What XCCM 2 offers',
      content: `Course editor
• Four-level outline: Part, Chapter, Paragraph, Notion
• Text formatting, lists, images, formulas
• Zen mode to write without distractions
• Document import (PDF, Word), automatically split into a course outline
• Undo / redo for changes to the structure

Teamwork
• Invite co-authors by email
• See who is online at the same time as you
• Comments on the project
• Changes visible live

AI assistant
• Help with writing and rephrasing in the editor
• For learners: guiding questions (Socratic method), without handing over the answer

Classes
• Create a class and invite learners with a code
• Announcements, assignments (text or file), submission tracking
• Link a project to a class and update it for learners
• Exercises linked to notions (multiple choice, open questions, etc.)
• Progress statistics

Library and sharing
• Publish a course that others can read
• Share or reuse content blocks in the marketplace
• Keep your favorite items in the vault

Moodle
• XCCM 2 activity in a Moodle course
• Automatic sign-in: the editor opens inside the Moodle page
• The project is prepared for you the first time you open it`,
    },
    interface: {
      title: 'The editing screen',
      content: `When you open a project, the screen is split into three areas.

Left — Table of contents
• The full outline of your course
• Add, rename, reorder or move items
• On mobile, open it with the menu button

Center — Writing area
• At the top: project name, where you are in the outline, colleagues online, Save button
• Formatting toolbar and Zen mode
• Text area for the selected notion (or part introduction)

Right — Tools
• Import a file
• Marketplace
• Vault
• AI assistant
• Comments
• Project information
• Settings
• Exercises
• Tutorial

If you work from Moodle, some buttons that are not useful in that context (back to the project list, external preview, web sharing) are hidden so that you stay in your Moodle activity.`,
    },
    structure: {
      title: 'How a course is organized',
      content: `Every project follows the same outline:

Part
  └─ Chapter
       └─ Paragraph
            └─ Notion  ← this is where you write the main content

Key points
• A Part can also have a short introduction
• Exercises are attached to the notion you have selected
• The project name must be unique among your projects (a few characters minimum, no unusual symbols)

Naming tips
• Parts: broad themes (“Linear algebra”)
• Chapters: sequences (“Matrices and determinants”)
• Notions: one precise objective (“Compute a 2×2 determinant”)`,
    },
    collaboration: {
      title: 'Working together',
      content: `Invite someone
1. Open the project
2. Click “Share”
3. Enter the person’s email
4. They receive an invitation to accept

While you work
• The avatars of people online appear at the top of the editor
• Changes to the outline are updated for everyone
• Comments let you discuss without leaving the page

Roles
• The owner manages the project, invitations and deletion
• Invited co-authors can contribute according to the rights they were given

If the live connection drops, an indicator appears at the top of the screen: you can reconnect from there.`,
    },
    ia: {
      title: 'The AI assistant',
      content: `In the editor
Open the AI panel on the right (sparkles icon). The assistant uses the current notion to help you:
• Write or rephrase a passage
• Clarify an explanation
• Structure an idea

For learners
In the reading path, the AI help asks questions to make learners think, rather than giving the full answer. It knows the content of the notion on screen.

Tips
• Select the right notion first
• Always review what the AI suggests before saving or publishing
• The AI is an assistant, not an author in your place`,
    },
    classes: {
      title: 'Classes and learners',
      content: `Projects and classes, two different uses
• The project: you create and edit the course
• The class: you deliver it to learners, with announcements and assignments

Create a class
1. Go to “Classes”, then “New class”
2. Give it a name and note the invitation code
3. Send this code to your learners: they enter it in “Join a class”

Add a course to the class
Link one of your projects to the class, then synchronize so that learners see the latest version.

Assignments
Create an assignment with a text answer or a file upload, with a due date if needed. Track submissions in the dedicated tab.

Exercises in the course
In the editor, “Exercises” panel: create activities linked to a notion. Learners find them in their reading path.`,
    },
    moodle: {
      title: 'Using XCCM 2 in Moodle',
      content: `If your institution has installed the XCCM 2 activity in Moodle, you can edit a course without leaving Moodle.

For the teacher in Moodle
1. In a Moodle course, add an “XCCM 2” activity
2. Enter the project name (the one that will appear in XCCM)
3. Save the activity

For the user who opens the activity
• You are recognized automatically (no need to sign in again by hand)
• The XCCM editor is displayed inside the Moodle page
• On first access, the project is created for you if it did not exist yet
• You stay in Moodle for the whole editing session

If a session error message appears
Simply reload the activity from Moodle (course menu) to get a new connection.

Good to know
The account used from Moodle is linked to your Moodle email address. It is not necessarily the same account as the one created by hand on the XCCM site, unless you use the same email.`,
    },
    publication: {
      title: 'Publish and share',
      content: `Preview
The “Preview” button shows the course as a reader will see it.

Library
You can publish a document so that it can be read according to the visibility options you choose.

Marketplace
Share part of your course (a content block) to reuse it later, or import blocks offered by other authors from the Marketplace panel.

Export
Export your project (for example as PDF) from the export options available in the editor.

For a class
Prefer linking the project to the class and synchronizing, rather than only sharing a public link.`,
    },
    shortcuts: {
      title: 'Useful keyboard shortcuts',
      content: `In the editor
• Save: Ctrl + S (Cmd + S on Mac)
• Bold / Italic / Underline: Ctrl + B / I / U
• Zen mode: Alt + Z
• Close a menu or a window: Esc

The preview and back-to-project-list shortcuts do not apply when you work from Moodle (so that you stay in the activity).`,
    },
    'slash-commands': {
      title: 'The “/” menu while writing',
      content: `In the writing area, type the / character to open a quick-action menu, for example to:
• create a part, a chapter, a paragraph or a notion
• insert an image
• open the AI assistant
• add a formula or a note

For a large course, it is often easier to build the outline from the table of contents on the left.`,
    },
  },

  faq: {
    compte: {
      title: 'Account and sign-in',
      content: `Q: How do I create an account?
A: Click “Register”, fill in the form, then sign in with “Login”.

Q: I forgot my password
A: On the sign-in page, use “Forgot password?”. An email will tell you what to do.

Q: Where do I edit my profile?
A: In “Account” or “Settings” (name, photo, preferences).

Q: Are Moodle and the XCCM site the same account?
A: Moodle opens XCCM with the email of your Moodle account. If you registered by hand with another email, they are two different accounts.`,
    },
    editeur: {
      title: 'Editor and projects',
      content: `Q: How many projects can I have?
A: As many as you like. Each project must have a different name among yours.

Q: “Unable to retrieve the project” message
A: Either the project does not exist yet for your account, or your session has expired. From Moodle, reload the activity. From the site, create the project in your list or check its name.

Q: Do I have to save by hand?
A: Yes, use the “Save” button. Do not close the page while there are unsaved changes (shown at the top of the editor).

Q: Can I work offline?
A: No, an internet connection is required.`,
    },
    classes: {
      title: 'Classes and learners',
      content: `Q: How does a learner join my class?
A: Give them the invitation code. They enter it in “Classes”, then “Join”.

Q: Can learners see my drafts?
A: No. They only see what is linked and synchronized in the class.

Q: I changed my course, but learners see nothing new
A: Open the class and synchronize the linked project.`,
    },
    moodle: {
      title: 'Moodle',
      content: `Q: Invalid session message in Moodle
A: Reopen the activity from the Moodle course to sign in again automatically.

Q: The project is empty on first access
A: This is normal: XCCM prepares the project for you. Check the project name in the Moodle activity settings.

Q: I end up on the project list inside Moodle
A: Reload the Moodle activity. The editor should stay displayed in the course page.

Q: Who sets up the link between Moodle and XCCM?
A: Your institution’s Moodle administrator, in the plugin settings.`,
    },
    problemes: {
      title: 'Common issues',
      content: `Q: The editor no longer responds
A: Refresh the page, then save again.

Q: The page keeps loading
A: Sign out, then sign in again. If the problem persists, report it through the contact form.

Q: The preview does not match what I wrote
A: Save first, then reopen the preview.

Q: A document import is incomplete
A: Check the format (PDF or Word) and the size. Try again, or split the document into several files.`,
    },
    securite: {
      title: 'Privacy',
      content: `Q: Who can see my unpublished projects?
A: Only you and the people you have invited.

Q: Are my exchanges protected?
A: Yes, the connection to the site uses a secure link (padlock in the browser).

Q: Can I delete my account?
A: Yes, contact us through the form on this page (you must be signed in).`,
    },
  },

  guide: {
    'premier-projet': {
      title: 'Create your first project',
      content: `1. Sign in
2. In the list of your projects, click “New project”
3. Give it a clear name (e.g. “Calculus 1 — semester A”)
4. Add a Part and a Notion in the table of contents
5. Write the content of the notion
6. Click “Save”
7. Open “Preview” to check the result
8. (Optional) Invite a colleague with “Share”

Start with a small outline before writing the whole course at once.`,
    },
    structuration: {
      title: 'Structure a course well',
      content: `A simple method
1. Split the syllabus into Parts (large modules)
2. Each Part: a few Chapters
3. Each Chapter: thematic Paragraphs
4. Each Paragraph: short Notions (one clear idea per notion)

Avoid
• A single, very long notion
• Vague titles (“Continued”, “Continued 2”)
• Mixing theory and exercises without separating them

Exercises
Attach each exercise to the notion it covers (“Exercises” panel), so that the learners’ path stays logical.`,
    },
    exercices: {
      title: 'Add exercises',
      content: `1. Select a notion in the table of contents
2. Open the “Exercises” panel on the right
3. Create an exercise (multiple choice, open question, etc.)
4. Save the project

Learners come across these exercises in their reading path or in the class, depending on how the course is delivered.`,
    },
    'classes-guide': {
      title: 'Run a class',
      content: `1. Create the class and share the invitation code
2. Link a project that is already well advanced
3. Synchronize after each important update
4. Post announcements for deadlines
5. Create assignments with a due date
6. Check the statistics to spot difficult notions

Keep in mind: the project is your workshop; the class is what learners see after synchronization.`,
    },
    collaboration: {
      title: 'Teamwork',
      content: `• One owner per project, invited co-authors
• Share out the Parts between you to limit conflicts
• Use comments for reviews
• Agree on titles before writing
• Review the preview together before publishing or synchronizing a class`,
    },
    'bonnes-pratiques': {
      title: 'Best practices',
      content: `• One notion = one clear learning objective
• Alternate short explanations and exercises
• Always review the text suggested by the AI
• If you use Moodle, test the activity with a learner account
• Choose stable project names: they are also used in Moodle`,
    },
  },

  support: {
    contact: {
      title: 'Contact us',
      isForm: true,
    },
    'bug-report': {
      title: 'Report a problem',
      content: `Use the contact form and include:

• Your browser (Chrome, Firefox, Edge, Safari…)
• Your computer (Windows, Mac, Linux…) or phone
• Where the problem appears (project list, editor, class, Moodle activity…)
• What you did just before
• The error message shown, if any
• A screenshot if possible

Example
“Browser: Firefox, Windows
Where: XCCM activity in my Moodle course
Actions: I open the activity and a session message appears
Expected: the course editor
Got: an error message”

The more precise your description, the faster we can help you.`,
    },
    compatibilite: {
      title: 'Browsers and devices',
      content: `Recommended browsers
• Google Chrome (recommended)
• Microsoft Edge
• Mozilla Firefox
• Safari (recent versions)

To work comfortably
• JavaScript enabled (the default setting in modern browsers)
• Allow the site to remember your sign-in
• A screen wide enough to see the table of contents and the tools panel at the same time

In Moodle
• The editor is displayed inside the course page: a comfortable height is recommended
• Preferably use a secure connection (padlock in the address bar)

Not supported
• Internet Explorer and very old browsers`,
    },
    api: {
      title: 'Connect XCCM to other tools',
      content: `XCCM 2 can be opened from other learning platforms, in particular Moodle.

For teachers
• Ask your administrator to enable the XCCM 2 activity in Moodle
• Then add the activity to your course and enter the project name
• Your students open the editor directly in Moodle

For institutions
• The administrator sets up the link between Moodle and XCCM once (service address and shared secret key)
• Teachers have nothing to install in their daily work

If you are building your own tool
• An integration kit lets you display the editor in another application
• Contact the team through the form to get integration details suited to your case`,
    },
    'moodle-admin': {
      title: 'Set up Moodle (administrators)',
      content: `Installation (once)
1. Install the XCCM 2 activity plugin in Moodle
2. In the plugin settings, enter:
   • the XCCM site address provided by your technical team
   • the shared secret key (the same as on the XCCM side)
3. Save

For teachers
They add an “XCCM 2” activity to a course, enter the project name and, if needed, a comfortable display height.

Quick checks
• Opening the activity shows the editor without an error message
• On first access, the project appears for the user
• If the connection fails, check that the site address and the secret key are identical on both sides

If in doubt, contact the XCCM team through the support form.`,
    },
  },
};

export function getHelpContent(locale: string): HelpContentMap {
  return locale.startsWith('en') ? en : fr;
}

/** Ordre et ids des sous-sections (titres i18n dans messages/*.json). */
export const HELP_SECTION_IDS = {
  documentation: [
    'intro',
    'demarrage',
    'fonctionnalites',
    'interface',
    'structure',
    'collaboration',
    'ia',
    'classes',
    'moodle',
    'publication',
    'shortcuts',
    'slash-commands',
  ],
  faq: ['compte', 'editeur', 'classes', 'moodle', 'problemes', 'securite'],
  guide: [
    'premier-projet',
    'structuration',
    'exercices',
    'classes-guide',
    'collaboration',
    'bonnes-pratiques',
  ],
  support: ['contact', 'bug-report', 'compatibilite', 'api', 'moodle-admin'],
} as const;
