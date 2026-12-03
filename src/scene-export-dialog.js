import { createSceneExport, downloadSceneExport, normalizeSceneFilename } from './scene-export.js';

export function bindSceneExportDialog(dialog, status, signal) {
  const form = dialog.querySelector('form');
  const filename = dialog.querySelector('[name="filename"]');
  const pending = dialog.querySelector('[data-export-pending]');
  const exclusions = dialog.querySelector('[data-export-exclusions]');
  const names = exclusions.querySelector('ul');
  const confirm = exclusions.querySelector('input');
  const submit = form.querySelector('[type="submit"]');
  const error = dialog.querySelector('[data-export-error]');
  let draft;
  let opener;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft || (!exclusions.hidden && !confirm.checked)) return;
    submit.disabled = true;
    try {
      const file = normalizeSceneFilename(filename.value);
      downloadSceneExport(draft, file);
      status.textContent = `Download solicitado para ${file}.`;
      dialog.close();
    } catch {
      error.textContent = 'Não foi possível baixar o JSON. Tente novamente.';
      submit.disabled = false;
    }
  }, { signal });
  dialog.querySelector('[data-export-cancel]').addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('close', () => {
    draft = null;
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus();
    else document.querySelector('[data-export-current-scene]').focus();
  }, { signal });

  return {
    open(source, trigger) {
      if (dialog.open) return;
      opener = trigger;
      status.textContent = '';
      try { draft = source.document ?? createSceneExport(source); }
      catch {
        status.textContent = 'Não foi possível preparar o JSON desta cena.';
        return;
      }
      filename.value = normalizeSceneFilename(source.suggestedName);
      pending.hidden = !source.pending;
      const privateNames = source.privateNames ?? [];
      exclusions.hidden = privateNames.length === 0;
      names.replaceChildren(...privateNames.map((name) =>
        Object.assign(document.createElement('li'), { textContent: name })));
      confirm.required = !exclusions.hidden;
      confirm.checked = false;
      error.textContent = '';
      submit.disabled = false;
      dialog.showModal();
      filename.focus();
      filename.select();
    },
  };
}
