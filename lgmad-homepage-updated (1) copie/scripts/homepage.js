const body = document.body;
const btnComptoir = document.getElementById('btnComptoir');
const btnGestion = document.getElementById('btnGestion');
const viewComptoir = document.getElementById('viewComptoir');
const viewGestion = document.getElementById('viewGestion');
const modeSwitch = document.getElementById('modeSwitch');
const slider = document.querySelector('.mode-slider');

function positionSlider(btn) {
  slider.style.width = btn.offsetWidth + 'px';
  slider.style.transform = 'translateX(' + btn.offsetLeft + 'px)';
}

function setMode(mode){
  const isComptoir = mode === 'comptoir';
  btnComptoir.classList.toggle('active', isComptoir);
  btnGestion.classList.toggle('active', !isComptoir);
  viewComptoir.classList.toggle('hidden', !isComptoir);
  viewGestion.classList.toggle('hidden', isComptoir);
  body.classList.toggle('mode-gestion', !isComptoir);
  modeSwitch.classList.toggle('is-gestion', !isComptoir);
  positionSlider(isComptoir ? btnComptoir : btnGestion);
}

btnComptoir.addEventListener('click', () => setMode('comptoir'));
btnGestion.addEventListener('click', () => setMode('gestion'));

window.addEventListener('load', () => positionSlider(btnComptoir));
window.addEventListener('resize', () => {
  const activeBtn = document.querySelector('.mode-btn.active');
  if (activeBtn) positionSlider(activeBtn);
});