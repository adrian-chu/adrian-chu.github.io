(() => {
  const header = document.querySelector('.site-header');
  const sync = () => header.classList.toggle('scrolled', window.scrollY > 8);
  sync();
  window.addEventListener('scroll', sync, {passive: true});
  window.addEventListener('pageshow', sync);
})();
