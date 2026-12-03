export function bindLocalModeExit(headerButton, dialogButton, {
  dialog, hasPending, leave, confirm,
}, signal) {
  let roomRequested = false;
  function requestExit() {
    if (!roomRequested && !dialog.open) return;
    if (roomRequested && hasPending() && !confirm(
      'Há alterações sem confirmação. Ao sair, a última cena confirmada fica neste navegador e as alterações pendentes deixam de ser reenviadas. Operações já enviadas ainda podem ser confirmadas na sala. Voltar ao modo individual?',
    )) return;

    setRoomRequested(false);
    leave();
  }

  function setRoomRequested(requested) {
    roomRequested = requested;
    headerButton.hidden = !requested;
    dialogButton.textContent = requested ? 'Cancelar e voltar ao modo individual' : 'Continuar no modo individual';
  }

  headerButton.addEventListener('click', requestExit, { signal });
  dialogButton.addEventListener('click', requestExit, { signal });
  return { setRoomRequested };
}
