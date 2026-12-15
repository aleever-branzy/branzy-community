export const es = {
  desktopUpdate: {
    available: "Hay una nueva versión {{version}}",
    downloading: "Descargando la actualización… {{percent}} %",
    ready: "La versión {{version}} está lista para instalar",
    error: "No se pudo descargar la actualización",
    afterCall: "Podrás actualizar al terminar la llamada",
    restart: "Reiniciar",
  },
  repeats: {
    tab: "Repeticiones", projected: "Próxima repetición", loading: "Cargando…", loadError: "No se pudieron cargar las repeticiones", retry: "Reintentar",
    noDue: "Sin fecha límite", completedOn: "Completada el {{date}}", more: "Mostrar anteriores",
    status: { cancelled: "Cancelada", inProgress: "En curso", done: "Completada", onTime: "Completada a tiempo", late: "Completada con retraso" },
  },
  requestForms: {"formsTitle": "Formularios de solicitud", "title": "Solicitudes", "create": "Nuevo formulario de solicitud", "hint": "Los compañeros rellenan una solicitud, pasa la aprobación y se convierte en tarea.", "empty": "Aún no hay formularios de solicitud.", "noProject": "Sin proyecto elegido", "enabled": "Admite solicitudes", "disabled": "Desactivado", "name": "Nombre del formulario", "description": "Para qué sirve este formulario", "taskSection": "Dónde va la tarea", "project": "Proyecto", "chooseProject": "Elige un proyecto", "column": "Columna", "firstColumn": "Primera columna", "questions": "Preguntas", "questionText": "Pregunta", "route": "Aprobación", "routeHint": "Las etapas van una tras otra. Sin etapas, la solicitud se convierte en tarea al instante.", "executors": "Quién hace la tarea", "executorsHint": "Se añaden a la tarea cuando se aprueba la solicitud.", "addAssignee": "Añadir persona", "responsible": "Responsable", "noResponsible": "Sin elegir", "delete": "Eliminar", "types": {"list": "Lista", "number": "Número", "text": "Texto"}, "targets": {"priority": "Prioridad"}, "errors": {"generic": "Algo ha fallado. Inténtalo de nuevo.", "bad_name": "Escribe el nombre del formulario.", "bad_description": "La descripción es demasiado larga.", "bad_project": "Elige un proyecto para las tareas.", "bad_column": "Elige otra columna.", "project_access_denied": "No puedes crear tareas en este proyecto.", "access_denied": "Solo los administradores de la empresa pueden cambiar los formularios de solicitud.", "bad_label": "Cada pregunta necesita un texto.", "bad_options": "Rellena las opciones: sin vacías ni repetidas.", "bad_questions": "Revisa las preguntas.", "no_executors": "Elige quién hará la tarea.", "unknown_user": "Alguien de la configuración de la solicitud ya no está en la empresa.", "unknown_team": "Uno de los equipos ya no existe.", "bad_responsible": "El responsable debe estar entre los asignados.", "too_many_executors": "Demasiados asignados.", "too_many_members": "Demasiadas personas en una etapa.", "too_many_forms": "La empresa tiene demasiados formularios de solicitud.", "not_found": "La solicitud ya no está disponible.", "no_questions": "Añade al menos una pregunta.", "too_deep": "El árbol es demasiado profundo.", "bad_term": "Elige otro plazo."}, "cancel": "Cancelar", "confirmDelete": "¿Eliminar? Haz clic otra vez", "multiple": "Permitir varios valores", "removeOption": "Quitar opción", "optionName": "Nombre de la opción", "addOption": "Añadir opción", "newQuestion": "Nueva pregunta", "deleteForm": "Eliminar formulario", "answerType": "Tipo de respuesta", "steps": {"form": "Formulario", "questions": "Preguntas", "task": "Tarea", "approval": "Aprobación", "activate": "Activar"}, "start": "Inicio", "followUp": "Añadir pregunta de seguimiento", "numberHint": "La respuesta es un número entero.", "textHint": "La respuesta es texto libre.", "next": "Siguiente", "back": "Atrás", "done": "Listo", "addTeam": "Añadir equipo", "activateTitle": "Activar el formulario", "activateHint": "Una vez activado, los compañeros podrán enviar solicitudes con este formulario.", "views": {"new": "Nueva solicitud", "mine": "Mis solicitudes", "incoming": "Recibidas"}, "status": {"draft": "Borrador", "on_approval": "En aprobación", "approved": "Aprobada", "rejected": "No aprobada", "withdrawn": "Retirada"}, "choose": "Elige…", "submit": "Enviar solicitud", "saveAnswers": "Guardar respuestas", "editAnswers": "Cambiar respuestas", "noAvailable": "Aún no hay solicitudes disponibles. Un administrador las activa en Company → Formularios de solicitud.", "noRequests": "Aún no hay solicitudes.", "projectUnavailable": "No se creó la tarea: el proyecto de esta solicitud no está disponible.", "requestErrors": {"form_unavailable": "Esta solicitud ya no se acepta.", "form_broken": "La solicitud está mal configurada. Se ha avisado a los administradores.", "answer_required": "Responde todas las preguntas.", "bad_answer": "La solicitud ha cambiado. Revisa tus respuestas.", "not_editable": "Esta solicitud ya no se puede cambiar.", "not_submittable": "Esta solicitud ya se envió.", "not_found": "La solicitud no está disponible."}, "term": "Plazo", "noTerm": "Sin plazo", "progress": {"title": "Avance de la tarea", "due": "Vence el {{date}}", "noDue": "Sin fecha límite", "overdue": "Con retraso, días: {{count}}", "done": "Completada el {{date}}", "deleted": "La tarea se eliminó."}, "search": "Buscar solicitudes", "nothingFound": "No se encontró nada.", "formsSearch": "Buscar formularios"},
  approvals: {"cancel": "Cancelar", "loading": "Cargando…", "tab": "Aprobación", "open": "Abrir", "you": "Tú", "stage": "Etapa {{number}}", "round": "Ronda {{number}}", "decision": {"approved": "Aprobado", "rejected": "No aprobado", "auto": "Aprobado por defecto", "autoRejected": "No aprobado (plazo vencido)", "yourTurn": "Falta tu decisión", "waiting": "Pendiente"}, "stageState": {"approved": "Superada", "rejected": "Rechazada", "activeUntil": "Hasta el {{date}}", "waiting": "Después de la etapa {{number}}"}, "panel": {"active": "En aprobación", "approved": "Aprobado", "rejected": "No aprobado", "dueToday": "Vence hoy", "startedBy": "Iniciado por {{name}}", "taskChanged": "La tarea ha cambiado desde que se envió.", "comments": "Comentarios", "decisionPlaceholder": "Comentario sobre tu decisión…", "approve": "Aprobar", "reject": "No aprobar", "withdraw": "Retirar", "withdrawText": "La aprobación se detendrá y las personas del recorrido perderán el acceso a la tarea. El recorrido se conserva: puedes cambiarlo y volver a enviarlo.", "resend": "Enviar de nuevo", "newRoute": "Nuevo recorrido", "sharedForApproval": "Esta tarea se ha compartido contigo para su aprobación.", "daysLeft_one": "Queda {{count}} día", "daysLeft_other": "Quedan {{count}} días", "withdrawn": "Retirada"}, "delegate": {"title": "Añadir aprobador", "submit": "Añadir"}, "send": {"title": "Enviar a aprobación", "submit": "Enviar", "hint": "Las etapas van una tras otra y las personas de una etapa aprueban en paralelo. Quienes se añaden bajo un aprobador opinan, la decisión sigue siendo del aprobador. No responder a tiempo cuenta como aprobación.", "term": "Plazo", "removeStage": "Quitar etapa", "addStage": "Añadir etapa", "notePlaceholder": "Qué hay que aprobar…", "workingDays_one": "{{count}} día laborable", "workingDays_other": "{{count}} días laborables", "total_one": "Total: {{count}} día laborable", "total_other": "Total: {{count}} días laborables", "withdrawnHint": "La aprobación se ha retirado. Cambia el recorrido y vuelve a enviarlo."}, "picker": {"addPerson": "Añadir una persona…", "remove": "Quitar", "done": "Listo", "groupName": "Nombre del grupo", "companyWide": "Disponible para toda la empresa", "deleteGroup": "Eliminar grupo", "confirmDelete": "Haz clic de nuevo para eliminar el grupo", "editGroup": "Editar grupo", "nothing": "No se ha encontrado a nadie"}, "errors": {"generic": "Algo ha fallado. Inténtalo de nuevo.", "already_active": "Esta tarea ya está en aprobación.", "access_denied": "No tienes permiso para esto.", "unknown_user": "No se puede añadir a una de estas personas: no está en el proyecto ni en tu empresa.", "unknown_group": "El grupo ya no está disponible.", "empty_stage": "Cada etapa necesita al menos una persona.", "too_many_members": "Demasiadas personas en una etapa.", "too_many_groups": "Tienes demasiados grupos.", "bad_name": "Escribe el nombre del grupo.", "no_company": "No perteneces a ninguna empresa.", "not_your_turn": "Ya no se espera tu decisión.", "not_active": "La aprobación ya está cerrada.", "already_decided": "Ya has decidido.", "already_in_stage": "Estas personas ya están en la etapa.", "too_deep": "No se puede delegar más.", "not_rejected": "Solo se puede reenviar una aprobación rechazada."}, "list": {"title": "Aprobaciones", "pending": "Me esperan", "mine": "Iniciadas por mí", "done": "Finalizadas", "all": "Todas las aprobaciones", "withdrawn": "Retirada", "emptyPending": "Nada espera tu decisión.", "emptyMine": "Envía una tarea a aprobación desde su menú.", "emptyDone": "Aún no hay aprobaciones finalizadas."}, "groups": {"apply": "Aplicar grupo", "save": "Guardar como grupo", "update": "Actualizar grupo", "empty": "Aún no hay grupos guardados", "summary": "Etapas: {{stages}} · personas: {{people}}"}, "assignments": {"title": "Encargos", "routeHint": "Las personas a las que encargas tareas están en la ruta. Cámbialas de etapa si el orden importa.", "missing": "No deciden en la ruta: {{names}}. Sus encargos quedan como borradores.", "send": "Enviar a los responsables", "sent": "Enviado", "returned": "Devuelto", "return": "Devolver", "returnTitle": "Devolver con un comentario", "returnPlaceholder": "Qué no te encaja…", "after": "Después de: {{names}}", "accept": "Aceptar", "acceptTitle": "Llevar a tu tablero", "project": "Proyecto", "noProjects": "No tienes un proyecto donde ponerla. Crea uno primero.", "accepted": "Aceptado"}},
  phases: { all: "Todas las fases", none: "Sin fase", allShort: "Todas", completed: "Completadas", create: "Nueva fase", name: "Nombre", description: "Descripción", start: "Inicio", end: "Fin", badDates: "El inicio no puede ser posterior al fin", color: "Color", delete: "Eliminar fase", deleteConfirm: "¿Eliminar? Las tareas se conservan", saveError: "No se pudo guardar la fase", assign: "Asignar fase", assignError: "No se pudo cambiar la fase", field: "Fase", edit: "Editar", complete: "Completar fase", reopen: "Reabrir fase", archive: "Archivar", archived: "Archivada", done: "Completada", progress: "Progreso", namePlaceholder: "Nombre de la fase", createFor: "Crear la fase «{{name}}»", ready: "Listo" },
  chatEmptyPrompt: "Inicia una conversación con tu equipo",
  agentChatEmpty: "Trabaja en esta tarea junto con {{name}}",
  agentDockTask: "Tarea",
  agentDockProject: "Proyecto",
  agentDockNoContext: "Sin contexto",
  agentDockOpen: "Chat con {{name}}",
  agentDockClose: "Cerrar chat",
  agentDockToTab: "Mostrar en una pestaña de la tarea",
  agentDockFloat: "Abrir en ventana flotante",
  agentDockConnectMcp: "Conectar Branzy MCP",
  agentMcpChecking: "Comprobando Branzy MCP…",
  agentMcpOk: "Branzy MCP está conectado",
  agentMcpMissing: "Branzy MCP no está añadido",
  agentMcpAuth: "Branzy MCP requiere iniciar sesión",
  agentMcpFailed: "Branzy MCP no responde",
  agentMcpUnknown: "No se pudo comprobar Branzy MCP",
  agentMcpStepsClaude: "Ejecuta este comando en la terminal, luego inicia claude, escribe /mcp e inicia sesión en Branzy. Después pulsa Actualizar.",
  agentMcpStepsCodex: "Ejecuta estos comandos en la terminal, inicia sesión en Branzy en el navegador y pulsa Actualizar.",
  agentMcpRefresh: "Actualizar",
  agentMcpGuide: "Instrucciones de Branzy MCP",
  agentBridgeDownload: "Descargar Branzy",
  agentBridgeStepCli: "Comprueba que Codex o Claude Code esté instalado en tu ordenador.",
  agentBridgeStepInstall: "Instala la aplicación Branzy y ábrela.",
  agentBridgeStepRefresh: "Pulsa «Actualizar».",
  agentDockConnect: "Conectar agente",
  agentDockNotConnected: "Sin conectar",
  agentDockSettings: "Ajustes del agente",
  agentDockBack: "Atrás",
  agentDockConnector: "Conector",
  agentDockConnectTitle: "Trabaja con un agente de IA en Branzy",
  agentDockConnectText: "Activa Branzy Bridge, elige Claude Code o Codex y conecta Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Elige el avatar del agente",
  agentAvatarText: "Vive en la columna izquierda y abre esta ventana.",
  agentAvatarRobot: "Robot",
  agentAvatarOwl: "Búho",
  agentAvatarCube: "Cubo",
  agentBridgeConnected: "Branzy Bridge está conectado",
  agentGeneralChatEmpty: "Pregunta a {{name}} sobre tu trabajo",
  agentUserTools: "Mis herramientas de Claude",
  agentUserToolsDescription: "Tus skills, conectores y Chrome. Las respuestas gastan más de tu límite.",
  projectsPage: { title: "Proyectos", loading: "Cargando proyectos…", error: "No se pudieron cargar los proyectos.", retry: "Reintentar", empty: "Aún no hay proyectos.", unnamed: "Proyecto sin título", settings: "Configuración del proyecto", settingsFor: "Configuración de {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Configuración",
        "ariaNav": "Secciones de configuración",
        "tabs": {
          "profile": "Perfil",
          "notifications": "Notificaciones",
          "feedback": "Comentarios",
          "legal": "Información legal",
          "subscription": "Suscripción"
        }
      },
      "actions": {
        "saveProfile": "Guardar perfil"
      },
      "errors": {
        "namePartsRequired": "Indica tu nombre y apellido",
        "aboutMeTooLong": "La descripción no puede superar los 2000 caracteres",
        "profileSaveFailed": "No se pudo guardar el perfil",
        "passwordChangeFailed": "Error al cambiar la contraseña",
        "passwordsNotMatch": "Las contraseñas no coinciden"
      },
      "notifications": {
        "passwordChanged": "Contraseña cambiada"
      },
      "logoutModal": {
        "title": "¿Cerrar sesión?",
        "description": "¿Seguro que quieres cerrar sesión? Tendrás que volver a introducir tus credenciales para iniciar sesión de nuevo.",
        "cancel": "Cancelar",
        "confirm": "Sí, cerrar sesión"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Comentarios",
        "description": "Haz una pregunta o cuéntanos un problema directamente a nuestro soporte."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Servicio de soporte de Branzy",
        "writeButton": "Escribir"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Apariencia",
        "subtitle": "Elige el tema: claro, oscuro o automático (como el sistema).",
        "system": {
          "aria": "Tema del sistema",
          "label": "Como el sistema",
          "description": "El tema cambia con los ajustes del sistema"
        },
        "light": {
          "aria": "Tema claro",
          "label": "Claro",
          "description": "Fondo blanco, texto oscuro"
        },
        "dark": {
          "aria": "Tema oscuro",
          "label": "Oscuro",
          "description": "Fondo oscuro, texto claro"
        }
      },
      "language": {
        "title": "Idioma de la interfaz",
        "subtitle": "Elige el idioma que se usará en Branzy.",
        "option": {
          "ru": "Ruso",
          "en": "Inglés"
        }
      },
      "profile": {
        "firstNameLabel": "Nombre",
        "firstNamePlaceholder": "Nombre",
        "secondNameLabel": "Apellido",
        "secondNamePlaceholder": "Apellido",
        "editProfile": "Editar perfil",
        "saveProfile": "Guardar perfil",
        "aboutMePlaceholder": "Cuéntanos un poco sobre ti",
        "emailChange": {
          "save": "Guardar correo electrónico",
          "edit": "Editar correo electrónico"
        },
        "emailVerification": {
          "verified": "Confirmado",
          "sentLabel": "Correo enviado",
          "action": "Confirmar",
          "loading": "Cargando…",
          "sent": "Correo con el código enviado",
          "error": "No se pudo enviar el correo con el código",
          "codeDescription": "Introduce el código de 6 dígitos enviado a {{email}}.",
          "invalidCode": "Código incorrecto",
          "cancel": "Cancelar"
        }
      },
      "password": {
        "title": "Cambio de contraseña",
        "description": "Para proteger tu cuenta, establece una contraseña segura.",
        "newPasswordLabel": "Nueva contraseña",
        "repeatPasswordLabel": "Repite la contraseña",
        "submitButton": "Cambiar contraseña"
      },
      "account": {
        "title": "Cuenta",
        "description": "Gestión de la cuenta y eliminación.",
        "configure": "Configurar"
      },
      "logout": {
        "title": "Cerrar sesión de la cuenta",
        "action": "Cerrar sesión"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Avatar del usuario",
        "preview": "Vista previa"
      },
      "actions": {
        "change": "Cambiar imagen",
        "save": "Guardar"
      },
      "modal": {
        "title": "Elegir imagen",
        "noImage": "Ninguna imagen seleccionada",
        "selectButton": "Elegir imagen"
      },
      "notifications": {
        "uploaded": "Foto de perfil actualizada"
      }
    },
    "legalTab": {
      "header": {
        "title": "Información legal",
        "subtitle": "Los documentos se abren en una pestaña nueva en branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Política de privacidad",
          "description": "Cómo recopilamos, usamos y protegemos tus datos personales."
        },
        "terms": {
          "title": "Condiciones de uso",
          "description": "Normas de uso de la plataforma Branzy."
        },
        "cookies": {
          "title": "Política de cookies",
          "description": "Qué cookies usamos y para qué."
        }
      },
      "analytics": {
        "title": "Cookies analíticas",
        "description": "Nos ayudan a mejorar Branzy a partir de estadísticas de uso (Yandex Metrica, Google Analytics). Puedes desactivarlas en cualquier momento."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Ajustes de notificaciones",
        "subtitle": "Elige los canales por los que quieres recibir notificaciones."
      },
      "errors": {
        "load": "No se pudieron cargar los ajustes de notificaciones"
      },
      "work": {
        "title": "Notificaciones de trabajo",
        "subtitle": "Tareas y reuniones.",
        "mail": {
          "label": "Recibir las notificaciones de trabajo por correo electrónico",
          "description": "Los correos sobre tareas llegan a tu bandeja y abren la página correspondiente al hacer clic."
        }
      },
      "private": {
        "title": "Notificaciones personales",
        "subtitle": "Mensajes personales y grupos.",
        "mail": {
          "label": "Recibir las notificaciones personales por correo electrónico",
          "description": "Los correos sobre mensajes personales y grupos llegan a tu bandeja y abren la página correspondiente al hacer clic."
        }
      },
      "sound": {
        "title": "Sonido",
        "subtitle": "Sonidos al enviar y recibir mensajes en este navegador.",
        "label": "Notificaciones sonoras",
        "description": "Reproducir un sonido con los mensajes nuevos."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integraciones",
        "subtitle": "Conexiones personales de tu cuenta con servicios externos."
      },
      "states": {
        "loading": "Cargando…",
        "empty": "Aún no hay integraciones personales activas.",
        "active": "Activo"
      },
      "actions": {
        "add": "Conectar más en Extensiones",
        "disconnect": "Desconectar"
      },
      "notifications": {
        "disconnected": "Integración desconectada"
      },
      "errors": {
        "disconnect": "No se pudo desconectar la integración"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Gestión de suscripciones",
        "subtitle": "Elige un plan personal o de equipo y gestiona tus licencias compradas."
      },
      "tabs": {
        "my": "Mi suscripción",
        "team": "Licencias de equipo"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Atrás"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Ir a la suscripción"
      },
      "states": {
        "loading": "Cargando la empresa…",
        "error": "Empresa no disponible"
      },
      "name": {
        "title": "Nombre",
        "description": "Así aparece la empresa en la suscripción.",
        "label": "Nombre de la empresa",
        "save": "Guardar"
      },
      "admins": {
        "title": "Responsables de la suscripción",
        "hint": "Añaden y quitan personas de la suscripción y nombran a otros responsables. Debe quedar al menos uno.",
        "grant": "Nombrar",
        "revoke": "Quitar"
      },
      "tokens": {
        "title": "Tokens",
        "hint": "Los tokens permiten que el sistema de RR. HH. de la empresa cree y bloquee automáticamente las cuentas de los empleados.",
        "add": "Añadir",
        "empty": "Aún no hay tokens",
        "issued": "Creado",
        "lastUsed": "Usado",
        "neverUsed": "aún sin usar",
        "reissue": "Regenerar",
        "revoke": "Revocar",
        "types": {
          "scim": "Token SCIM"
        }
      },
      "reveal": {
        "title": "Token SCIM creado",
        "close": "Listo",
        "warning": "El token solo se muestra una vez. Cópialo ahora y pégalo en los ajustes de Entra ID u Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Cancelar",
        "reissueTitle": "¿Regenerar el token?",
        "revokeTitle": "¿Revocar el token?",
        "reissueText": "El token anterior dejará de funcionar de inmediato. Tendrás que pegar el nuevo en el sistema de RR. HH.",
        "revokeText": "El sistema de RR. HH. no podrá crear ni bloquear cuentas hasta que crees un token nuevo."
      },
      "notifications": {
        "renamed": "Nombre guardado",
        "tokenRevoked": "Token revocado"
      },
      "errors": {
        "rename": "No se pudo guardar el nombre",
        "admin": "No se pudieron cambiar los responsables",
        "tokenCreate": "No se pudo crear el token",
        "tokenRevoke": "No se pudo revocar el token"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "¿Cómo se llama tu empresa?",
        "hint": "La suscripción se contratará a nombre de la empresa para que puedas gestionarla junto con tu equipo."
      },
      "fields": {
        "companyNamePlaceholder": "Nombre de la empresa"
      },
      "summary": {
        "plan": "Pro para {{count}} usuarios",
        "periodYear": "al año",
        "periodMonth": "al mes"
      },
      "states": {
        "loading": "Cargando el plan…",
        "planMissing": "Plan no encontrado. Vuelve a elegirlo."
      },
      "actions": {
        "toPlans": "Ir a los planes",
        "continue": "Ir al pago"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licencia activada"
      },
      "errors": {
        "unavailable": "El pago no está disponible ahora. Inténtalo más tarde.",
        "purchase": "No se pudo activar la licencia"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Empresa",
        "manage": "Ajustes de la empresa"
      },
      "header": {
        "title": "Suscripción",
        "subtitle": "Licencias, miembros y renovación"
      },
      "states": {
        "loading": "Cargando tus suscripciones…",
        "loadingMembers": "Cargando los miembros…",
        "empty": "Aún no tienes una suscripción activa."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Plan Pro",
        "seatSummary": "Plazas",
        "totalSlots": "Plazas totales",
        "seatsInUse": "Plazas ocupadas: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "anual",
        "billingMonth": "mensual",
        "pricePerYear": "/ año",
        "pricePerMonth": "/ mes",
        "seats": "{{count}} plazas",
        "periodEnds": "Pagada hasta: {{date}}",
        "paidThrough": "Pagada hasta",
        "availableSlots": "Plazas libres",
        "occupiedSeats": "{{used}}/{{total}} plazas"
      },
      "status": {
        "pending": "Pendiente de pago",
        "active": "Activa",
        "pastDue": "Pago requerido",
        "cancelAtPeriodEnd": "Renovación desactivada",
        "expired": "Caducada",
        "canceled": "Cancelada"
      },
      "actions": {
        "updating": "Actualizando…",
        "resumeRenewal": "Activar la renovación automática",
        "cancelRenewal": "Cancelar la suscripción",
        "cancelHint": "El acceso se mantiene hasta el final del periodo pagado",
        "buyLicense": "Comprar una licencia",
        "buyAnotherPackage": "Comprar otro plan",
        "paymentHistory": "Historial de pagos",
        "modifySubscription": "Modificar la suscripción",
        "choosePlan": "Elegir una licencia",
        "addMember": "Añadir miembro",
        "add": "Añadir",
        "removeMember": "Quitar de la suscripción",
        "closePicker": "Cerrar"
      },
      "notifications": {
        "renewalResumed": "Renovación automática activada",
        "renewalCanceled": "Renovación automática desactivada",
        "subscriptionModified": "Suscripción modificada",
        "memberAdded": "Miembro añadido a la suscripción",
        "memberRemoved": "Miembro quitado de la suscripción"
      },
      "errors": {
        "renewal": "No se pudo cambiar la renovación automática",
        "memberAdd": "No se pudo añadir al miembro",
        "memberRemove": "No se pudo quitar al miembro",
        "seatsLoad": "No se pudieron cargar las plazas. Reintentar",
        "modifySubscription": "No se pudo modificar la suscripción",
        "previewSubscription": "No se pudo calcular el coste"
      },
      "members": {
        "title": "Miembros de la suscripción",
        "description": "Gestionas las plazas de esta licencia",
        "owner": "Titular de la licencia",
        "assigned": "El titular te ha asignado esta licencia.",
        "pickerTitle": "Busca a una persona para añadirla"
      },
      "cancelModal": {
        "title": "¿Cancelar la suscripción?",
        "description": "Se desactivará la renovación automática. Los miembros conservarán el acceso hasta el final del periodo pagado.",
        "cancel": "No cancelar",
        "confirm": "Cancelar la suscripción",
        "confirming": "Cancelando…"
      },
      "memberRemoveModal": {
        "title": "¿Quitar al miembro?",
        "description": "{{name}} perderá el acceso a la suscripción.",
        "cancel": "Cancelar",
        "confirm": "Quitar de la suscripción",
        "removing": "Quitando…"
      },
      "paymentHistory": {
        "title": "Historial de pagos",
        "close": "Cerrar",
        "loading": "Cargando los pagos…",
        "empty": "Aún no hay pagos",
        "error": "No se pudo cargar el historial de pagos",
        "status": {
          "succeeded": "Correcto",
          "failed": "Fallido"
        }
      },
      "modifyModal": {
        "title": "Modificar la suscripción",
        "description": "Elige el tamaño de Pro. El periodo de pago seguirá siendo el mismo.",
        "cancel": "Cancelar",
        "confirm": "Aplicar cambios",
        "saving": "Guardando…",
        "loading": "Cargando los paquetes…",
        "calculating": "Calculando el coste…",
        "loadError": "No se pudieron cargar los paquetes",
        "package": "Paquete",
        "assignedSeats": "Plazas ocupadas ahora: {{count}}",
        "currentPeriod": "Pago adicional por el periodo actual",
        "nextPeriod": "Pago a partir del siguiente periodo",
        "remainingDays": "Proporcional a los {{count}} días restantes",
        "fullPrice": "Coste total del paquete elegido",
        "shrinkBlocked": "No se puede reducir el paquete hasta que se liberen las plazas ocupadas por usuarios."
      }
    },
    "subscriptionModification": {
      "title": "Modificar Pro",
      "subtitle": "Cambia el número de plazas y consulta el coste de antemano.",
      "billing": {
        "year": "anual",
        "month": "mensual"
      },
      "actions": {
        "back": "Ir a la suscripción",
        "save": "Aplicar cambios",
        "saving": "Guardando…"
      },
      "states": {
        "loading": "Cargando la suscripción…",
        "calculating": "Calculando el coste…"
      },
      "errors": {
        "load": "No se pudo cargar la suscripción",
        "preview": "No se pudo calcular el coste",
        "save": "No se pudo modificar la suscripción"
      },
      "notifications": {
        "saved": "Suscripción modificada"
      },
      "package": {
        "label": "Nuevo paquete",
        "occupied": "Plazas ocupadas: {{count}}",
        "shrinkBlocked": "Antes de reducir, libera las plazas ocupadas por usuarios."
      },
      "prices": {
        "current": "Pago adicional por el periodo actual",
        "next": "Pago a partir del siguiente periodo",
        "discount": "Importe del descuento",
        "discountAmount": "Descuento {{amount}}",
        "remaining": "Proporcional a los {{count}} días restantes",
        "full": "Coste total del paquete elegido",
        "discountPercent": "{{count}} % de descuento en el siguiente periodo",
        "noDiscount": "No se aplica ningún descuento al paquete elegido"
      }
    },
    "subscriptionPayments": {
      "title": "Historial de pagos",
      "subtitle": "Operaciones correctas y fallidas de esta suscripción.",
      "actions": {
        "back": "Ir a la suscripción"
      },
      "states": {
        "loading": "Cargando los pagos…",
        "error": "No se pudo cargar el historial de pagos",
        "empty": "Aún no hay pagos"
      },
      "status": {
        "succeeded": "Correcto",
        "failed": "Fallido"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Volver al perfil"
      },
      "header": {
        "title": "Eliminación de la cuenta",
        "warning": "La eliminación de la cuenta es irreversible. Perderás el acceso en todos tus dispositivos. Volver a registrarte no recuperará tus datos."
      },
      "states": {
        "loading": "Comprobando los datos asociados…"
      },
      "actions": {
        "retry": "Reintentar",
        "sendCode": "Enviar código",
        "resend": "Enviar el código de nuevo",
        "sending": "Enviando…",
        "submit": "Eliminar cuenta",
        "deleting": "Quitando…"
      },
      "data": {
        "removed": "Qué se eliminará",
        "personalData": "Datos personales del perfil, avatar, métodos de inicio de sesión, suscripciones push e integraciones personales.",
        "summary": "Proyectos sin otros miembros: {{projects}}. Tareas: {{tasks}}. Sus mensajes y archivos adjuntos también se eliminarán.",
        "retained": "Qué se conservará",
        "sharedData": "Los proyectos con otros miembros, sus tareas y archivos no cambiarán. Los chats independientes, los mensajes y las reuniones se conservarán. En el historial aparecerás como usuario eliminado. La propiedad de los proyectos compartidos no se transfiere automáticamente."
      },
      "confirmation": {
        "password": "Contraseña actual",
        "emailHint": "Confirma la eliminación con el código enviado al correo verificado de la cuenta.",
        "codeSent": "Código enviado. Es válido durante 10 minutos.",
        "code": "Código del correo",
        "verifyEmail": "Primero confirma tu correo en el perfil o establece una contraseña. Después vuelve a esta página.",
        "confirmation": "Escribe DELETE para confirmar la eliminación"
      },
      "errors": {
        "loadFailed": "No se pudo obtener la lista de datos. Inténtalo de nuevo.",
        "rateLimited": "Demasiados intentos. Inténtalo más tarde.",
        "codeFailed": "No se pudo enviar el código. Comprueba la confirmación del correo e inténtalo de nuevo.",
        "previewChanged": "Los datos han cambiado. Revisa la lista actualizada y vuelve a confirmar la eliminación.",
        "invalidConfirmation": "La contraseña o el código son incorrectos, o el código ha caducado.",
        "deleteFailed": "No se pudo confirmar la eliminación. Comprueba tu conexión e inténtalo de nuevo."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Iniciar sesión en Branzy",
      subtitle: "Abriremos el navegador para iniciar sesión y después volverás aquí.",
      button: "Iniciar sesión con el navegador",
      waiting: "Esperando el inicio de sesión en el navegador…",
      failed: "No se pudo iniciar sesión. Inténtalo de nuevo.",
    },
    desktopApprove: {
      title: "Iniciar sesión en la aplicación Branzy",
      as: "Permitir que la aplicación acceda a tu cuenta",
      allow: "Permitir",
      deny: "Cancelar",
      done: "Listo. Ya puedes volver a la aplicación.",
      invalid: "Este enlace de inicio de sesión no es válido o ha caducado. Vuelve a iniciar sesión desde la aplicación.",
    },
    "emailCode": {
      "fields": {
        "code": "Código de confirmación del correo",
        "digit": "Dígito {{count}}"
      },
      "actions": {
        "resend": "Reenviar el código",
        "resendIn": "Reenvío en {{seconds}} s"
      },
      "states": {
        "resending": "Enviando…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Iniciar sesión",
        "emailConfirm": "¿Olvidaste tu contraseña?",
        "signUp": "Registro gratuito",
        "or": "o"
      },
      "fields": {
        "email": "Correo electrónico",
        "emailPlaceholder": "tu@ejemplo.com",
        "password": "Contraseña",
        "passwordPlaceholder": "Introduce la contraseña"
      },
      "states": {
        "loading": "Cargando…"
      },
      "accessibility": {
        "googleLogin": "Iniciar sesión con Google"
      },
      "account": {
        "noAccount": "¿Aún no tienes cuenta?"
      },
      "header": {
        "title": "Convierte la comunicación en resultados",
        "description": "Proyectos, tareas y reuniones: todo en un solo lugar."
      }
    },
    "termsAgreement": {
      "title": "Te damos la bienvenida a Branzy",
      "description": "Antes de empezar, lee los documentos legales y acéptalos.",
      "accept": "Aceptar y continuar",
      "prefix": "Al continuar, acepto los ",
      "terms": "Condiciones de uso",
      "connector": " y la ",
      "privacy": "Política de privacidad"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Atrás",
        "submit": "Enviar código"
      },
      "fields": {
        "email": "Correo electrónico",
        "emailPlaceholder": "Introduce tu correo electrónico"
      },
      "header": {
        "title": "Inicio de sesión con confirmación por correo",
        "description": "Te enviaremos un código para que puedas iniciar sesión sin contraseña.",
        "codeDescription": "Introduce el código de 6 dígitos enviado a {{email}}."
      },
      "notifications": {
        "invalidEmail": "Introduce un correo electrónico válido",
        "invalidCode": "Código incorrecto",
        "restoreError": "No se pudo enviar el correo. Inténtalo más tarde",
        "accountNotFound": "No se encontró ninguna cuenta con este correo"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Atrás",
        "submit": "Registrarse"
      },
      "fields": {
        "firstName": "Nombre",
        "firstNamePlaceholder": "Introduce tu nombre",
        "secondName": "Apellido",
        "secondNamePlaceholder": "Introduce tu apellido"
      },
      "header": {
        "title": "¿Cómo te llamas?",
        "description": "Indica tu nombre y apellido para que los demás usuarios sepan con quién hablan.",
        "descriptionWithEmail": "La cuenta {{email}} aún no existe. Indica tu nombre y apellido para completar el registro."
      },
      "errors": {
        "namePartsRequired": "Introduce tu nombre y apellido",
        "nameTooLong": "El nombre y el apellido no pueden superar los 50 caracteres cada uno"
      },
      "states": {
        "submitting": "Registrando…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Atrás",
        "backToLogin": "Volver al inicio de sesión",
        "continue": "Continuar",
        "submit": "Registrarse",
        "next": "Siguiente",
        "choosePhoto": "Elegir foto",
        "skip": "Omitir"
      },
      "notifications": {
        "codeSent": "Hemos enviado un código de 6 dígitos a tu correo electrónico"
      },
      "fields": {
        "email": "Correo electrónico",
        "emailPlaceholder": "tu@ejemplo.com",
        "password": "Contraseña",
        "passwordPlaceholder": "Crea una contraseña",
        "passwordRepeat": "Repite la contraseña",
        "passwordRepeatPlaceholder": "Repite la contraseña",
        "firstName": "Nombre",
        "firstNamePlaceholder": "Introduce tu nombre",
        "secondName": "Apellido",
        "secondNamePlaceholder": "Introduce tu apellido"
      },
      "header": {
        "title": "Registro rápido",
        "codeDescription": "Introduce el código de 6 dígitos enviado a {{email}}.",
        "description": "Crea una cuenta de Branzy con tu correo para empezar enseguida con las tareas y los tableros.",
        "passwordDescription": "Crea una contraseña para tu cuenta.",
        "nameDescription": "Indica tu nombre y apellido para que los demás usuarios sepan con quién hablan.",
        "avatarTitle": "Añade una foto de perfil",
        "avatarDescription": "Así tus compañeros te reconocerán más fácilmente. Siempre podrás cambiarla más tarde."
      },
      "success": {
        "title": "¡Gracias por registrarte en Branzy!",
        "description": "Explora las tareas y las reuniones para familiarizarte más rápido y descubrir todas las posibilidades de la aplicación."
      },
      "captcha": {
        "hint": "Confirma que no eres un robot.",
        "sitekeyMissing": "reCAPTCHA no está configurado."
      },
      "errors": {
        "invalidEmail": "Introduce un correo electrónico válido",
        "nameRequired": "Introduce tu nombre",
        "namePartsRequired": "Introduce tu nombre y apellido",
        "nameTooLong": "El nombre y el apellido no pueden superar los 50 caracteres cada uno",
        "passwordTooShort": "La contraseña debe tener al menos 6 caracteres",
        "passwordsMismatch": "Las contraseñas introducidas no coinciden",
        "requestFailed": "Error al registrarse",
        "avatarUploadFailed": "No se pudo subir la foto",
        "termsRequired": "Acepta las condiciones de uso para continuar"
      },
      "states": {
        "submitting": "Registrando…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Cerrando sesión en Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Sesión iniciada correctamente",
        "profileLoadFailed": "No se pudo cargar el perfil tras iniciar sesión",
        "invalidCredentials": "Correo o contraseña incorrectos",
        "serverUnavailable": "Servidor no disponible. Inténtalo más tarde.",
        "termsRequired": "Acepta las condiciones de uso para continuar"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Idioma de la interfaz"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Compartir"}}, "shareContact": {"title": "Compartir contacto", "send": "Enviar", "success": "Contacto enviado", "error": "No se pudo enviar el contacto. Pulsa «Enviar» para reintentar."}},
    "soundBar": {
      "actions": {
        "cancel": "Cancelar la grabación",
        "stopAndSend": "Detener y enviar la grabación"
      },
      "states": {
        "sending": "Enviando…",
        "starting": "Iniciando…",
        "sendingVoice": "Enviando el mensaje de voz",
        "loading": "Cargando…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Comandos"
      },
      "actions": {
        "settings": "Configuración"
      },
      "commands": {
        "task": {
          "label": "Tarea",
          "description": "Crear y asignar una tarea"
        },
        "meeting": {
          "label": "Reunión",
          "description": "Programar una reunión"
        },
        "call": {
          "label": "Llamada",
          "description": "Iniciar una videollamada o llamada de audio en este chat"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Subir un archivo a Google Drive y compartirlo"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Subir un archivo a Yandex Disk y compartirlo"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Subir un archivo a Dropbox y compartirlo"
        },
        "find": {
          "label": "Buscar una tarea",
          "description": "Buscar una tarea en el tablero y publicarla en el canal"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Invitación a un proyecto"
      },
      "states": {
        "invitedBy": "Invitado por {{name}}",
        "acceptError": "No se pudo aceptar la invitación",
        "declineError": "No se pudo rechazar la invitación"
      },
      "actions": {
        "dismiss": "Ocultar la invitación",
        "decline": "Rechazar",
        "accept": "Aceptar"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Comandos",
        "emoji": "Emojis",
        "stickers": "Stickers",
        "attachFile": "Adjuntar archivo",
        "voiceRecording": "Grabación de audio"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Llamada",
          "callNow": "Llamada · ahora",
          "videoCall": "Videollamada"
        },
        "states": {
          "expired": "La llamada ha caducado",
          "ended": "Llamada finalizada",
          "active": "Llamada en curso · {{participants}}",
          "empty": "Llamada iniciada: no hay nadie en la sala",
          "public": "Abierta a personas externas"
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
          "unavailable": "Llamada no disponible",
          "return": "Volver a la llamada",
          "join": "Unirse"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Reunión"
        },
        "actions": {
          "open": "Abrir →"
        }
      },
      "meetingWidget": {
        "currentUser": "Yo",
        "header": {
          "title": "Reunión"
        },
        "fields": {
          "titlePlaceholder": "Tema de la reunión",
          "dateTime": "Fecha y hora de la reunión",
          "call": "Llamada",
          "description": "Descripción",
          "descriptionPlaceholder": "Descripción"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 hora",
          "twoHours": "2 horas"
        },
        "conference": {
          "branzy": "Conferencia de Branzy",
          "external": "Videoconferencia externa"
        },
        "participants": {
          "one": "{{count}} participante",
          "many": "{{count}} participantes"
        },
        "actions": {
          "close": "Cerrar",
          "join": "Conectarse",
          "openLink": "Abrir el enlace",
          "removeConference": "Quitar la conferencia",
          "cancel": "Cancelar",
          "create": "Crear reunión",
          "save": "Guardar"
        },
        "states": {
          "createError": "No se pudo crear la reunión",
          "creating": "Creando…"
        },
        "modal": {
          "startTitle": "Inicio de la reunión"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Buscar una tarea"
        },
        "fields": {
          "searchPlaceholder": "Introduce el nombre de la tarea"
        },
        "actions": {
          "close": "Cerrar",
          "cancel": "Cancelar",
          "publish": "Publicar en el canal"
        }
      },
      "htmlCard": {
        "header": {
          "title": "Correo"
        },
        "actions": {
          "openInGmail": "Abrir en Gmail",
          "expand": "Expandir",
          "collapse": "Contraer"
        },
        "states": {
          "truncated": "El correo no se muestra completo"
        }
      },
      "contactCard": {
        "header": {
          "title": "Contacto"
        },
        "actions": {
          "openProfile": "Abrir perfil"
        }
      },
      "taskCard": {
        "header": {
          "title": "Tarea"
        },
        "fields": {
          "assignee": "Responsable",
          "dueDate": "Fecha límite",
          "priority": "Prioridad"
        },
        "priority": {
          "low": "Estándar",
          "medium": "Media",
          "high": "Alta",
          "critical": "Crítica"
        },
        "actions": {
          "open": "Abrir →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Tarea"
        },
        "fields": {
          "titlePlaceholder": "Nombre de la tarea",
          "project": "Proyecto",
          "column": "Columna",
          "participants": "Participantes"
        },
        "states": {
          "noProject": "Sin seleccionar",
          "firstColumn": "Primer estado",
          "failedAllSubscribers": "No se pudo añadir a los participantes a la tarea",
          "failedSubscribers": "No se pudo añadir a participantes: {{count}}"
        },
        "actions": {
          "close": "Cerrar",
          "addParticipant": "Añadir miembro",
          "cancel": "Cancelar",
          "create": "Crear tarea"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Calendario"
      }
    },
    "colorPicker": {
      "label": "Color de la reunión",
      "default": "Predeterminado",
      "colors": {
        "red": "Atardecer",
        "orange": "Brasa",
        "amber": "Arena",
        "green": "Prado",
        "teal": "Laguna",
        "blue": "Cielo",
        "violet": "Crepúsculo",
        "pink": "Rosa"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Cerrar la reunión",
        "save": "Guardar cambios",
        "saveTitle": "Guardar título",
        "settings": "Ajustes de la reunión"
      },
      "fields": {
        "titlePlaceholder": "Tema de la reunión",
        "description": "Descripción",
        "descriptionEmpty": "Aún no hay descripción: haz clic para añadirla",
        "members": "Participantes",
        "durationChange": "haz clic para editar"
      },
      "rsvp": {
        "title": "Tu respuesta",
        "accept": "Asistiré",
        "decline": "No podré asistir"
      },
      "tabs": {
        "join": "Conexión",
        "participants": "Participantes",
        "summary": "Resumen",
        "transcript": "Transcripción",
        "description": "Descripción"
      },
      "organizer": "Organizador",
      "status": {
        "accepted": "Asistirá",
        "declined": "No podrá asistir",
        "pending": "Sin responder"
      },
      "emptyMembers": "Sin participantes",
      "actions": {
        "save": "Guardar",
        "cancelMeeting": "Cancelar la reunión",
        "copy": "Copiar enlace",
        "delete": "Quitar la videoconferencia"
      },
      "cancel": {
        "confirm": "¿Cancelar la reunión? Esta acción no se puede deshacer."
      },
      "unsavedChanges": {
        "confirm": "¿Guardar los cambios de la reunión?"
      },
      "modal": {
        "dateTime": "Fecha y hora de la reunión",
        "duration": "Duración"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} h",
        "hoursMinutes": "{{hours}} h {{minutes}} min"
      },
      "errors": {
        "load": "No se pudo cargar la reunión",
        "save": "No se pudieron guardar los cambios",
        "delete": "No se pudo eliminar la reunión",
        "respond": "No se pudo enviar la respuesta",
        "externalAccess": "No se pudo abrir el acceso a los participantes externos"
      },
      "sendToChat": {
        "menuItem": "Enviar al chat",
        "title": "Enviar la reunión al chat"
      },
      "recurrence": {
        "menu": {
          "item": "Repetición"
        },
        "errors": {
          "createFailed": "No se pudieron crear las reuniones recurrentes"
        }
      }
    },
    "proposals": {
      "title": "Sugerencias",
      "decisions": "Decisiones",
      "preparing": "Se está preparando el resumen de la reunión…",
      "failed": "No se pudo analizar la transcripción.",
      "empty": "No hay sugerencias para esta reunión.",
      "createdIn": "Creado en",
      "project": "Proyecto:",
      "changeProject": "Cambiar",
      "agreed": "Acordado hacer",
      "directives": "Encargos sin confirmar",
      "directivesHint": "Nadie los confirmó en la conversación. Comprueba que son tuyos.",
      "noteTasks": "Tareas",
      "noteTasksHint": "Creadas en Mis tareas",
      "calls": "Llamadas",
      "creating": "Creando…",
      "acceptAll": "Aceptar todo ({{count}})",
      "accept": "Aceptar",
      "okAlreadyCreated": "Vale, ya está creado",
      "dismiss": "Descartar",
      "restore": "Restaurar",
      "created": "Creado",
      "create": "Crear",
      "chooseProject": "Elige un proyecto",
      "onlyForYou": "solo para ti",
      "dueDate": "hasta el {{date}}",
      "assignee": "responsable: {{names}}",
      "kind": {
        "task": "Tarea",
        "meeting": "Reunión",
        "reminder": "Recordatorio"
      },
      "errors": {
        "action": "No se pudo realizar la acción"
      }
    },
    "meetingConferenceSection": {
      "ended": "La reunión ha terminado",
      "title": "Videoconferencia",
      "join": "Conectarse",
      "openLink": "Unirse a la llamada",
      "add": "Añadir",
      "copy": "Copiar enlace",
      "delete": "Quitar la videoconferencia",
      "saveError": "No se pudo guardar el enlace"
    },
    "callRecording": {
      "rowReady": "{{duration}} · transcripción lista",
      "rowReadyMany": "Grabaciones: {{count}} · {{duration}} · transcripción lista",
      "rowProcessing": "Procesando…",
      "rowFailed": "No se pudo procesar la grabación",
      "button": "Grabación de la llamada",
      "processing": "Grabación de la llamada · procesando",
      "failed": "Grabación de la llamada · error de procesamiento",
      "endedNoRecording": "La llamada ha terminado, sin grabación",
      "title": "Grabación de la llamada",
      "close": "Cerrar",
      "loading": "Cargando la grabación…",
      "noAccess": "Sin acceso a la grabación de esta llamada",
      "notReady": "La grabación aún se está procesando",
      "loadError": "No se pudo cargar la grabación",
      "audioMissing": "El audio de la grabación no está disponible",
      "part": "Grabación {{n}}",
      "participants": "Participantes",
      "transcript": "Transcripción",
      "empty": "No se reconoció voz en la grabación",
      "follow": "Ir al fragmento actual",
      "play": "Reproducir",
      "pause": "Pausa",
      "guest": "invitado",
      "speed": "Velocidad"
    },
    "conferenceMenuButton": {
      "addTitle": "Añadir videoconferencia",
      "conference": "Conferencia",
      "defaultTopic": "Reunión en Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Abrir el acceso a usuarios externos",
      "externalParticipants": "Permitir participantes externos",
      "externalDescription": "Cualquiera con el enlace se unirá a la llamada sin cuenta de Branzy y aparecerá como invitado.",
      "publicInfo": "Abierta a participantes externos",
      "changeError": "No se pudo cambiar el acceso a la llamada"
    },
    "copyIconButton": {
      "copy": "Copiar",
      "copied": "Copiado"
    },
    "meetingParticipantsTable": {
      "currentUser": "Yo",
      "defaultMeeting": "Reunión",
      "fields": {
        "members": "Participantes"
      },
      "schedule": {
        "current": "Reunión actual",
        "new": "Nueva reunión",
        "unavailable": "Agenda no disponible"
      },
      "accessibility": {
        "removeMember": "Quitar al participante",
        "removeEmail": "Quitar a {{email}}"
      },
      "actions": {
        "addMember": "Añadir miembro"
      },
      "remove": {
        "title": "¿Quitar al miembro?",
        "confirm": "Confirmar"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 hora",
      "twoHours": "2 horas",
      "threeHours": "3 horas",
      "oneDay": "1 día"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Repetición"
      },
      "actions": {
        "create": "Crear",
        "saving": "Creando…"
      },
      "period": {
        "label": "Prolongar por",
        "value": "{{count}} meses",
        "accessibility": "Periodo de repetición en meses"
      },
      "frequency": {
        "label": "Cada",
        "week": "semana",
        "twoWeeks": "2 semanas",
        "month": "mes"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "¿Cancelar la reunión?"
      },
      "description": "Esta acción no se puede deshacer.",
      "actions": {
        "confirm": "Cancelar la reunión",
        "deleting": "Cancelando…"
      },
      "series": {
        "following": "Eliminar todas las reuniones siguientes"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "Esperando conexión", serverNotResponding: "El servidor no responde", emitError: "No se pudo enviar. Inténtalo de nuevo.", reauthRequired: "Sesión caducada. Inicia sesión de nuevo." } },
    "column": { "editor": { "edit": "Editar estado", "name": "Nombre del estado", "delete": "Eliminar", "confirmDelete": "Sí, eliminar", "cancel": "Cancelar", "notEmpty": "Primero mueve o elimina sus tareas" } },
    "shell": { "filter": "Filtro", "clearFilter": "Quitar filtro", "notifications": "Notificaciones", "moveToColumn": "Cambiar estado", "bulkStageError": "No se pudieron actualizar algunas tareas. Inténtalo de nuevo.", "deleting": "Eliminando", "moving": "Moviendo", "updating": "Actualizando" },
    "card": {
      "priority": {
        "low": "Estándar"
      }
    },
    "filter": {
      "priority": {
        "low": "Estándar"
      }
    },
    "menu": {
      "team": "Equipo",
      "settings": "Configuración",
      "open": "Menú del proyecto"
    },
    "task": {
      "header": {
        "addDueDate": "Añadir fecha límite",
        "noDueDate": "Sin fecha límite",
        "dueBy": "Hasta el {{date}}",
        "changeStatus": "Cambiar estado",
        "statusProgress": "Progreso de la tarea",
        "completeStage": "Terminar el estado actual",
        "reopenStage": "Volver a poner el estado en curso",
        "countdown": {
          "remaining": {
            "one": "Queda {{count}} día",
            "few": "Quedan {{count}} días",
            "many": "Quedan {{count}} días"
          },
          "overdue": {
            "one": "{{count}} día de retraso",
            "few": "{{count}} días de retraso",
            "many": "{{count}} días de retraso"
          }
        }
      },
      "priority": {
        "selectTitle": "Elegir prioridad",
        "modal": {
          "title": "Prioridad",
          "submit": "Elegir"
        },
        "low": {
          "label": "Estándar",
          "description": "Ritmo de trabajo normal"
        },
        "medium": {
          "label": "Media",
          "description": "Requiere atención"
        },
        "high": {
          "label": "Alta",
          "description": "Hacer primero"
        },
        "critical": {
          "label": "Crítica",
          "description": "Requiere atención inmediata"
        }
      },
      "messages": {
        "forward": "Reenviar",
        "forwardTitle": "Reenviar mensaje",
        "forwardSend": "Enviar",
        "forwarded": "Mensaje reenviado",
        "forwardError": "No se pudo reenviar el mensaje",
        "forwardedLabel": "Mensaje reenviado",
        "viaAgent": "agente",
        "translation": {
          "title": "Traducir mensajes",
          "menuOn": "Traducción: {{language}}",
          "off": "Desactivado",
          "readingIn": "Leo en: {{language}}",
          "pickerTitle": "Leer este chat en…",
          "hint": "Los mensajes de los demás participantes se traducirán a este idioma. Tus propios mensajes los escribes como siempre.",
          "auto": "Auto",
          "chooseTarget": "Traducir a…",
          "close": "Desactivar la traducción",
          "from": "Traducir desde",
          "to": "Traducir a",
          "fromPickerTitle": "Idioma original",
          "toPickerTitle": "Traducir a",
          "saveError": "No se pudo cambiar el idioma de traducción",
          "translateMessage": "Traducir",
          "translating": "Traduciendo…",
          "failedRetry": "No se pudo traducir · Reintentar",
          "showOriginal": "Traducido · Mostrar original",
          "showTranslation": "Mostrar traducción"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Pasado mañana",
          "tomorrow": "Mañana",
          "today": "Hoy",
          "yesterday": "Ayer",
          "overdue": "Vencida"
        },
        "progress": {
          "summary": "Transcurrido: {{elapsed}} d · Restante: {{remaining}} d",
          "overdue": "Vencida hace {{count}} d"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Creada",
        "spentTitle": "Tiempo por estado",
        "infoTitle": "Información"
      },
      "subscribers": {
        "sectionTitle": "Participantes",
        "addParticipantTooltip": "Añadir miembro",
        "addToTaskTitle": "Añadir a la tarea",
        "outsideTitle": "Fuera de este proyecto",
        "needsApproval": "Requiere aprobación",
        "onApproval": "En aprobación",
        "approvedAssignment": "Aprobado",
        "searchPlaceholder": "Buscar en el equipo",
        "addButton": "Añadir",
        "addedBadge": "Añadido",
        "notFoundDescription": "No se encontró al usuario en este proyecto. Puedes invitarlo en los ajustes del proyecto.",
        "inviteUser": "Invitar al proyecto",
        "message": "Mensaje",
        "messageTooltip": "Escribir un mensaje",
        "actionsTooltip": "Acciones",
        "responsible": "Responsable",
        "assignResponsible": "Nombrar responsable",
        "removeResponsible": "Quitar la responsabilidad",
        "removeFromTaskButton": "Quitar de la tarea",
        "empty": "Sin participantes"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "En {{count}} d"
        }
      }
    },
    "settings": {
      "pageTitle": "Ajustes del proyecto",
      "title": "Configuración",
      "nav": {
        "ariaLabel": "Secciones de configuración"
      },
      "tabs": {
        "general": "General",
        "team": "Equipo",
        "notifications": "Notificaciones",
        "access": "Acceso"
      },
      "general": {
        "projectName": {
          "label": "Nombre del proyecto",
          "placeholder": "Nombre del proyecto",
          "save": "Guardar",
          "edit": "Editar"
        },
        "deleteProject": {
          "title": "Eliminar proyecto",
          "description": "El proyecto desaparecerá de inmediato de las listas de todos los usuarios. A los 30 días se eliminará definitivamente y no podrá recuperarse.",
          "button": "Eliminar proyecto",
          "errors": {
            "default": "No se pudo eliminar el proyecto"
          },
          "modal": {
            "title": "Confirma la eliminación del proyecto",
            "cancel": "Cancelar",
            "pending": "Eliminando…",
            "confirm": "Confirmar eliminación",
            "description": "Esta acción es irreversible. Para confirmar, escribe el nombre exacto del proyecto.",
            "inputHint": "Escribe el nombre del proyecto: {{projectName}}",
            "inputPlaceholder": "Nombre del proyecto"
          }
        },
        "exit": {
          "title": "Salir del proyecto",
          "description": "Tras salir, las tareas y las notificaciones del proyecto dejarán de estar disponibles para ti. Para volver a acceder al tablero necesitarás una invitación de un miembro del proyecto.",
          "button": "Salir del proyecto",
          "modal": {
            "title": "Salir del proyecto",
            "cancel": "Cancelar",
            "confirm": "Sí, salir del proyecto",
            "description": "Tras salir, las tareas y las notificaciones del proyecto dejarán de estar disponibles para ti. Para volver a acceder al tablero necesitarás una invitación de un miembro del proyecto."
          }
        },
        "projectImage": {
          "imageModalTitle": "Elegir imagen",
          "imageChooseButton": "Elegir imagen",
          "imageCloseButton": "Cerrar",
          "imageSaveButton": "Guardar"
        }
      },
      "notifications": {
        "title": "Ajustes de las notificaciones de eventos por correo",
        "upcomingTasks": {
          "label": "Avisar si el plazo de una tarea vence mañana",
          "description": "La notificación se envía a todos los participantes de la tarea por push y/o correo, según sus ajustes personales de notificaciones."
        },
        "todaysTasks": {
          "label": "Avisar si el plazo de una tarea vence hoy",
          "description": "La notificación se envía a todos los participantes de la tarea por push y/o correo, según sus ajustes personales de notificaciones."
        },
        "expiredTasks": {
          "label": "Avisar de las tareas vencidas",
          "description": "La notificación se envía a todos los participantes de la tarea por push y/o correo, según sus ajustes personales de notificaciones."
        }
      },
      "team": {
        "title": "Equipo del proyecto",
        "actions": {
          "invite": "Invitar"
        },
        "search": {
          "placeholder": "Buscar un usuario por correo"
        },
        "empty": "Este proyecto aún no tiene miembros…",
        "invite": "Invitar al proyecto",
        "errors": {
          "inviteError": "Error de invitación"
        },
        "group": {
          "disconnected": "Equipo desconectado, las personas siguen en el grupo",
          "hint": "Los miembros del equipo entran en el grupo de inmediato. Mientras el equipo esté conectado, sus cambios de miembros se repiten en el grupo."
        },
        "sections": { "teams": "Equipos", "users": "Usuarios" },
        "linked": {
          "disconnect": "Desconectar equipo",
          "disconnected": "Equipo desconectado, las personas siguen en el proyecto",
          "updated": "Permisos del equipo actualizados",
          "error": "No se pudo modificar el equipo",
          "permissionsHint": "Los cambios se aplican a todos los miembros del equipo en este proyecto y sustituyen sus permisos personales."
        },
        "modal": {
          "title": "Invitar a un miembro",
          "pickTitle": "Busca a una persona para invitarla",
          "alreadyInProject": "El usuario ya está en el proyecto",
          "changeTarget": "Cambiar selección",
          tabs: { users: "Usuarios", teams: "Equipos" },
          teams: {
            sent: "Invitaciones enviadas: {{count}}",
            added: "Añadidos al proyecto: {{count}}",
            nobody: "Equipo vinculado, todos sus miembros ya están en el proyecto",
            description: "Los miembros del equipo entran de inmediato al proyecto con estos permisos. Mientras el equipo esté vinculado, los cambios en sus miembros se repiten en el proyecto.",
            empty: "Aún no perteneces a ningún equipo",
          },
          "permissionsLabel": "Permisos del usuario",
          "lookup": {
            "notFoundDescription": "Este usuario no está registrado en Branzy: le enviaremos un correo para invitarlo a registrarse. Tras registrarse podrá aceptar la invitación al proyecto.",
            "foundDescription": "Se enviará una invitación a este usuario.",
            "selectedDescription": "Se enviarán invitaciones con estos permisos a todos los seleccionados."
          },
          "actions": {
            "close": "Cerrar",
            next: "Siguiente",
            addTeams: "Añadir al proyecto",
            "sendInvite": "Enviar invitación"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Administrador",
            "viewer": "Observador"
          },
          "lastActivity": "Última actividad:",
          "actions": {
            "closeDetails": "Ocultar detalles",
            "openDetails": "Mostrar detalles",
            "removeUserTooltip": "Quitar al miembro del proyecto",
            "remove": "Quitar del proyecto",
            "close": "Cerrar"
          },
          "permissions": {
            "functionalTitle": "Permisos de acceso",
            "createTask": "Crear tareas",
            "createTaskDesc": "El miembro podrá crear tareas nuevas en el proyecto.",
            "createChannels": "Crear canales",
            "createChannelsDesc": "El miembro podrá crear canales del proyecto.",
            "updateDates": "Cambiar fechas",
            "updateDatesDesc": "Permite cambiar las fechas de inicio y fin de las tareas.",
            "updateColumn": "Cambiar el estado",
            "updateColumnDesc": "Permite cambiar el estado de las tareas.",
            "updatePriority": "Cambiar la prioridad",
            "updatePriorityDesc": "Permite cambiar la prioridad de las tareas.",
            "updateLabel": "Cambiar las etiquetas",
            "updateLabelDesc": "Permite asignar y cambiar las etiquetas de las tareas.",
            "projectSettingsEntrance": "Acceso a los ajustes del proyecto",
            "projectSettingsEntranceDesc": "Permite abrir los ajustes del proyecto y cambiar su configuración.",
            "updateSuccess": "Permisos del usuario actualizados"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Extensiones"
      },
      "actions": {
        "connect": "Conectar",
        "disconnect": "Desconectar",
        "cancel": "Cancelar"
      },
      "scopes": {
        "project": "De proyecto",
        "personal": "Personal"
      },
      "states": {
        "loading": "Cargando…",
        "loadingProjects": "Cargando proyectos…",
        "connecting": "Conectando…",
        "disconnecting": "Desconectando…",
        "noProjects": "No hay proyectos disponibles.",
        "projectsLoadError": "No se pudieron cargar los proyectos",
        "projectFallback": "Proyecto",
        "connectError": "No se pudo conectar la integración",
        "connectGmailError": "No se pudo conectar Gmail",
        "connectGoogleCalendarError": "No se pudo conectar Google Calendar",
        "connectOutlookCalendarError": "No se pudo conectar el calendario de Outlook",
        "connectYandexDiskError": "No se pudo conectar Yandex Disk",
        "connectGoogleDriveError": "No se pudo conectar Google Drive",
        "connectDropboxError": "No se pudo conectar Dropbox",
        "authUrlError": "No se pudo obtener el enlace de conexión",
        "projectPermissionError": "No tienes permisos para conectar la integración a este proyecto",
        "disconnectError": "No se pudo desconectar la integración",
        "disconnected": "Integración desconectada"
      },
      "modals": {
        "chooseProjectTitle": "Elige un proyecto para conectar {{name}}",
        "chooseProjectDescription": "La integración se conectará al proyecto elegido.",
        "disconnectTitle": "¿Desconectar {{name}}?",
        "disconnectDescription": "¿Seguro que quieres desconectar esta extensión?"
      },
      "categories": {
        "mail": {
          "name": "Correo",
          "description": "Recibe tus correos en Branzy y responde desde el chat."
        },
        "cloud_storage": {
          "name": "Almacenamiento en la nube",
          "description": "Conecta servicios para subir y compartir archivos desde el chat."
        },
        "calendars": {
          "name": "Calendarios",
          "description": "Programa eventos y reuniones en el calendario."
        },
        "communication": {
          "name": "Comunicación",
          "description": "Crea enlaces de videorreuniones directamente desde el chat."
        },
        "task_trackers": {
          "name": "Gestores de tareas",
          "description": "Crea tareas y vincúlalas con sistemas externos."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Recibe tus correos en Branzy y responde desde el chat"
        },
        "google_calendar": {
          "name": "Google Calendar",
          "description": "Reuniones y eventos de tu calendario personal"
        },
        "outlook_calendar": {
          "name": "Calendario de Outlook",
          "description": "Reuniones y eventos de tu calendario de Outlook / Microsoft 365"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Sube archivos directamente desde el chat con el comando /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Sube archivos directamente desde el chat con el comando /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Sube archivos directamente desde el chat con el comando /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Proyectos",
        "messages": "Mensajes",
        "profile": "Perfil"
      }
    },
    "leftMenu": {
        sections: { company: "Empresa" },
      "accessibility": {
        "profile": "Tu perfil",
        "bottomNavigation": "Navegación inferior",
        "openProjectList": "Abrir la lista de proyectos"
      },
      "navigation": {
        "tasks": "Tareas",
        "chats": "Chats",
        "meetings": "Calendario",
        "results": "Resultados"
      },
      "projects": {
        "noActiveProject": "Elige un proyecto",
        "title": "Proyecto",
        "create": "Crear proyecto",
        "settings": "Ajustes del proyecto"
      },
      "chats": {
        "emptyPreview": "Aún no hay mensajes",
        "title": "Chats personales"
      },
      "profile": {
        "title": "Perfil",
        "settings": "Configuración",
        "integrations": "Extensiones"
      },
      "subscription": {
        "title": "Suscripción",
        "free": "Sin suscripción",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "Pendiente de pago",
        "unknown": "Estado no disponible"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Página de Branzy no encontrada",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Mis proyectos",
        "unreadChats": "Mensajes",
        "recentTasks": "Tareas recientes"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "Hay una nueva versión disponible",
      "action": "Actualizar",
      "close": "Más tarde",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Cerrar"
      },
      "header": {
        "title": "¿Instalar Branzy como aplicación?",
        "description": "Acceso rápido desde la pantalla de inicio y ventana propia sin barra de direcciones."
      },
      "actions": {
        "install": "Instalar"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Algo salió mal"
      },
      "content": {
        "description": "La aplicación no pudo mostrar esta página. Normalmente se soluciona recargando; no se han perdido tus datos."
      },
      "actions": {
        "reload": "Recargar la página"
      },
      "details": {
        "summary": "Detalles para el desarrollador"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "PLANES DE BRANZY",
      "header": {
        "title": "Elige el plan que más te convenga",
        "subtitle": "Prueba todo gratis durante 30 días y luego elige Pro. Los chats siguen siendo gratuitos"
      },
      "billing": {
        "ariaLabel": "Periodo de facturación",
        "year": "Pago anual",
        "month": "Pago mensual",
        "recommended": "Más conveniente",
        "save": "Ahorras {{amount}}"
      },
      "states": {
        "loading": "Cargando los planes…"
      },
      "errors": {
        "load": "No se pudieron cargar las opciones de suscripción."
      },
      "comparison": {
        "title": "Comparación de planes",
        "subtitle": "Durante los primeros 30 días todo está incluido. Después, los chats siguen siendo gratuitos y el resto requiere una suscripción.",
        "feature": "Función",
        "free": "Periodo de prueba",
        "pro": "Pro",
        "freeTeamSize": "Sin tarjeta de crédito",
        "alwaysFree": "Siempre gratis",
        "trial": "30 días",
        "rows": {
          "chats": {
            "label": "Chats, grupos y llamadas 1:1"
          },
          "tasks": {
            "label": "Tareas y tableros"
          },
          "meetings": {
            "label": "Reuniones y calendario"
          },
          "workChats": {
            "label": "Chats de tareas y reuniones"
          },
          "recording": {
            "label": "Grabación de llamadas y transcripciones"
          }
        }
      },
      "notifications": {
        "freeSelected": "Los chats siguen siendo gratuitos. Lo demás está disponible durante el periodo de prueba y con una suscripción.",
        "providerUnavailable": "El pago de Pro estará disponible cuando se conecte un nuevo proveedor de pagos."
      },
      "free": {
        "title": "Periodo de prueba",
        "forever": "30 días",
        "actions": {
          "continue": "Ahora no",
          "noCardRequired": "No se necesita tarjeta"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Recomendado",
        "seats": {
          "label": "Tamaño del equipo",
          "count_one": "{{count}} usuario",
          "count_other": "{{count}} usuarios",
          "yourTeamSize": "Tamaño de tu equipo",
          "discountLabel": "Descuento por equipo",
          "discount": "Descuento por tamaño del equipo: {{discount}} %"
        },
        "modal": {
          "title": "Elige el tamaño del equipo",
          "subtitle": "Indica el número de usuarios y comprueba el coste total antes de comprar.",
          "close": "Cerrar",
          "cancel": "Cancelar"
        },
        "price": {
          "perMonth": "al mes",
          "total": "{{price}} en total",
          "monthlyEquivalent": "al mes",
          "perUserMonth": "por usuario / mes",
          "monthlyTotal": "{{price}} / mes",
          "annualTotal": "{{price}} / año",
          "annualHint": "Con pago anual",
          "monthlyHint": "Con pago mensual",
          "discount": "En lugar de {{gross}} al mes · {{discount}} % de descuento para {{users}}",
          "teamHint": "Precio para todo el equipo. El propietario ocupa la primera plaza de la licencia."
        },
        "features": {
          "free": "Chats, grupos y llamadas 1:1",
          "freeDescription": "Los mensajes y las llamadas entre dos personas son gratuitos para siempre.",
          "teamwork": "Trabajad juntos en proyectos compartidos",
          "teamworkDescription": "Invita a compañeros, asigna tareas y reúne actualizaciones, archivos y conversaciones en un único espacio compartido.",
          "voiceNotes": "Convierte las notas de voz en texto con búsqueda",
          "voiceNotesDescription": "Encuentra ideas y decisiones al instante, sin volver a escuchar cada mensaje.",
          "meetings": "Graba las reuniones y obtén la transcripción",
          "meetingsDescription": "Guarda cada conversación como grabación y con una transcripción ya lista.",
          "integrations": "Conecta Codex y Claude a tu flujo de trabajo",
          "integrationsDescription": "Usa la IA donde trabajas: para planificar, redactar y hacer avanzar tus proyectos."
        },
        "actions": {
          "choose": "Elegir",
          "selectYearly": "Comprar Personal Pro por un año · {{price}}",
          "selectYearlyTeam": "Comprar Pro por un año para {{users}} · {{price}}",
          "selectMonthly": "Comprar Personal Pro · {{price}}",
          "selectMonthlyTeam": "Comprar Pro para {{users}} · {{price}}",
          "buying": "Activando la licencia…",
          "instantAccess": "Acceso inmediato tras el pago"
        }
      },
      "faq": {
        "title": "¿Tienes preguntas?",
        "subtitle": "Todo lo que conviene saber antes de pasarte a Pro",
        "cancel": {
          "question": "¿Puedo cancelar la suscripción en cualquier momento?",
          "answer": "Sí. Puedes desactivar la renovación cuando quieras y Pro seguirá activo hasta el final del periodo pagado."
        },
        "change": {
          "question": "¿Puedo cambiar más adelante el plan, el tamaño del equipo o la renovación?",
          "answer": "Sí. Puedes cambiar el plan y el número de usuarios o desactivar la renovación en cualquier momento."
        },
        "pro": {
          "question": "¿Qué incluye Pro?",
          "answer": "Tras el periodo de prueba de 30 días, Pro desbloquea las tareas, las reuniones, los chats de tareas y reuniones, la grabación de llamadas y las transcripciones. Los chats y las llamadas 1:1 son siempre gratuitos."
        },
        "reassurance": {
          "private": {
            "title": "Tus datos están protegidos"
          },
          "cancel": {
            "title": "Cancela cuando quieras"
          },
          "fast": {
            "title": "Pásate a Pro en menos de un minuto"
          }
        }
      },
      "footer": "El número de usuarios y el plan se pueden cambiar más adelante. La renovación se puede desactivar en cualquier momento."
    },
    "paywallRequiredModal": {
      "title": "Se requiere suscripción",
      "defaultMessage": "Tu periodo de prueba ha terminado. Esta acción requiere una suscripción: los chats siguen siendo gratuitos.",
      "actions": {
        "later": "Más tarde",
        "upgrade": "Contratar una suscripción"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Cuenta eliminada"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Abrir menú"
      },
      "actions": {
        "menu": "Menú"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Cerrar la ventana"
      },
      "actions": {
        "cancel": "Cancelar",
        "create": "Crear"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Ventana modal"
      },
      "actions": {
        "close": "Cerrar"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Cerrar la notificación"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "ahora",
        "online": "En línea ahora",
        "recently": "Recientemente"
      },
      "relative": {
        "daysAgo": "hace {{count}} d",
        "hoursAgo": "hace {{count}} h"
      }
    },
    "sendCardToChat": {
      "send": "Enviar",
      "success": "Enviado al chat",
      "partialError": "No se pudo enviar a todos los chats. Pulsa «Enviar» para reintentar."
    },
    "chatPickerModal": {
      "title": "Elige chats",
      "done": "Listo"
    },
    "chatPicker": {
      "kind": {
        "task": "Tarea",
        "meeting": "Reunión",
        "group": "Grupo"
      },
      "deselect": "Quitar",
      "noSelection": "Ningún chat seleccionado",
      "loading": "Cargando…",
      "empty": "No hay chats disponibles"
    },
    "userPickerModal": {
      "header": {
        "title": "Añadir miembro"
      },
      "actions": {
        "done": "Listo"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Empieza a escribir un nombre o correo",
        "hint": "Empieza a escribir un nombre o apellido",
        "tooShort": "Escribe al menos dos caracteres",
        "emailHint": "Pulsa la marca de verificación para invitar por correo",
        "empty": "No se encontró a nadie",
        "placeholderWithEmail": "Buscar por nombre o correo",
        "placeholder": "Buscar usuarios"
      },
      "contacts": {
        "empty": "Aquí aparecerán las personas con las que hablas en privado. Encuentra a quien necesites con la búsqueda."
      },
      "actions": {
        "deselect": "Quitar",
        "addEmail": "Invitar por correo",
        "closeSearch": "Cerrar la búsqueda"
      },
      "header": {
        "contacts": "Mis contactos"
      },
      "states": {
        "loading": "Cargando…",
        "loadError": "No se pudo cargar la lista"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Búsqueda"
      },
      "fields": {
        "placeholder": "Búsqueda rápida"
      },
      "tabs": {
        "tasks": "Tareas",
        "contacts": "Personas y grupos",
        "messages": "Mensajes"
      },
      "sections": {
        "directMatches": "Coincidencias directas",
        "similarTasks": "Tareas similares",
        "hasChat": "Con chat",
        "sameCompany": "Tu empresa",
        "otherContacts": "Otros"
      },
      "resultTypes": {
        "group": "Grupo",
        "direct": "Chat personal"
      },
      "results": {
        "emptyMessage": "Mensaje"
      },
      "actions": {
        "clear": "Borrar",
        "close": "Cerrar"
      },
      "states": {
        "noResults": "No se encontró nada"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Mes anterior",
        "nextMonth": "Mes siguiente"
      },
      "fields": {
        "time": "Hora"
      },
      "actions": {
        "noDate": "Sin fecha"
      },
      "quickPicks": {
        "today": "Hoy",
        "tomorrow": "Mañana",
        "afterTomorrow": "Pasado mañana",
        "inWeek": "En una semana",
        "inTwoWeeks": "En 2 semanas",
        "inMonth": "En un mes"
      }
    },
    "file": {
      "actions": {
        "download": "Descargar",
        "open": "Abrir",
        "drag": "Arrastrar el archivo",
        "more": "Más acciones",
        "rename": "Cambiar nombre",
        "delete": "Eliminar",
        "saveName": "Guardar el nombre del archivo",
        "save": "Guardar",
        "closeVideo": "Cerrar el vídeo"
      },
      "states": {
        "videoLoading": "Cargando…",
        "videoLoadError": "No se pudo cargar el vídeo"
      },
      "units": {
        "bytes": "bytes"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Investigar: iniciar una búsqueda en internet"
      },
      "actions": {
        "research": "Investigar",
        "find": "Buscar"
      },
      "states": {
        "searching": "Buscando…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Quitar el vínculo"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Llamada",
            "callNow": "Llamada · ahora",
            "videoCall": "Videollamada"
          },
          "states": {
            "expired": "La llamada ha caducado",
            "ended": "Llamada finalizada",
            "active": "Llamada en curso · {{participants}}",
            "empty": "Llamada iniciada: no hay nadie en la sala",
            "public": "Abierta a personas externas"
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
            "unavailable": "Llamada no disponible",
            "return": "Volver a la llamada",
            "join": "Unirse"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Reunión"
          },
          "actions": {
            "open": "Abrir →"
          }
        },
        "meetingWidget": {
          "currentUser": "Yo",
          "header": {
            "title": "Reunión"
          },
          "fields": {
            "titlePlaceholder": "Tema de la reunión",
            "dateTime": "Fecha y hora de la reunión",
            "call": "Llamada",
            "description": "Descripción",
            "descriptionPlaceholder": "Descripción"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 hora",
            "twoHours": "2 horas"
          },
          "conference": {
            "branzy": "Conferencia de Branzy",
            "external": "Videoconferencia externa"
          },
          "participants": {
            "one": "{{count}} participante",
            "many": "{{count}} participantes"
          },
          "actions": {
            "close": "Cerrar",
            "join": "Conectarse",
            "openLink": "Abrir el enlace",
            "removeConference": "Quitar la conferencia",
            "cancel": "Cancelar",
            "create": "Crear reunión",
            "save": "Guardar"
          },
          "states": {
            "createError": "No se pudo crear la reunión",
            "creating": "Creando…"
          },
          "modal": {
            "startTitle": "Inicio de la reunión"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Buscar una tarea"
          },
          "fields": {
            "searchPlaceholder": "Introduce el nombre de la tarea"
          },
          "actions": {
            "close": "Cerrar",
            "cancel": "Cancelar",
            "publish": "Publicar en el canal"
          }
        },
        "taskCard": {
          "header": {
            "title": "Tarea"
          },
          "fields": {
            "assignee": "Responsable",
            "dueDate": "Fecha límite",
            "priority": "Prioridad"
          },
          "priority": {
            "low": "Estándar",
            "medium": "Media",
            "high": "Alta",
            "critical": "Crítica"
          },
          "actions": {
            "open": "Abrir →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Tarea"
          },
          "fields": {
            "titlePlaceholder": "Nombre de la tarea",
            "project": "Proyecto",
            "column": "Columna",
            "participants": "Participantes"
          },
          "states": {
            "noProject": "Sin seleccionar",
            "firstColumn": "Primer estado",
            "failedAllSubscribers": "No se pudo añadir a los participantes a la tarea",
            "failedSubscribers": "No se pudo añadir a participantes: {{count}}"
          },
          "actions": {
            "close": "Cerrar",
            "addParticipant": "Añadir miembro",
            "cancel": "Cancelar",
            "create": "Crear tarea"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Volver a la lista de proyectos"
        },
        "accessibility": {
          "actions": "Acciones"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Suelta los archivos aquí"
        },
        "toolbar": {
          "heading1": "Título 1",
          "heading2": "Título 2",
          "heading3": "Título 3",
          "insertTable": "Insertar tabla",
          "addRowAfter": "Añadir fila debajo",
          "addColumnAfter": "Añadir columna a la derecha",
          "deleteRow": "Eliminar fila",
          "deleteColumn": "Eliminar columna",
          "increaseIndent": "Aumentar sangría",
          "decreaseIndent": "Disminuir sangría",
          "bulletList": "Lista",
          "orderedList": "Lista numerada",
          "taskList": "Lista de verificación",
          "gantt": "Diagrama de Gantt",
          "diagram": "Diagrama",
          "table": "Tabla"
        },
        "actions": {
          "save": "Guardar",
          "removeBlock": "Eliminar bloque"
        },
        "attachments": {
          "attachFile": "Adjuntar archivo"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Arrastrar"
        }
      },
      "ganttBlock": {
        "title": "Diagrama de Gantt",
        "stages": "Etapas",
        "addStage": "Nueva etapa",
        "stageNamePlaceholder": "Nombre de la etapa",
        "stagePlaceholder": "Nueva etapa",
        "unnamedStage": "Etapa sin nombre",
        "dragStage": "Arrastrar la etapa",
        "color": "Color de la etapa",
        "zoom": {
          "day": "Día",
          "week": "Semana",
          "month": "Mes"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Cerrar el diagrama"
        },
        "states": {
          "loading": "Cargando el diagrama…",
          "loadError": "No se pudo cargar el diagrama"
        },
        "actions": {
          "open": "Abrir el diagrama"
        },
        "hints": {
          "edit": "Haz clic para abrir el editor"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Negrita",
          "italic": "Cursiva",
          "underline": "Subrayado",
          "strike": "Tachado",
          "textColor": "Color del texto"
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
        "ariaLabel": "Secciones del análisis del proyecto"
      },
      "tabs": {
        "general": "Información general",
        "team": "Equipo",
        "labels": "Etiquetas"
      }
    }
  },
  projectList: {
    addProject: "Añadir proyecto",
  },
  createMenu: {
    button: "Acciones rápidas",
    title: "Inicia una conversación",
    call: "Videollamada",
    callHint: "Cara a cara",
    chat: "Chat",
    chatHint: "Conversación de texto",
    task: "Tarea",
    reminder: "Recordatorio",
    meeting: "Reunión",
    callError: "No se pudo iniciar la llamada",
    meetingError: "No se pudo crear el evento",
    selectProject: "Elige un proyecto para la tarea",
  },
  "messages": {
    newChatTitle: "Nuevo chat",
    openChatAction: "Abrir",
    "loading_chats": "Cargando chats",
    "searchTypeContacts": "Personas y grupos",
    "title": "Chats",
    "archivedChats": "Chats archivados",
    "allChats": "Todos los chats",
    "emptyFolderList": "Aún no hay mensajes",
    "emptyFolderListHint": "Los mensajes de esta conexión aparecerán aquí.",
    "archiveChat": "Archivar",
    "unarchiveChat": "Desarchivar",
    "archiveChatSuccess": "Chat archivado",
    "unarchiveChatSuccess": "Chat devuelto a la lista",
    "archiveChatError": "No se pudo actualizar el archivo",
    "emptyArchivedList": "Aún no hay chats en el archivo",
    "emptyArchivedListHint": "Aquí aparecerán los chats archivados."
  },
  "cookieConsent": {
    "title": "Ajustes de cookies",
    "text": "Usamos las cookies necesarias para que Branzy funcione. Los análisis solo se activan con tu consentimiento.",
    "policy": "Política de cookies",
    "necessary": "Solo las necesarias",
    "analytics": "Aceptar análisis",
    "settings": "Ajustes de cookies"
  },
  welcomeTour: {
    skip: "Omitir",
    next: "Siguiente",
    finish: "Crear la primera reunión",
    slides: {
      call: {
        title: "Una llamada en dos toques",
        text: "Toca el botón de llamada y la sala está lista. Añade personas de tus contactos y únete: empieza la grabación. Al terminar, aparecen el resumen y las sugerencias.",
      },
      record: {
        title: "Graba una conversación en vivo",
        text: "¿Reunión presencial? Toca grabación en vivo, confirma que todos lo saben y habla. Obtendrás una transcripción y una lista de acuerdos.",
      },
      recap: {
        title: "Resultados: la IA sugiere, tú decides",
        text: "Acepta o rechaza las tareas sugeridas: las aceptadas llegan al instante a tu tablero. Cada sugerencia enlaza con el momento de la conversación.",
      },
    },
  },
  videoCalls: {
    "title": "Videollamadas",
    "subtitle": "Crea una llamada y envía el enlace a tus compañeros. Cualquiera con el enlace puede unirse.",
    "newCall": "Nueva videollamada",
    "copy": "Copiar enlace",
    "copied": "Enlace copiado",
    "created": "Llamada creada, enlace copiado",
    "join": "Unirse",
    "delete": "Eliminar",
    "deleteTitle": "¿Eliminar esta llamada?",
    "deleteText": "El enlace dejará de funcionar.",
    "room": {
      "title": "Videollamada",
      "guest": "invitado",
      "screen": "pantalla",
      "minimize": "Minimizar llamada",
      "reconnecting": "Reconectando…",
      "reconnectingShort": "Reconectando…",
      "participantsShort": "{{count}} en la llamada",
      "camerasOff": "Cámaras apagadas",
      "micOff": "Apagar micrófono",
      "micOn": "Encender micrófono",
      "cameraOff": "Apagar cámara",
      "cameraOn": "Encender cámara",
      "shareStart": "Compartir pantalla",
      "shareStop": "Dejar de compartir",
      "leave": "Salir de la llamada",
      "returnToCall": "Volver a la llamada",
      "pill": "Llamada · {{time}}"
    },
    "prejoin": {
      "microphone": "Micrófono",
      "camera": "Cámara",
      "noDevice": "No encontrado",
      "connecting": "Conectando…",
      "withCamera": "Unirse con cámara",
      "audioOnly": "Solo audio"
    },
    "guest": {
      "loading": "Cargando la llamada…",
      "title": "Videollamada de Branzy",
      "name": "Tu nombre"
    },
    "errors": {
      "notFound": "Este enlace de llamada ya no es válido.",
      "notConfigured": "Las videollamadas no están configuradas en el servidor.",
      "join": "No se pudo conectar a la llamada. Inténtalo de nuevo.",
      "devices": "Sin acceso a la cámara y el micrófono. Permítelo en los ajustes del navegador.",
      "copy": "No se pudo copiar. Selecciona el enlace y cópialo.",
      "create": "No se pudo crear la llamada.",
      "delete": "No se pudo eliminar la llamada.",
      "load": "No se pudieron cargar las llamadas."
    }
  },
};
