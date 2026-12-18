/* ==========================================================================
   Computer Lecturer — Quiz App Logic
   - Shuffles questions & options every start
   - Web Audio API sound effects (offline, no external files)
   - Vibration feedback
   - Dark theme toggle (pitch black)
   - Browse collections, subjects, and topics
   - Minimalist, accessible
   ========================================================================== */

let QUIZZES = {};
let menuPath = [];
let currentView = 'home';
let state = {
  currentQuizId: null,
  questions: [],
  index: 0,
  soundEnabled: true,
  vibrateEnabled: true,
  darkMode: false
};

// ---------- Audio (Web Audio API, generated offline) ----------
const Audio = (function(){
  let ctx = null;
  function ensureCtx(){
    if(!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if(AC) ctx = new AC();
    }
    return ctx;
  }
  function play(freq, type, duration, volume=0.1, whenOffset=0){
    if(!state.soundEnabled) return;
    const c = ensureCtx();
    if(!c) return;
    const t = c.currentTime + whenOffset;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + duration);
  }
  return {
    click: ()=>play(900, 'sine', 0.05, 0.08),
    correct: ()=>[659,784,880,1047].forEach((f,i)=>play(f, 'sine', 0.18, 0.1, i*0.07)),
    wrong: ()=>{
      play(220, 'sawtooth', 0.25, 0.1);
      play(165, 'sawtooth', 0.25, 0.1, 0.12);
    },
  };
})();

// ---------- Theme ----------
function applyTheme(){
  if(state.darkMode){
    document.documentElement.setAttribute('data-theme', 'dark');
    const btn = document.getElementById('toggle-theme');
    if(btn) btn.textContent = '☀️ Light';
  } else {
    document.documentElement.removeAttribute('data-theme');
    const btn = document.getElementById('toggle-theme');
    if(btn) btn.textContent = '🌙 Dark';
  }
}
function toggleTheme(){
  state.darkMode = !state.darkMode;
  applyTheme();
  try {
    localStorage.setItem('cl_darkMode', String(state.darkMode));
  } catch {
    // The theme still applies when browser storage is unavailable.
  }
  Audio.click();
}

// ---------- Helpers ----------
function shuffle(array){
  const a = array.slice();
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function escapeHtml(t){
  return String(t).replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c]));
}
function renderHtml(t){
  return escapeHtml(t).replace(/&lt;u&gt;/g,'<u>').replace(/&lt;\/u&gt;/g,'</u>');
}
function renderImage(src, alt){
  return src ? `<img src="${escapeHtml(src)}" class="q-img" alt="${escapeHtml(alt)}">` : '';
}
function optionLetter(index){
  return String.fromCharCode(65 + index);
}
function vibrate(pattern){
  if(!state.vibrateEnabled || !navigator.vibrate) return;
  navigator.vibrate(pattern);
}

// ---------- Audio/Sound toggle from UI ----------
function initAudioControls(){
  const soundBtn = document.getElementById('toggle-sound');
  const vibBtn   = document.getElementById('toggle-vibrate');
  const themeBtn = document.getElementById('toggle-theme');

  if(soundBtn){
    soundBtn.textContent = state.soundEnabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    soundBtn.className = 'btn outline ' + (state.soundEnabled?'':'off');
    soundBtn.addEventListener('click',()=>{ state.soundEnabled=!state.soundEnabled; Audio.click(); updateSoundVib(); });
  }
  if(vibBtn){
    vibBtn.textContent   = state.vibrateEnabled ? '📳 Vibrate: ON' : '🔕 Vibrate: OFF';
    vibBtn.className = 'btn outline ' + (state.vibrateEnabled?'':'off');
    vibBtn.addEventListener('click',()=>{ state.vibrateEnabled=!state.vibrateEnabled; Audio.click(); updateSoundVib(); });
  }
  if(themeBtn){
    themeBtn.addEventListener('click', toggleTheme);
  }
  applyTheme();
}
function updateSoundVib(){
  const soundBtn = document.getElementById('toggle-sound');
  const vibBtn   = document.getElementById('toggle-vibrate');
  if(soundBtn){
    soundBtn.textContent = state.soundEnabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    soundBtn.className = 'btn outline ' + (state.soundEnabled?'':'off');
  }
  if(vibBtn){
    vibBtn.textContent   = state.vibrateEnabled ? '📳 Vibrate: ON' : '🔕 Vibrate: OFF';
    vibBtn.className = 'btn outline ' + (state.vibrateEnabled?'':'off');
  }
}

// ---------- Browse collections ----------
function renderHome(){
  renderMenu([]);
}

function groupLectureEnglish(quizzes){
  const collection = {...quizzes};
  Object.entries(quizzes).forEach(([id, quiz])=>{
    if(!quiz.englishQuestions?.length) return;

    const english = new Set(quiz.englishQuestions);
    collection[id] = {...quiz, questions: quiz.questions.filter((_, index)=>!english.has(index + 1))};
    collection[`${id}-english`] = {
      ...quiz,
      title: quiz.section_title ? quiz.title.replace(/^General Knowledge\s*[-—]\s*/, '') : quiz.title,
      subtitle: 'English questions from this Computer Lecture set',
      section_title: 'English',
      questions: quiz.questions.filter((_, index)=>english.has(index + 1))
    };
  });
  return collection;
}

function renderMenu(path){
  menuPath = path;
  const home = path.length === 0;
  const list = document.getElementById(home ? 'section-list' : 'quiz-list');
  const groups = new Map();
  const sets = [];

  Object.entries(QUIZZES).forEach(([id, quiz])=>{
    const quizPath = [quiz.collection || 'Computer Lecture', quiz.section_title || quiz.section || 'General'];
    if(quiz.topic) quizPath.push(...quiz.topic);
    if(!path.every((label, index)=>quizPath[index] === label)) return;

    const group = quizPath[path.length];
    if(group) groups.set(group, (groups.get(group) || 0) + 1);
    else sets.push([id, quiz]);
  });

  if(!home){
    document.getElementById('section-title').textContent = path[path.length - 1];
    const subtitle = document.getElementById('section-subtitle');
    subtitle.textContent = path.slice(0, -1).join(' / ');
    subtitle.hidden = path.length === 1;
  }

  list.replaceChildren();
  groups.forEach((count, title)=>{
    const button = document.createElement('button');
    button.className = home ? 'btn primary row' : 'quiz-btn';
    button.textContent = `${title} (${count} set${count === 1 ? '' : 's'})`;
    button.onclick = ()=>renderMenu([...path, title]);
    list.appendChild(button);
  });
  sets.forEach(([id, q])=>{
    const el = document.createElement('button');
    el.className = 'quiz-btn';
    el.innerHTML = `
      <span class="count">${q.questions.length} Q</span>
      <span class="quiz-title">${escapeHtml(q.title)}</span>
      <span class="sub">${escapeHtml(q.subtitle||'')}</span>
    `;
    el.onclick = ()=>startQuiz(id);
    list.appendChild(el);
  });

  showSection(home ? 'home' : 'section');
  window.scrollTo(0,0);
}

function showSection(id){
  currentView = id;
  document.getElementById('btn-back-home').hidden = id === 'home';
  document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));
  const s = document.getElementById(id);
  if(s){
    s.classList.add('active');
    s.style.opacity = 0;
    requestAnimationFrame(()=>{
      s.style.transition = 'opacity 0.3s ease';
      s.style.opacity = 1;
    });
  }
}

// ---------- Start quiz ----------
function startQuiz(id){
  const q = QUIZZES[id];
  state.questions = shuffle(q.questions).map(x=>{
    const opts = x.o.map((o,i)=>({text:o, idx:i}));
    const shuffledOpts = shuffle(opts);
    const ansPos = shuffledOpts.findIndex(o=>o.idx===x.a);
    return {
      q: x.q,
      o: shuffledOpts.map(o=>o.text),
      a: ansPos,
      e: x.e||'',
      img: x.img||null,
      imgAlt: x.imgAlt || 'Question diagram',
      explanationImg: x.explanationImg,
      explanationImgAlt: x.explanationImgAlt || 'Explanation diagram',
      lang: x.lang || 'en',
      selected: null,
      submitted: false
    };
  });
  state.currentQuizId = id;
  state.index = 0;
  const topicName = q.topic?.at(-1);
  document.getElementById('q-title').textContent = topicName && q.title.startsWith('Set ')
    ? `${topicName} - ${q.title}`
    : q.title;
  vibrate([10]);
  showSection('quiz');
  renderQuestion();
  window.scrollTo(0,0);
}

// ---------- Render question ----------
function renderQuestion(){
  const st = state;
  const q = st.questions[st.index];
  document.getElementById('q-progress').textContent = `Question ${st.index+1} of ${st.questions.length}`;
  const questionText = document.getElementById('q-text');
  questionText.lang = q.lang;
  questionText.innerHTML = renderHtml(q.q);
  const imgWrap = document.getElementById('q-img-wrap');
  imgWrap.innerHTML = renderImage(q.img, q.imgAlt);
  const optsWrap = document.getElementById('options');
  optsWrap.lang = q.lang;
  optsWrap.innerHTML = '';
  q.o.forEach((opt,i)=>{
    const el = document.createElement('label');
    el.className = 'opt';
    el.classList.toggle('selected', q.selected === i);
    el.innerHTML = `
      <input type="radio" name="opt" value="${i}" ${q.selected === i ? 'checked' : ''}>
      <span class="letter">${optionLetter(i)}</span>
      <span>${escapeHtml(opt)}</span>
    `;
    el.querySelector('input').addEventListener('change', ()=>{
      q.selected = i;
      optsWrap.querySelector('.selected')?.classList.remove('selected');
      el.classList.add('selected');
      Audio.click();
      vibrate([8]);
    });
    optsWrap.appendChild(el);
  });
  const btn = document.getElementById('next-btn');
  btn.textContent = 'Submit Answer';
  btn.onclick = ()=> q.submitted ? nextQuestion() : submitAnswer();
  document.getElementById('explainer').classList.remove('show');
  if(q.submitted) renderFeedback(q);
  document.getElementById('prev-btn').disabled = st.index === 0;
}

function submitAnswer(){
  const q = state.questions[state.index];
  if(q.submitted) return;
  if(q.selected === null){
    showToast('Please select an option.');
    return;
  }
  q.submitted = true;
  renderFeedback(q);

  if(q.selected === q.a){
    Audio.correct();
    vibrate([30,30,30]);
  } else {
    Audio.wrong();
    vibrate([60,20,60]);
  }
}

function renderFeedback(q){
  document.querySelectorAll('#options .opt').forEach((el,i)=>{
    el.querySelector('input').disabled = true;
    el.classList.add('disabled');
    el.classList.toggle('correct', i === q.a);
    el.classList.toggle('wrong', i === q.selected && i !== q.a);
  });
  const explanation = q.e.replace(/^Correct answer: [A-Z]\./, `Correct answer: ${optionLetter(q.a)}.`);
  const expl = document.getElementById('explainer');
  const verdict = q.selected === q.a ? 'Correct' : 'Incorrect';
  expl.innerHTML = `<b class="t">${verdict}</b>
    <div lang="${escapeHtml(q.lang)}">${renderHtml(explanation)}${renderImage(q.explanationImg, q.explanationImgAlt)}</div>`;
  expl.classList.add('show');
  document.getElementById('next-btn').textContent =
    state.index === state.questions.length - 1 ? 'See Results' : 'Next Question';
}

function nextQuestion(){
  const st = state;
  st.index++;
  if(st.index >= st.questions.length){ showResult(); return; }
  renderQuestion();
}

function prevQuestion(){
  const st = state;
  if(st.index <= 0) return;
  st.index--;
  renderQuestion();
}

function showResult(){
  const st = state;
  const score = st.questions.filter(q=>q.submitted && q.selected === q.a).length;
  const pct = Math.round((score / st.questions.length) * 100);
  showSection('result');
  vibrate([40,30,40,30,40]);
  document.getElementById('score-big').textContent = `${score} / ${st.questions.length}`;
  document.getElementById('score-pct').textContent = `${pct}%`;
  const msg = document.getElementById('score-msg');
  if(pct >= 80) msg.textContent = 'Excellent work!';
  else if(pct >= 60) msg.textContent = 'Good job — keep it up!';
  else if(pct >= 40) msg.textContent = 'Not bad, review and retry.';
  else msg.textContent = 'Keep studying — you will get there.';
  document.getElementById('btn-retry').onclick = ()=>startQuiz(st.currentQuizId);
  document.getElementById('btn-choose-quiz').onclick = ()=>renderMenu(menuPath);
  window.scrollTo(0,0);
}

function showToast(m){
  const t = document.getElementById('toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}

// ---------- Init ----------
window.addEventListener('DOMContentLoaded', ()=>{
  try {
    state.darkMode = localStorage.getItem('cl_darkMode') === 'true';
  } catch {
    // Keep the default theme when browser storage is unavailable.
  }
  initAudioControls();
  document.getElementById('btn-back-home').onclick = ()=>{
    renderMenu(currentView === 'section' ? menuPath.slice(0, -1) : menuPath);
  };

  const status = document.getElementById('load-status');
  fetch('quizzes.json')
    .then(response=>{
      if(!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(data=>{
      QUIZZES = groupLectureEnglish(data);
      renderHome();
      status.hidden = true;
    })
    .catch(err=>{
      console.error('Failed to load quizzes.json', err);
      status.textContent = 'Failed to load quiz data. Reload the page to try again.';
    });
});
