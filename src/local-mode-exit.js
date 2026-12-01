export function bindLocalModeExit(headerButton, dialogButton, {
  dialog, hasPending, leave, confirm,
}, signal) {
  let roomRequested = false;
  function requestExit() {
    if (!roomRequested && !dialog.open) return;
    if (roomRequested && hasPending() && !confirm(
      'Há alterações sem confirmação. Ao sair, elas deixam de ser reenviadas e a cena exibida fica neste navegador. Operações já enviadas ainda podem ser confirmadas na sala. Voltar ao modo local?',
    )) return;

    setRoomRequested(false);
    leave();
  }

  function setRoomRequested(requested) {
    roomRequested = requested;
    headerButton.hidden = !requested;
    dialogButton.textContent = requested ? 'Voltar ao modo local' : 'Continuar no modo local';
  }

  headerButton.addEventListener('click', requestExit, { signal });
  dialogButton.addEventListener('click', requestExit, { signal });
  return { setRoomRequested };
}
