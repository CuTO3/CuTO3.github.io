const artwork = {
 tlc: '<div class="plate"><i></i><i></i><i></i><i></i><i></i><i></i></div>',
 stir: '<div class="orbit o1"></div><div class="orbit o2"></div><div class="orbit o3"></div><div class="bar"></div>',
};
window.SELFWEB_PROJECTS.forEach((project, index) => {
 const card = document.createElement('a');
 card.className = 'card'; card.href = project.url; card.dataset.category = project.category;
 card.dataset.search = [project.title, ...project.tags, project.keywords].join(' ');
 card.innerHTML = '<div class="art '+project.art+'" aria-hidden="true">'+artwork[project.art]+'<span class="art-label">'+project.caption+'</span></div><div class="card-body"><div class="meta">'+String(index+1).padStart(2,'0')+' / '+project.categoryName+'<span>↗</span></div><h2>'+project.title+'</h2><p>'+project.description+'</p><div class="tags">'+project.tags.map(tag=>'<span>'+tag+'</span>').join('')+'</div></div>';
 document.querySelector('#projects').append(card);
});
const total = window.SELFWEB_PROJECTS.length;
document.querySelector('.count strong').textContent = String(total).padStart(2,'0');
document.querySelector('.tabs small').textContent = String(total).padStart(2,'0');
const search = document.querySelector('#search');
const buttons = [...document.querySelectorAll('[data-category]')].filter(el => el.tagName === 'BUTTON');
const cards = [...document.querySelectorAll('.card')];
let category = 'all';
function filterProjects() {
  const query = search.value.trim().toLowerCase();
  let count = 0;
  cards.forEach(card => {
    card.hidden = !((category === 'all' || card.dataset.category === category) && card.dataset.search.toLowerCase().includes(query));
    if (!card.hidden) count++;
  });
  document.querySelector('#empty').hidden = count !== 0;
  document.querySelector('#result').textContent = `显示 ${count} 个项目`;
}
buttons.forEach(button => button.addEventListener('click', () => {
  category = button.dataset.category;
  buttons.forEach(item => {
    item.classList.toggle('active', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  filterProjects();
}));
search.addEventListener('input', filterProjects);

filterProjects();
