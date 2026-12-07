import { t } from './i18n/index.js';

export function bindDeleteConfirmation(dialog, { validate, deleteEntity, report, restoreFocus }, signal) {
  const form = dialog.querySelector('form');
  const cancel = dialog.querySelector('[data-delete-entity-cancel]');
  const name = dialog.querySelector('[data-delete-entity-name]');
  let target;

  cancel.addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    const id = target;
    target = undefined;
    restoreFocus(id);
  }, { signal });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!dialog.open || !target) return;
    const id = target;
    const rejection = validate(id);
    dialog.close();
    if (rejection) report(rejection);
    else deleteEntity(id);
  }, { signal });

  return {
    open(entity) {
      if (dialog.open) return;
      target = entity.id;
      name.textContent = entity.name;
      dialog.showModal();
      cancel.focus();
    },
    checkExists(exists) {
      if (dialog.open && !exists(target)) {
        dialog.close();
        report(() => t('validation.deleteMissing'));
      }
    },
    cancel() { if (dialog.open) dialog.close(); },
  };
}
