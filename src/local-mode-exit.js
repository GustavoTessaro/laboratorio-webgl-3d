import { i18n, t } from './i18n/index.js';

export function bindLocalModeExit(headerButton, dialogButton, {
  dialog, hasPending, leave, confirm,
}, signal) {
  let roomRequested = false;
  function requestExit() {
    if (!roomRequested && !dialog.open) return;
    if (roomRequested && hasPending() && !confirm(
      t('recovery.exitPending'),
    )) return;

    setRoomRequested(false);
    leave();
  }

  function setRoomRequested(requested) {
    roomRequested = requested;
    headerButton.hidden = !requested;
    translate();
  }
  function translate() {
    dialogButton.textContent = t(roomRequested ? 'recovery.cancelJoin' : 'dialog.continueIndividual');
  }
  i18n.subscribe(translate, signal);

  headerButton.addEventListener('click', requestExit, { signal });
  dialogButton.addEventListener('click', requestExit, { signal });
  return { setRoomRequested };
}
