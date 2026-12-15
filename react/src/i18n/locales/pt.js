export const pt = {
  desktopUpdate: {
    available: "A versão {{version}} está disponível",
    downloading: "A transferir a atualização… {{percent}}%",
    ready: "A versão {{version}} está pronta a instalar",
    error: "Não foi possível transferir a atualização",
    afterCall: "Pode atualizar depois da chamada",
    restart: "Reiniciar",
  },
  repeats: {
    tab: "Repetições", projected: "Repetição futura", loading: "Carregando…", loadError: "Não foi possível carregar as repetições", retry: "Tentar novamente",
    noDue: "Sem prazo", completedOn: "Concluída em {{date}}", more: "Mostrar anteriores",
    status: { cancelled: "Cancelada", inProgress: "Em andamento", done: "Concluída", onTime: "Concluída no prazo", late: "Concluída com atraso" },
  },
  requestForms: {"formsTitle": "Formulários de pedido", "title": "Solicitações", "create": "Novo formulário de pedido", "hint": "Os colegas preenchem uma solicitação, ela passa pela aprovação e vira tarefa.", "empty": "Ainda não há formulários de pedido.", "noProject": "Nenhum projeto escolhido", "enabled": "Aceitando solicitações", "disabled": "Desativado", "name": "Nome do formulário", "description": "Para que serve este formulário", "taskSection": "Para onde vai a tarefa", "project": "Projeto", "chooseProject": "Escolha um projeto", "column": "Coluna", "firstColumn": "Primeira coluna", "questions": "Perguntas", "questionText": "Pergunta", "route": "Aprovação", "routeHint": "As etapas acontecem uma após a outra. Sem etapas, a solicitação vira tarefa na hora.", "executors": "Quem faz a tarefa", "executorsHint": "Essas pessoas entram na tarefa quando a solicitação é aprovada.", "addAssignee": "Adicionar pessoa", "responsible": "Responsável", "noResponsible": "Não escolhido", "delete": "Excluir", "types": {"list": "Lista", "number": "Número", "text": "Texto"}, "targets": {"priority": "Prioridade"}, "errors": {"generic": "Algo deu errado. Tente novamente.", "bad_name": "Introduza o nome do formulário.", "bad_description": "A descrição é longa demais.", "bad_project": "Escolha um projeto para as tarefas.", "bad_column": "Escolha outra coluna.", "project_access_denied": "Você não pode criar tarefas neste projeto.", "access_denied": "Só os administradores da empresa podem alterar formulários de pedido.", "bad_label": "Toda pergunta precisa de um texto.", "bad_options": "Preencha as opções: sem vazias nem repetidas.", "bad_questions": "Verifique as perguntas.", "no_executors": "Escolha quem fará a tarefa.", "unknown_user": "Alguém nas configurações da solicitação não está mais na empresa.", "unknown_team": "Uma das equipes não existe mais.", "bad_responsible": "O responsável precisa estar entre os designados.", "too_many_executors": "Designados demais.", "too_many_members": "Pessoas demais em uma etapa.", "too_many_forms": "A empresa tem demasiados formulários de pedido.", "not_found": "A solicitação não está mais disponível.", "no_questions": "Adicione pelo menos uma pergunta.", "too_deep": "A árvore é profunda demais.", "bad_term": "Escolha outro prazo."}, "cancel": "Cancelar", "confirmDelete": "Excluir? Clique novamente", "multiple": "Permitir vários valores", "removeOption": "Remover opção", "optionName": "Nome da opção", "addOption": "Adicionar opção", "newQuestion": "Nova pergunta", "deleteForm": "Eliminar formulário", "answerType": "Tipo de resposta", "steps": {"form": "Formulário", "questions": "Perguntas", "task": "Tarefa", "approval": "Aprovação", "activate": "Ativar"}, "start": "Início", "followUp": "Adicionar pergunta seguinte", "numberHint": "A resposta é um número inteiro.", "textHint": "A resposta é um texto livre.", "next": "Avançar", "back": "Voltar", "done": "Concluir", "addTeam": "Adicionar equipe", "activateTitle": "Ativar o formulário", "activateHint": "Depois de ativado, os colegas podem enviar pedidos com este formulário.", "views": {"new": "Nova solicitação", "mine": "Minhas solicitações", "incoming": "Recebidas"}, "status": {"draft": "Rascunho", "on_approval": "Em aprovação", "approved": "Aprovada", "rejected": "Não aprovada", "withdrawn": "Retirada"}, "choose": "Escolha…", "submit": "Enviar solicitação", "saveAnswers": "Salvar respostas", "editAnswers": "Alterar respostas", "noAvailable": "Ainda não há solicitações disponíveis. Um administrador as ativa em Company → Formulários de pedido.", "noRequests": "Ainda não há solicitações.", "projectUnavailable": "A tarefa não foi criada: o projeto desta solicitação não está disponível.", "requestErrors": {"form_unavailable": "Esta solicitação não é mais aceita.", "form_broken": "A solicitação está mal configurada. Os administradores foram avisados.", "answer_required": "Responda todas as perguntas.", "bad_answer": "A solicitação mudou. Confira suas respostas.", "not_editable": "Esta solicitação não pode mais ser alterada.", "not_submittable": "Esta solicitação já foi enviada.", "not_found": "A solicitação não está disponível."}, "term": "Prazo", "noTerm": "Sem prazo", "progress": {"title": "Andamento da tarefa", "due": "Vence em {{date}}", "noDue": "Sem data limite", "overdue": "Atrasada, dias: {{count}}", "done": "Concluída em {{date}}", "deleted": "A tarefa foi excluída."}, "search": "Buscar solicitações", "nothingFound": "Nada encontrado.", "formsSearch": "Pesquisar formulários"},
  approvals: {"cancel": "Cancelar", "loading": "Carregando…", "tab": "Aprovação", "open": "Abrir", "you": "Você", "stage": "Etapa {{number}}", "round": "Rodada {{number}}", "decision": {"approved": "Aprovado", "rejected": "Não aprovado", "auto": "Aprovado por padrão", "autoRejected": "Não aprovado (prazo encerrado)", "yourTurn": "Falta a sua decisão", "waiting": "Aguardando"}, "stageState": {"approved": "Concluída", "rejected": "Rejeitada", "activeUntil": "Até {{date}}", "waiting": "Depois da etapa {{number}}"}, "panel": {"active": "Em aprovação", "approved": "Aprovado", "rejected": "Não aprovado", "dueToday": "Vence hoje", "startedBy": "Iniciada por {{name}}", "taskChanged": "A tarefa foi alterada depois do envio.", "comments": "Comentários", "decisionPlaceholder": "Comentário sobre a decisão…", "approve": "Aprovar", "reject": "Não aprovar", "withdraw": "Retirar", "withdrawText": "A aprovação será interrompida e as pessoas do fluxo perderão o acesso à tarefa. O fluxo é mantido: você pode alterá-lo e enviar novamente.", "resend": "Enviar novamente", "newRoute": "Novo fluxo", "sharedForApproval": "Esta tarefa foi compartilhada com você para aprovação.", "daysLeft_one": "Falta {{count}} dia", "daysLeft_other": "Faltam {{count}} dias", "withdrawn": "Retirada"}, "delegate": {"title": "Adicionar aprovador", "submit": "Adicionar"}, "send": {"title": "Enviar para aprovação", "submit": "Enviar", "hint": "As etapas seguem uma após a outra e as pessoas de uma etapa aprovam em paralelo. Quem é adicionado abaixo de um aprovador opina, a decisão continua com o aprovador. Sem resposta no prazo, conta como aprovação.", "term": "Prazo", "removeStage": "Remover etapa", "addStage": "Adicionar etapa", "notePlaceholder": "O que precisa ser aprovado…", "workingDays_one": "{{count}} dia útil", "workingDays_other": "{{count}} dias úteis", "total_one": "Total: {{count}} dia útil", "total_other": "Total: {{count}} dias úteis", "withdrawnHint": "A aprovação foi retirada. Altere o fluxo e envie novamente."}, "picker": {"addPerson": "Adicionar uma pessoa…", "remove": "Remover", "done": "Pronto", "groupName": "Nome do grupo", "companyWide": "Disponível para toda a empresa", "deleteGroup": "Excluir grupo", "confirmDelete": "Clique novamente para excluir o grupo", "editGroup": "Editar grupo", "nothing": "Ninguém encontrado"}, "errors": {"generic": "Algo deu errado. Tente novamente.", "already_active": "Esta tarefa já está em aprovação.", "access_denied": "Você não tem permissão.", "unknown_user": "Uma dessas pessoas não pode ser adicionada: ela não está no projeto nem na sua empresa.", "unknown_group": "O grupo não está mais disponível.", "empty_stage": "Cada etapa precisa de pelo menos uma pessoa.", "too_many_members": "Pessoas demais em uma etapa.", "too_many_groups": "Você tem grupos demais.", "bad_name": "Digite o nome do grupo.", "no_company": "Você não faz parte de uma empresa.", "not_your_turn": "Sua decisão não é mais esperada.", "not_active": "A aprovação já foi encerrada.", "already_decided": "Você já decidiu.", "already_in_stage": "Essas pessoas já estão na etapa.", "too_deep": "Não é possível repassar mais.", "not_rejected": "Só uma aprovação rejeitada pode ser reenviada."}, "list": {"title": "Aprovações", "pending": "À minha espera", "mine": "Iniciadas por mim", "done": "Concluídas", "all": "Todas as aprovações", "withdrawn": "Retirada", "emptyPending": "Nada aguarda a sua decisão.", "emptyMine": "Envie uma tarefa para aprovação pelo menu dela.", "emptyDone": "Ainda não há aprovações concluídas."}, "groups": {"apply": "Aplicar grupo", "save": "Salvar como grupo", "update": "Atualizar grupo", "empty": "Ainda não há grupos salvos", "summary": "Etapas: {{stages}} · pessoas: {{people}}"}, "assignments": {"title": "Atribuições", "routeHint": "As pessoas a quem atribui tarefas estão na rota. Mude-as de etapa se a ordem importar.", "missing": "Não decidem na rota: {{names}}. As atribuições ficam em rascunho.", "send": "Enviar aos responsáveis", "sent": "Enviado", "returned": "Devolvido", "return": "Devolver", "returnTitle": "Devolver com um comentário", "returnPlaceholder": "O que não serve…", "after": "Depois de: {{names}}", "accept": "Aceitar", "acceptTitle": "Levar para o seu quadro", "project": "Projeto", "noProjects": "Não há projeto para a tarefa. Crie um primeiro.", "accepted": "Aceite"}},
  phases: { all: "Todas as fases", none: "Sem fase", allShort: "Todas", completed: "Concluídas", create: "Nova fase", name: "Nome", description: "Descrição", start: "Início", end: "Fim", badDates: "O início não pode ser depois do fim", color: "Cor", delete: "Excluir fase", deleteConfirm: "Excluir? As tarefas permanecem", saveError: "Não foi possível salvar a fase", assign: "Definir fase", assignError: "Não foi possível alterar a fase", field: "Fase", edit: "Editar", complete: "Concluir fase", reopen: "Reabrir fase", archive: "Arquivar", archived: "Arquivada", done: "Concluída", progress: "Progresso", namePlaceholder: "Nome da fase", createFor: "Criar fase “{{name}}”", ready: "Pronto" },
  chatEmptyPrompt: "Inicie uma conversa com a sua equipa",
  agentChatEmpty: "Trabalhe nesta tarefa com {{name}}",
  agentDockTask: "Tarefa",
  agentDockProject: "Projeto",
  agentDockNoContext: "Sem contexto",
  agentDockOpen: "Conversar com {{name}}",
  agentDockClose: "Fechar chat",
  agentDockToTab: "Mostrar em uma aba da tarefa",
  agentDockFloat: "Abrir em janela flutuante",
  agentDockConnectMcp: "Conectar Branzy MCP",
  agentMcpChecking: "Verificando o Branzy MCP…",
  agentMcpOk: "Branzy MCP está conectado",
  agentMcpMissing: "Branzy MCP não foi adicionado",
  agentMcpAuth: "Branzy MCP exige login",
  agentMcpFailed: "Branzy MCP não responde",
  agentMcpUnknown: "Não foi possível verificar o Branzy MCP",
  agentMcpStepsClaude: "Execute este comando no terminal, depois abra o claude, digite /mcp e entre no Branzy. Em seguida, clique em Atualizar.",
  agentMcpStepsCodex: "Execute estes comandos no terminal, entre no Branzy pelo navegador e clique em Atualizar.",
  agentMcpRefresh: "Atualizar",
  agentMcpGuide: "Instruções do Branzy MCP",
  agentBridgeDownload: "Baixar o Branzy",
  agentBridgeStepCli: "Verifique se o Codex ou o Claude Code está instalado no seu computador.",
  agentBridgeStepInstall: "Instale o aplicativo Branzy e abra-o.",
  agentBridgeStepRefresh: "Clique em “Atualizar”.",
  agentDockConnect: "Conectar agente",
  agentDockNotConnected: "Não conectado",
  agentDockSettings: "Configurações do agente",
  agentDockBack: "Voltar",
  agentDockConnector: "Conector",
  agentDockConnectTitle: "Trabalhe com um agente de IA no Branzy",
  agentDockConnectText: "Ative o Branzy Bridge, escolha Claude Code ou Codex e conecte o Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Escolha o avatar do agente",
  agentAvatarText: "Ele fica na coluna esquerda e abre esta janela.",
  agentAvatarRobot: "Robô",
  agentAvatarOwl: "Coruja",
  agentAvatarCube: "Cubo",
  agentBridgeConnected: "Branzy Bridge está conectado",
  agentGeneralChatEmpty: "Pergunte a {{name}} sobre o seu trabalho",
  agentUserTools: "Minhas ferramentas do Claude",
  agentUserToolsDescription: "Suas skills, conectores e Chrome. As respostas consomem mais do seu limite.",
  projectsPage: { title: "Projetos", loading: "A carregar projetos…", error: "Não foi possível carregar os projetos.", retry: "Tentar novamente", empty: "Ainda não há projetos.", unnamed: "Projeto sem título", settings: "Definições do projeto", settingsFor: "Definições de {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Configurações",
        "ariaNav": "Seções de configurações",
        "tabs": {
          "profile": "Perfil",
          "notifications": "Notificações",
          "feedback": "Feedback",
          "legal": "Informações legais",
          "subscription": "Assinatura"
        }
      },
      "actions": {
        "saveProfile": "Salvar perfil"
      },
      "errors": {
        "namePartsRequired": "Informe nome e sobrenome",
        "aboutMeTooLong": "A descrição não pode ter mais de 2000 caracteres",
        "profileSaveFailed": "Não foi possível salvar o perfil",
        "passwordChangeFailed": "Erro ao alterar a senha",
        "passwordsNotMatch": "As senhas não coincidem"
      },
      "notifications": {
        "passwordChanged": "Senha alterada"
      },
      "logoutModal": {
        "title": "Sair da conta?",
        "description": "Tem certeza de que deseja sair da conta? Para entrar novamente, será necessário inserir suas credenciais.",
        "cancel": "Cancelar",
        "confirm": "Sim, sair"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Feedback",
        "description": "Faça uma pergunta ou conte um problema diretamente ao nosso suporte."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Suporte Branzy",
        "writeButton": "Escrever"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Aparência",
        "subtitle": "Escolha o tema: claro, escuro ou automático (como no sistema).",
        "system": {
          "aria": "Tema do sistema",
          "label": "Como no sistema",
          "description": "O tema muda junto com as configurações do sistema"
        },
        "light": {
          "aria": "Tema claro",
          "label": "Claro",
          "description": "Fundo branco, texto escuro"
        },
        "dark": {
          "aria": "Tema escuro",
          "label": "Escuro",
          "description": "Fundo escuro, texto claro"
        }
      },
      "language": {
        "title": "Idioma da interface",
        "subtitle": "Escolha o idioma que será usado no Branzy.",
        "option": {
          "ru": "Russo",
          "en": "Inglês"
        }
      },
      "profile": {
        "firstNameLabel": "Nome",
        "firstNamePlaceholder": "Nome",
        "secondNameLabel": "Sobrenome",
        "secondNamePlaceholder": "Sobrenome",
        "editProfile": "Editar perfil",
        "saveProfile": "Salvar perfil",
        "aboutMePlaceholder": "Conte um pouco sobre você",
        "emailChange": {
          "save": "Salvar e-mail",
          "edit": "Editar e-mail"
        },
        "emailVerification": {
          "verified": "Confirmado",
          "sentLabel": "E-mail enviado",
          "action": "Confirmar",
          "loading": "Carregando…",
          "sent": "E-mail com o código enviado",
          "error": "Não foi possível enviar o e-mail com o código",
          "codeDescription": "Insira o código de 6 dígitos enviado para {{email}}.",
          "invalidCode": "Código incorreto",
          "cancel": "Cancelar"
        }
      },
      "password": {
        "title": "Alteração de senha",
        "description": "Para a segurança da sua conta, defina uma senha forte.",
        "newPasswordLabel": "Nova senha",
        "repeatPasswordLabel": "Repita a senha",
        "submitButton": "Alterar senha"
      },
      "account": {
        "title": "Conta",
        "description": "Gerenciamento e exclusão da conta.",
        "configure": "Configurar"
      },
      "logout": {
        "title": "Sair da conta",
        "action": "Sair"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Avatar do usuário",
        "preview": "Pré-visualização"
      },
      "actions": {
        "change": "Alterar imagem",
        "save": "Salvar"
      },
      "modal": {
        "title": "Escolher imagem",
        "noImage": "Nenhuma imagem selecionada",
        "selectButton": "Escolher imagem"
      },
      "notifications": {
        "uploaded": "Foto do perfil atualizada"
      }
    },
    "legalTab": {
      "header": {
        "title": "Informações legais",
        "subtitle": "Os documentos abrem em uma nova guia em branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Política de privacidade",
          "description": "Como coletamos, usamos e protegemos seus dados pessoais."
        },
        "terms": {
          "title": "Termos de uso",
          "description": "Regras de uso da plataforma Branzy."
        },
        "cookies": {
          "title": "Política de cookies",
          "description": "Quais cookies usamos e por quê."
        }
      },
      "analytics": {
        "title": "Cookies analíticos",
        "description": "Ajudam a melhorar o Branzy com base em estatísticas de uso (Yandex Metrica, Google Analytics). Podem ser desativados a qualquer momento."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Configurações de notificações",
        "subtitle": "Escolha os canais pelos quais deseja receber notificações."
      },
      "errors": {
        "load": "Não foi possível carregar as configurações de notificações"
      },
      "work": {
        "title": "Notificações de trabalho",
        "subtitle": "Tarefas e reuniões.",
        "mail": {
          "label": "Receber notificações de trabalho por e-mail",
          "description": "Os e-mails sobre tarefas chegam à sua caixa de entrada e abrem a página certa ao clicar."
        }
      },
      "private": {
        "title": "Notificações pessoais",
        "subtitle": "Mensagens pessoais e grupos.",
        "mail": {
          "label": "Receber notificações pessoais por e-mail",
          "description": "Os e-mails sobre mensagens pessoais e grupos chegam à sua caixa de entrada e abrem a página certa ao clicar."
        }
      },
      "sound": {
        "title": "Som",
        "subtitle": "Sinais sonoros ao enviar e receber mensagens neste navegador.",
        "label": "Notificações sonoras",
        "description": "Tocar um som em novas mensagens."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integrações",
        "subtitle": "Conexões pessoais da sua conta com serviços externos."
      },
      "states": {
        "loading": "Carregando…",
        "empty": "Ainda não há integrações pessoais ativas.",
        "active": "Ativo"
      },
      "actions": {
        "add": "Conectar mais em Extensões",
        "disconnect": "Desconectar"
      },
      "notifications": {
        "disconnected": "Integração desconectada"
      },
      "errors": {
        "disconnect": "Não foi possível desconectar a integração"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Gerenciar assinaturas",
        "subtitle": "Escolha um plano pessoal ou de equipe e gerencie as licenças compradas."
      },
      "tabs": {
        "my": "Minha assinatura",
        "team": "Licenças de equipe"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Voltar"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Para a assinatura"
      },
      "states": {
        "loading": "Carregando a empresa…",
        "error": "Empresa indisponível"
      },
      "name": {
        "title": "Nome",
        "description": "É assim que a empresa aparece na assinatura.",
        "label": "Nome da empresa",
        "save": "Salvar"
      },
      "admins": {
        "title": "Responsáveis pela assinatura",
        "hint": "Eles adicionam e removem pessoas da assinatura e escolhem outros responsáveis. Pelo menos um deve permanecer.",
        "grant": "Designar",
        "revoke": "Remover"
      },
      "tokens": {
        "title": "Tokens",
        "hint": "Os tokens permitem que o sistema de RH da empresa crie e bloqueie automaticamente as contas dos funcionários.",
        "add": "Adicionar",
        "empty": "Ainda não há tokens",
        "issued": "Criado",
        "lastUsed": "Usado",
        "neverUsed": "ainda não usado",
        "reissue": "Reemitir",
        "revoke": "Revogar",
        "types": {
          "scim": "Token SCIM"
        }
      },
      "reveal": {
        "title": "Token SCIM criado",
        "close": "Concluído",
        "warning": "O token é mostrado apenas uma vez. Copie-o agora e cole nas configurações do Entra ID ou do Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Cancelar",
        "reissueTitle": "Reemitir o token?",
        "revokeTitle": "Revogar o token?",
        "reissueText": "O token anterior deixará de funcionar imediatamente. O novo precisará ser colado no sistema de RH.",
        "revokeText": "O sistema de RH não poderá mais criar nem bloquear contas até que você crie um novo token."
      },
      "notifications": {
        "renamed": "Nome salvo",
        "tokenRevoked": "Token revogado"
      },
      "errors": {
        "rename": "Não foi possível salvar o nome",
        "admin": "Não foi possível alterar os responsáveis",
        "tokenCreate": "Não foi possível criar o token",
        "tokenRevoke": "Não foi possível revogar o token"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Qual é o nome da sua empresa?",
        "hint": "A assinatura será feita em nome da empresa, para que você possa gerenciá-la junto com a equipe."
      },
      "fields": {
        "companyNamePlaceholder": "Nome da empresa"
      },
      "summary": {
        "plan": "Pro para {{count}} usuários",
        "periodYear": "por ano",
        "periodMonth": "por mês"
      },
      "states": {
        "loading": "Carregando o plano…",
        "planMissing": "Plano não encontrado. Escolha-o novamente."
      },
      "actions": {
        "toPlans": "Para os planos",
        "continue": "Ir para o pagamento"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licença ativada"
      },
      "errors": {
        "unavailable": "O pagamento está indisponível no momento. Tente mais tarde.",
        "purchase": "Não foi possível ativar a licença"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Empresa",
        "manage": "Configurações da empresa"
      },
      "header": {
        "title": "Assinatura",
        "subtitle": "Licenças, membros e renovação"
      },
      "states": {
        "loading": "Carregando suas assinaturas…",
        "loadingMembers": "Carregando os membros…",
        "empty": "Você ainda não tem uma assinatura ativa."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Plano Pro",
        "seatSummary": "Vagas",
        "totalSlots": "Total de vagas",
        "seatsInUse": "Vagas ocupadas: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "anual",
        "billingMonth": "mensal",
        "pricePerYear": "/ ano",
        "pricePerMonth": "/ mês",
        "seats": "{{count}} vagas",
        "periodEnds": "Pago até: {{date}}",
        "paidThrough": "Pago até",
        "availableSlots": "Vagas livres",
        "occupiedSeats": "{{used}}/{{total}} vagas"
      },
      "status": {
        "pending": "Aguardando pagamento",
        "active": "Ativa",
        "pastDue": "Pagamento necessário",
        "cancelAtPeriodEnd": "Renovação desativada",
        "expired": "Expirada",
        "canceled": "Cancelada"
      },
      "actions": {
        "updating": "Atualizando…",
        "resumeRenewal": "Ativar renovação automática",
        "cancelRenewal": "Cancelar assinatura",
        "cancelHint": "O acesso será mantido até o fim do período pago",
        "buyLicense": "Comprar licença",
        "buyAnotherPackage": "Comprar outro pacote",
        "paymentHistory": "Histórico de pagamentos",
        "modifySubscription": "Alterar assinatura",
        "choosePlan": "Escolher licença",
        "addMember": "Adicionar membro",
        "add": "Adicionar",
        "removeMember": "Remover da assinatura",
        "closePicker": "Fechar"
      },
      "notifications": {
        "renewalResumed": "Renovação automática ativada",
        "renewalCanceled": "Renovação automática desativada",
        "subscriptionModified": "Assinatura alterada",
        "memberAdded": "Membro adicionado à assinatura",
        "memberRemoved": "Membro removido da assinatura"
      },
      "errors": {
        "renewal": "Não foi possível alterar a renovação automática",
        "memberAdd": "Não foi possível adicionar o membro",
        "memberRemove": "Não foi possível remover o membro",
        "seatsLoad": "Não foi possível carregar as vagas. Tentar novamente",
        "modifySubscription": "Não foi possível alterar a assinatura",
        "previewSubscription": "Não foi possível calcular o custo"
      },
      "members": {
        "title": "Membros da assinatura",
        "description": "Você gerencia as vagas desta licença",
        "owner": "Titular da licença",
        "assigned": "Esta licença foi atribuída a você pelo titular.",
        "pickerTitle": "Procure uma pessoa para adicioná-la"
      },
      "cancelModal": {
        "title": "Cancelar a assinatura?",
        "description": "A renovação automática será desativada. Os membros mantêm o acesso até o fim do período pago.",
        "cancel": "Não cancelar",
        "confirm": "Cancelar assinatura",
        "confirming": "Cancelando…"
      },
      "memberRemoveModal": {
        "title": "Remover o membro?",
        "description": "{{name}} perderá o acesso à assinatura.",
        "cancel": "Cancelar",
        "confirm": "Remover da assinatura",
        "removing": "Removendo…"
      },
      "paymentHistory": {
        "title": "Histórico de pagamentos",
        "close": "Fechar",
        "loading": "Carregando os pagamentos…",
        "empty": "Ainda não há pagamentos",
        "error": "Não foi possível carregar o histórico de pagamentos",
        "status": {
          "succeeded": "Bem-sucedido",
          "failed": "Malsucedido"
        }
      },
      "modifyModal": {
        "title": "Alterar assinatura",
        "description": "Escolha o tamanho do Pro. O período de pagamento permanecerá o mesmo.",
        "cancel": "Cancelar",
        "confirm": "Aplicar alterações",
        "saving": "Salvando…",
        "loading": "Carregando os pacotes…",
        "calculating": "Calculando o custo…",
        "loadError": "Não foi possível carregar os pacotes",
        "package": "Pacote",
        "assignedSeats": "Vagas ocupadas agora: {{count}}",
        "currentPeriod": "Valor adicional do período atual",
        "nextPeriod": "Pagamento a partir do próximo período",
        "remainingDays": "Proporcional aos {{count}} dias restantes",
        "fullPrice": "Custo total do pacote escolhido",
        "shrinkBlocked": "Não é possível reduzir o pacote enquanto as vagas ocupadas por usuários não forem liberadas."
      }
    },
    "subscriptionModification": {
      "title": "Alterar o Pro",
      "subtitle": "Altere o número de vagas e veja o custo com antecedência.",
      "billing": {
        "year": "anual",
        "month": "mensal"
      },
      "actions": {
        "back": "Para a assinatura",
        "save": "Aplicar alterações",
        "saving": "Salvando…"
      },
      "states": {
        "loading": "Carregando a assinatura…",
        "calculating": "Calculando o custo…"
      },
      "errors": {
        "load": "Não foi possível carregar a assinatura",
        "preview": "Não foi possível calcular o custo",
        "save": "Não foi possível alterar a assinatura"
      },
      "notifications": {
        "saved": "Assinatura alterada"
      },
      "package": {
        "label": "Novo pacote",
        "occupied": "Vagas ocupadas: {{count}}",
        "shrinkBlocked": "Antes de reduzir, libere as vagas ocupadas por usuários."
      },
      "prices": {
        "current": "Valor adicional do período atual",
        "next": "Pagamento a partir do próximo período",
        "discount": "Valor do desconto",
        "discountAmount": "Desconto {{amount}}",
        "remaining": "Proporcional aos {{count}} dias restantes",
        "full": "Custo total do pacote escolhido",
        "discountPercent": "Desconto de {{count}}% no próximo período",
        "noDiscount": "Nenhum desconto se aplica ao pacote escolhido"
      }
    },
    "subscriptionPayments": {
      "title": "Histórico de pagamentos",
      "subtitle": "Operações bem-sucedidas e malsucedidas desta assinatura.",
      "actions": {
        "back": "Para a assinatura"
      },
      "states": {
        "loading": "Carregando os pagamentos…",
        "error": "Não foi possível carregar o histórico de pagamentos",
        "empty": "Ainda não há pagamentos"
      },
      "status": {
        "succeeded": "Bem-sucedido",
        "failed": "Malsucedido"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Voltar ao perfil"
      },
      "header": {
        "title": "Exclusão da conta",
        "warning": "A exclusão da conta é irreversível. Você perderá o acesso em todos os dispositivos. Um novo cadastro não restaurará seus dados."
      },
      "states": {
        "loading": "Verificando os dados relacionados…"
      },
      "actions": {
        "retry": "Tentar novamente",
        "sendCode": "Enviar código",
        "resend": "Enviar o código novamente",
        "sending": "Enviando…",
        "submit": "Excluir conta",
        "deleting": "Removendo…"
      },
      "data": {
        "removed": "O que será excluído",
        "personalData": "Dados pessoais do perfil, avatar, métodos de login, assinaturas push e integrações pessoais.",
        "summary": "Projetos sem outros membros: {{projects}}. Tarefas: {{tasks}}. As mensagens e os anexos deles também serão excluídos.",
        "retained": "O que será mantido",
        "sharedData": "Projetos com outros membros, suas tarefas e arquivos permanecerão inalterados. Chats independentes, mensagens e reuniões serão mantidos. No histórico, você aparecerá como usuário excluído. A propriedade de projetos compartilhados não é transferida automaticamente."
      },
      "confirmation": {
        "password": "Senha atual",
        "emailHint": "Confirme a exclusão com o código enviado ao e-mail verificado da conta.",
        "codeSent": "Código enviado. Ele é válido por 10 minutos.",
        "code": "Código do e-mail",
        "verifyEmail": "Primeiro confirme o e-mail no perfil ou defina uma senha. Depois volte a esta página.",
        "confirmation": "Digite DELETE para confirmar a exclusão"
      },
      "errors": {
        "loadFailed": "Não foi possível obter a lista de dados. Tente novamente.",
        "rateLimited": "Muitas tentativas. Tente novamente mais tarde.",
        "codeFailed": "Não foi possível enviar o código. Verifique a confirmação do e-mail e tente novamente.",
        "previewChanged": "Os dados mudaram. Verifique a lista atualizada e confirme a exclusão novamente.",
        "invalidConfirmation": "Senha ou código incorretos, ou o código expirou.",
        "deleteFailed": "Não foi possível confirmar a exclusão. Verifique a conexão e tente novamente."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Entrar no Branzy",
      subtitle: "Vamos abrir o navegador para você entrar. Depois você voltará para cá.",
      button: "Entrar pelo navegador",
      waiting: "Aguardando o login no navegador…",
      failed: "Não foi possível entrar. Tente novamente.",
    },
    desktopApprove: {
      title: "Entrar no aplicativo Branzy",
      as: "Permitir que o aplicativo acesse sua conta",
      allow: "Permitir",
      deny: "Cancelar",
      done: "Pronto. Você pode voltar ao aplicativo.",
      invalid: "Este link de acesso é inválido ou expirou. Inicie o login novamente pelo aplicativo.",
    },
    "emailCode": {
      "fields": {
        "code": "Código de confirmação do e-mail",
        "digit": "Dígito {{count}}"
      },
      "actions": {
        "resend": "Reenviar o código",
        "resendIn": "Reenvio em {{seconds}} s"
      },
      "states": {
        "resending": "Enviando…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Entrar",
        "emailConfirm": "Esqueceu a senha?",
        "signUp": "Cadastro gratuito",
        "or": "ou"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "voce@exemplo.com",
        "password": "Senha",
        "passwordPlaceholder": "Digite a senha"
      },
      "states": {
        "loading": "Carregando…"
      },
      "accessibility": {
        "googleLogin": "Entrar com o Google"
      },
      "account": {
        "noAccount": "Ainda não tem uma conta?"
      },
      "header": {
        "title": "Transforme a comunicação em resultados",
        "description": "Projetos, tarefas e reuniões: tudo em um só lugar."
      }
    },
    "termsAgreement": {
      "title": "Boas-vindas ao Branzy",
      "description": "Antes de começar, leia os documentos legais e aceite-os.",
      "accept": "Aceitar e continuar",
      "prefix": "Ao continuar, aceito os ",
      "terms": "Termos de uso",
      "connector": " e a ",
      "privacy": "Política de privacidade"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Voltar",
        "submit": "Enviar código"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "Digite seu e-mail"
      },
      "header": {
        "title": "Login por confirmação de e-mail",
        "description": "Enviaremos um código para que você entre sem senha.",
        "codeDescription": "Insira o código de 6 dígitos enviado para {{email}}."
      },
      "notifications": {
        "invalidEmail": "Digite um e-mail válido",
        "invalidCode": "Código incorreto",
        "restoreError": "Não foi possível enviar o e-mail. Tente mais tarde",
        "accountNotFound": "Nenhuma conta encontrada com este e-mail"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Voltar",
        "submit": "Cadastrar-se"
      },
      "fields": {
        "firstName": "Nome",
        "firstNamePlaceholder": "Digite seu nome",
        "secondName": "Sobrenome",
        "secondNamePlaceholder": "Digite seu sobrenome"
      },
      "header": {
        "title": "Qual é o seu nome?",
        "description": "Informe nome e sobrenome para que os outros usuários saibam com quem estão conversando.",
        "descriptionWithEmail": "A conta {{email}} ainda não existe. Informe nome e sobrenome para concluir o cadastro."
      },
      "errors": {
        "namePartsRequired": "Digite nome e sobrenome",
        "nameTooLong": "Nome e sobrenome não podem ter mais de 50 caracteres cada"
      },
      "states": {
        "submitting": "Cadastrando…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Voltar",
        "backToLogin": "Voltar ao login",
        "continue": "Continuar",
        "submit": "Cadastrar-se",
        "next": "Avançar",
        "choosePhoto": "Escolher foto",
        "skip": "Pular"
      },
      "notifications": {
        "codeSent": "Enviamos um código de 6 dígitos para o seu e-mail"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "voce@exemplo.com",
        "password": "Senha",
        "passwordPlaceholder": "Crie uma senha",
        "passwordRepeat": "Repita a senha",
        "passwordRepeatPlaceholder": "Repita a senha",
        "firstName": "Nome",
        "firstNamePlaceholder": "Digite seu nome",
        "secondName": "Sobrenome",
        "secondNamePlaceholder": "Digite seu sobrenome"
      },
      "header": {
        "title": "Cadastro rápido",
        "codeDescription": "Insira o código de 6 dígitos enviado para {{email}}.",
        "description": "Crie uma conta do Branzy com seu e-mail para ir direto às tarefas e aos quadros.",
        "passwordDescription": "Crie uma senha para a sua conta.",
        "nameDescription": "Informe nome e sobrenome para que os outros usuários saibam com quem estão conversando.",
        "avatarTitle": "Adicione uma foto de perfil",
        "avatarDescription": "Assim os colegas vão reconhecer você com mais facilidade. Você pode trocar a foto depois."
      },
      "success": {
        "title": "Obrigado por se cadastrar no Branzy!",
        "description": "Explore as tarefas e as reuniões para se familiarizar mais rápido e descobrir todos os recursos do app."
      },
      "captcha": {
        "hint": "Confirme que você não é um robô.",
        "sitekeyMissing": "O reCAPTCHA não está configurado."
      },
      "errors": {
        "invalidEmail": "Digite um e-mail válido",
        "nameRequired": "Digite seu nome",
        "namePartsRequired": "Digite nome e sobrenome",
        "nameTooLong": "Nome e sobrenome não podem ter mais de 50 caracteres cada",
        "passwordTooShort": "A senha deve ter pelo menos 6 caracteres",
        "passwordsMismatch": "As senhas informadas são diferentes",
        "requestFailed": "Erro ao se cadastrar",
        "avatarUploadFailed": "Não foi possível enviar a foto",
        "termsRequired": "Aceite os Termos de uso para continuar"
      },
      "states": {
        "submitting": "Cadastrando…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Saindo do Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Login realizado com sucesso",
        "profileLoadFailed": "Não foi possível carregar o perfil após o login",
        "invalidCredentials": "E-mail ou senha incorretos",
        "serverUnavailable": "Servidor indisponível. Tente mais tarde.",
        "termsRequired": "Aceite os Termos de uso para continuar"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Idioma da interface"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Compartilhar"}}, "shareContact": {"title": "Compartilhar contato", "send": "Enviar", "success": "Contato enviado", "error": "Não foi possível enviar o contato. Toque em “Enviar” para tentar de novo."}},
    "soundBar": {
      "actions": {
        "cancel": "Cancelar gravação",
        "stopAndSend": "Parar e enviar a gravação"
      },
      "states": {
        "sending": "Enviando…",
        "starting": "Iniciando…",
        "sendingVoice": "Enviando mensagem de voz",
        "loading": "Carregando…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Comandos"
      },
      "actions": {
        "settings": "Configurações"
      },
      "commands": {
        "task": {
          "label": "Tarefa",
          "description": "Criar e atribuir uma tarefa"
        },
        "meeting": {
          "label": "Reunião",
          "description": "Agendar uma reunião"
        },
        "call": {
          "label": "Chamada",
          "description": "Iniciar uma videochamada ou chamada de áudio neste chat"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Enviar um arquivo ao Google Drive e compartilhar"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Enviar um arquivo ao Yandex Disk e compartilhar"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Enviar um arquivo ao Dropbox e compartilhar"
        },
        "find": {
          "label": "Encontrar tarefa",
          "description": "Encontrar uma tarefa no quadro e publicar no canal"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Convite para um projeto"
      },
      "states": {
        "invitedBy": "Convidado por {{name}}",
        "acceptError": "Não foi possível aceitar o convite",
        "declineError": "Não foi possível recusar o convite"
      },
      "actions": {
        "dismiss": "Ocultar convite",
        "decline": "Recusar",
        "accept": "Aceitar"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Comandos",
        "emoji": "Emojis",
        "stickers": "Figurinhas",
        "attachFile": "Anexar arquivo",
        "voiceRecording": "Gravação de áudio"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Chamada",
          "callNow": "Chamada · agora",
          "videoCall": "Videochamada"
        },
        "states": {
          "expired": "A chamada expirou",
          "ended": "Chamada encerrada",
          "active": "Chamada em andamento · {{participants}}",
          "empty": "Chamada iniciada — não há ninguém na sala",
          "public": "Aberta a pessoas externas"
        },
        "participants": {
          "one": "{{count}} participante",
          "few": "{{count}} participantes",
          "many": "{{count}} participantes"
        },
        "duration": {
          "hours": "{{hours}} h {{minutes}} min",
          "minutes": "{{count}} min",
          "seconds": "{{count}} s"
        },
        "actions": {
          "unavailable": "Chamada indisponível",
          "return": "Voltar à chamada",
          "join": "Entrar"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Reunião"
        },
        "actions": {
          "open": "Abrir →"
        }
      },
      "meetingWidget": {
        "currentUser": "Eu",
        "header": {
          "title": "Reunião"
        },
        "fields": {
          "titlePlaceholder": "Assunto da reunião",
          "dateTime": "Data e hora da reunião",
          "call": "Chamada",
          "description": "Descrição",
          "descriptionPlaceholder": "Descrição"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 hora",
          "twoHours": "2 horas"
        },
        "conference": {
          "branzy": "Conferência Branzy",
          "external": "Videoconferência externa"
        },
        "participants": {
          "one": "{{count}} participante",
          "many": "{{count}} participantes"
        },
        "actions": {
          "close": "Fechar",
          "join": "Conectar",
          "openLink": "Abrir link",
          "removeConference": "Remover conferência",
          "cancel": "Cancelar",
          "create": "Criar reunião",
          "save": "Salvar"
        },
        "states": {
          "createError": "Não foi possível criar a reunião",
          "creating": "Criando…"
        },
        "modal": {
          "startTitle": "Início da reunião"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Encontrar tarefa"
        },
        "fields": {
          "searchPlaceholder": "Digite o nome da tarefa"
        },
        "actions": {
          "close": "Fechar",
          "cancel": "Cancelar",
          "publish": "Publicar no canal"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-mail"
        },
        "actions": {
          "openInGmail": "Abrir no Gmail",
          "expand": "Expandir",
          "collapse": "Recolher"
        },
        "states": {
          "truncated": "O e-mail não é exibido por completo"
        }
      },
      "contactCard": {
        "header": {
          "title": "Contato"
        },
        "actions": {
          "openProfile": "Abrir perfil"
        }
      },
      "taskCard": {
        "header": {
          "title": "Tarefa"
        },
        "fields": {
          "assignee": "Responsável",
          "dueDate": "Prazo",
          "priority": "Prioridade"
        },
        "priority": {
          "low": "Padrão",
          "medium": "Média",
          "high": "Alta",
          "critical": "Crítica"
        },
        "actions": {
          "open": "Abrir →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Tarefa"
        },
        "fields": {
          "titlePlaceholder": "Nome da tarefa",
          "project": "Projeto",
          "column": "Coluna",
          "participants": "Participantes"
        },
        "states": {
          "noProject": "Não selecionado",
          "firstColumn": "Primeiro status",
          "failedAllSubscribers": "Não foi possível adicionar os participantes à tarefa",
          "failedSubscribers": "Não foi possível adicionar participantes: {{count}}"
        },
        "actions": {
          "close": "Fechar",
          "addParticipant": "Adicionar membro",
          "cancel": "Cancelar",
          "create": "Criar tarefa"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Calendário"
      }
    },
    "colorPicker": {
      "label": "Cor da reunião",
      "default": "Padrão",
      "colors": {
        "red": "Pôr do sol",
        "orange": "Brasa",
        "amber": "Areia",
        "green": "Prado",
        "teal": "Laguna",
        "blue": "Céu",
        "violet": "Crepúsculo",
        "pink": "Rosa"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Fechar reunião",
        "save": "Salvar alterações",
        "saveTitle": "Salvar título",
        "settings": "Configurações da reunião"
      },
      "fields": {
        "titlePlaceholder": "Assunto da reunião",
        "description": "Descrição",
        "descriptionEmpty": "Ainda sem descrição — clique para adicionar",
        "members": "Participantes",
        "durationChange": "clique para editar"
      },
      "rsvp": {
        "title": "Sua resposta",
        "accept": "Vou participar",
        "decline": "Não poderei"
      },
      "tabs": {
        "join": "Conexão",
        "participants": "Participantes",
        "summary": "Resumo",
        "transcript": "Transcrição",
        "description": "Descrição"
      },
      "organizer": "Organizador",
      "status": {
        "accepted": "Participará",
        "declined": "Não poderá",
        "pending": "Sem resposta"
      },
      "emptyMembers": "Sem participantes",
      "actions": {
        "save": "Salvar",
        "cancelMeeting": "Cancelar reunião",
        "copy": "Copiar link",
        "delete": "Remover videoconferência"
      },
      "cancel": {
        "confirm": "Cancelar a reunião? Esta ação não pode ser desfeita."
      },
      "unsavedChanges": {
        "confirm": "Salvar as alterações da reunião?"
      },
      "modal": {
        "dateTime": "Data e hora da reunião",
        "duration": "Duração"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} h",
        "hoursMinutes": "{{hours}} h {{minutes}} min"
      },
      "errors": {
        "load": "Não foi possível carregar a reunião",
        "save": "Não foi possível salvar as alterações",
        "delete": "Não foi possível excluir a reunião",
        "respond": "Não foi possível enviar a resposta",
        "externalAccess": "Não foi possível liberar o acesso aos participantes externos"
      },
      "sendToChat": {
        "menuItem": "Enviar para o chat",
        "title": "Enviar a reunião para o chat"
      },
      "recurrence": {
        "menu": {
          "item": "Recorrência"
        },
        "errors": {
          "createFailed": "Não foi possível criar as reuniões recorrentes"
        }
      }
    },
    "proposals": {
      "title": "Sugestões",
      "decisions": "Decisões",
      "preparing": "O resumo da reunião está sendo preparado…",
      "failed": "Não foi possível analisar a transcrição.",
      "empty": "Não há sugestões para esta reunião.",
      "createdIn": "Criado em",
      "project": "Projeto:",
      "changeProject": "Alterar",
      "agreed": "Combinado fazer",
      "directives": "Atribuições sem confirmação",
      "directivesHint": "Ninguém as confirmou na conversa. Verifique se são suas.",
      "noteTasks": "Tarefas",
      "noteTasksHint": "Criadas em Minhas tarefas",
      "calls": "Chamadas",
      "creating": "Criando…",
      "acceptAll": "Aceitar todas ({{count}})",
      "accept": "Aceitar",
      "okAlreadyCreated": "Ok, já criado",
      "dismiss": "Dispensar",
      "restore": "Restaurar",
      "created": "Criado",
      "create": "Criar",
      "chooseProject": "Escolha um projeto",
      "onlyForYou": "só para você",
      "dueDate": "até {{date}}",
      "assignee": "responsável: {{names}}",
      "kind": {
        "task": "Tarefa",
        "meeting": "Reunião",
        "reminder": "Lembrete"
      },
      "errors": {
        "action": "Não foi possível executar a ação"
      }
    },
    "meetingConferenceSection": {
      "ended": "A reunião terminou",
      "title": "Videoconferência",
      "join": "Conectar",
      "openLink": "Entrar na chamada",
      "add": "Adicionar",
      "copy": "Copiar link",
      "delete": "Remover videoconferência",
      "saveError": "Não foi possível salvar o link"
    },
    "callRecording": {
      "rowReady": "{{duration}} · transcrição pronta",
      "rowReadyMany": "Gravações: {{count}} · {{duration}} · transcrição pronta",
      "rowProcessing": "Processando…",
      "rowFailed": "Não foi possível processar a gravação",
      "button": "Gravação da chamada",
      "processing": "Gravação da chamada · processando",
      "failed": "Gravação da chamada · erro de processamento",
      "endedNoRecording": "A chamada terminou, sem gravação",
      "title": "Gravação da chamada",
      "close": "Fechar",
      "loading": "Carregando a gravação…",
      "noAccess": "Sem acesso à gravação desta chamada",
      "notReady": "A gravação ainda está sendo processada",
      "loadError": "Não foi possível carregar a gravação",
      "audioMissing": "O áudio da gravação não está disponível",
      "part": "Gravação {{n}}",
      "participants": "Participantes",
      "transcript": "Transcrição",
      "empty": "Nenhuma fala reconhecida na gravação",
      "follow": "Ir para a fala atual",
      "play": "Reproduzir",
      "pause": "Pausa",
      "guest": "convidado",
      "speed": "Velocidade"
    },
    "conferenceMenuButton": {
      "addTitle": "Adicionar videoconferência",
      "conference": "Conferência",
      "defaultTopic": "Reunião no Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Liberar acesso a usuários externos",
      "externalParticipants": "Permitir participantes externos",
      "externalDescription": "Qualquer pessoa com o link entrará na chamada sem conta no Branzy e será marcada como convidada.",
      "publicInfo": "Aberta a participantes externos",
      "changeError": "Não foi possível alterar o acesso à chamada"
    },
    "copyIconButton": {
      "copy": "Copiar",
      "copied": "Copiado"
    },
    "meetingParticipantsTable": {
      "currentUser": "Eu",
      "defaultMeeting": "Reunião",
      "fields": {
        "members": "Participantes"
      },
      "schedule": {
        "current": "Reunião atual",
        "new": "Nova reunião",
        "unavailable": "Agenda indisponível"
      },
      "accessibility": {
        "removeMember": "Remover participante",
        "removeEmail": "Remover {{email}}"
      },
      "actions": {
        "addMember": "Adicionar membro"
      },
      "remove": {
        "title": "Remover o membro?",
        "confirm": "Confirmar"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 hora",
      "twoHours": "2 horas",
      "threeHours": "3 horas",
      "oneDay": "1 dia"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Recorrência"
      },
      "actions": {
        "create": "Criar",
        "saving": "Criando…"
      },
      "period": {
        "label": "Prolongar por",
        "value": "{{count}} meses",
        "accessibility": "Período de recorrência em meses"
      },
      "frequency": {
        "label": "A cada",
        "week": "semana",
        "twoWeeks": "2 semanas",
        "month": "mês"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Cancelar a reunião?"
      },
      "description": "Esta ação não pode ser desfeita.",
      "actions": {
        "confirm": "Cancelar reunião",
        "deleting": "Cancelando…"
      },
      "series": {
        "following": "Excluir todas as reuniões seguintes"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "Aguardando conexão", serverNotResponding: "O servidor não responde", emitError: "Não foi possível enviar. Tente novamente.", reauthRequired: "Sessão expirada. Entre novamente." } },
    "column": { "editor": { "edit": "Editar status", "name": "Nome do status", "delete": "Excluir", "confirmDelete": "Sim, excluir", "cancel": "Cancelar", "notEmpty": "Primeiro mova ou exclua as tarefas" } },
    "shell": { "filter": "Filtro", "clearFilter": "Limpar filtro", "notifications": "Notificações", "moveToColumn": "Alterar status", "bulkStageError": "Não foi possível atualizar algumas tarefas. Tente novamente.", "deleting": "Excluindo", "moving": "Movendo", "updating": "Atualizando" },
    "card": {
      "priority": {
        "low": "Padrão"
      }
    },
    "filter": {
      "priority": {
        "low": "Padrão"
      }
    },
    "menu": {
      "team": "Equipe",
      "settings": "Configurações",
      "open": "Menu do projeto"
    },
    "task": {
      "header": {
        "addDueDate": "Adicionar prazo",
        "noDueDate": "Sem prazo",
        "dueBy": "Até {{date}}",
        "changeStatus": "Alterar status",
        "statusProgress": "Progresso da tarefa",
        "completeStage": "Concluir o status atual",
        "reopenStage": "Voltar o status para o trabalho",
        "countdown": {
          "remaining": {
            "one": "Falta {{count}} dia",
            "few": "Faltam {{count}} dias",
            "many": "Faltam {{count}} dias"
          },
          "overdue": {
            "one": "{{count}} dia de atraso",
            "few": "{{count}} dias de atraso",
            "many": "{{count}} dias de atraso"
          }
        }
      },
      "priority": {
        "selectTitle": "Escolher prioridade",
        "modal": {
          "title": "Prioridade",
          "submit": "Escolher"
        },
        "low": {
          "label": "Padrão",
          "description": "Ritmo normal de trabalho"
        },
        "medium": {
          "label": "Média",
          "description": "Requer atenção"
        },
        "high": {
          "label": "Alta",
          "description": "Fazer primeiro"
        },
        "critical": {
          "label": "Crítica",
          "description": "Requer atenção imediata"
        }
      },
      "messages": {
        "forward": "Encaminhar",
        "forwardTitle": "Encaminhar mensagem",
        "forwardSend": "Enviar",
        "forwarded": "Mensagem encaminhada",
        "forwardError": "Não foi possível encaminhar a mensagem",
        "forwardedLabel": "Mensagem encaminhada",
        "viaAgent": "agente",
        "translation": {
          "title": "Traduzir mensagens",
          "menuOn": "Tradução: {{language}}",
          "off": "Desativado",
          "readingIn": "Leio em: {{language}}",
          "pickerTitle": "Ler este chat em…",
          "hint": "As mensagens dos outros participantes serão traduzidas para este idioma. Suas próprias mensagens você escreve como de costume.",
          "auto": "Auto",
          "chooseTarget": "Traduzir para…",
          "close": "Desativar tradução",
          "from": "Traduzir de",
          "to": "Traduzir para",
          "fromPickerTitle": "Idioma original",
          "toPickerTitle": "Traduzir para",
          "saveError": "Não foi possível alterar o idioma da tradução",
          "translateMessage": "Traduzir",
          "translating": "Traduzindo…",
          "failedRetry": "Falha na tradução · Tentar novamente",
          "showOriginal": "Traduzido · Mostrar original",
          "showTranslation": "Mostrar tradução"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Depois de amanhã",
          "tomorrow": "Amanhã",
          "today": "Hoje",
          "yesterday": "Ontem",
          "overdue": "Atrasada"
        },
        "progress": {
          "summary": "Decorrido: {{elapsed}} d · Restante: {{remaining}} d",
          "overdue": "Atrasada: {{count}} d"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Criada",
        "spentTitle": "Tempo por status",
        "infoTitle": "Informações"
      },
      "subscribers": {
        "sectionTitle": "Participantes",
        "addParticipantTooltip": "Adicionar membro",
        "addToTaskTitle": "Adicionar à tarefa",
        "outsideTitle": "Fora deste projeto",
        "needsApproval": "Requer aprovação",
        "onApproval": "Em aprovação",
        "approvedAssignment": "Aprovado",
        "searchPlaceholder": "Pesquisar na equipe",
        "addButton": "Adicionar",
        "addedBadge": "Adicionado",
        "notFoundDescription": "Não foi possível encontrar o usuário neste projeto. Você pode convidá-lo nas configurações do projeto.",
        "inviteUser": "Convidar para o projeto",
        "message": "Mensagem",
        "messageTooltip": "Escrever mensagem",
        "actionsTooltip": "Ações",
        "responsible": "Responsável",
        "assignResponsible": "Tornar responsável",
        "removeResponsible": "Remover responsabilidade",
        "removeFromTaskButton": "Remover da tarefa",
        "empty": "Sem participantes"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "Em {{count}} d"
        }
      }
    },
    "settings": {
      "pageTitle": "Configurações do projeto",
      "title": "Configurações",
      "nav": {
        "ariaLabel": "Seções de configurações"
      },
      "tabs": {
        "general": "Geral",
        "team": "Equipe",
        "notifications": "Notificações",
        "access": "Acesso"
      },
      "general": {
        "projectName": {
          "label": "Nome do projeto",
          "placeholder": "Nome do projeto",
          "save": "Salvar",
          "edit": "Editar"
        },
        "deleteProject": {
          "title": "Excluir projeto",
          "description": "O projeto desaparecerá imediatamente das listas de todos os usuários. Após 30 dias, será excluído definitivamente e não poderá ser restaurado.",
          "button": "Excluir projeto",
          "errors": {
            "default": "Não foi possível excluir o projeto"
          },
          "modal": {
            "title": "Confirme a exclusão do projeto",
            "cancel": "Cancelar",
            "pending": "Excluindo…",
            "confirm": "Confirmar exclusão",
            "description": "Esta ação é irreversível. Para confirmar, digite o nome exato do projeto.",
            "inputHint": "Digite o nome do projeto: {{projectName}}",
            "inputPlaceholder": "Nome do projeto"
          }
        },
        "exit": {
          "title": "Sair do projeto",
          "description": "Depois de sair, as tarefas e as notificações do projeto não estarão mais disponíveis para você. Para voltar a acessar o quadro, será necessário um convite de um membro do projeto.",
          "button": "Sair do projeto",
          "modal": {
            "title": "Sair do projeto",
            "cancel": "Cancelar",
            "confirm": "Sim, sair do projeto",
            "description": "Depois de sair, as tarefas e as notificações do projeto não estarão mais disponíveis para você. Para voltar a acessar o quadro, será necessário um convite de um membro do projeto."
          }
        },
        "projectImage": {
          "imageModalTitle": "Escolher imagem",
          "imageChooseButton": "Escolher imagem",
          "imageCloseButton": "Fechar",
          "imageSaveButton": "Salvar"
        }
      },
      "notifications": {
        "title": "Configurações de notificações de eventos por e-mail",
        "upcomingTasks": {
          "label": "Notificar se o prazo de uma tarefa vence amanhã",
          "description": "A notificação é enviada a todos os participantes da tarefa por push e/ou e-mail, conforme as configurações pessoais de notificação de cada um."
        },
        "todaysTasks": {
          "label": "Notificar se o prazo de uma tarefa vence hoje",
          "description": "A notificação é enviada a todos os participantes da tarefa por push e/ou e-mail, conforme as configurações pessoais de notificação de cada um."
        },
        "expiredTasks": {
          "label": "Notificar sobre tarefas atrasadas",
          "description": "A notificação é enviada a todos os participantes da tarefa por push e/ou e-mail, conforme as configurações pessoais de notificação de cada um."
        }
      },
      "team": {
        "title": "Equipe do projeto",
        "actions": {
          "invite": "Convidar"
        },
        "search": {
          "placeholder": "Encontrar usuário por e-mail"
        },
        "empty": "Este projeto ainda não tem membros…",
        "invite": "Convidar para o projeto",
        "errors": {
          "inviteError": "Erro no convite"
        },
        "group": {
          "disconnected": "Equipe desconectada, as pessoas continuam no grupo",
          "hint": "Os membros da equipe entram no grupo imediatamente. Enquanto a equipe estiver conectada, as mudanças de membros se repetem no grupo."
        },
        "sections": { "teams": "Equipes", "users": "Usuários" },
        "linked": {
          "disconnect": "Desconectar equipe",
          "disconnected": "Equipe desconectada, as pessoas continuam no projeto",
          "updated": "Permissões da equipe atualizadas",
          "error": "Não foi possível alterar a equipe",
          "permissionsHint": "As alterações se aplicam a todos os membros da equipe neste projeto e substituem as permissões individuais."
        },
        "modal": {
          "title": "Convidar membro",
          "pickTitle": "Procure uma pessoa para convidar",
          "alreadyInProject": "O usuário já está no projeto",
          "changeTarget": "Alterar seleção",
          tabs: { users: "Usuários", teams: "Equipes" },
          teams: {
            sent: "Convites enviados: {{count}}",
            added: "Adicionados ao projeto: {{count}}",
            nobody: "Equipe vinculada, todos os membros já estão no projeto",
            description: "Os membros da equipe entram imediatamente no projeto com essas permissões. Enquanto a equipe estiver vinculada, as mudanças de membros são repetidas no projeto.",
            empty: "Você ainda não faz parte de nenhuma equipe",
          },
          "permissionsLabel": "Permissões do usuário",
          "lookup": {
            "notFoundDescription": "O usuário não está cadastrado no Branzy — enviaremos um e-mail com o convite para se cadastrar. Depois do cadastro, ele poderá aceitar o convite para o projeto.",
            "foundDescription": "Um convite será enviado a este usuário.",
            "selectedDescription": "Convites com essas permissões serão enviados a todos os selecionados."
          },
          "actions": {
            "close": "Fechar",
            next: "Avançar",
            addTeams: "Adicionar ao projeto",
            "sendInvite": "Enviar convite"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Administrador",
            "viewer": "Observador"
          },
          "lastActivity": "Última atividade:",
          "actions": {
            "closeDetails": "Ocultar detalhes",
            "openDetails": "Mostrar detalhes",
            "removeUserTooltip": "Remover membro do projeto",
            "remove": "Remover do projeto",
            "close": "Fechar"
          },
          "permissions": {
            "functionalTitle": "Permissões de acesso",
            "createTask": "Criação de tarefas",
            "createTaskDesc": "O membro poderá criar novas tarefas no projeto.",
            "createChannels": "Criação de canais",
            "createChannelsDesc": "O membro poderá criar canais do projeto.",
            "updateDates": "Alteração de datas",
            "updateDatesDesc": "Permite alterar as datas de início e término das tarefas.",
            "updateColumn": "Alteração de status",
            "updateColumnDesc": "Permite alterar o status das tarefas.",
            "updatePriority": "Alteração de prioridade",
            "updatePriorityDesc": "Permite alterar a prioridade das tarefas.",
            "updateLabel": "Alteração de etiquetas",
            "updateLabelDesc": "Permite atribuir e alterar as etiquetas das tarefas.",
            "projectSettingsEntrance": "Acesso às configurações do projeto",
            "projectSettingsEntranceDesc": "Permite abrir as configurações do projeto e alterar sua configuração.",
            "updateSuccess": "Permissões do usuário atualizadas"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Extensões"
      },
      "actions": {
        "connect": "Conectar",
        "disconnect": "Desconectar",
        "cancel": "Cancelar"
      },
      "scopes": {
        "project": "De projeto",
        "personal": "Pessoal"
      },
      "states": {
        "loading": "Carregando…",
        "loadingProjects": "Carregando os projetos…",
        "connecting": "Conectando…",
        "disconnecting": "Desconectando…",
        "noProjects": "Nenhum projeto disponível.",
        "projectsLoadError": "Não foi possível carregar os projetos",
        "projectFallback": "Projeto",
        "connectError": "Não foi possível conectar a integração",
        "connectGmailError": "Não foi possível conectar o Gmail",
        "connectGoogleCalendarError": "Não foi possível conectar o Google Agenda",
        "connectOutlookCalendarError": "Não foi possível conectar o Outlook Calendário",
        "connectYandexDiskError": "Não foi possível conectar o Yandex Disk",
        "connectGoogleDriveError": "Não foi possível conectar o Google Drive",
        "connectDropboxError": "Não foi possível conectar o Dropbox",
        "authUrlError": "Não foi possível obter o link de conexão",
        "projectPermissionError": "Você não tem permissão para conectar a integração a este projeto",
        "disconnectError": "Não foi possível desconectar a integração",
        "disconnected": "Integração desconectada"
      },
      "modals": {
        "chooseProjectTitle": "Escolha um projeto para conectar {{name}}",
        "chooseProjectDescription": "A integração será conectada ao projeto escolhido.",
        "disconnectTitle": "Desconectar {{name}}?",
        "disconnectDescription": "Tem certeza de que deseja desconectar esta extensão?"
      },
      "categories": {
        "mail": {
          "name": "E-mail",
          "description": "Receba e-mails no Branzy e responda pelo chat."
        },
        "cloud_storage": {
          "name": "Armazenamento em nuvem",
          "description": "Conecte serviços para enviar e compartilhar arquivos pelo chat."
        },
        "calendars": {
          "name": "Calendários",
          "description": "Planeje eventos e reuniões no calendário."
        },
        "communication": {
          "name": "Comunicação",
          "description": "Crie links de videorreuniões diretamente pelo chat."
        },
        "task_trackers": {
          "name": "Gerenciadores de tarefas",
          "description": "Crie tarefas e vincule-as a sistemas externos."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Receba e-mails no Branzy e responda pelo chat"
        },
        "google_calendar": {
          "name": "Google Agenda",
          "description": "Reuniões e eventos do seu calendário pessoal"
        },
        "outlook_calendar": {
          "name": "Outlook Calendário",
          "description": "Reuniões e eventos do seu calendário do Outlook / Microsoft 365"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Envie arquivos direto do chat com o comando /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Envie arquivos direto do chat com o comando /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Envie arquivos direto do chat com o comando /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Projetos",
        "messages": "Mensagens",
        "profile": "Perfil"
      }
    },
    "leftMenu": {
        sections: { company: "Empresa" },
      "accessibility": {
        "profile": "Seu perfil",
        "bottomNavigation": "Navegação inferior",
        "openProjectList": "Abrir a lista de projetos"
      },
      "navigation": {
        "tasks": "Tarefas",
        "chats": "Chats",
        "meetings": "Calendário",
        "results": "Resultados"
      },
      "projects": {
        "noActiveProject": "Escolha um projeto",
        "title": "Projeto",
        "create": "Criar projeto",
        "settings": "Configurações do projeto"
      },
      "chats": {
        "emptyPreview": "Ainda não há mensagens",
        "title": "Chats pessoais"
      },
      "profile": {
        "title": "Perfil",
        "settings": "Configurações",
        "integrations": "Extensões"
      },
      "subscription": {
        "title": "Assinatura",
        "free": "Sem assinatura",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "Aguardando pagamento",
        "unknown": "Status indisponível"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Página do Branzy não encontrada",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Meus projetos",
        "unreadChats": "Mensagens",
        "recentTasks": "Tarefas recentes"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "Há uma nova versão disponível",
      "action": "Atualizar",
      "close": "Mais tarde",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Fechar"
      },
      "header": {
        "title": "Instalar o Branzy como aplicativo?",
        "description": "Acesso rápido pela tela inicial e uma janela própria, sem barra de endereço."
      },
      "actions": {
        "install": "Instalar"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Algo deu errado"
      },
      "content": {
        "description": "O aplicativo não conseguiu exibir esta página. Normalmente, recarregar resolve — seus dados não foram perdidos."
      },
      "actions": {
        "reload": "Recarregar a página"
      },
      "details": {
        "summary": "Detalhes para o desenvolvedor"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "PLANOS DO BRANZY",
      "header": {
        "title": "Escolha o plano ideal",
        "subtitle": "Experimente tudo grátis por 30 dias e depois escolha o Pro. Os chats continuam gratuitos"
      },
      "billing": {
        "ariaLabel": "Período de pagamento",
        "year": "Pagamento anual",
        "month": "Pagamento mensal",
        "recommended": "Mais vantajoso",
        "save": "Economia de {{amount}}"
      },
      "states": {
        "loading": "Carregando os planos…"
      },
      "errors": {
        "load": "Não foi possível carregar as opções de assinatura."
      },
      "comparison": {
        "title": "Comparação de planos",
        "subtitle": "Tudo está incluído nos primeiros 30 dias. Depois, os chats continuam gratuitos e o restante exige uma assinatura.",
        "feature": "Recurso",
        "free": "Período de teste",
        "pro": "Pro",
        "freeTeamSize": "Sem cartão de crédito",
        "alwaysFree": "Sempre grátis",
        "trial": "30 dias",
        "rows": {
          "chats": {
            "label": "Chats, grupos e chamadas 1:1"
          },
          "tasks": {
            "label": "Tarefas e quadros"
          },
          "meetings": {
            "label": "Reuniões e calendário"
          },
          "workChats": {
            "label": "Chats de tarefas e reuniões"
          },
          "recording": {
            "label": "Gravação de chamadas e transcrições"
          }
        }
      },
      "notifications": {
        "freeSelected": "Os chats continuam gratuitos. O restante está disponível durante o período de teste e com uma assinatura.",
        "providerUnavailable": "O pagamento do Pro estará disponível após a conexão de um novo provedor de pagamentos."
      },
      "free": {
        "title": "Período de teste",
        "forever": "30 dias",
        "actions": {
          "continue": "Agora não",
          "noCardRequired": "Cartão não necessário"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Recomendado",
        "seats": {
          "label": "Tamanho da equipe",
          "count_one": "{{count}} usuário",
          "count_other": "{{count}} usuários",
          "yourTeamSize": "Tamanho da sua equipe",
          "discountLabel": "Desconto para equipe",
          "discount": "Desconto pelo tamanho da equipe: {{discount}}%"
        },
        "modal": {
          "title": "Escolha o tamanho da equipe",
          "subtitle": "Informe o número de usuários e confira o custo total antes de comprar.",
          "close": "Fechar",
          "cancel": "Cancelar"
        },
        "price": {
          "perMonth": "por mês",
          "total": "{{price}} no total",
          "monthlyEquivalent": "por mês",
          "perUserMonth": "por usuário / mês",
          "monthlyTotal": "{{price}} / mês",
          "annualTotal": "{{price}} / ano",
          "annualHint": "Com pagamento anual",
          "monthlyHint": "Com pagamento mensal",
          "discount": "Em vez de {{gross}} por mês · desconto de {{discount}}% para {{users}}",
          "teamHint": "Preço para toda a equipe. O titular ocupa a primeira vaga da licença."
        },
        "features": {
          "free": "Chats, grupos e chamadas 1:1",
          "freeDescription": "Mensagens e chamadas entre duas pessoas continuam gratuitas para sempre.",
          "teamwork": "Trabalhem juntos em projetos compartilhados",
          "teamworkDescription": "Convide colegas, atribua tarefas e mantenha atualizações, arquivos e discussões em um único espaço compartilhado.",
          "voiceNotes": "Transforme notas de voz em texto pesquisável",
          "voiceNotesDescription": "Encontre ideias e decisões na hora, sem reouvir cada mensagem.",
          "meetings": "Grave reuniões e receba a transcrição",
          "meetingsDescription": "Guarde cada discussão em gravação e em transcrição de texto pronta.",
          "integrations": "Conecte o Codex e o Claude ao seu fluxo de trabalho",
          "integrationsDescription": "Use IA onde você trabalha: para planejar, escrever e fazer os projetos avançarem."
        },
        "actions": {
          "choose": "Escolher",
          "selectYearly": "Comprar o Personal Pro por um ano · {{price}}",
          "selectYearlyTeam": "Comprar o Pro por um ano para {{users}} · {{price}}",
          "selectMonthly": "Comprar o Personal Pro · {{price}}",
          "selectMonthlyTeam": "Comprar o Pro para {{users}} · {{price}}",
          "buying": "Ativando a licença…",
          "instantAccess": "Acesso imediato após o pagamento"
        }
      },
      "faq": {
        "title": "Ficou com dúvidas?",
        "subtitle": "Tudo o que vale saber antes de passar para o Pro",
        "cancel": {
          "question": "Posso cancelar a assinatura a qualquer momento?",
          "answer": "Sim. Você pode desativar a renovação quando quiser, e o Pro continua ativo até o fim do período pago."
        },
        "change": {
          "question": "Posso alterar depois o plano, o tamanho da equipe ou a renovação?",
          "answer": "Sim. Você pode alterar o plano e o número de usuários ou desativar a renovação a qualquer momento."
        },
        "pro": {
          "question": "O que o Pro inclui?",
          "answer": "Após o período de teste de 30 dias, o Pro libera tarefas, reuniões, chats de tarefas e reuniões, gravação de chamadas e transcrições. Os chats e as chamadas 1:1 são sempre gratuitos."
        },
        "reassurance": {
          "private": {
            "title": "Seus dados estão protegidos"
          },
          "cancel": {
            "title": "Cancele a qualquer momento"
          },
          "fast": {
            "title": "Passe para o Pro em menos de um minuto"
          }
        }
      },
      "footer": "O número de usuários e o plano podem ser alterados depois. A renovação pode ser desativada a qualquer momento."
    },
    "paywallRequiredModal": {
      "title": "Assinatura necessária",
      "defaultMessage": "Seu período de teste terminou. Esta ação exige uma assinatura — os chats continuam gratuitos.",
      "actions": {
        "later": "Mais tarde",
        "upgrade": "Assinar"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Conta excluída"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Abrir menu"
      },
      "actions": {
        "menu": "Menu"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Fechar janela"
      },
      "actions": {
        "cancel": "Cancelar",
        "create": "Criar"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Janela modal"
      },
      "actions": {
        "close": "Fechar"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Fechar notificação"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "agora",
        "online": "Online agora",
        "recently": "Recentemente"
      },
      "relative": {
        "daysAgo": "há {{count}} d",
        "hoursAgo": "há {{count}} h"
      }
    },
    "sendCardToChat": {
      "send": "Enviar",
      "success": "Enviado ao chat",
      "partialError": "Não foi possível enviar para todos os chats. Toque em «Enviar» para tentar novamente."
    },
    "chatPickerModal": {
      "title": "Escolha os chats",
      "done": "Concluído"
    },
    "chatPicker": {
      "kind": {
        "task": "Tarefa",
        "meeting": "Reunião",
        "group": "Grupo"
      },
      "deselect": "Remover",
      "noSelection": "Nenhum chat selecionado",
      "loading": "Carregando…",
      "empty": "Nenhum chat disponível"
    },
    "userPickerModal": {
      "header": {
        "title": "Adicionar membro"
      },
      "actions": {
        "done": "Concluído"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Comece a digitar um nome ou e-mail",
        "hint": "Comece a digitar um nome ou sobrenome",
        "tooShort": "Digite pelo menos dois caracteres",
        "emailHint": "Toque na marca de verificação para convidar por e-mail",
        "empty": "Ninguém encontrado",
        "placeholderWithEmail": "Pesquisar por nome ou e-mail",
        "placeholder": "Pesquisar usuários"
      },
      "contacts": {
        "empty": "Aqui aparecerão as pessoas com quem você conversa em particular. Encontre quem precisa pela pesquisa."
      },
      "actions": {
        "deselect": "Remover",
        "addEmail": "Convidar por e-mail",
        "closeSearch": "Fechar pesquisa"
      },
      "header": {
        "contacts": "Meus contatos"
      },
      "states": {
        "loading": "Carregando…",
        "loadError": "Não foi possível carregar a lista"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Pesquisa"
      },
      "fields": {
        "placeholder": "Pesquisa rápida"
      },
      "tabs": {
        "tasks": "Tarefas",
        "contacts": "Pessoas e grupos",
        "messages": "Mensagens"
      },
      "sections": {
        "directMatches": "Correspondências diretas",
        "similarTasks": "Tarefas semelhantes",
        "hasChat": "Com chat",
        "sameCompany": "Sua empresa",
        "otherContacts": "Outros"
      },
      "resultTypes": {
        "group": "Grupo",
        "direct": "Chat pessoal"
      },
      "results": {
        "emptyMessage": "Mensagem"
      },
      "actions": {
        "clear": "Limpar",
        "close": "Fechar"
      },
      "states": {
        "noResults": "Nada encontrado"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Mês anterior",
        "nextMonth": "Próximo mês"
      },
      "fields": {
        "time": "Hora"
      },
      "actions": {
        "noDate": "Sem data"
      },
      "quickPicks": {
        "today": "Hoje",
        "tomorrow": "Amanhã",
        "afterTomorrow": "Depois de amanhã",
        "inWeek": "Em uma semana",
        "inTwoWeeks": "Em 2 semanas",
        "inMonth": "Em um mês"
      }
    },
    "file": {
      "actions": {
        "download": "Baixar",
        "open": "Abrir",
        "drag": "Arraste o arquivo",
        "more": "Mais ações",
        "rename": "Renomear",
        "delete": "Excluir",
        "saveName": "Salvar o nome do arquivo",
        "save": "Salvar",
        "closeVideo": "Fechar vídeo"
      },
      "states": {
        "videoLoading": "Carregando…",
        "videoLoadError": "Não foi possível carregar o vídeo"
      },
      "units": {
        "bytes": "bytes"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Pesquisar: iniciar uma busca na internet"
      },
      "actions": {
        "research": "Pesquisar",
        "find": "Encontrar"
      },
      "states": {
        "searching": "Procurando…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Remover vínculo"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Chamada",
            "callNow": "Chamada · agora",
            "videoCall": "Videochamada"
          },
          "states": {
            "expired": "A chamada expirou",
            "ended": "Chamada encerrada",
            "active": "Chamada em andamento · {{participants}}",
            "empty": "Chamada iniciada — não há ninguém na sala",
            "public": "Aberta a pessoas externas"
          },
          "participants": {
            "one": "{{count}} participante",
            "few": "{{count}} participantes",
            "many": "{{count}} participantes"
          },
          "duration": {
            "hours": "{{hours}} h {{minutes}} min",
            "minutes": "{{count}} min",
            "seconds": "{{count}} s"
          },
          "actions": {
            "unavailable": "Chamada indisponível",
            "return": "Voltar à chamada",
            "join": "Entrar"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Reunião"
          },
          "actions": {
            "open": "Abrir →"
          }
        },
        "meetingWidget": {
          "currentUser": "Eu",
          "header": {
            "title": "Reunião"
          },
          "fields": {
            "titlePlaceholder": "Assunto da reunião",
            "dateTime": "Data e hora da reunião",
            "call": "Chamada",
            "description": "Descrição",
            "descriptionPlaceholder": "Descrição"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 hora",
            "twoHours": "2 horas"
          },
          "conference": {
            "branzy": "Conferência Branzy",
            "external": "Videoconferência externa"
          },
          "participants": {
            "one": "{{count}} participante",
            "many": "{{count}} participantes"
          },
          "actions": {
            "close": "Fechar",
            "join": "Conectar",
            "openLink": "Abrir link",
            "removeConference": "Remover conferência",
            "cancel": "Cancelar",
            "create": "Criar reunião",
            "save": "Salvar"
          },
          "states": {
            "createError": "Não foi possível criar a reunião",
            "creating": "Criando…"
          },
          "modal": {
            "startTitle": "Início da reunião"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Encontrar tarefa"
          },
          "fields": {
            "searchPlaceholder": "Digite o nome da tarefa"
          },
          "actions": {
            "close": "Fechar",
            "cancel": "Cancelar",
            "publish": "Publicar no canal"
          }
        },
        "taskCard": {
          "header": {
            "title": "Tarefa"
          },
          "fields": {
            "assignee": "Responsável",
            "dueDate": "Prazo",
            "priority": "Prioridade"
          },
          "priority": {
            "low": "Padrão",
            "medium": "Média",
            "high": "Alta",
            "critical": "Crítica"
          },
          "actions": {
            "open": "Abrir →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Tarefa"
          },
          "fields": {
            "titlePlaceholder": "Nome da tarefa",
            "project": "Projeto",
            "column": "Coluna",
            "participants": "Participantes"
          },
          "states": {
            "noProject": "Não selecionado",
            "firstColumn": "Primeiro status",
            "failedAllSubscribers": "Não foi possível adicionar os participantes à tarefa",
            "failedSubscribers": "Não foi possível adicionar participantes: {{count}}"
          },
          "actions": {
            "close": "Fechar",
            "addParticipant": "Adicionar membro",
            "cancel": "Cancelar",
            "create": "Criar tarefa"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Voltar à lista de projetos"
        },
        "accessibility": {
          "actions": "Ações"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Solte os arquivos aqui"
        },
        "toolbar": {
          "heading1": "Título 1",
          "heading2": "Título 2",
          "heading3": "Título 3",
          "insertTable": "Inserir tabela",
          "addRowAfter": "Adicionar linha abaixo",
          "addColumnAfter": "Adicionar coluna à direita",
          "deleteRow": "Excluir linha",
          "deleteColumn": "Excluir coluna",
          "increaseIndent": "Aumentar recuo",
          "decreaseIndent": "Diminuir recuo",
          "bulletList": "Lista",
          "orderedList": "Lista numerada",
          "taskList": "Lista de verificação",
          "gantt": "Diagrama de Gantt",
          "diagram": "Diagrama",
          "table": "Tabela"
        },
        "actions": {
          "save": "Salvar",
          "removeBlock": "Excluir bloco"
        },
        "attachments": {
          "attachFile": "Anexar arquivo"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Arrastar"
        }
      },
      "ganttBlock": {
        "title": "Diagrama de Gantt",
        "stages": "Etapas",
        "addStage": "Nova etapa",
        "stageNamePlaceholder": "Nome da etapa",
        "stagePlaceholder": "Nova etapa",
        "unnamedStage": "Etapa sem nome",
        "dragStage": "Arrastar etapa",
        "color": "Cor da etapa",
        "zoom": {
          "day": "Dia",
          "week": "Semana",
          "month": "Mês"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Fechar diagrama"
        },
        "states": {
          "loading": "Carregando o diagrama…",
          "loadError": "Não foi possível carregar o diagrama"
        },
        "actions": {
          "open": "Abrir diagrama"
        },
        "hints": {
          "edit": "Clique para abrir o editor"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Negrito",
          "italic": "Itálico",
          "underline": "Sublinhado",
          "strike": "Tachado",
          "textColor": "Cor do texto"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Resultados"
      },
      "navigation": {
        "ariaLabel": "Seções da análise do projeto"
      },
      "tabs": {
        "general": "Informações gerais",
        "team": "Equipe",
        "labels": "Etiquetas"
      }
    }
  },
  projectList: {
    addProject: "Adicionar projeto",
  },
  createMenu: {
    button: "Ações rápidas",
    title: "Inicie uma conversa",
    call: "Videochamada",
    callHint: "Cara a cara",
    chat: "Chat",
    chatHint: "Conversa por texto",
    task: "Tarefa",
    reminder: "Lembrete",
    meeting: "Reunião",
    callError: "Não foi possível iniciar a chamada",
    meetingError: "Não foi possível criar o evento",
    selectProject: "Escolha um projeto para a tarefa",
  },
  "messages": {
    newChatTitle: "Novo chat",
    openChatAction: "Abrir",
    "loading_chats": "Carregando os chats",
    "searchTypeContacts": "Pessoas e grupos",
    "title": "Chats",
    "archivedChats": "Chats arquivados",
    "allChats": "Todos os chats",
    "emptyFolderList": "Ainda não há mensagens",
    "emptyFolderListHint": "As mensagens desta conexão aparecerão aqui.",
    "archiveChat": "Arquivar",
    "unarchiveChat": "Desarquivar",
    "archiveChatSuccess": "Chat arquivado",
    "unarchiveChatSuccess": "Chat devolvido à lista",
    "archiveChatError": "Não foi possível atualizar o arquivo",
    "emptyArchivedList": "Ainda não há chats no arquivo",
    "emptyArchivedListHint": "Os chats arquivados aparecerão aqui."
  },
  "cookieConsent": {
    "title": "Configurações de cookies",
    "text": "Usamos os cookies necessários para o funcionamento do Branzy. A análise só é ativada com o seu consentimento.",
    "policy": "Política de cookies",
    "necessary": "Somente os necessários",
    "analytics": "Aceitar análise",
    "settings": "Configurações de cookies"
  },
  welcomeTour: {
    skip: "Pular",
    next: "Avançar",
    finish: "Criar a primeira reunião",
    slides: {
      call: {
        title: "Uma chamada em dois toques",
        text: "Toque no botão de chamada e a sala está pronta. Adicione pessoas dos seus contatos e entre: a gravação começa. No fim, aparecem o resumo e as sugestões.",
      },
      record: {
        title: "Grave uma conversa ao vivo",
        text: "Reunião presencial? Toque em gravação ao vivo, confirme que todos sabem e fale. Você recebe uma transcrição e uma lista de acordos.",
      },
      recap: {
        title: "Resultados: a IA sugere, você decide",
        text: "Aceite ou recuse as tarefas sugeridas: as aceitas vão direto para o seu quadro. Cada sugestão leva ao momento da conversa.",
      },
    },
  },
  videoCalls: {
    "title": "Videochamadas",
    "subtitle": "Crie uma chamada e envie o link aos colegas. Qualquer pessoa com o link pode entrar.",
    "newCall": "Nova videochamada",
    "copy": "Copiar link",
    "copied": "Link copiado",
    "created": "Chamada criada, link copiado",
    "join": "Entrar",
    "delete": "Excluir",
    "deleteTitle": "Excluir esta chamada?",
    "deleteText": "O link deixará de funcionar.",
    "room": {
      "title": "Videochamada",
      "guest": "convidado",
      "screen": "tela",
      "minimize": "Minimizar chamada",
      "reconnecting": "Reconectando…",
      "reconnectingShort": "Reconectando…",
      "participantsShort": "{{count}} na chamada",
      "camerasOff": "Câmeras desligadas",
      "micOff": "Desligar microfone",
      "micOn": "Ligar microfone",
      "cameraOff": "Desligar câmera",
      "cameraOn": "Ligar câmera",
      "shareStart": "Compartilhar tela",
      "shareStop": "Parar de compartilhar",
      "leave": "Sair da chamada",
      "returnToCall": "Voltar à chamada",
      "pill": "Chamada · {{time}}"
    },
    "prejoin": {
      "microphone": "Microfone",
      "camera": "Câmera",
      "noDevice": "Não encontrado",
      "connecting": "Conectando…",
      "withCamera": "Entrar com câmera",
      "audioOnly": "Somente áudio"
    },
    "guest": {
      "loading": "Carregando a chamada…",
      "title": "Videochamada Branzy",
      "name": "Seu nome"
    },
    "errors": {
      "notFound": "Este link de chamada não é mais válido.",
      "notConfigured": "As videochamadas não estão configuradas no servidor.",
      "join": "Não foi possível conectar à chamada. Tente novamente.",
      "devices": "Sem acesso à câmera e ao microfone. Permita nas configurações do navegador.",
      "copy": "Não foi possível copiar. Selecione o link e copie.",
      "create": "Não foi possível criar a chamada.",
      "delete": "Não foi possível excluir a chamada.",
      "load": "Não foi possível carregar as chamadas."
    }
  },
};
