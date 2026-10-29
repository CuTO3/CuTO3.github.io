(() => {
  const root = new URL('../', document.currentScript.src);
  document.querySelectorAll('[data-project-nav]').forEach(nav => {
    const brand = document.createElement('a');
    brand.className = 'site-brand'; brand.href = new URL('index.html', root);
    brand.innerHTML = '<span class="site-mark">↗</span>起点<small>PERSONAL SPACE</small>';
    const links = document.createElement('div'); links.className = 'site-links';
    [{id:'home',short:'全部项目',url:'index.html'}, ...window.SELFWEB_PROJECTS].forEach(project => {
      const a = document.createElement('a'); a.href = new URL(project.url, root); a.textContent = project.short;
      if(project.id === nav.dataset.projectNav) a.setAttribute('aria-current', 'page');
      links.append(a);
    });
    nav.replaceChildren(brand, links);
  });
})();
