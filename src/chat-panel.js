import { chatTextStats, GLOBAL_CHAT, ROOM_CHAT } from './chat-session.js';
import { i18n, t } from './i18n/index.js';

const dateFormat = { dateStyle: 'short', timeStyle: 'short' };
const roomStatus = { connecting: 'room.connecting', reconnecting: 'room.reconnecting',
  connected: 'room.connected', leaving: 'room.leaving' };

export function bindChatPanel(root, toggle, session, signal, { displayName = () => '' } = {}) {
  const find = (selector) => root.querySelector(selector);
  const workspace = root.parentElement;
  const tabs = Array.from(root.querySelectorAll('[data-chat-tab]'));
  const roomTab = tabs[ROOM_CHAT];
  const content = find('.chat-content');
  const joinForm = find('[data-chat-join]');
  const nameLabel = find('[data-chat-name-label]');
  const nameInput = nameLabel.querySelector('input');
  const join = find('[data-chat-connect]');
  const leave = find('[data-chat-leave]');
  const history = find('.chat-history');
  const list = find('[data-chat-messages]');
  const older = find('[data-chat-older]');
  const newMessages = find('[data-chat-new]');
  const compose = find('[data-chat-compose]');
  const text = find('textarea');
  const send = find('[data-chat-send]');
  const discard = find('[data-chat-discard]');
  const count = find('#chat-count');
  const status = find('[data-chat-status]');
  const announcement = toggle.parentElement.querySelector('[data-chat-announcement]');
  const roomName = find('[data-chat-room-name]');
  const empty = find('[data-chat-empty]');
  const total = toggle.querySelector('[data-chat-total]');
  const close = find('[data-chat-close]');
  let active = GLOBAL_CHAT;
  let paintedState;
  let paintedKey = '';
  let follow = true;
  let composing = false;
  let previousUnread = 0;

  const listen = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const atBottom = () => history.scrollHeight - history.clientHeight - history.scrollTop < 24;
  const toBottom = () => { history.scrollTop = history.scrollHeight; };
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function composerState(state) {
    const stats = chatTextStats(text.value);
    setText(count, t('chat.count', {
      count: i18n.number(stats.characters), max: i18n.number(500),
      bytes: i18n.number(stats.bytes), maxBytes: i18n.number(2000),
    }));
    count.classList.toggle('chat-limit', stats.characters > 500 || stats.bytes > 2000);
    send.disabled = !state.subscriptionId || state.status !== 'connected' || Boolean(state.sending) ||
      !stats.valid || state.uncertain?.text === text.value;
    setText(send, t(state.sending ? 'chat.sending' : 'chat.send'));
    discard.hidden = !state.uncertain || !text.value;
  }

  function badges() {
    let unread = 0;
    for (const [scope, tab] of tabs.entries()) {
      const size = session.state(scope).unread.size;
      const badge = tab.querySelector('[data-chat-unread]');
      badge.hidden = !size;
      setText(badge, size ? String(size) : '');
      const channel = t(scope === GLOBAL_CHAT ? 'chat.global' : 'chat.room');
      tab.setAttribute('aria-label', size ? `${channel}, ${t('chat.unread', { count: size })}` : channel);
      unread += size;
    }
    if (unread > previousUnread) setText(announcement, t('chat.unread', { count: unread }));
    else if (!unread) setText(announcement, '');
    previousUnread = unread;
    total.hidden = !unread;
    setText(total, unread ? String(unread) : '');
    toggle.setAttribute('aria-label', unread ? `Chat, ${t('chat.unread', { count: unread })}` : 'Chat');
    newMessages.hidden = !session.state(active).unread.size || follow;
  }

  function markVisible() {
    if (!root.hidden && !document.hidden && !document.querySelector('dialog:modal')) {
      const bounds = history.getBoundingClientRect();
      const visible = Array.from(list.children).filter(item => {
        const rect = item.getBoundingClientRect();
        const overlap = Math.min(rect.bottom, bounds.bottom, window.innerHeight) - Math.max(rect.top, bounds.top, 0);
        return overlap >= Math.min(rect.height, bounds.height, 24) && overlap > 0;
      });
      session.markRead(active, visible.map(item => Number(item.dataset.sequence)));
    }
    badges();
  }

  function captureAnchor() {
    const item = Array.from(list.children)
      .find(item => item.getBoundingClientRect().bottom > history.getBoundingClientRect().top);
    return { sequence: item?.dataset.sequence, top: item?.getBoundingClientRect().top, scroll: history.scrollTop };
  }

  function renderMessages(state, anchor) {
    let messages = session.messages(active);
    if (!follow && anchor.sequence && messages.length && paintedState === state) {
      const missing = messages[0].sequence - Number(anchor.sequence);
      if (missing > 0) {
        state.visible = Math.min(state.messages.size, state.visible + missing);
        messages = session.messages(active);
      }
    }
    const key = messages.map(message => `${message.id}${state.own.has(message.id) ? '*' : ''}`).join();
    if (key === paintedKey && paintedState === state) return;
    const fragment = document.createDocumentFragment();
    for (const message of messages) {
      const item = document.createElement('li');
      item.dataset.sequence = String(message.sequence);
      item.classList.toggle('chat-own', state.own.has(message.id));
      const header = document.createElement('div');
      const author = document.createElement('strong');
      author.textContent = message.displayName;
      const time = document.createElement('time');
      time.dateTime = message.createdAtUtc;
      time.textContent = i18n.date(new Date(message.createdAtUtc), dateFormat);
      const body = document.createElement('p');
      body.textContent = message.text;
      header.append(author, time);
      item.append(header, body);
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    if (follow) toBottom();
    else {
      const replacement = Array.from(list.children).find(item => item.dataset.sequence === anchor.sequence);
      history.scrollTop = replacement ? history.scrollTop + replacement.getBoundingClientRect().top - anchor.top : anchor.scroll;
    }
    paintedKey = key;
  }

  function render() {
    roomTab.hidden = !session.room;
    if (roomTab.hidden && active === ROOM_CHAT) {
      const shouldFocus = !root.hidden && root.contains(document.activeElement);
      active = GLOBAL_CHAT;
      if (shouldFocus) tabs[GLOBAL_CHAT].focus();
    }
    const state = session.state(active);
    const anchor = root.hidden || follow ? null : captureAnchor();
    if (paintedState !== state) {
      follow = true;
      text.value = state.draft;
      if (active === GLOBAL_CHAT && document.activeElement !== nameInput) nameInput.value = state.name || displayName();
    } else if (!composing && text.value !== state.draft) text.value = state.draft;
    for (const [scope, tab] of tabs.entries()) {
      tab.setAttribute('aria-selected', String(scope === active));
      tab.tabIndex = scope === active ? 0 : -1;
    }
    content.setAttribute('aria-labelledby', tabs[active].id);
    roomName.hidden = active !== ROOM_CHAT;
    setText(roomName, session.room ? (session.room.name ?? t('room.public')) : '');
    const canCompose = Boolean(state.subscriptionId) || state.wanted;
    const reconnecting = ['connecting', 'reconnecting', 'leaving'].includes(state.status);
    const actionHadFocus = document.activeElement === join || document.activeElement === nameInput;
    const focusOnLeave = document.activeElement === leave;
    joinForm.hidden = Boolean(state.subscriptionId) || (state.status === 'leaving');
    nameLabel.hidden = active !== GLOBAL_CHAT;
    join.disabled = reconnecting;
    setText(join, t(active === GLOBAL_CHAT ? 'chat.joinGlobal' : 'chat.joinRoom'));
    leave.hidden = active !== GLOBAL_CHAT || (!state.wanted && !state.subscriptionId) || state.status === 'connecting';
    leave.disabled = state.status === 'leaving';
    compose.hidden = !canCompose;
    text.disabled = state.status === 'leaving';
    older.hidden = !session.canLoadOlder(active);
    older.disabled = state.loading;
    setText(older, t(state.visible < state.messages.size ? 'chat.older' : 'chat.moreHistory'));
    renderMessages(state, anchor ?? {});
    empty.hidden = !state.subscriptionId || Boolean(state.messages.size);
    const label = roomStatus[state.status] ? t(roomStatus[state.status]) : '';
    setText(status, state.error || [label, state.truncated ? t('chat.truncated') : ''].filter(Boolean).join(' · '));
    if (!root.hidden && actionHadFocus && joinForm.hidden) text.focus();
    if (!root.hidden && focusOnLeave && leave.hidden) join.focus();
    paintedState = state;
    composerState(state);
    markVisible();
  }

  function show(open) {
    root.hidden = !open;
    workspace.classList.toggle('workspace-chat-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      follow = true;
      paintedKey = null;
      if (active === GLOBAL_CHAT && !nameInput.value) nameInput.value = session.state(GLOBAL_CHAT).name || displayName();
      render();
      toBottom();
      markVisible();
      tabs[active].focus();
    } else toggle.focus();
  }

  function select(scope) {
    if (tabs[scope].hidden || active === scope) return;
    active = scope;
    render();
    tabs[active].focus();
  }

  listen(toggle, 'click', () => show(root.hidden));
  listen(close, 'click', () => show(false));
  listen(root, 'keydown', (event) => {
    if (event.isComposing || composing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      show(false);
    }
    if (tabs.includes(event.target) && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      select(event.key === 'Home' ? GLOBAL_CHAT : event.key === 'End' ? ROOM_CHAT : 1 - active);
    }
  });
  for (const [scope, tab] of tabs.entries()) listen(tab, 'click', () => select(scope));
  listen(joinForm, 'submit', (event) => {
    event.preventDefault();
    if (active === GLOBAL_CHAT && !nameInput.value.trim()) {
      nameInput.setCustomValidity(t('dialog.requiredDisplayName'));
      nameInput.reportValidity();
      return;
    }
    void session.connect(active, nameInput.value);
  });
  listen(nameInput, 'input', () => nameInput.setCustomValidity(''));
  listen(leave, 'click', () => void session.leaveGlobal());
  listen(history, 'scroll', () => { if (!root.hidden) { follow = atBottom(); markVisible(); } });
  listen(older, 'click', async () => {
    follow = false;
    await session.loadOlder(active);
    if (older.hidden && document.activeElement === older) history.focus();
  });
  listen(newMessages, 'click', () => { follow = true; toBottom(); markVisible(); history.focus(); });
  listen(text, 'input', () => {
    session.setDraft(active, text.value);
    composerState(session.state(active));
  });
  listen(text, 'compositionstart', () => { composing = true; });
  listen(text, 'compositionend', () => {
    composing = false;
    session.setDraft(active, text.value);
    composerState(session.state(active));
  });
  listen(text, 'keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing && !composing) {
      event.preventDefault();
      show(false);
    }
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || composing || event.keyCode === 229) return;
    event.preventDefault();
    if (!send.disabled) compose.requestSubmit();
  });
  listen(compose, 'submit', (event) => {
    event.preventDefault();
    if (!send.disabled && !composing) void session.send(active);
  });
  listen(discard, 'click', () => { session.discardDraft(active); text.focus(); });
  listen(document, 'visibilitychange', () => {
    if (document.hidden) session.suspend();
    else session.resume();
  });
  listen(document, 'freeze', () => session.suspend());
  listen(document, 'resume', () => session.resume());
  listen(window, 'pagehide', () => session.suspend());
  listen(window, 'pageshow', () => session.resume());
  listen(window, 'focus', () => { if (!document.hidden) session.resume(); });
  listen(window, 'scroll', () => { if (!root.hidden) markVisible(); });
  if (window.visualViewport) {
    const resize = () => {
      root.style.setProperty('--chat-viewport-height', `${window.visualViewport.height}px`);
      root.style.setProperty('--chat-viewport-top', `${window.visualViewport.offsetTop}px`);
    };
    listen(window.visualViewport, 'resize', resize);
    listen(window.visualViewport, 'scroll', resize);
    resize();
  }
  const removeListener = session.listen(render);
  signal.addEventListener('abort', removeListener, { once: true });
  i18n.subscribe(() => {
    if (nameInput.validity.customError) nameInput.setCustomValidity(t('dialog.requiredDisplayName'));
    for (const time of list.querySelectorAll('time')) setText(time, i18n.date(new Date(time.dateTime), dateFormat));
    render();
  }, signal);
  render();
  return {
    enable(enabled) {
      if (!enabled && !root.hidden) show(false);
      toggle.hidden = !enabled;
    },
  };
}
