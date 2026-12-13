const $ = selector => document.querySelector(selector);
const stories = [
  ['1464822759023-fed622ff2c3b','Above the treeline','Oct 30','At the last stand of spruce, we stopped to empty the gravel from our shoes. Beyond it, the path crossed an open shelf of rock. For the first time in three hours we could see the summit, still holding a thin band of snow.'],
  ['1511818966892-d7d671e672a2','The shape of silence','Oct 26','At noon the courtyard becomes a sundial. A wedge of shade creeps down the wall until it touches the bench where we sit. That small shift is the only way I can tell how long we have been here.'],
  ['1470770841072-f978cf4d019e','A cabin by the lake','Oct 22','The cabin has one window facing the lake. Each morning I set a cup on the sill and watch the far shore come into focus. The first boat usually arrives before the steam disappears.'],
  ['1500530855697-b586d89ba3ee','Following the light','Oct 15','By late afternoon, the sun had cleared the clouds. We took the long way home with a camera and one frame left on the roll.']
];
const dialog = $('dialog');
const drafts = JSON.parse(localStorage.getItem('edition-drafts') || '[]');
let editing;
function openDialog(title, writing) {
  $('#dialog-title').textContent = title;
  $('form').hidden = !writing;
  $('article').hidden = writing;
  dialog.showModal();
}
function edit(index) {
  editing = index;
  $('input').value = drafts[index]?.title || '';
  $('textarea').value = drafts[index]?.body || '';
  $('#status').textContent = 'Saved on this device only';
  openDialog('Draft editor', true);
  $('input').focus();
}
$('#close').onclick = () => dialog.close();
document.querySelectorAll('.write').forEach(button => button.onclick = () => edit());
$('form').onsubmit = event => {
  event.preventDefault();
  const next = drafts.slice();
  next[editing ?? drafts.length] = { title:$('input').value, body:$('textarea').value };
  try {
    localStorage.setItem('edition-drafts', JSON.stringify(next));
  } catch {
    $('#status').textContent = 'Storage unavailable. Copy your draft before closing.';
    return;
  }
  drafts.splice(0, drafts.length, ...next);
  dialog.close();
  showView('Drafts');
  $('#demo').scrollIntoView();
};
function post([id,title,date,body]) {
  const button = document.createElement('button');
  button.className = 'post';
  button.innerHTML = '<img alt="" src="assets/'+id+'.jpg"><span>'+title+'<small>'+date+' · Field notes</small></span>';
  button.onclick = () => {
    $('article img').src = button.querySelector('img').src;
    $('article h2').textContent = title;
    $('article p').textContent = body;
    openDialog('Fieldwork / '+date, false);
  };
  return button;
}
$('#recent').append(...stories.slice(0,3).map(post));
$('#stories').append(...stories.map(post));
function showView(view) {
  document.querySelectorAll('[data-view]').forEach(button => {
    button.classList.toggle('selected',button.dataset.view === view);
    button.setAttribute('aria-pressed',button.dataset.view === view);
  });
  $('#title').textContent = view;
  $('#overview').hidden = $('select').hidden = view !== 'Dashboard';
  const list = $('#list');
  list.hidden = view === 'Dashboard';
  list.replaceChildren();
  if(view === 'Posts') list.append(...stories.map(post));
  if(view === 'Drafts') {
    if(!drafts.length) list.textContent = 'No drafts yet. Choose New post to start writing.';
    drafts.forEach((draft,index) => {
      const button = document.createElement('button');
      button.textContent = draft.title;
      button.onclick = () => edit(index);
      list.append(button);
    });
  }
}
document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => showView(button.dataset.view));
$('nav a').onclick = () => showView('Dashboard');
const samples = {
  7: [['3,241','8.2'],['426','6.4'],['$815','2.1']],
  30: [['18,462','24.8'],['2,846','12.4'],['$4,290','18.2']],
  90: [['52,837','36.2'],['7,516','27.3'],['$11,735','31.5']]
};
let metric = 0;
function chart() {
  const days = Number($('select').value);
  const labels = ['Unique visitors','New members','Revenue'];
  const color = ['#52dfbc','#a997ff','#ffc068'][metric];
  $('#analytics').style.setProperty('--accent',color);
  $('#metrics').replaceChildren(...samples[days].map(([value,change],index) => {
    const button = document.createElement('button');
    button.setAttribute('aria-pressed',index === metric);
    button.innerHTML = labels[index]+'<b>'+value+'</b><em>↗ '+change+'%</em>';
    button.onclick = () => {metric=index; chart(); $('#metrics').children[index].focus()};
    return button;
  }));
  const points = Array.from({length:61},(_,i) => {
    const phase = i + days + metric*11;
    const y = 153 - i*2 + Math.sin(phase*.59)*12 + Math.sin(phase*2.3)*8 + Math.cos(phase*.27)*10;
    return i*10+','+y;
  });
  const path = 'M'+points.join(' L');
  $('#line').setAttribute('d',path);
  $('#area').setAttribute('d',path+' L600 180 H0 Z');
  $('#plot').setAttribute('aria-label',labels[metric]+' over '+days+' days, sample data');
  $('.dates').replaceChildren(...[0,1,2,3,4].map(i=>{
    const label = document.createElement('span');
    label.textContent = new Date(2026,9,31-Math.round((days-1)*(4-i)/4)).toLocaleDateString('en-US',{month:'short',day:'numeric'});
    return label;
  }));
}
$('select').onchange = chart;
chart();
