import { readSceneFile, sceneFileMessage, sceneSummary } from './scene-import.js';
import { i18n, t } from './i18n/index.js';
import { showLocalizedStatus } from './i18n/interface.js';

export function bindImportDialog(dialog, { apply, backup, canImport }, signal) {
  const open = document.querySelector('[data-import-scene]');
  const file = dialog.querySelector('input[type="file"]');
  const message = dialog.querySelector('[data-import-details]');
  const submit = dialog.querySelector('[data-import-apply]');
  const status = document.querySelector('[data-export-status]');
  let snapshot;
  let generation = 0;
  let rebuild;
  let describe = () => '';
  function updateMessage(presentation) {
    describe = presentation;
    message.textContent = describe();
  }
  i18n.subscribe(() => { message.textContent = describe(); }, signal);

  function reset() {
    generation++;
    rebuild?.abort();
    rebuild = null;
    snapshot = null;
    submit.disabled = true;
    file.disabled = false;
  }

  open.addEventListener('click', () => {
    if (!canImport() || dialog.open) return;
    reset();
    file.value = '';
    updateMessage(() => '');
    dialog.showModal();
    file.focus();
  }, { signal });
  file.addEventListener('change', async () => {
    reset();
    if (!file.files[0]) return;
    const current = generation;
    updateMessage(() => t('files.validating'));
    try {
      const result = await readSceneFile(file.files[0]);
      if (current !== generation || !dialog.open) return;
      snapshot = result.snapshot;
      updateMessage(() => t('files.confirm', { summary: sceneSummary(result.snapshot) }));
      submit.disabled = false;
    } catch (error) {
      if (current === generation) updateMessage(() => sceneFileMessage(error));
    }
  }, { signal });

  submit.addEventListener('click', async () => {
    if (!snapshot || rebuild || !canImport()) return;
    const attempt = new AbortController();
    rebuild = attempt;
    file.disabled = submit.disabled = true;
    updateMessage(() => t('files.preparing'));
    try {
      await apply(snapshot, attempt.signal);
      if (attempt.signal.aborted) return;
      showLocalizedStatus(status, 'files.imported');
      dialog.close();
    } catch {
      if (!attempt.signal.aborted) {
        updateMessage(() => t('files.importError'));
        file.disabled = submit.disabled = false;
      }
    } finally {
      if (rebuild === attempt) rebuild = null;
    }
  }, { signal });
  dialog.querySelector('[data-import-cancel]').addEventListener('click', () => { reset(); dialog.close(); }, { signal });
  dialog.addEventListener('cancel', reset, { signal });
  dialog.addEventListener('close', () => { reset(); open.focus(); }, { signal });
  dialog.querySelector('[data-import-export-backup]').addEventListener('click', (event) => {
    const result = backup(event.currentTarget);
    if (result !== true) updateMessage(() => t(result || 'modelAppearance.exportBlocked'));
  }, { signal });
  signal.addEventListener('abort', reset, { once: true });
  return { sync() { open.disabled = !canImport(); } };
}
