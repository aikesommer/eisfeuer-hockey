// Entry point. The game shell (src/game) replaces this placeholder in work package M1.4.
const app = document.getElementById('app');
if (app) {
  app.textContent = 'Eisfeuer Hockey';
  app.style.display = 'grid';
  app.style.placeItems = 'center';
  app.style.font = '700 28px system-ui, sans-serif';
}
(window as unknown as { __ready?: boolean }).__ready = true;
