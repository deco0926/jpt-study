/* Page navigation and setup preview; scoring and storage stay in quiz.js. */
(() => {
  const tabs = [...document.querySelectorAll('[data-quiz-tab]')];
  const panels = [...document.querySelectorAll('[data-quiz-panel]')];
  function selectPanel(name, focus = false) {
    tabs.forEach(tab => {
      const selected = tab.dataset.quizTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    panels.forEach(panel => panel.classList.toggle('hidden', panel.dataset.quizPanel !== name));
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectPanel(tab.dataset.quizTab));
    tab.addEventListener('keydown', event => {
      let target;
      if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') target = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') target = 0;
      if (event.key === 'End') target = tabs.length - 1;
      if (target === undefined) return;
      event.preventDefault();
      selectPanel(tabs[target].dataset.quizTab, true);
    });
  });
  const count = document.querySelector('#questionCount');
  function updateSummary() {
    const difficulty = document.querySelector('input[name="difficulty"]:checked');
    const labels = {easy:'簡單', normal:'普通', hard:'困難'};
    document.querySelector('#setupSummary').textContent = `${count.value} 題 · ${labels[difficulty.value]}${count.value === '100' ? ' · 5 組' : ''}`;
    document.querySelector('#batchSetupNote').classList.toggle('hidden', count.value !== '100');
  }
  document.querySelector('#setupView').addEventListener('change', updateSummary);
  document.querySelector('[data-quiz-quick100]').addEventListener('click', event => {
    event.preventDefault();
    selectPanel('practice');
    count.value = '100';
    count.dispatchEvent(new Event('change', {bubbles:true}));
    count.focus({preventScroll:true});
    document.querySelector('.session-config').scrollIntoView({behavior:'smooth', block:'start'});
  });
  document.querySelector('#backSetup').addEventListener('click', updateSummary);
  updateSummary();
})();
