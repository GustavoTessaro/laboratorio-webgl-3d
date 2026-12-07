import { createSceneExport, downloadSceneExport, normalizeSceneFilename } from './scene-export.js';
import { bindLocalizedStatus, showLocalizedStatus } from './i18n/interface.js';

export function bindSceneExportDialog(dialog, status, signal) {
  const form = dialog.querySelector('form');
  const filename = dialog.querySelector('[name="filename"]');
  const pending = dialog.querySelector('[data-export-pending]');
  const exclusions = dialog.querySelector('[data-export-exclusions]');
  const names = exclusions.querySelector('ul');
  const confirm = exclusions.querySelector('input');
  const submit = form.querySelector('[type="submit"]');
  const error = dialog.querySelector('[data-export-error]');
  bindLocalizedStatus(status, signal);
  bindLocalizedStatus(error, signal);
  let draft;
  let opener;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft || (!exclusions.hidden && !confirm.checked)) return;
    submit.disabled = true;
    try {
      const file = normalizeSceneFilename(filename.value);
      downloadSceneExport(draft, file);
      showLocalizedStatus(status, 'files.download', { name: file });
      dialog.close();
    } catch {
      showLocalizedStatus(error, 'files.downloadFailed');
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
      showLocalizedStatus(status);
      if (source.localPhysics) {
        showLocalizedStatus(status, 'physics.exportBlocked');
        return;
      }
      if (source.localPublicAppearance) {
        showLocalizedStatus(status, 'modelAppearance.exportBlocked');
        return;
      }
      try { draft = source.document ?? createSceneExport(source); }
      catch {
        showLocalizedStatus(status, 'files.exportFailed');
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
      showLocalizedStatus(error);
      submit.disabled = false;
      dialog.showModal();
      filename.focus();
      filename.select();
    },
  };
}
