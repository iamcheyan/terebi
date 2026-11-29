(() => {
  const storageKey = 'terebi-theme';
  const root = document.documentElement;
  const allowed = ['system', 'light', 'dark'];
  let theme = 'system';
  try {
    const saved = localStorage.getItem(storageKey);
    if (allowed.includes(saved)) theme = saved;
  } catch {
    // The default still works when browser storage is blocked.
  }
  root.dataset.theme = theme;

  document.addEventListener('DOMContentLoaded', () => {
    const choices = document.querySelectorAll('#theme-options [data-theme-choice]');
    const syncChoices = () => {
      for (const button of choices) {
        button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
      }
    };
    syncChoices();
    for (const button of choices) {
      button.addEventListener('click', () => {
        theme = button.dataset.themeChoice;
        root.dataset.theme = theme;
        syncChoices();
        try {
          localStorage.setItem(storageKey, theme);
        } catch {
          // The choice remains active on this page.
        }
      });
    }
  });
})();
