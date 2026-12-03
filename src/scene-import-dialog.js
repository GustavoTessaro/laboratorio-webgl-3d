import { readSceneFile, sceneSummary } from './scene-import.js';

export function bindImportDialog(dialog, { apply, backup, canImport }, signal) {
  const open = document.querySelector('[data-import-scene]');
  const file = dialog.querySelector('input[type="file"]');
  const message = dialog.querySelector('[data-import-details]');
  const submit = dialog.querySelector('[data-import-apply]');
  const status = document.querySelector('[data-export-status]');
  let snapshot;
  let generation = 0;
  let rebuild;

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
    message.textContent = '';
    dialog.showModal();
    file.focus();
  }, { signal });
  file.addEventListener('change', async () => {
    reset();
    if (!file.files[0]) return;
    const current = generation;
    message.textContent = 'Validando arquivo…';
    try {
      const result = await readSceneFile(file.files[0]);
      if (current !== generation || !dialog.open) return;
      snapshot = result.snapshot;
      message.textContent = sceneSummary(snapshot) + '. Confirme para substituir a cena individual.';
      submit.disabled = false;
    } catch (error) {
      if (current === generation) message.textContent = error.message;
    }
  }, { signal });

  submit.addEventListener('click', async () => {
    if (!snapshot || rebuild || !canImport()) return;
    const attempt = new AbortController();
    rebuild = attempt;
    file.disabled = submit.disabled = true;
    message.textContent = 'Preparando objetos e recursos…';
    try {
      await apply(snapshot, attempt.signal);
      if (attempt.signal.aborted) return;
      status.textContent = 'Cena importada no modo individual.';
      dialog.close();
    } catch (error) {
      if (!attempt.signal.aborted) {
        message.textContent = `Não foi possível importar a cena. ${error.message}`;
        file.disabled = submit.disabled = false;
      }
    } finally {
      if (rebuild === attempt) rebuild = null;
    }
  }, { signal });
  dialog.querySelector('[data-import-cancel]').addEventListener('click', () => { reset(); dialog.close(); }, { signal });
  dialog.addEventListener('cancel', reset, { signal });
  dialog.addEventListener('close', () => { reset(); open.focus(); }, { signal });
  dialog.querySelector('[data-import-export-backup]').addEventListener('click', (event) => backup(event.currentTarget), { signal });
  signal.addEventListener('abort', reset, { once: true });
  return { sync() { open.disabled = !canImport(); } };
}
