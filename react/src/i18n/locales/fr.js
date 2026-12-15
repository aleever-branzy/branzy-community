export const fr = {
  desktopUpdate: {
    available: "La version {{version}} est disponible",
    downloading: "Téléchargement de la mise à jour… {{percent}} %",
    ready: "La version {{version}} est prête à être installée",
    error: "Impossible de télécharger la mise à jour",
    afterCall: "Vous pourrez mettre à jour après l’appel",
    restart: "Redémarrer",
  },
  repeats: {
    tab: "Répétitions", projected: "Répétition à venir", loading: "Chargement…", loadError: "Impossible de charger les répétitions", retry: "Réessayer",
    noDue: "Sans échéance", completedOn: "Terminée le {{date}}", more: "Voir les précédentes",
    status: { cancelled: "Annulée", inProgress: "En cours", done: "Terminée", onTime: "Terminée à temps", late: "Terminée en retard" },
  },
  requestForms: {"formsTitle": "Formulaires de demande", "title": "Demandes", "create": "Nouveau formulaire de demande", "hint": "Les collègues remplissent une demande, elle passe la validation puis devient une tâche.", "empty": "Aucun formulaire de demande pour l’instant.", "noProject": "Aucun projet choisi", "enabled": "Accepte les demandes", "disabled": "Désactivé", "name": "Nom du formulaire", "description": "À quoi sert ce formulaire", "taskSection": "Où va la tâche", "project": "Projet", "chooseProject": "Choisissez un projet", "column": "Colonne", "firstColumn": "Première colonne", "questions": "Questions", "questionText": "Question", "route": "Approbation", "routeHint": "Les étapes se suivent. Sans étape, la demande devient aussitôt une tâche.", "executors": "Qui réalise la tâche", "executorsHint": "Ces personnes sont ajoutées à la tâche une fois la demande approuvée.", "addAssignee": "Ajouter une personne", "responsible": "Responsable", "noResponsible": "Non choisi", "delete": "Supprimer", "types": {"list": "Liste", "number": "Nombre", "text": "Texte"}, "targets": {"priority": "Priorité"}, "errors": {"generic": "Une erreur s’est produite. Réessayez.", "bad_name": "Saisissez le nom du formulaire.", "bad_description": "La description est trop longue.", "bad_project": "Choisissez un projet pour les tâches.", "bad_column": "Choisissez une autre colonne.", "project_access_denied": "Vous ne pouvez pas créer de tâches dans ce projet.", "access_denied": "Seuls les administrateurs de l’entreprise peuvent modifier les formulaires de demande.", "bad_label": "Chaque question doit avoir un texte.", "bad_options": "Remplissez les options : aucune vide ni en double.", "bad_questions": "Vérifiez les questions.", "no_executors": "Choisissez qui réalisera la tâche.", "unknown_user": "Une personne des réglages de la demande n'est plus dans l'entreprise.", "unknown_team": "L’une des équipes n’existe plus.", "bad_responsible": "Le responsable doit faire partie des personnes assignées.", "too_many_executors": "Trop de personnes assignées.", "too_many_members": "Trop de personnes dans une étape.", "too_many_forms": "L’entreprise a trop de formulaires de demande.", "not_found": "La demande n'est plus disponible.", "no_questions": "Ajoutez au moins une question.", "too_deep": "L'arbre est trop profond.", "bad_term": "Choisissez un autre délai."}, "cancel": "Annuler", "confirmDelete": "Supprimer ? Cliquez à nouveau", "multiple": "Autoriser plusieurs valeurs", "removeOption": "Retirer l'option", "optionName": "Nom de l'option", "addOption": "Ajouter une option", "newQuestion": "Nouvelle question", "deleteForm": "Supprimer le formulaire", "answerType": "Type de réponse", "steps": {"form": "Formulaire", "questions": "Questions", "task": "Tâche", "approval": "Validation", "activate": "Activation"}, "start": "Départ", "followUp": "Ajouter une question complémentaire", "numberHint": "La réponse est un nombre entier.", "textHint": "La réponse est un texte libre.", "next": "Suivant", "back": "Retour", "done": "Terminé", "addTeam": "Ajouter une équipe", "activateTitle": "Activer le formulaire", "activateHint": "Une fois activé, vos collègues pourront envoyer des demandes avec ce formulaire.", "views": {"new": "Nouvelle demande", "mine": "Mes demandes", "incoming": "Reçues"}, "status": {"draft": "Brouillon", "on_approval": "En validation", "approved": "Validée", "rejected": "Non validée", "withdrawn": "Retirée"}, "choose": "Choisir…", "submit": "Envoyer la demande", "saveAnswers": "Enregistrer les réponses", "editAnswers": "Modifier les réponses", "noAvailable": "Aucune demande disponible pour l'instant. Un administrateur les active dans Company → Formulaires de demande.", "noRequests": "Aucune demande pour l'instant.", "projectUnavailable": "La tâche n'a pas été créée : le projet de cette demande n'est pas disponible.", "requestErrors": {"form_unavailable": "Cette demande n'est plus acceptée.", "form_broken": "La demande est mal configurée. Les administrateurs ont été prévenus.", "answer_required": "Répondez à toutes les questions.", "bad_answer": "La demande a changé. Vérifiez vos réponses.", "not_editable": "Cette demande ne peut plus être modifiée.", "not_submittable": "Cette demande a déjà été envoyée.", "not_found": "La demande n'est pas disponible."}, "term": "Délai", "noTerm": "Sans délai", "progress": {"title": "Suivi de la tâche", "due": "Échéance : {{date}}", "noDue": "Sans échéance", "overdue": "En retard, jours : {{count}}", "done": "Terminée le {{date}}", "deleted": "La tâche a été supprimée."}, "search": "Rechercher des demandes", "nothingFound": "Aucun résultat.", "formsSearch": "Rechercher des formulaires"},
  approvals: {"cancel": "Annuler", "loading": "Chargement…", "tab": "Validation", "open": "Ouvrir", "you": "Vous", "stage": "Étape {{number}}", "round": "Tour {{number}}", "decision": {"approved": "Validé", "rejected": "Non validé", "auto": "Validé par défaut", "autoRejected": "Non validé (délai dépassé)", "yourTurn": "Votre décision est attendue", "waiting": "En attente"}, "stageState": {"approved": "Franchie", "rejected": "Refusée", "activeUntil": "Jusqu'au {{date}}", "waiting": "Après l'étape {{number}}"}, "panel": {"active": "En validation", "approved": "Validé", "rejected": "Non validé", "dueToday": "Échéance aujourd'hui", "startedBy": "Lancée par {{name}}", "taskChanged": "La tâche a été modifiée depuis l'envoi.", "comments": "Commentaires", "decisionPlaceholder": "Commentaire sur votre décision…", "approve": "Valider", "reject": "Ne pas valider", "withdraw": "Retirer", "withdrawText": "L’approbation s’arrêtera et les personnes du circuit perdront l’accès à la tâche. Le circuit est conservé : vous pouvez le modifier et le renvoyer.", "resend": "Renvoyer", "newRoute": "Nouveau circuit", "sharedForApproval": "Cette tâche vous est partagée pour validation.", "daysLeft_one": "{{count}} jour restant", "daysLeft_other": "{{count}} jours restants", "withdrawn": "Retirée"}, "delegate": {"title": "Ajouter un approbateur", "submit": "Ajouter"}, "send": {"title": "Envoyer en validation", "submit": "Envoyer", "hint": "Les étapes se suivent, les personnes d’une étape approuvent en parallèle. Les personnes ajoutées sous un approbateur donnent leur avis, la décision reste à l’approbateur. Sans réponse dans le délai, c’est approuvé.", "term": "Délai", "removeStage": "Supprimer l'étape", "addStage": "Ajouter une étape", "notePlaceholder": "Ce qu'il faut valider…", "workingDays_one": "{{count}} jour ouvré", "workingDays_other": "{{count}} jours ouvrés", "total_one": "Total : {{count}} jour ouvré", "total_other": "Total : {{count}} jours ouvrés", "withdrawnHint": "La demande d’approbation est retirée. Modifiez le circuit et renvoyez-le."}, "picker": {"addPerson": "Ajouter une personne…", "remove": "Retirer", "done": "Terminé", "groupName": "Nom du groupe", "companyWide": "Disponible pour toute l'entreprise", "deleteGroup": "Supprimer le groupe", "confirmDelete": "Cliquez à nouveau pour supprimer le groupe", "editGroup": "Modifier le groupe", "nothing": "Aucun résultat"}, "errors": {"generic": "Une erreur s'est produite. Réessayez.", "already_active": "Cette tâche est déjà en validation.", "access_denied": "Vous n'avez pas l'autorisation.", "unknown_user": "L'une de ces personnes ne peut pas être ajoutée : elle n'est ni dans le projet ni dans votre entreprise.", "unknown_group": "Le groupe n'est plus disponible.", "empty_stage": "Chaque étape doit compter au moins une personne.", "too_many_members": "Trop de personnes dans une étape.", "too_many_groups": "Vous avez trop de groupes.", "bad_name": "Saisissez un nom de groupe.", "no_company": "Vous ne faites partie d'aucune entreprise.", "not_your_turn": "Votre décision n'est plus attendue.", "not_active": "La validation est déjà close.", "already_decided": "Vous avez déjà décidé.", "already_in_stage": "Ces personnes sont déjà dans l'étape.", "too_deep": "Impossible de transmettre davantage.", "not_rejected": "Seule une validation refusée peut être renvoyée."}, "list": {"title": "Approbations", "pending": "En attente de moi", "mine": "Lancées par moi", "done": "Terminées", "all": "Toutes les approbations", "withdrawn": "Retirée", "emptyPending": "Rien n’attend votre décision.", "emptyMine": "Envoyez une tâche en approbation depuis son menu.", "emptyDone": "Aucune approbation terminée pour l’instant."}, "groups": {"apply": "Appliquer un groupe", "save": "Enregistrer comme groupe", "update": "Mettre à jour le groupe", "empty": "Aucun groupe enregistré", "summary": "Étapes : {{stages}} · personnes : {{people}}"}, "assignments": {"title": "Missions", "routeHint": "Les personnes à qui vous confiez des tâches sont dans le circuit. Changez-les d’étape si l’ordre compte.", "missing": "Ne décident pas dans le circuit : {{names}}. Leurs missions restent en brouillon.", "send": "Envoyer aux destinataires", "sent": "Envoyé", "returned": "Renvoyé", "return": "Renvoyer", "returnTitle": "Renvoyer avec un commentaire", "returnPlaceholder": "Qu’est-ce qui ne convient pas…", "after": "Après : {{names}}", "accept": "Accepter", "acceptTitle": "Placer sur votre tableau", "project": "Projet", "noProjects": "Aucun projet où placer la tâche. Créez-en un d’abord.", "accepted": "Acceptée"}},
  phases: { all: "Toutes les phases", none: "Sans phase", allShort: "Toutes", completed: "Terminées", create: "Nouvelle phase", name: "Nom", description: "Description", start: "Début", end: "Fin", badDates: "Le début ne peut pas être après la fin", color: "Couleur", delete: "Supprimer la phase", deleteConfirm: "Supprimer ? Les tâches restent", saveError: "Impossible d’enregistrer la phase", assign: "Définir la phase", assignError: "Impossible de changer la phase", field: "Phase", edit: "Modifier", complete: "Terminer la phase", reopen: "Rouvrir la phase", archive: "Archiver", archived: "Archivée", done: "Terminée", progress: "Progression", namePlaceholder: "Nom de la phase", createFor: "Créer la phase « {{name}} »", ready: "Terminé" },
  chatEmptyPrompt: "Lancez une discussion avec votre équipe",
  agentChatEmpty: "Travaillez sur cette tâche avec {{name}}",
  agentDockTask: "Tâche",
  agentDockProject: "Projet",
  agentDockNoContext: "Aucun contexte",
  agentDockOpen: "Discuter avec {{name}}",
  agentDockClose: "Fermer le chat",
  agentDockToTab: "Afficher dans un onglet de la tâche",
  agentDockFloat: "Ouvrir dans une fenêtre flottante",
  agentDockConnectMcp: "Connecter Branzy MCP",
  agentMcpChecking: "Vérification de Branzy MCP…",
  agentMcpOk: "Branzy MCP est connecté",
  agentMcpMissing: "Branzy MCP n’est pas ajouté",
  agentMcpAuth: "Branzy MCP demande une connexion",
  agentMcpFailed: "Branzy MCP ne répond pas",
  agentMcpUnknown: "Impossible de vérifier Branzy MCP",
  agentMcpStepsClaude: "Exécutez cette commande dans le terminal, puis lancez claude, tapez /mcp et connectez-vous à Branzy. Cliquez ensuite sur Actualiser.",
  agentMcpStepsCodex: "Exécutez ces commandes dans le terminal, connectez-vous à Branzy dans le navigateur, puis cliquez sur Actualiser.",
  agentMcpRefresh: "Actualiser",
  agentMcpGuide: "Instructions Branzy MCP",
  agentBridgeDownload: "Télécharger Branzy",
  agentBridgeStepCli: "Vérifiez que Codex ou Claude Code est installé sur votre ordinateur.",
  agentBridgeStepInstall: "Installez l’application Branzy et ouvrez-la.",
  agentBridgeStepRefresh: "Cliquez sur « Actualiser ».",
  agentDockConnect: "Connecter un agent",
  agentDockNotConnected: "Non connecté",
  agentDockSettings: "Réglages de l’agent",
  agentDockBack: "Retour",
  agentDockConnector: "Connecteur",
  agentDockConnectTitle: "Travaillez avec un agent IA dans Branzy",
  agentDockConnectText: "Activez Branzy Bridge, choisissez Claude Code ou Codex et connectez Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Choisissez l’avatar de l’agent",
  agentAvatarText: "Il se trouve dans la colonne de gauche et ouvre cette fenêtre.",
  agentAvatarRobot: "Robot",
  agentAvatarOwl: "Hibou",
  agentAvatarCube: "Cube",
  agentBridgeConnected: "Branzy Bridge est connecté",
  agentGeneralChatEmpty: "Interrogez {{name}} sur votre travail",
  agentUserTools: "Mes outils Claude",
  agentUserToolsDescription: "Vos skills, connecteurs et Chrome. Les réponses consomment plus de votre quota.",
  projectsPage: { title: "Projets", loading: "Chargement des projets…", error: "Impossible de charger les projets.", retry: "Réessayer", empty: "Aucun projet pour le moment.", unnamed: "Projet sans titre", settings: "Paramètres du projet", settingsFor: "Paramètres de {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Paramètres",
        "ariaNav": "Sections des paramètres",
        "tabs": {
          "profile": "Profil",
          "notifications": "Notifications",
          "feedback": "Commentaires",
          "legal": "Mentions légales",
          "subscription": "Abonnement"
        }
      },
      "actions": {
        "saveProfile": "Enregistrer le profil"
      },
      "errors": {
        "namePartsRequired": "Indiquez votre prénom et votre nom",
        "aboutMeTooLong": "La description ne doit pas dépasser 2 000 caractères",
        "profileSaveFailed": "Impossible d’enregistrer le profil",
        "passwordChangeFailed": "Erreur lors du changement de mot de passe",
        "passwordsNotMatch": "Les mots de passe ne correspondent pas"
      },
      "notifications": {
        "passwordChanged": "Mot de passe modifié"
      },
      "logoutModal": {
        "title": "Se déconnecter ?",
        "description": "Voulez-vous vraiment vous déconnecter ? Vous devrez saisir à nouveau vos identifiants pour vous reconnecter.",
        "cancel": "Annuler",
        "confirm": "Oui, me déconnecter"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Commentaires",
        "description": "Posez une question ou signalez un problème directement à notre support."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Support Branzy",
        "writeButton": "Écrire"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Apparence",
        "subtitle": "Choisissez le thème : clair, sombre ou automatique (selon le système).",
        "system": {
          "aria": "Thème du système",
          "label": "Comme le système",
          "description": "Le thème suit les réglages du système"
        },
        "light": {
          "aria": "Thème clair",
          "label": "Clair",
          "description": "Fond blanc, texte sombre"
        },
        "dark": {
          "aria": "Thème sombre",
          "label": "Sombre",
          "description": "Fond sombre, texte clair"
        }
      },
      "language": {
        "title": "Langue de l’interface",
        "subtitle": "Choisissez la langue utilisée dans Branzy.",
        "option": {
          "ru": "Russe",
          "en": "Anglais"
        }
      },
      "profile": {
        "firstNameLabel": "Prénom",
        "firstNamePlaceholder": "Prénom",
        "secondNameLabel": "Nom",
        "secondNamePlaceholder": "Nom",
        "editProfile": "Modifier le profil",
        "saveProfile": "Enregistrer le profil",
        "aboutMePlaceholder": "Parlez un peu de vous",
        "emailChange": {
          "save": "Enregistrer l’e-mail",
          "edit": "Modifier l’e-mail"
        },
        "emailVerification": {
          "verified": "Confirmé",
          "sentLabel": "E-mail envoyé",
          "action": "Confirmer",
          "loading": "Chargement…",
          "sent": "E-mail avec le code envoyé",
          "error": "Impossible d’envoyer l’e-mail avec le code",
          "codeDescription": "Saisissez le code à 6 chiffres envoyé à {{email}}.",
          "invalidCode": "Code incorrect",
          "cancel": "Annuler"
        }
      },
      "password": {
        "title": "Modification du mot de passe",
        "description": "Pour la sécurité de votre compte, définissez un mot de passe robuste.",
        "newPasswordLabel": "Nouveau mot de passe",
        "repeatPasswordLabel": "Répétez le mot de passe",
        "submitButton": "Changer le mot de passe"
      },
      "account": {
        "title": "Compte",
        "description": "Gestion du compte et suppression.",
        "configure": "Configurer"
      },
      "logout": {
        "title": "Se déconnecter du compte",
        "action": "Se déconnecter"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Avatar de l’utilisateur",
        "preview": "Aperçu"
      },
      "actions": {
        "change": "Changer l’image",
        "save": "Enregistrer"
      },
      "modal": {
        "title": "Choix de l’image",
        "noImage": "Aucune image sélectionnée",
        "selectButton": "Choisir une image"
      },
      "notifications": {
        "uploaded": "Photo de profil mise à jour"
      }
    },
    "legalTab": {
      "header": {
        "title": "Mentions légales",
        "subtitle": "Les documents s’ouvrent dans un nouvel onglet sur branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Politique de confidentialité",
          "description": "Comment nous collectons, utilisons et protégeons vos données personnelles."
        },
        "terms": {
          "title": "Conditions d’utilisation",
          "description": "Règles d’utilisation de la plateforme Branzy."
        },
        "cookies": {
          "title": "Politique d’utilisation des cookies",
          "description": "Quels cookies nous utilisons et pourquoi."
        }
      },
      "analytics": {
        "title": "Cookies analytiques",
        "description": "Ils nous aident à améliorer Branzy grâce aux statistiques d’utilisation (Yandex Metrica, Google Analytics). Vous pouvez les désactiver à tout moment."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Paramètres de notification",
        "subtitle": "Choisissez les canaux par lesquels vous souhaitez recevoir des notifications."
      },
      "errors": {
        "load": "Impossible de charger les paramètres de notification"
      },
      "work": {
        "title": "Notifications de travail",
        "subtitle": "Tâches et réunions.",
        "mail": {
          "label": "Recevoir les notifications de travail par e-mail",
          "description": "Les e-mails sur les tâches arrivent dans votre boîte et ouvrent la bonne page au clic."
        }
      },
      "private": {
        "title": "Notifications personnelles",
        "subtitle": "Messages privés et groupes.",
        "mail": {
          "label": "Recevoir les notifications personnelles par e-mail",
          "description": "Les e-mails sur les messages privés et les groupes arrivent dans votre boîte et ouvrent la bonne page au clic."
        }
      },
      "sound": {
        "title": "Son",
        "subtitle": "Signaux sonores à l’envoi et à la réception de messages dans ce navigateur.",
        "label": "Notifications sonores",
        "description": "Jouer un son à chaque nouveau message."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Intégrations",
        "subtitle": "Connexions personnelles de votre compte à des services externes."
      },
      "states": {
        "loading": "Chargement…",
        "empty": "Aucune intégration personnelle active pour l’instant.",
        "active": "Actif"
      },
      "actions": {
        "add": "Connecter d’autres services dans Extensions",
        "disconnect": "Déconnecter"
      },
      "notifications": {
        "disconnected": "Intégration déconnectée"
      },
      "errors": {
        "disconnect": "Impossible de déconnecter l’intégration"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Gestion des abonnements",
        "subtitle": "Choisissez un forfait personnel ou d’équipe et gérez vos licences achetées."
      },
      "tabs": {
        "my": "Mon abonnement",
        "team": "Licences d’équipe"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Retour"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Vers l’abonnement"
      },
      "states": {
        "loading": "Chargement de l’entreprise…",
        "error": "Entreprise indisponible"
      },
      "name": {
        "title": "Nom",
        "description": "Nom sous lequel l’entreprise apparaît dans l’abonnement.",
        "label": "Nom de l’entreprise",
        "save": "Enregistrer"
      },
      "admins": {
        "title": "Responsables de l’abonnement",
        "hint": "Ils ajoutent et retirent des personnes de l’abonnement et désignent d’autres responsables. Il doit en rester au moins un.",
        "grant": "Désigner",
        "revoke": "Retirer"
      },
      "tokens": {
        "title": "Jetons",
        "hint": "Les jetons permettent au système RH de l’entreprise de créer et de bloquer automatiquement les comptes des employés.",
        "add": "Ajouter",
        "empty": "Aucun jeton pour l’instant",
        "issued": "Créé",
        "lastUsed": "Utilisé",
        "neverUsed": "pas encore utilisé",
        "reissue": "Régénérer",
        "revoke": "Révoquer",
        "types": {
          "scim": "Jeton SCIM"
        }
      },
      "reveal": {
        "title": "Jeton SCIM créé",
        "close": "Terminé",
        "warning": "Le jeton n’est affiché qu’une seule fois. Copiez-le maintenant et collez-le dans les paramètres d’Entra ID ou d’Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Annuler",
        "reissueTitle": "Régénérer le jeton ?",
        "revokeTitle": "Révoquer le jeton ?",
        "reissueText": "L’ancien jeton cessera de fonctionner immédiatement. Il faudra coller le nouveau dans le système RH.",
        "revokeText": "Le système RH ne pourra plus créer ni bloquer de comptes tant que vous n’aurez pas créé un nouveau jeton."
      },
      "notifications": {
        "renamed": "Nom enregistré",
        "tokenRevoked": "Jeton révoqué"
      },
      "errors": {
        "rename": "Impossible d’enregistrer le nom",
        "admin": "Impossible de modifier les responsables",
        "tokenCreate": "Impossible de créer le jeton",
        "tokenRevoke": "Impossible de révoquer le jeton"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Comment s’appelle votre entreprise ?",
        "hint": "L’abonnement sera souscrit au nom de l’entreprise, afin que vous puissiez le gérer avec votre équipe."
      },
      "fields": {
        "companyNamePlaceholder": "Nom de l’entreprise"
      },
      "summary": {
        "plan": "Pro pour {{count}} utilisateurs",
        "periodYear": "par an",
        "periodMonth": "par mois"
      },
      "states": {
        "loading": "Chargement du forfait…",
        "planMissing": "Forfait introuvable. Choisissez-le à nouveau."
      },
      "actions": {
        "toPlans": "Vers les forfaits",
        "continue": "Passer au paiement"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licence activée"
      },
      "errors": {
        "unavailable": "Le paiement est indisponible pour le moment. Réessayez plus tard.",
        "purchase": "Impossible d’activer la licence"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Entreprise",
        "manage": "Paramètres de l’entreprise"
      },
      "header": {
        "title": "Abonnement",
        "subtitle": "Licences, membres et renouvellement"
      },
      "states": {
        "loading": "Chargement de vos abonnements…",
        "loadingMembers": "Chargement des membres…",
        "empty": "Vous n’avez pas encore d’abonnement actif."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Forfait Pro",
        "seatSummary": "Places",
        "totalSlots": "Nombre total de places",
        "seatsInUse": "Places occupées : {{count}}",
        "personal": "Personal Pro",
        "billingYear": "annuel",
        "billingMonth": "mensuel",
        "pricePerYear": "/ an",
        "pricePerMonth": "/ mois",
        "seats": "{{count}} places",
        "periodEnds": "Payé jusqu’au : {{date}}",
        "paidThrough": "Payé jusqu’au",
        "availableSlots": "Places libres",
        "occupiedSeats": "{{used}}/{{total}} places"
      },
      "status": {
        "pending": "En attente de paiement",
        "active": "Active",
        "pastDue": "Paiement requis",
        "cancelAtPeriodEnd": "Renouvellement désactivé",
        "expired": "Expirée",
        "canceled": "Annulée"
      },
      "actions": {
        "updating": "Mise à jour…",
        "resumeRenewal": "Activer le renouvellement automatique",
        "cancelRenewal": "Désactiver l’abonnement",
        "cancelHint": "L’accès est conservé jusqu’à la fin de la période payée",
        "buyLicense": "Acheter une licence",
        "buyAnotherPackage": "Acheter un autre forfait",
        "paymentHistory": "Historique des paiements",
        "modifySubscription": "Modifier l’abonnement",
        "choosePlan": "Choisir une licence",
        "addMember": "Ajouter un membre",
        "add": "Ajouter",
        "removeMember": "Retirer de l’abonnement",
        "closePicker": "Fermer"
      },
      "notifications": {
        "renewalResumed": "Renouvellement automatique activé",
        "renewalCanceled": "Renouvellement automatique désactivé",
        "subscriptionModified": "Abonnement modifié",
        "memberAdded": "Membre ajouté à l’abonnement",
        "memberRemoved": "Membre retiré de l’abonnement"
      },
      "errors": {
        "renewal": "Impossible de modifier le renouvellement automatique",
        "memberAdd": "Impossible d’ajouter le membre",
        "memberRemove": "Impossible de retirer le membre",
        "seatsLoad": "Impossible de charger les places. Réessayer",
        "modifySubscription": "Impossible de modifier l’abonnement",
        "previewSubscription": "Impossible de calculer le coût"
      },
      "members": {
        "title": "Membres de l’abonnement",
        "description": "Vous gérez les places de cette licence",
        "owner": "Propriétaire de la licence",
        "assigned": "Cette licence vous a été attribuée par son propriétaire.",
        "pickerTitle": "Recherchez une personne pour l’ajouter"
      },
      "cancelModal": {
        "title": "Désactiver l’abonnement ?",
        "description": "Le renouvellement automatique sera désactivé. Les membres conservent l’accès jusqu’à la fin de la période payée.",
        "cancel": "Ne pas désactiver",
        "confirm": "Désactiver l’abonnement",
        "confirming": "Désactivation…"
      },
      "memberRemoveModal": {
        "title": "Retirer le membre ?",
        "description": "{{name}} perdra l’accès à l’abonnement.",
        "cancel": "Annuler",
        "confirm": "Retirer de l’abonnement",
        "removing": "Suppression…"
      },
      "paymentHistory": {
        "title": "Historique des paiements",
        "close": "Fermer",
        "loading": "Chargement des paiements…",
        "empty": "Aucun paiement pour l’instant",
        "error": "Impossible de charger l’historique des paiements",
        "status": {
          "succeeded": "Réussi",
          "failed": "Échoué"
        }
      },
      "modifyModal": {
        "title": "Modifier l’abonnement",
        "description": "Choisissez la taille de Pro. La période de paiement restera la même.",
        "cancel": "Annuler",
        "confirm": "Appliquer les modifications",
        "saving": "Enregistrement…",
        "loading": "Chargement des forfaits…",
        "calculating": "Calcul du coût…",
        "loadError": "Impossible de charger les forfaits",
        "package": "Forfait",
        "assignedSeats": "Places actuellement occupées : {{count}}",
        "currentPeriod": "Supplément pour la période en cours",
        "nextPeriod": "Paiement à partir de la période suivante",
        "remainingDays": "Au prorata des {{count}} jours restants",
        "fullPrice": "Coût total du forfait choisi",
        "shrinkBlocked": "Impossible de réduire le forfait tant que les places occupées par des utilisateurs ne sont pas libérées."
      }
    },
    "subscriptionModification": {
      "title": "Modifier Pro",
      "subtitle": "Modifiez le nombre de places et voyez le coût à l’avance.",
      "billing": {
        "year": "annuel",
        "month": "mensuel"
      },
      "actions": {
        "back": "Vers l’abonnement",
        "save": "Appliquer les modifications",
        "saving": "Enregistrement…"
      },
      "states": {
        "loading": "Chargement de l’abonnement…",
        "calculating": "Calcul du coût…"
      },
      "errors": {
        "load": "Impossible de charger l’abonnement",
        "preview": "Impossible de calculer le coût",
        "save": "Impossible de modifier l’abonnement"
      },
      "notifications": {
        "saved": "Abonnement modifié"
      },
      "package": {
        "label": "Nouveau forfait",
        "occupied": "Places occupées : {{count}}",
        "shrinkBlocked": "Avant de réduire, libérez les places occupées par des utilisateurs."
      },
      "prices": {
        "current": "Supplément pour la période en cours",
        "next": "Paiement à partir de la période suivante",
        "discount": "Montant de la remise",
        "discountAmount": "Remise {{amount}}",
        "remaining": "Au prorata des {{count}} jours restants",
        "full": "Coût total du forfait choisi",
        "discountPercent": "Remise de {{count}} % sur la période suivante",
        "noDiscount": "Aucune remise ne s’applique au forfait choisi"
      }
    },
    "subscriptionPayments": {
      "title": "Historique des paiements",
      "subtitle": "Opérations réussies et échouées de cet abonnement.",
      "actions": {
        "back": "Vers l’abonnement"
      },
      "states": {
        "loading": "Chargement des paiements…",
        "error": "Impossible de charger l’historique des paiements",
        "empty": "Aucun paiement pour l’instant"
      },
      "status": {
        "succeeded": "Réussi",
        "failed": "Échoué"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Retour au profil"
      },
      "header": {
        "title": "Suppression du compte",
        "warning": "La suppression du compte est irréversible. Vous perdrez l’accès sur tous vos appareils. Une nouvelle inscription ne restaurera pas vos données."
      },
      "states": {
        "loading": "Vérification des données associées…"
      },
      "actions": {
        "retry": "Réessayer",
        "sendCode": "Envoyer le code",
        "resend": "Renvoyer le code",
        "sending": "Envoi…",
        "submit": "Supprimer le compte",
        "deleting": "Suppression…"
      },
      "data": {
        "removed": "Ce qui sera supprimé",
        "personalData": "Données personnelles du profil, avatar, méthodes de connexion, abonnements push et intégrations personnelles.",
        "summary": "Projets sans autres membres : {{projects}}. Tâches : {{tasks}}. Leurs messages et pièces jointes seront également supprimés.",
        "retained": "Ce qui sera conservé",
        "sharedData": "Les projets avec d’autres membres, leurs tâches et fichiers resteront inchangés. Les discussions indépendantes, messages et réunions seront conservés. Dans l’historique, vous apparaîtrez comme utilisateur supprimé. La propriété des projets partagés n’est pas transférée automatiquement."
      },
      "confirmation": {
        "password": "Mot de passe actuel",
        "emailHint": "Confirmez la suppression avec le code envoyé à l’e-mail vérifié du compte.",
        "codeSent": "Code envoyé. Il est valable 10 minutes.",
        "code": "Code reçu par e-mail",
        "verifyEmail": "Confirmez d’abord votre e-mail dans le profil ou définissez un mot de passe. Revenez ensuite sur cette page.",
        "confirmation": "Saisissez DELETE pour confirmer la suppression"
      },
      "errors": {
        "loadFailed": "Impossible d’obtenir la liste des données. Réessayez.",
        "rateLimited": "Trop de tentatives. Réessayez plus tard.",
        "codeFailed": "Impossible d’envoyer le code. Vérifiez la confirmation de l’e-mail et réessayez.",
        "previewChanged": "Les données ont changé. Vérifiez la liste mise à jour et confirmez à nouveau la suppression.",
        "invalidConfirmation": "Mot de passe ou code incorrect, ou code expiré.",
        "deleteFailed": "Impossible de confirmer la suppression. Vérifiez votre connexion et réessayez."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Connexion à Branzy",
      subtitle: "Nous allons ouvrir votre navigateur pour la connexion, puis vous reviendrez ici.",
      button: "Se connecter avec le navigateur",
      waiting: "En attente de la connexion dans le navigateur…",
      failed: "Connexion impossible. Veuillez réessayer.",
    },
    desktopApprove: {
      title: "Connexion à l’application Branzy",
      as: "Autoriser l’application à accéder à votre compte",
      allow: "Autoriser",
      deny: "Annuler",
      done: "C’est fait. Vous pouvez revenir à l’application.",
      invalid: "Ce lien de connexion est invalide ou expiré. Relancez la connexion depuis l’application.",
    },
    "emailCode": {
      "fields": {
        "code": "Code de confirmation de l’e-mail",
        "digit": "Chiffre {{count}}"
      },
      "actions": {
        "resend": "Renvoyer le code",
        "resendIn": "Nouvel envoi dans {{seconds}} s"
      },
      "states": {
        "resending": "Envoi…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Se connecter",
        "emailConfirm": "Mot de passe oublié ?",
        "signUp": "Inscription gratuite",
        "or": "ou"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "vous@exemple.com",
        "password": "Mot de passe",
        "passwordPlaceholder": "Saisissez le mot de passe"
      },
      "states": {
        "loading": "Chargement…"
      },
      "accessibility": {
        "googleLogin": "Se connecter avec Google"
      },
      "account": {
        "noAccount": "Vous n’avez pas encore de compte ?"
      },
      "header": {
        "title": "Transformez la communication en résultats",
        "description": "Projets, tâches et réunions : tout au même endroit."
      }
    },
    "termsAgreement": {
      "title": "Bienvenue sur Branzy",
      "description": "Avant de commencer, lisez les documents juridiques et acceptez-les.",
      "accept": "J’accepte et je continue",
      "prefix": "En continuant, j’accepte les ",
      "terms": "Conditions d’utilisation",
      "connector": " et la ",
      "privacy": "Politique de confidentialité"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Retour",
        "submit": "Envoyer le code"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "Saisissez votre e-mail"
      },
      "header": {
        "title": "Connexion par confirmation d’e-mail",
        "description": "Nous enverrons un code pour que vous puissiez vous connecter sans mot de passe.",
        "codeDescription": "Saisissez le code à 6 chiffres envoyé à {{email}}."
      },
      "notifications": {
        "invalidEmail": "Saisissez une adresse e-mail valide",
        "invalidCode": "Code incorrect",
        "restoreError": "Impossible d’envoyer l’e-mail. Réessayez plus tard",
        "accountNotFound": "Aucun compte avec cet e-mail"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Retour",
        "submit": "S’inscrire"
      },
      "fields": {
        "firstName": "Prénom",
        "firstNamePlaceholder": "Saisissez votre prénom",
        "secondName": "Nom",
        "secondNamePlaceholder": "Saisissez votre nom"
      },
      "header": {
        "title": "Comment vous appelez-vous ?",
        "description": "Indiquez votre prénom et votre nom pour que les autres utilisateurs sachent avec qui ils échangent.",
        "descriptionWithEmail": "Le compte {{email}} n’existe pas encore. Indiquez votre prénom et votre nom pour terminer l’inscription."
      },
      "errors": {
        "namePartsRequired": "Saisissez votre prénom et votre nom",
        "nameTooLong": "Le prénom et le nom ne doivent pas dépasser 50 caractères chacun"
      },
      "states": {
        "submitting": "Inscription…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Retour",
        "backToLogin": "Retour à la connexion",
        "continue": "Continuer",
        "submit": "S’inscrire",
        "next": "Suivant",
        "choosePhoto": "Choisir une photo",
        "skip": "Passer"
      },
      "notifications": {
        "codeSent": "Nous avons envoyé un code à 6 chiffres à votre adresse e-mail"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "vous@exemple.com",
        "password": "Mot de passe",
        "passwordPlaceholder": "Choisissez un mot de passe",
        "passwordRepeat": "Répétez le mot de passe",
        "passwordRepeatPlaceholder": "Répétez le mot de passe",
        "firstName": "Prénom",
        "firstNamePlaceholder": "Saisissez votre prénom",
        "secondName": "Nom",
        "secondNamePlaceholder": "Saisissez votre nom"
      },
      "header": {
        "title": "Inscription rapide",
        "codeDescription": "Saisissez le code à 6 chiffres envoyé à {{email}}.",
        "description": "Créez un compte Branzy avec votre e-mail pour passer directement aux tâches et aux tableaux.",
        "passwordDescription": "Choisissez un mot de passe pour votre compte.",
        "nameDescription": "Indiquez votre prénom et votre nom pour que les autres utilisateurs sachent avec qui ils échangent.",
        "avatarTitle": "Ajoutez une photo de profil",
        "avatarDescription": "Vos collègues vous reconnaîtront plus facilement. Vous pourrez toujours la changer plus tard."
      },
      "success": {
        "title": "Merci de vous être inscrit sur Branzy !",
        "description": "Découvrez les tâches et les réunions pour prendre vos marques plus vite et profiter de toutes les possibilités de l’application."
      },
      "captcha": {
        "hint": "Confirmez que vous n’êtes pas un robot.",
        "sitekeyMissing": "reCAPTCHA n’est pas configuré."
      },
      "errors": {
        "invalidEmail": "Saisissez une adresse e-mail valide",
        "nameRequired": "Saisissez votre prénom",
        "namePartsRequired": "Saisissez votre prénom et votre nom",
        "nameTooLong": "Le prénom et le nom ne doivent pas dépasser 50 caractères chacun",
        "passwordTooShort": "Le mot de passe doit contenir au moins 6 caractères",
        "passwordsMismatch": "Les mots de passe saisis sont différents",
        "requestFailed": "Erreur lors de l’inscription",
        "avatarUploadFailed": "Impossible de charger la photo",
        "termsRequired": "Acceptez les conditions d’utilisation pour continuer"
      },
      "states": {
        "submitting": "Inscription…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Déconnexion de Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Connexion réussie",
        "profileLoadFailed": "Impossible de charger le profil après la connexion",
        "invalidCredentials": "E-mail ou mot de passe incorrect",
        "serverUnavailable": "Serveur indisponible. Réessayez plus tard.",
        "termsRequired": "Acceptez les conditions d’utilisation pour continuer"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Langue de l’interface"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Partager"}}, "shareContact": {"title": "Partager le contact", "send": "Envoyer", "success": "Contact envoyé", "error": "Impossible d’envoyer le contact. Appuyez sur « Envoyer » pour réessayer."}},
    "soundBar": {
      "actions": {
        "cancel": "Annuler l’enregistrement",
        "stopAndSend": "Arrêter et envoyer l’enregistrement"
      },
      "states": {
        "sending": "Envoi…",
        "starting": "Démarrage…",
        "sendingVoice": "Envoi du message vocal",
        "loading": "Chargement…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Commandes"
      },
      "actions": {
        "settings": "Paramètres"
      },
      "commands": {
        "task": {
          "label": "Tâche",
          "description": "Créer et assigner une tâche"
        },
        "meeting": {
          "label": "Réunion",
          "description": "Planifier une réunion"
        },
        "call": {
          "label": "Appel",
          "description": "Démarrer un appel vidéo ou audio dans ce chat"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Téléverser un fichier sur Google Drive et le partager"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Téléverser un fichier sur Yandex Disk et le partager"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Téléverser un fichier sur Dropbox et le partager"
        },
        "find": {
          "label": "Trouver une tâche",
          "description": "Trouver une tâche sur le tableau et la publier dans le canal"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Invitation à un projet"
      },
      "states": {
        "invitedBy": "Invité par {{name}}",
        "acceptError": "Impossible d’accepter l’invitation",
        "declineError": "Impossible de refuser l’invitation"
      },
      "actions": {
        "dismiss": "Masquer l’invitation",
        "decline": "Refuser",
        "accept": "Accepter"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Commandes",
        "emoji": "Émojis",
        "stickers": "Stickers",
        "attachFile": "Joindre un fichier",
        "voiceRecording": "Enregistrement audio"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Appel",
          "callNow": "Appel · en cours",
          "videoCall": "Appel vidéo"
        },
        "states": {
          "expired": "L’appel a expiré",
          "ended": "Appel terminé",
          "active": "Appel en cours · {{participants}}",
          "empty": "Appel démarré — personne dans la salle",
          "public": "Ouvert aux personnes externes"
        },
        "participants": {
          "one": "{{count}} participant",
          "few": "{{count}} participants",
          "many": "{{count}} participants"
        },
        "duration": {
          "hours": "{{hours}} h {{minutes}} min",
          "minutes": "{{count}} min",
          "seconds": "{{count}} s"
        },
        "actions": {
          "unavailable": "Appel indisponible",
          "return": "Revenir à l’appel",
          "join": "Rejoindre"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Réunion"
        },
        "actions": {
          "open": "Ouvrir →"
        }
      },
      "meetingWidget": {
        "currentUser": "Moi",
        "header": {
          "title": "Réunion"
        },
        "fields": {
          "titlePlaceholder": "Sujet de la réunion",
          "dateTime": "Date et heure de la réunion",
          "call": "Appel",
          "description": "Description",
          "descriptionPlaceholder": "Description"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 heure",
          "twoHours": "2 heures"
        },
        "conference": {
          "branzy": "Conférence Branzy",
          "external": "Visioconférence externe"
        },
        "participants": {
          "one": "{{count}} participant",
          "many": "{{count}} participants"
        },
        "actions": {
          "close": "Fermer",
          "join": "Se connecter",
          "openLink": "Ouvrir le lien",
          "removeConference": "Retirer la conférence",
          "cancel": "Annuler",
          "create": "Créer une réunion",
          "save": "Enregistrer"
        },
        "states": {
          "createError": "Impossible de créer la réunion",
          "creating": "Création…"
        },
        "modal": {
          "startTitle": "Début de la réunion"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Trouver une tâche"
        },
        "fields": {
          "searchPlaceholder": "Saisissez le nom de la tâche"
        },
        "actions": {
          "close": "Fermer",
          "cancel": "Annuler",
          "publish": "Publier dans le canal"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-mail"
        },
        "actions": {
          "openInGmail": "Ouvrir dans Gmail",
          "expand": "Développer",
          "collapse": "Réduire"
        },
        "states": {
          "truncated": "L’e-mail n’est pas affiché en entier"
        }
      },
      "contactCard": {
        "header": {
          "title": "Contact"
        },
        "actions": {
          "openProfile": "Ouvrir le profil"
        }
      },
      "taskCard": {
        "header": {
          "title": "Tâche"
        },
        "fields": {
          "assignee": "Responsable",
          "dueDate": "Échéance",
          "priority": "Priorité"
        },
        "priority": {
          "low": "Standard",
          "medium": "Moyenne",
          "high": "Haute",
          "critical": "Critique"
        },
        "actions": {
          "open": "Ouvrir →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Tâche"
        },
        "fields": {
          "titlePlaceholder": "Nom de la tâche",
          "project": "Projet",
          "column": "Colonne",
          "participants": "Participants"
        },
        "states": {
          "noProject": "Non sélectionné",
          "firstColumn": "Premier statut",
          "failedAllSubscribers": "Impossible d’ajouter les participants à la tâche",
          "failedSubscribers": "Impossible d’ajouter des participants : {{count}}"
        },
        "actions": {
          "close": "Fermer",
          "addParticipant": "Ajouter un membre",
          "cancel": "Annuler",
          "create": "Créer la tâche"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Calendrier"
      }
    },
    "colorPicker": {
      "label": "Couleur de la réunion",
      "default": "Par défaut",
      "colors": {
        "red": "Coucher de soleil",
        "orange": "Braise",
        "amber": "Sable",
        "green": "Prairie",
        "teal": "Lagon",
        "blue": "Ciel",
        "violet": "Crépuscule",
        "pink": "Rose"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Fermer la réunion",
        "save": "Enregistrer les modifications",
        "saveTitle": "Enregistrer le titre",
        "settings": "Paramètres de la réunion"
      },
      "fields": {
        "titlePlaceholder": "Sujet de la réunion",
        "description": "Description",
        "descriptionEmpty": "Pas encore de description — cliquez pour en ajouter une",
        "members": "Participants",
        "durationChange": "cliquez pour modifier"
      },
      "rsvp": {
        "title": "Votre réponse",
        "accept": "J’y serai",
        "decline": "Je ne pourrai pas"
      },
      "tabs": {
        "join": "Connexion",
        "participants": "Participants",
        "summary": "Résumé",
        "transcript": "Transcription",
        "description": "Description"
      },
      "organizer": "Organisateur",
      "status": {
        "accepted": "Participera",
        "declined": "Ne pourra pas",
        "pending": "Pas de réponse"
      },
      "emptyMembers": "Aucun participant",
      "actions": {
        "save": "Enregistrer",
        "cancelMeeting": "Annuler la réunion",
        "copy": "Copier le lien",
        "delete": "Supprimer la visioconférence"
      },
      "cancel": {
        "confirm": "Annuler la réunion ? Cette action est irréversible."
      },
      "unsavedChanges": {
        "confirm": "Enregistrer les modifications de la réunion ?"
      },
      "modal": {
        "dateTime": "Date et heure de la réunion",
        "duration": "Durée"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} h",
        "hoursMinutes": "{{hours}} h {{minutes}} min"
      },
      "errors": {
        "load": "Impossible de charger la réunion",
        "save": "Impossible d’enregistrer les modifications",
        "delete": "Impossible de supprimer la réunion",
        "respond": "Impossible d’envoyer la réponse",
        "externalAccess": "Impossible d’ouvrir l’accès aux participants externes"
      },
      "sendToChat": {
        "menuItem": "Envoyer dans le chat",
        "title": "Envoyer la réunion dans le chat"
      },
      "recurrence": {
        "menu": {
          "item": "Récurrence"
        },
        "errors": {
          "createFailed": "Impossible de créer les réunions récurrentes"
        }
      }
    },
    "proposals": {
      "title": "Suggestions",
      "decisions": "Décisions",
      "preparing": "Le résumé de la réunion est en préparation…",
      "failed": "Impossible d’analyser la transcription.",
      "empty": "Aucune suggestion pour cette réunion.",
      "createdIn": "Créé dans",
      "project": "Projet :",
      "changeProject": "Modifier",
      "agreed": "Convenu de faire",
      "directives": "Consignes sans confirmation",
      "directivesHint": "Personne ne les a confirmées dans la conversation. Vérifiez qu’elles vous concernent.",
      "noteTasks": "Tâches",
      "noteTasksHint": "Créées dans Mes tâches",
      "calls": "Appels",
      "creating": "Création…",
      "acceptAll": "Tout accepter ({{count}})",
      "accept": "Accepter",
      "okAlreadyCreated": "OK, déjà créé",
      "dismiss": "Ignorer",
      "restore": "Rétablir",
      "created": "Créé",
      "create": "Créer",
      "chooseProject": "Choisissez un projet",
      "onlyForYou": "rien que pour vous",
      "dueDate": "jusqu’au {{date}}",
      "assignee": "responsable : {{names}}",
      "kind": {
        "task": "Tâche",
        "meeting": "Réunion",
        "reminder": "Rappel"
      },
      "errors": {
        "action": "Impossible d’effectuer l’action"
      }
    },
    "meetingConferenceSection": {
      "ended": "La réunion est terminée",
      "title": "Visioconférence",
      "join": "Se connecter",
      "openLink": "Rejoindre l’appel",
      "add": "Ajouter",
      "copy": "Copier le lien",
      "delete": "Supprimer la visioconférence",
      "saveError": "Impossible d’enregistrer le lien"
    },
    "callRecording": {
      "rowReady": "{{duration}} · transcription prête",
      "rowReadyMany": "Enregistrements : {{count}} · {{duration}} · transcription prête",
      "rowProcessing": "Traitement en cours…",
      "rowFailed": "Impossible de traiter l’enregistrement",
      "button": "Enregistrement de l’appel",
      "processing": "Enregistrement de l’appel · en cours de traitement",
      "failed": "Enregistrement de l’appel · erreur de traitement",
      "endedNoRecording": "L’appel est terminé, pas d’enregistrement",
      "title": "Enregistrement de l’appel",
      "close": "Fermer",
      "loading": "Chargement de l’enregistrement…",
      "noAccess": "Pas d’accès à l’enregistrement de cet appel",
      "notReady": "L’enregistrement est encore en cours de traitement",
      "loadError": "Impossible de charger l’enregistrement",
      "audioMissing": "Le son de l’enregistrement est indisponible",
      "part": "Enregistrement {{n}}",
      "participants": "Participants",
      "transcript": "Transcription",
      "empty": "Aucune parole reconnue dans l’enregistrement",
      "follow": "Vers la réplique en cours",
      "play": "Lire",
      "pause": "Pause",
      "guest": "invité",
      "speed": "Vitesse"
    },
    "conferenceMenuButton": {
      "addTitle": "Ajouter une visioconférence",
      "conference": "Conférence",
      "defaultTopic": "Réunion dans Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Ouvrir l’accès aux utilisateurs externes",
      "externalParticipants": "Autoriser les participants externes",
      "externalDescription": "Toute personne disposant du lien rejoindra l’appel sans compte Branzy et sera marquée comme invitée.",
      "publicInfo": "Ouvert aux participants externes",
      "changeError": "Impossible de modifier l’accès à l’appel"
    },
    "copyIconButton": {
      "copy": "Copier",
      "copied": "Copié"
    },
    "meetingParticipantsTable": {
      "currentUser": "Moi",
      "defaultMeeting": "Réunion",
      "fields": {
        "members": "Participants"
      },
      "schedule": {
        "current": "Réunion en cours",
        "new": "Nouvelle réunion",
        "unavailable": "Planning indisponible"
      },
      "accessibility": {
        "removeMember": "Retirer le participant",
        "removeEmail": "Retirer {{email}}"
      },
      "actions": {
        "addMember": "Ajouter un membre"
      },
      "remove": {
        "title": "Retirer le membre ?",
        "confirm": "Confirmer"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 heure",
      "twoHours": "2 heures",
      "threeHours": "3 heures",
      "oneDay": "1 jour"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Récurrence"
      },
      "actions": {
        "create": "Créer",
        "saving": "Création…"
      },
      "period": {
        "label": "Prolonger de",
        "value": "{{count}} mois",
        "accessibility": "Période de récurrence en mois"
      },
      "frequency": {
        "label": "Tous les",
        "week": "semaine",
        "twoWeeks": "2 semaines",
        "month": "mois"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Annuler la réunion ?"
      },
      "description": "Cette action est irréversible.",
      "actions": {
        "confirm": "Annuler la réunion",
        "deleting": "Annulation…"
      },
      "series": {
        "following": "Supprimer toutes les réunions suivantes"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "En attente de connexion", serverNotResponding: "Le serveur ne répond pas", emitError: "Échec de l'envoi. Réessayez.", reauthRequired: "Session expirée. Reconnectez-vous." } },
    "column": { "editor": { "edit": "Modifier le statut", "name": "Nom du statut", "delete": "Supprimer", "confirmDelete": "Oui, supprimer", "cancel": "Annuler", "notEmpty": "Déplacez ou supprimez d’abord ses tâches" } },
    "shell": { "filter": "Filtre", "clearFilter": "Effacer le filtre", "notifications": "Notifications", "moveToColumn": "Changer de statut", "bulkStageError": "Certaines tâches n’ont pas pu être mises à jour. Veuillez réessayer.", "deleting": "Suppression", "moving": "Déplacement", "updating": "Mise à jour" },
    "card": {
      "priority": {
        "low": "Standard"
      }
    },
    "filter": {
      "priority": {
        "low": "Standard"
      }
    },
    "menu": {
      "team": "Équipe",
      "settings": "Paramètres",
      "open": "Menu du projet"
    },
    "task": {
      "header": {
        "addDueDate": "Ajouter une échéance",
        "noDueDate": "Pas d’échéance",
        "dueBy": "Jusqu’au {{date}}",
        "changeStatus": "Modifier le statut",
        "statusProgress": "Progression de la tâche",
        "completeStage": "Terminer le statut en cours",
        "reopenStage": "Remettre le statut en cours de travail",
        "countdown": {
          "remaining": {
            "one": "Encore {{count}} jour",
            "few": "Encore {{count}} jours",
            "many": "Encore {{count}} jours"
          },
          "overdue": {
            "one": "En retard de {{count}} jour",
            "few": "En retard de {{count}} jours",
            "many": "En retard de {{count}} jours"
          }
        }
      },
      "priority": {
        "selectTitle": "Choisir la priorité",
        "modal": {
          "title": "Priorité",
          "submit": "Choisir"
        },
        "low": {
          "label": "Standard",
          "description": "Cours normal du travail"
        },
        "medium": {
          "label": "Moyenne",
          "description": "Demande de l’attention"
        },
        "high": {
          "label": "Haute",
          "description": "À traiter en priorité"
        },
        "critical": {
          "label": "Critique",
          "description": "Demande une attention immédiate"
        }
      },
      "messages": {
        "forward": "Transférer",
        "forwardTitle": "Transférer le message",
        "forwardSend": "Envoyer",
        "forwarded": "Message transféré",
        "forwardError": "Impossible de transférer le message",
        "forwardedLabel": "Message transféré",
        "viaAgent": "agent",
        "translation": {
          "title": "Traduire les messages",
          "menuOn": "Traduction : {{language}}",
          "off": "Désactivé",
          "readingIn": "Je lis en : {{language}}",
          "pickerTitle": "Lire ce chat en…",
          "hint": "Les messages des autres participants seront traduits dans cette langue. Vos propres messages, vous les écrivez comme d’habitude.",
          "auto": "Auto",
          "chooseTarget": "Traduire en…",
          "close": "Désactiver la traduction",
          "from": "Traduire depuis",
          "to": "Traduire vers",
          "fromPickerTitle": "Langue d’origine",
          "toPickerTitle": "Traduire en",
          "saveError": "Impossible de changer la langue de traduction",
          "translateMessage": "Traduire",
          "translating": "Traduction…",
          "failedRetry": "Échec de la traduction · Réessayer",
          "showOriginal": "Traduit · Afficher l’original",
          "showTranslation": "Afficher la traduction"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Après-demain",
          "tomorrow": "Demain",
          "today": "Aujourd’hui",
          "yesterday": "Hier",
          "overdue": "En retard"
        },
        "progress": {
          "summary": "Écoulé : {{elapsed}} j · Restant : {{remaining}} j",
          "overdue": "En retard : {{count}} j"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Créée",
        "spentTitle": "Temps par statut",
        "infoTitle": "Informations"
      },
      "subscribers": {
        "sectionTitle": "Participants",
        "addParticipantTooltip": "Ajouter un membre",
        "addToTaskTitle": "Ajouter à la tâche",
        "outsideTitle": "Hors de ce projet",
        "needsApproval": "Approbation requise",
        "onApproval": "En approbation",
        "approvedAssignment": "Approuvé",
        "searchPlaceholder": "Rechercher dans l’équipe",
        "addButton": "Ajouter",
        "addedBadge": "Ajouté",
        "notFoundDescription": "Utilisateur introuvable dans ce projet. Vous pouvez l’inviter dans les paramètres du projet.",
        "inviteUser": "Inviter dans le projet",
        "message": "Message",
        "messageTooltip": "Écrire un message",
        "actionsTooltip": "Actions",
        "responsible": "Responsable",
        "assignResponsible": "Nommer responsable",
        "removeResponsible": "Retirer la responsabilité",
        "removeFromTaskButton": "Retirer de la tâche",
        "empty": "Aucun participant"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "Dans {{count}} j"
        }
      }
    },
    "settings": {
      "pageTitle": "Paramètres du projet",
      "title": "Paramètres",
      "nav": {
        "ariaLabel": "Sections des paramètres"
      },
      "tabs": {
        "general": "Général",
        "team": "Équipe",
        "notifications": "Notifications",
        "access": "Accès"
      },
      "general": {
        "projectName": {
          "label": "Nom du projet",
          "placeholder": "Nom du projet",
          "save": "Enregistrer",
          "edit": "Modifier"
        },
        "deleteProject": {
          "title": "Supprimer le projet",
          "description": "Le projet disparaîtra immédiatement des listes de tous les utilisateurs. Il sera supprimé définitivement au bout de 30 jours et ne pourra plus être restauré.",
          "button": "Supprimer le projet",
          "errors": {
            "default": "Impossible de supprimer le projet"
          },
          "modal": {
            "title": "Confirmez la suppression du projet",
            "cancel": "Annuler",
            "pending": "Suppression…",
            "confirm": "Confirmer la suppression",
            "description": "Cette action est irréversible. Pour confirmer, saisissez le nom exact du projet.",
            "inputHint": "Saisissez le nom du projet : {{projectName}}",
            "inputPlaceholder": "Nom du projet"
          }
        },
        "exit": {
          "title": "Quitter le projet",
          "description": "Après votre départ, les tâches et les notifications du projet ne vous seront plus accessibles. Pour retrouver l’accès au tableau, il faudra une invitation d’un membre du projet.",
          "button": "Quitter le projet",
          "modal": {
            "title": "Quitter le projet",
            "cancel": "Annuler",
            "confirm": "Oui, quitter le projet",
            "description": "Après votre départ, les tâches et les notifications du projet ne vous seront plus accessibles. Pour retrouver l’accès au tableau, il faudra une invitation d’un membre du projet."
          }
        },
        "projectImage": {
          "imageModalTitle": "Choix de l’image",
          "imageChooseButton": "Choisir une image",
          "imageCloseButton": "Fermer",
          "imageSaveButton": "Enregistrer"
        }
      },
      "notifications": {
        "title": "Paramètres des notifications d’événements par e-mail",
        "upcomingTasks": {
          "label": "Notifier si l’échéance d’une tâche tombe demain",
          "description": "La notification est envoyée à tous les participants de la tâche par push et/ou par e-mail, selon leurs paramètres personnels de notification."
        },
        "todaysTasks": {
          "label": "Notifier si l’échéance d’une tâche tombe aujourd’hui",
          "description": "La notification est envoyée à tous les participants de la tâche par push et/ou par e-mail, selon leurs paramètres personnels de notification."
        },
        "expiredTasks": {
          "label": "Notifier des tâches en retard",
          "description": "La notification est envoyée à tous les participants de la tâche par push et/ou par e-mail, selon leurs paramètres personnels de notification."
        }
      },
      "team": {
        "title": "Équipe du projet",
        "actions": {
          "invite": "Inviter"
        },
        "search": {
          "placeholder": "Trouver un utilisateur par e-mail"
        },
        "empty": "Ce projet n’a pas encore de membres…",
        "invite": "Inviter dans le projet",
        "errors": {
          "inviteError": "Erreur d’invitation"
        },
        "group": {
          "disconnected": "Équipe déconnectée, les personnes restent dans le groupe",
          "hint": "Les membres de l’équipe rejoignent le groupe immédiatement. Tant que l’équipe est connectée, les changements de sa composition sont reportés dans le groupe."
        },
        "sections": { "teams": "Équipes", "users": "Utilisateurs" },
        "linked": {
          "disconnect": "Déconnecter l’équipe",
          "disconnected": "Équipe déconnectée, les personnes restent dans le projet",
          "updated": "Droits de l’équipe mis à jour",
          "error": "Impossible de modifier l’équipe",
          "permissionsHint": "Les modifications s’appliquent à tous les membres de l’équipe dans ce projet et remplacent leurs droits personnels."
        },
        "modal": {
          "title": "Inviter un membre",
          "pickTitle": "Recherchez une personne à inviter",
          "alreadyInProject": "L’utilisateur est déjà dans le projet",
          "changeTarget": "Modifier la sélection",
          tabs: { users: "Utilisateurs", teams: "Équipes" },
          teams: {
            sent: "Invitations envoyées : {{count}}",
            added: "Ajoutés au projet : {{count}}",
            nobody: "Équipe liée, tous ses membres sont déjà dans le projet",
            description: "Les membres de l’équipe rejoignent le projet immédiatement avec ces droits. Tant que l’équipe est liée, les changements de ses membres sont répercutés dans le projet.",
            empty: "Vous ne faites encore partie d’aucune équipe",
          },
          "permissionsLabel": "Droits de l’utilisateur",
          "lookup": {
            "notFoundDescription": "Cet utilisateur n’est pas inscrit sur Branzy — nous lui enverrons un e-mail l’invitant à s’inscrire. Après l’inscription, il pourra accepter l’invitation au projet.",
            "foundDescription": "Une invitation sera envoyée à cet utilisateur.",
            "selectedDescription": "Des invitations avec ces droits seront envoyées à toutes les personnes sélectionnées."
          },
          "actions": {
            "close": "Fermer",
            next: "Suivant",
            addTeams: "Ajouter au projet",
            "sendInvite": "Envoyer l’invitation"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Administrateur",
            "viewer": "Observateur"
          },
          "lastActivity": "Dernière activité :",
          "actions": {
            "closeDetails": "Masquer les détails",
            "openDetails": "Afficher les détails",
            "removeUserTooltip": "Retirer le membre du projet",
            "remove": "Retirer du projet",
            "close": "Fermer"
          },
          "permissions": {
            "functionalTitle": "Droits d’accès",
            "createTask": "Création de tâches",
            "createTaskDesc": "Le membre pourra créer de nouvelles tâches dans le projet.",
            "createChannels": "Création de canaux",
            "createChannelsDesc": "Le membre pourra créer des canaux du projet.",
            "updateDates": "Modification des dates",
            "updateDatesDesc": "Autorise à modifier les dates de début et de fin des tâches.",
            "updateColumn": "Modification du statut",
            "updateColumnDesc": "Autorise à modifier le statut des tâches.",
            "updatePriority": "Modification de la priorité",
            "updatePriorityDesc": "Autorise à modifier la priorité des tâches.",
            "updateLabel": "Modification des étiquettes",
            "updateLabelDesc": "Autorise à attribuer et à modifier les étiquettes des tâches.",
            "projectSettingsEntrance": "Accès aux paramètres du projet",
            "projectSettingsEntranceDesc": "Autorise à ouvrir les paramètres du projet et à modifier sa configuration.",
            "updateSuccess": "Droits de l’utilisateur mis à jour"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Extensions"
      },
      "actions": {
        "connect": "Connecter",
        "disconnect": "Déconnecter",
        "cancel": "Annuler"
      },
      "scopes": {
        "project": "Projet",
        "personal": "Personnelle"
      },
      "states": {
        "loading": "Chargement…",
        "loadingProjects": "Chargement des projets…",
        "connecting": "Connexion…",
        "disconnecting": "Déconnexion…",
        "noProjects": "Aucun projet disponible.",
        "projectsLoadError": "Impossible de charger les projets",
        "projectFallback": "Projet",
        "connectError": "Impossible de connecter l’intégration",
        "connectGmailError": "Impossible de connecter Gmail",
        "connectGoogleCalendarError": "Impossible de connecter Google Agenda",
        "connectOutlookCalendarError": "Impossible de connecter Outlook Agenda",
        "connectYandexDiskError": "Impossible de connecter Yandex Disk",
        "connectGoogleDriveError": "Impossible de connecter Google Drive",
        "connectDropboxError": "Impossible de connecter Dropbox",
        "authUrlError": "Impossible d’obtenir le lien de connexion",
        "projectPermissionError": "Vous n’avez pas les droits pour connecter l’intégration à ce projet",
        "disconnectError": "Impossible de déconnecter l’intégration",
        "disconnected": "Intégration déconnectée"
      },
      "modals": {
        "chooseProjectTitle": "Choisissez un projet pour connecter {{name}}",
        "chooseProjectDescription": "L’intégration sera connectée au projet choisi.",
        "disconnectTitle": "Déconnecter {{name}} ?",
        "disconnectDescription": "Voulez-vous vraiment déconnecter cette extension ?"
      },
      "categories": {
        "mail": {
          "name": "Messagerie",
          "description": "Recevez vos e-mails dans Branzy et répondez depuis le chat."
        },
        "cloud_storage": {
          "name": "Stockage cloud",
          "description": "Connectez des services pour téléverser et partager des fichiers depuis le chat."
        },
        "calendars": {
          "name": "Agendas",
          "description": "Planifiez événements et réunions dans le calendrier."
        },
        "communication": {
          "name": "Communication",
          "description": "Créez des liens de visioconférence directement depuis le chat."
        },
        "task_trackers": {
          "name": "Gestionnaires de tâches",
          "description": "Créez des tâches et reliez-les à des systèmes externes."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Recevez vos e-mails dans Branzy et répondez depuis le chat"
        },
        "google_calendar": {
          "name": "Google Agenda",
          "description": "Réunions et événements de votre agenda personnel"
        },
        "outlook_calendar": {
          "name": "Outlook Agenda",
          "description": "Réunions et événements de votre agenda Outlook / Microsoft 365"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Téléversez des fichiers directement depuis le chat avec la commande /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Téléversez des fichiers directement depuis le chat avec la commande /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Téléversez des fichiers directement depuis le chat avec la commande /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Projets",
        "messages": "Messages",
        "profile": "Profil"
      }
    },
    "leftMenu": {
        sections: { company: "Entreprise" },
      "accessibility": {
        "profile": "Votre profil",
        "bottomNavigation": "Navigation du bas",
        "openProjectList": "Ouvrir la liste des projets"
      },
      "navigation": {
        "tasks": "Tâches",
        "chats": "Chats",
        "meetings": "Calendrier",
        "results": "Résultats"
      },
      "projects": {
        "noActiveProject": "Choisissez un projet",
        "title": "Projet",
        "create": "Créer un projet",
        "settings": "Paramètres du projet"
      },
      "chats": {
        "emptyPreview": "Aucun message pour l’instant",
        "title": "Chats privés"
      },
      "profile": {
        "title": "Profil",
        "settings": "Paramètres",
        "integrations": "Extensions"
      },
      "subscription": {
        "title": "Abonnement",
        "free": "Sans abonnement",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "En attente de paiement",
        "unknown": "Statut indisponible"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Page Branzy introuvable",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Mes projets",
        "unreadChats": "Messages",
        "recentTasks": "Tâches récentes"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "Une nouvelle version est disponible",
      "action": "Mettre à jour",
      "close": "Plus tard",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Fermer"
      },
      "header": {
        "title": "Installer Branzy comme application ?",
        "description": "Accès rapide depuis l’écran d’accueil et fenêtre dédiée sans barre d’adresse."
      },
      "actions": {
        "install": "Installer"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Une erreur s’est produite"
      },
      "content": {
        "description": "L’application n’a pas pu afficher cette page. Un rechargement règle généralement le problème — vos données ne sont pas perdues."
      },
      "actions": {
        "reload": "Recharger la page"
      },
      "details": {
        "summary": "Détails pour le développeur"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "FORFAITS BRANZY",
      "header": {
        "title": "Choisissez le forfait qui vous convient",
        "subtitle": "Essayez tout gratuitement pendant 30 jours, puis choisissez Pro. Les chats restent gratuits"
      },
      "billing": {
        "ariaLabel": "Période de facturation",
        "year": "Paiement annuel",
        "month": "Paiement mensuel",
        "recommended": "Plus avantageux",
        "save": "Économie de {{amount}}"
      },
      "states": {
        "loading": "Chargement des forfaits…"
      },
      "errors": {
        "load": "Impossible de charger les options d’abonnement."
      },
      "comparison": {
        "title": "Comparaison des forfaits",
        "subtitle": "Tout est inclus pendant les 30 premiers jours. Ensuite, les chats restent gratuits et le reste nécessite un abonnement.",
        "feature": "Fonctionnalité",
        "free": "Période d’essai",
        "pro": "Pro",
        "freeTeamSize": "Sans carte bancaire",
        "alwaysFree": "Toujours gratuit",
        "trial": "30 jours",
        "rows": {
          "chats": {
            "label": "Chats, groupes et appels 1:1"
          },
          "tasks": {
            "label": "Tâches et tableaux"
          },
          "meetings": {
            "label": "Réunions et calendrier"
          },
          "workChats": {
            "label": "Chats de tâches et de réunions"
          },
          "recording": {
            "label": "Enregistrement des appels et transcriptions"
          }
        }
      },
      "notifications": {
        "freeSelected": "Les chats restent gratuits. Le reste est disponible pendant la période d’essai et avec un abonnement.",
        "providerUnavailable": "Le paiement de Pro sera disponible après la connexion d’un nouveau prestataire de paiement."
      },
      "free": {
        "title": "Période d’essai",
        "forever": "30 jours",
        "actions": {
          "continue": "Pas maintenant",
          "noCardRequired": "Pas de carte requise"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Recommandé",
        "seats": {
          "label": "Taille de l’équipe",
          "count_one": "{{count}} utilisateur",
          "count_other": "{{count}} utilisateurs",
          "yourTeamSize": "Taille de votre équipe",
          "discountLabel": "Remise d’équipe",
          "discount": "Remise selon la taille de l’équipe : {{discount}} %"
        },
        "modal": {
          "title": "Choisissez la taille de l’équipe",
          "subtitle": "Indiquez le nombre d’utilisateurs et vérifiez le coût total avant l’achat.",
          "close": "Fermer",
          "cancel": "Annuler"
        },
        "price": {
          "perMonth": "par mois",
          "total": "{{price}} au total",
          "monthlyEquivalent": "par mois",
          "perUserMonth": "par utilisateur / mois",
          "monthlyTotal": "{{price}} / mois",
          "annualTotal": "{{price}} / an",
          "annualHint": "Avec un paiement annuel",
          "monthlyHint": "Avec un paiement mensuel",
          "discount": "Au lieu de {{gross}} par mois · remise de {{discount}} % pour {{users}}",
          "teamHint": "Prix pour toute l’équipe. Le propriétaire occupe la première place de la licence."
        },
        "features": {
          "free": "Chats, groupes et appels 1:1",
          "freeDescription": "La messagerie et les appels à deux restent gratuits pour toujours.",
          "teamwork": "Travaillez ensemble sur des projets partagés",
          "teamworkDescription": "Invitez des collègues, assignez des tâches et gardez mises à jour, fichiers et discussions dans un même espace partagé.",
          "voiceNotes": "Transformez les notes vocales en texte consultable",
          "voiceNotesDescription": "Retrouvez tout de suite idées et décisions, sans réécouter chaque message.",
          "meetings": "Enregistrez les réunions et obtenez une transcription",
          "meetingsDescription": "Conservez chaque discussion en enregistrement et en transcription prête à l’emploi.",
          "integrations": "Connectez Codex et Claude à votre flux de travail",
          "integrationsDescription": "Utilisez l’IA là où vous travaillez : pour planifier, rédiger et faire avancer vos projets."
        },
        "actions": {
          "choose": "Choisir",
          "selectYearly": "Acheter Personal Pro pour un an · {{price}}",
          "selectYearlyTeam": "Acheter Pro pour un an pour {{users}} · {{price}}",
          "selectMonthly": "Acheter Personal Pro · {{price}}",
          "selectMonthlyTeam": "Acheter Pro pour {{users}} · {{price}}",
          "buying": "Activation de la licence…",
          "instantAccess": "Accès immédiat après le paiement"
        }
      },
      "faq": {
        "title": "Des questions ?",
        "subtitle": "Tout ce qu’il faut savoir avant de passer à Pro",
        "cancel": {
          "question": "Puis-je résilier l’abonnement à tout moment ?",
          "answer": "Oui. Vous pouvez désactiver le renouvellement quand vous voulez, et Pro reste actif jusqu’à la fin de la période payée."
        },
        "change": {
          "question": "Puis-je modifier plus tard le forfait, la taille de l’équipe ou le renouvellement ?",
          "answer": "Oui. Vous pouvez modifier le forfait et le nombre d’utilisateurs ou désactiver le renouvellement à tout moment."
        },
        "pro": {
          "question": "Que comprend Pro ?",
          "answer": "Après la période d’essai de 30 jours, Pro débloque les tâches, réunions, chats de tâches et de réunions, enregistrement des appels et transcriptions. Les chats et les appels 1:1 sont toujours gratuits."
        },
        "reassurance": {
          "private": {
            "title": "Vos données sont protégées"
          },
          "cancel": {
            "title": "Résiliation à tout moment"
          },
          "fast": {
            "title": "Passez à Pro en moins d’une minute"
          }
        }
      },
      "footer": "Le nombre d’utilisateurs et le forfait peuvent être modifiés plus tard. Le renouvellement peut être désactivé à tout moment."
    },
    "paywallRequiredModal": {
      "title": "Abonnement requis",
      "defaultMessage": "Votre période d’essai est terminée. Cette action nécessite un abonnement — les chats restent gratuits.",
      "actions": {
        "later": "Plus tard",
        "upgrade": "Souscrire un abonnement"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Compte supprimé"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Ouvrir le menu"
      },
      "actions": {
        "menu": "Menu"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Fermer la fenêtre"
      },
      "actions": {
        "cancel": "Annuler",
        "create": "Créer"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Fenêtre modale"
      },
      "actions": {
        "close": "Fermer"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Fermer la notification"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "à l’instant",
        "online": "En ligne maintenant",
        "recently": "Récemment"
      },
      "relative": {
        "daysAgo": "il y a {{count}} j",
        "hoursAgo": "il y a {{count}} h"
      }
    },
    "sendCardToChat": {
      "send": "Envoyer",
      "success": "Envoyé dans le chat",
      "partialError": "L’envoi n’a pas réussi dans tous les chats. Appuyez sur « Envoyer » pour réessayer."
    },
    "chatPickerModal": {
      "title": "Choisissez des chats",
      "done": "Terminé"
    },
    "chatPicker": {
      "kind": {
        "task": "Tâche",
        "meeting": "Réunion",
        "group": "Groupe"
      },
      "deselect": "Retirer",
      "noSelection": "Aucun chat sélectionné",
      "loading": "Chargement…",
      "empty": "Aucun chat disponible"
    },
    "userPickerModal": {
      "header": {
        "title": "Ajouter un membre"
      },
      "actions": {
        "done": "Terminé"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Commencez à saisir un nom ou un e-mail",
        "hint": "Commencez à saisir un prénom ou un nom",
        "tooShort": "Saisissez au moins deux caractères",
        "emailHint": "Appuyez sur la coche pour inviter par e-mail",
        "empty": "Personne trouvé",
        "placeholderWithEmail": "Recherche par nom ou e-mail",
        "placeholder": "Recherche d’utilisateurs"
      },
      "contacts": {
        "empty": "Les personnes avec qui vous échangez en privé apparaîtront ici. Trouvez la personne voulue grâce à la recherche."
      },
      "actions": {
        "deselect": "Retirer",
        "addEmail": "Inviter par e-mail",
        "closeSearch": "Fermer la recherche"
      },
      "header": {
        "contacts": "Mes contacts"
      },
      "states": {
        "loading": "Chargement…",
        "loadError": "Impossible de charger la liste"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Recherche"
      },
      "fields": {
        "placeholder": "Recherche rapide"
      },
      "tabs": {
        "tasks": "Tâches",
        "contacts": "Personnes et groupes",
        "messages": "Messages"
      },
      "sections": {
        "directMatches": "Correspondances directes",
        "similarTasks": "Tâches similaires",
        "hasChat": "Chat existant",
        "sameCompany": "Votre entreprise",
        "otherContacts": "Autres"
      },
      "resultTypes": {
        "group": "Groupe",
        "direct": "Chat privé"
      },
      "results": {
        "emptyMessage": "Message"
      },
      "actions": {
        "clear": "Effacer",
        "close": "Fermer"
      },
      "states": {
        "noResults": "Aucun résultat"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Mois précédent",
        "nextMonth": "Mois suivant"
      },
      "fields": {
        "time": "Heure"
      },
      "actions": {
        "noDate": "Sans date"
      },
      "quickPicks": {
        "today": "Aujourd’hui",
        "tomorrow": "Demain",
        "afterTomorrow": "Après-demain",
        "inWeek": "Dans une semaine",
        "inTwoWeeks": "Dans 2 semaines",
        "inMonth": "Dans un mois"
      }
    },
    "file": {
      "actions": {
        "download": "Télécharger",
        "open": "Ouvrir",
        "drag": "Faire glisser le fichier",
        "more": "Actions supplémentaires",
        "rename": "Renommer",
        "delete": "Supprimer",
        "saveName": "Enregistrer le nom du fichier",
        "save": "Enregistrer",
        "closeVideo": "Fermer la vidéo"
      },
      "states": {
        "videoLoading": "Chargement…",
        "videoLoadError": "Impossible de charger la vidéo"
      },
      "units": {
        "bytes": "octets"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Explorer : lancer une recherche sur Internet"
      },
      "actions": {
        "research": "Explorer",
        "find": "Trouver"
      },
      "states": {
        "searching": "Recherche…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Supprimer le lien"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Appel",
            "callNow": "Appel · en cours",
            "videoCall": "Appel vidéo"
          },
          "states": {
            "expired": "L’appel a expiré",
            "ended": "Appel terminé",
            "active": "Appel en cours · {{participants}}",
            "empty": "Appel démarré — personne dans la salle",
            "public": "Ouvert aux personnes externes"
          },
          "participants": {
            "one": "{{count}} participant",
            "few": "{{count}} participants",
            "many": "{{count}} participants"
          },
          "duration": {
            "hours": "{{hours}} h {{minutes}} min",
            "minutes": "{{count}} min",
            "seconds": "{{count}} s"
          },
          "actions": {
            "unavailable": "Appel indisponible",
            "return": "Revenir à l’appel",
            "join": "Rejoindre"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Réunion"
          },
          "actions": {
            "open": "Ouvrir →"
          }
        },
        "meetingWidget": {
          "currentUser": "Moi",
          "header": {
            "title": "Réunion"
          },
          "fields": {
            "titlePlaceholder": "Sujet de la réunion",
            "dateTime": "Date et heure de la réunion",
            "call": "Appel",
            "description": "Description",
            "descriptionPlaceholder": "Description"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 heure",
            "twoHours": "2 heures"
          },
          "conference": {
            "branzy": "Conférence Branzy",
            "external": "Visioconférence externe"
          },
          "participants": {
            "one": "{{count}} participant",
            "many": "{{count}} participants"
          },
          "actions": {
            "close": "Fermer",
            "join": "Se connecter",
            "openLink": "Ouvrir le lien",
            "removeConference": "Retirer la conférence",
            "cancel": "Annuler",
            "create": "Créer une réunion",
            "save": "Enregistrer"
          },
          "states": {
            "createError": "Impossible de créer la réunion",
            "creating": "Création…"
          },
          "modal": {
            "startTitle": "Début de la réunion"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Trouver une tâche"
          },
          "fields": {
            "searchPlaceholder": "Saisissez le nom de la tâche"
          },
          "actions": {
            "close": "Fermer",
            "cancel": "Annuler",
            "publish": "Publier dans le canal"
          }
        },
        "taskCard": {
          "header": {
            "title": "Tâche"
          },
          "fields": {
            "assignee": "Responsable",
            "dueDate": "Échéance",
            "priority": "Priorité"
          },
          "priority": {
            "low": "Standard",
            "medium": "Moyenne",
            "high": "Haute",
            "critical": "Critique"
          },
          "actions": {
            "open": "Ouvrir →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Tâche"
          },
          "fields": {
            "titlePlaceholder": "Nom de la tâche",
            "project": "Projet",
            "column": "Colonne",
            "participants": "Participants"
          },
          "states": {
            "noProject": "Non sélectionné",
            "firstColumn": "Premier statut",
            "failedAllSubscribers": "Impossible d’ajouter les participants à la tâche",
            "failedSubscribers": "Impossible d’ajouter des participants : {{count}}"
          },
          "actions": {
            "close": "Fermer",
            "addParticipant": "Ajouter un membre",
            "cancel": "Annuler",
            "create": "Créer la tâche"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Retour à la liste des projets"
        },
        "accessibility": {
          "actions": "Actions"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Déposez les fichiers ici"
        },
        "toolbar": {
          "heading1": "Titre 1",
          "heading2": "Titre 2",
          "heading3": "Titre 3",
          "insertTable": "Insérer un tableau",
          "addRowAfter": "Ajouter une ligne en dessous",
          "addColumnAfter": "Ajouter une colonne à droite",
          "deleteRow": "Supprimer la ligne",
          "deleteColumn": "Supprimer la colonne",
          "increaseIndent": "Augmenter le retrait",
          "decreaseIndent": "Diminuer le retrait",
          "bulletList": "Liste",
          "orderedList": "Liste numérotée",
          "taskList": "Liste de contrôle",
          "gantt": "Diagramme de Gantt",
          "diagram": "Diagramme",
          "table": "Tableau"
        },
        "actions": {
          "save": "Enregistrer",
          "removeBlock": "Supprimer le bloc"
        },
        "attachments": {
          "attachFile": "Joindre un fichier"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Faire glisser"
        }
      },
      "ganttBlock": {
        "title": "Diagramme de Gantt",
        "stages": "Étapes",
        "addStage": "Nouvelle étape",
        "stageNamePlaceholder": "Nom de l’étape",
        "stagePlaceholder": "Nouvelle étape",
        "unnamedStage": "Étape sans nom",
        "dragStage": "Faire glisser l’étape",
        "color": "Couleur de l’étape",
        "zoom": {
          "day": "Jour",
          "week": "Semaine",
          "month": "Mois"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Fermer le diagramme"
        },
        "states": {
          "loading": "Chargement du diagramme…",
          "loadError": "Impossible de charger le diagramme"
        },
        "actions": {
          "open": "Ouvrir le diagramme"
        },
        "hints": {
          "edit": "Cliquez pour ouvrir l’éditeur"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Gras",
          "italic": "Italique",
          "underline": "Souligné",
          "strike": "Barré",
          "textColor": "Couleur du texte"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Résultats"
      },
      "navigation": {
        "ariaLabel": "Sections de l’analytique du projet"
      },
      "tabs": {
        "general": "Informations générales",
        "team": "Équipe",
        "labels": "Étiquettes"
      }
    }
  },
  projectList: {
    addProject: "Ajouter un projet",
  },
  createMenu: {
    button: "Actions rapides",
    title: "Démarrez une conversation",
    call: "Appel vidéo",
    callHint: "En face à face",
    chat: "Chat",
    chatHint: "Conversation écrite",
    task: "Tâche",
    reminder: "Rappel",
    meeting: "Réunion",
    callError: "Impossible de démarrer l'appel",
    meetingError: "Impossible de créer l'événement",
    selectProject: "Choisissez un projet pour la tâche",
  },
  "messages": {
    newChatTitle: "Nouveau chat",
    openChatAction: "Ouvrir",
    "loading_chats": "Chargement des chats",
    "searchTypeContacts": "Personnes et groupes",
    "title": "Chats",
    "archivedChats": "Chats archivés",
    "allChats": "Tous les chats",
    "emptyFolderList": "Aucun message pour l’instant",
    "emptyFolderListHint": "Les messages de cette connexion apparaîtront ici.",
    "archiveChat": "Archiver",
    "unarchiveChat": "Désarchiver",
    "archiveChatSuccess": "Chat archivé",
    "unarchiveChatSuccess": "Chat remis dans la liste",
    "archiveChatError": "Impossible de mettre à jour l’archive",
    "emptyArchivedList": "Aucun chat dans l’archive pour l’instant",
    "emptyArchivedListHint": "Les chats archivés apparaîtront ici."
  },
  "cookieConsent": {
    "title": "Paramètres des cookies",
    "text": "Nous utilisons les cookies nécessaires au fonctionnement de Branzy. L’analytique n’est activée qu’avec votre consentement.",
    "policy": "Politique de cookies",
    "necessary": "Uniquement les nécessaires",
    "analytics": "Accepter l’analytique",
    "settings": "Paramètres des cookies"
  },
  welcomeTour: {
    skip: "Passer",
    next: "Suivant",
    finish: "Créer la première réunion",
    slides: {
      call: {
        title: "Un appel en deux touches",
        text: "Touchez le bouton d’appel et la salle est prête. Ajoutez des personnes de vos contacts et rejoignez : l’enregistrement démarre. À la fin, le résumé et les suggestions apparaissent.",
      },
      record: {
        title: "Enregistrez une conversation en direct",
        text: "Réunion en présentiel ? Touchez l’enregistrement en direct, confirmez que tout le monde est au courant et parlez. Vous obtenez une transcription et la liste des accords.",
      },
      recap: {
        title: "Résultats : l’IA propose, vous décidez",
        text: "Acceptez ou refusez les tâches suggérées : celles acceptées arrivent aussitôt sur votre tableau. Chaque suggestion renvoie au moment de la conversation.",
      },
    },
  },
  videoCalls: {
    "title": "Appels vidéo",
    "subtitle": "Créez un appel et envoyez le lien à vos collègues. Toute personne disposant du lien peut rejoindre.",
    "newCall": "Nouvel appel vidéo",
    "copy": "Copier le lien",
    "copied": "Lien copié",
    "created": "Appel créé, lien copié",
    "join": "Rejoindre",
    "delete": "Supprimer",
    "deleteTitle": "Supprimer cet appel ?",
    "deleteText": "Le lien ne fonctionnera plus.",
    "room": {
      "title": "Appel vidéo",
      "guest": "invité",
      "screen": "écran",
      "minimize": "Réduire l’appel",
      "reconnecting": "Reconnexion…",
      "reconnectingShort": "Reconnexion…",
      "participantsShort": "{{count}} dans l’appel",
      "camerasOff": "Caméras désactivées",
      "micOff": "Couper le micro",
      "micOn": "Activer le micro",
      "cameraOff": "Désactiver la caméra",
      "cameraOn": "Activer la caméra",
      "shareStart": "Partager l’écran",
      "shareStop": "Arrêter le partage",
      "leave": "Quitter l’appel",
      "returnToCall": "Revenir à l’appel",
      "pill": "Appel · {{time}}"
    },
    "prejoin": {
      "microphone": "Micro",
      "camera": "Caméra",
      "noDevice": "Introuvable",
      "connecting": "Connexion…",
      "withCamera": "Rejoindre avec la caméra",
      "audioOnly": "Audio seulement"
    },
    "guest": {
      "loading": "Chargement de l’appel…",
      "title": "Appel vidéo Branzy",
      "name": "Votre nom"
    },
    "errors": {
      "notFound": "Ce lien d’appel n’est plus valide.",
      "notConfigured": "Les appels vidéo ne sont pas configurés sur le serveur.",
      "join": "Impossible de rejoindre l’appel. Réessayez.",
      "devices": "Pas d’accès à la caméra et au micro. Autorisez-le dans le navigateur.",
      "copy": "Copie impossible. Sélectionnez le lien et copiez-le.",
      "create": "Impossible de créer l’appel.",
      "delete": "Impossible de supprimer l’appel.",
      "load": "Impossible de charger les appels."
    }
  },
};
