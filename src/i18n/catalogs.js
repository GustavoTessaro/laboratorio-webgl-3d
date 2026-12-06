export const locales = Object.freeze({
  'pt-BR': { label: 'Português (Brasil)', short: 'PT', flag: 'br' },
  'en-US': { label: 'English (US)', short: 'EN', flag: 'us' },
  es: { label: 'Español', short: 'ES', flag: 'es' },
  fr: { label: 'Français', short: 'FR', flag: 'fr' },
  de: { label: 'Deutsch', short: 'DE', flag: 'de' },
});

// Column order follows the supported locales above. Keys and parameters describe UI contracts.
const shell = {
  title: ['Laboratório WebGL 3D', 'WebGL 3D Lab', 'Laboratorio WebGL 3D', 'Laboratoire WebGL 3D', 'WebGL-3D-Labor'],
  brand: ['Laboratório', 'Lab', 'Laboratorio', 'Laboratoire', 'Labor'],
  home: ['{title}, início', '{title}, home', '{title}, inicio', '{title}, accueil', '{title}, Startseite'],
  language: ['Idioma: {name}', 'Language: {name}', 'Idioma: {name}', 'Langue : {name}', 'Sprache: {name}'],
  footerLearn: ['Uma experiência de aprendizado em computação gráfica', 'A learning experience in computer graphics', 'Una experiencia de aprendizaje en gráficos por computadora', 'Une expérience d’apprentissage en informatique graphique', 'Eine Lernumgebung für Computergrafik'],
  footerLab: ['Laboratório interativo', 'Interactive lab', 'Laboratorio interactivo', 'Laboratoire interactif', 'Interaktives Labor'],
  scene: ['Primeira cena 3D', 'First 3D scene', 'Primera escena en 3D', 'Première scène 3D', 'Erste 3D-Szene'],
  interactive: ['Cena interativa', 'Interactive scene', 'Escena interactiva', 'Scène interactive', 'Interaktive Szene'],
};

const controls = {
  title: ['Controles', 'Controls', 'Controles', 'Commandes', 'Steuerung'],
  heading: ['PERSONALIZAÇÃO', 'CUSTOMIZATION', 'PERSONALIZACIÓN', 'PERSONNALISATION', 'ANPASSUNG'],
  'category.scene': ['Cena', 'Scene', 'Escena', 'Scène', 'Szene'],
  'category.object': ['Objeto', 'Object', 'Objeto', 'Objet', 'Objekt'],
  'category.environment': ['Ambiente', 'Environment', 'Entorno', 'Environnement', 'Umgebung'],
  'category.motion': ['Movimento', 'Motion', 'Movimiento', 'Mouvement', 'Bewegung'],
  'category.camera': ['Câmera', 'Camera', 'Cámara', 'Caméra', 'Kamera'],
  'category.inspector': ['Inspetor', 'Inspector', 'Inspector', 'Inspecteur', 'Inspektor'],
  'selection.label': ['Seleção', 'Selection', 'Selección', 'Sélection', 'Auswahl'],
  'selection.empty': ['Nenhum objeto', 'No object', 'Ningún objeto', 'Aucun objet', 'Kein Objekt'],
  'section.files': ['Arquivos da cena', 'Scene files', 'Archivos de la escena', 'Fichiers de scène', 'Szenendateien'],
  'section.actions': ['Ações do objeto', 'Object actions', 'Acciones del objeto', 'Actions sur l’objet', 'Objektaktionen'],
  add: ['Adicionar', 'Add', 'Añadir', 'Ajouter', 'Hinzufügen'],
  form: ['Forma do novo objeto', 'New object shape', 'Forma del nuevo objeto', 'Forme du nouvel objet', 'Form des neuen Objekts'],
  capacity: ['{count}/{max} objetos', '{count}/{max} objects', '{count}/{max} objetos', '{count}/{max} objets', '{count}/{max} Objekte'],
};

const room = {
  public: ['Sala pública', 'Public room', 'Sala pública', 'Salle publique', 'Öffentlicher Raum'],
  temporary: ['Sala temporária', 'Temporary room', 'Sala temporal', 'Salle temporaire', 'Temporärer Raum'],
  individual: ['Modo individual · desconectado', 'Individual mode · offline', 'Modo individual · sin conexión', 'Mode individuel · hors ligne', 'Einzelmodus · offline'],
  disconnected: ['Desconectado da sala', 'Disconnected from room', 'Sin conexión con la sala', 'Déconnecté de la salle', 'Vom Raum getrennt'],
  collaboration: ['Colaboração', 'Collaboration', 'Colaboración', 'Collaboration', 'Zusammenarbeit'],
  leave: ['Sair da sala', 'Leave room', 'Salir de la sala', 'Quitter la salle', 'Raum verlassen'],
  connected: ['Conectado', 'Connected', 'Conectado', 'Connecté', 'Verbunden'],
  connecting: ['Conectando à sala…', 'Connecting to room…', 'Conectando con la sala…', 'Connexion à la salle…', 'Verbindung zum Raum…'],
  reconnecting: ['Reconectando…', 'Reconnecting…', 'Reconectando…', 'Reconnexion…', 'Verbindung wird wiederhergestellt…'],
  joining: ['Ingressando…', 'Joining…', 'Entrando…', 'Accès en cours…', 'Raumbeitritt…'],
  waiting: ['Aguardando a sala…', 'Waiting for room…', 'Esperando a la sala…', 'Attente de la salle…', 'Warten auf den Raum…'],
  hydrating: ['Recuperando a cena…', 'Restoring scene…', 'Recuperando la escena…', 'Restauration de la scène…', 'Szene wird wiederhergestellt…'],
  leaving: ['Saindo…', 'Leaving…', 'Saliendo…', 'Sortie en cours…', 'Raum wird verlassen…'],
  retry: ['Tentar novamente', 'Try again', 'Reintentar', 'Réessayer', 'Erneut versuchen'],
  dialog: ['Entrar na colaboração', 'Join collaboration', 'Entrar en la colaboración', 'Rejoindre la collaboration', 'Zusammenarbeit beitreten'],
  presenceEditing: ['Editando: {name}', 'Editing: {name}', 'Editando: {name}', 'Modification : {name}', 'Bearbeitung: {name}'],
  presenceLast: ['Última edição: {name}', 'Last edited by: {name}', 'Última edición: {name}', 'Dernière modification : {name}', 'Zuletzt bearbeitet von: {name}'],
};

const chat = {
  displayName: ['Nome de exibição', 'Display name', 'Nombre visible', 'Nom d’affichage', 'Anzeigename'],
  global: ['Global', 'Global', 'Global', 'Global', 'Global'],
  room: ['Sala', 'Room', 'Sala', 'Salle', 'Raum'],
  close: ['Recolher', 'Collapse', 'Plegar', 'Réduire', 'Einklappen'],
  message: ['Mensagem', 'Message', 'Mensaje', 'Message', 'Nachricht'],
  send: ['Enviar', 'Send', 'Enviar', 'Envoyer', 'Senden'],
  sending: ['Enviando…', 'Sending…', 'Enviando…', 'Envoi…', 'Wird gesendet…'],
  count: ['{count}/{max} · {bytes}/{maxBytes} bytes', '{count}/{max} · {bytes}/{maxBytes} bytes', '{count}/{max} · {bytes}/{maxBytes} bytes', '{count}/{max} · {bytes}/{maxBytes} octets', '{count}/{max} · {bytes}/{maxBytes} Byte'],
  unread: [
    { one: '{count} mensagem não lida', other: '{count} mensagens não lidas' },
    { one: '{count} unread message', other: '{count} unread messages' },
    { one: '{count} mensaje sin leer', other: '{count} mensajes sin leer' },
    { one: '{count} message non lu', other: '{count} messages non lus' },
    { one: '{count} ungelesene Nachricht', other: '{count} ungelesene Nachrichten' },
  ],
};

const education = {
  version: ['Exemplo didático · {version}', 'Learning example · {version}', 'Ejemplo didáctico · {version}', 'Exemple pédagogique · {version}', 'Lernbeispiel · {version}'],
  close: ['Fechar', 'Close', 'Cerrar', 'Fermer', 'Schließen'],
  copy: ['Copiar código', 'Copy code', 'Copiar código', 'Copier le code', 'Code kopieren'],
};

const errors = {
  unknown: ['Não foi possível concluir a operação.', 'The operation could not be completed.', 'No se pudo completar la operación.', 'Impossible de terminer l’opération.', 'Der Vorgang konnte nicht abgeschlossen werden.'],
  rate: ['Limite de frequência atingido. Aguarde antes de tentar novamente.', 'Rate limit reached. Wait before trying again.', 'Se alcanzó el límite de frecuencia. Espera antes de reintentar.', 'Limite de fréquence atteinte. Patientez avant de réessayer.', 'Anfragelimit erreicht. Bitte vor dem nächsten Versuch warten.'],
  capacity: ['Limite de capacidade atingido.', 'Capacity limit reached.', 'Se alcanzó el límite de capacidad.', 'Limite de capacité atteinte.', 'Kapazitätsgrenze erreicht.'],
  protocol: ['Versão incompatível. Atualize a página.', 'Incompatible version. Reload the page.', 'Versión incompatible. Recarga la página.', 'Version incompatible. Rechargez la page.', 'Inkompatible Version. Bitte Seite neu laden.'],
  disabled: ['Recurso indisponível.', 'Feature unavailable.', 'Función no disponible.', 'Fonction indisponible.', 'Funktion nicht verfügbar.'],
  conflict: ['A edição entrou em conflito com o estado confirmado.', 'The edit conflicted with the confirmed state.', 'La edición entró en conflicto con el estado confirmado.', 'La modification est en conflit avec l’état confirmé.', 'Die Bearbeitung steht im Konflikt mit dem bestätigten Zustand.'],
  validation: ['Dados inválidos. Revise os valores informados.', 'Invalid data. Check the entered values.', 'Datos no válidos. Revisa los valores introducidos.', 'Données invalides. Vérifiez les valeurs saisies.', 'Ungültige Daten. Prüfe die eingegebenen Werte.'],
  expired: ['A sala não existe ou expirou.', 'The room does not exist or has expired.', 'La sala no existe o ha caducado.', 'La salle est introuvable ou a expiré.', 'Der Raum ist abgelaufen oder existiert nicht.'],
  closed: ['A sala foi encerrada.', 'The room was closed.', 'La sala se ha cerrado.', 'La salle a été fermée.', 'Der Raum wurde geschlossen.'],
  transient: ['O serviço está temporariamente indisponível. Tente novamente.', 'The service is temporarily unavailable. Try again.', 'El servicio no está disponible temporalmente. Vuelve a intentarlo.', 'Le service est temporairement indisponible. Réessayez.', 'Der Dienst ist vorübergehend nicht verfügbar. Versuche es erneut.'],
};

const domains = { shell, controls, room, chat, education, errors };
export const catalogs = Object.fromEntries(Object.keys(locales).map((locale, index) => [
  locale, Object.fromEntries(Object.entries(domains).flatMap(([domain, entries]) =>
    Object.entries(entries).map(([key, values]) => [`${domain}.${key}`, values[index]]))),
]));
