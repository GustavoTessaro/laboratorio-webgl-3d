export function bindControlNavigation(root, { signal, beforeChange, onChange }) {
  const scroller = root.querySelector('[data-controls-scroll]');
  const tabs = [...root.querySelectorAll('[data-control-tab]')];
  const panels = new Map([...root.querySelectorAll('[data-control-panel]')]
    .map(panel => [panel.dataset.controlPanel, panel]));
  const scrollPositions = new Map();
  let active = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');

  function show(category, sectionId) {
    const next = tabs.find(tab => tab.dataset.controlTab === category);
    if (!next) return;
    if (next !== active) {
      beforeChange?.(active.dataset.controlTab);
      const previous = active.dataset.controlTab;
      scrollPositions.set(previous, scroller.scrollTop);
      panels.get(previous).hidden = true;
      active.setAttribute('aria-selected', 'false');
      active.tabIndex = -1;
      active = next;
      active.setAttribute('aria-selected', 'true');
      active.tabIndex = 0;
      panels.get(category).hidden = false;
      scroller.scrollTop = scrollPositions.get(category) ?? 0;
      active.focus({ preventScroll: true });
      onChange?.(category);
    }
    if (sectionId) {
      const section = panels.get(category).querySelector(`[data-control-section="${sectionId}"]`);
      if (!section) return;
      section.open = true;
      const summary = section.querySelector('summary');
      summary.focus({ preventScroll: true });
      scroller.scrollTop += summary.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    }
  }

  const navigation = active.parentElement;
  root.addEventListener('toggle', (event) => {
    const section = event.target;
    if (section.matches('[data-control-section]:not([open])') &&
        section.closest('[data-control-panel]') === panels.get(active.dataset.controlTab)) {
      beforeChange?.(active.dataset.controlTab);
    }
  }, { signal, capture: true });
  navigation.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-control-tab]');
    if (tab) show(tab.dataset.controlTab);
  }, { signal });
  navigation.addEventListener('keydown', (event) => {
    const tab = event.target.closest('[data-control-tab]');
    if (!tab || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[key];
    if (!step && key !== 'Home' && key !== 'End') return;
    event.preventDefault();
    const position = key === 'Home' ? 0 : key === 'End' ? tabs.length - 1
      : (tabs.indexOf(tab) + step + tabs.length) % tabs.length;
    show(tabs[position].dataset.controlTab);
  }, { signal });

  return { show, focus: () => active.focus({ preventScroll: true }) };
}
