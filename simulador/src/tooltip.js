// Tooltips de Material (.md-tooltip2) per als atributs title dels elements del simulador.
// Material només els munta en carregar la pàgina i dins del contingut, i el panell es crea
// després: per això es reutilitzen el marcatge i l'estil de Material, però no el seu codi.
// Un sol element compartit i delegació d'esdeveniments: funciona també amb els elements creats
// després i amb els títols que canvien. Mentre es mostra, el title es guarda en data-gs-title
// perquè el navegador no mostre el seu.

const SELECTOR = '[title]';
const SCOPE = '[class^="gs-"], [class*=" gs-"]';
const DELAY = 400;
const GAP = 8;

let tip = null;
let inner = null;
let target = null;
let timer = 0;

function scoped(node) {
  const t = node instanceof Element ? node.closest(SELECTOR) : null;
  return t && t.title && t.closest(SCOPE) ? t : null;
}

function show(el) {
  hide();
  target = el;
  el.dataset.gsTitle = el.title;
  el.removeAttribute('title');
  inner.textContent = el.dataset.gsTitle;
  el.setAttribute('aria-describedby', tip.id);
  place();
  tip.classList.add('md-tooltip2--active');
}

// Mateixes variables que Material: posició de l'element en la pàgina i desplaçament del tooltip.
function place() {
  const r = target.getBoundingClientRect();
  const h = inner.offsetHeight;
  const top = r.top - h - GAP >= 4;
  tip.style.setProperty('--md-tooltip-host-x', `${r.left + window.scrollX}px`);
  tip.style.setProperty('--md-tooltip-host-y', `${r.top + window.scrollY}px`);
  tip.style.setProperty('--md-tooltip-x', `${r.width / 2}px`);
  tip.style.setProperty('--md-tooltip-y', `${top ? -(h + GAP) : r.height + GAP}px`);
  tip.style.setProperty('--md-tooltip-width', `${inner.offsetWidth}px`);
  tip.classList.toggle('md-tooltip2--top', top);
  tip.classList.toggle('md-tooltip2--bottom', !top);
}

function hide() {
  clearTimeout(timer);
  if (!target) return;
  // Si el títol ha canviat mentre es mostrava, es manté el nou.
  if (!target.hasAttribute('title')) target.title = target.dataset.gsTitle;
  delete target.dataset.gsTitle;
  target.removeAttribute('aria-describedby');
  target = null;
  tip.classList.remove('md-tooltip2--active');
}

export function installTooltips() {
  if (tip) return;
  tip = document.createElement('div');
  tip.className = 'md-tooltip2';
  tip.id = 'gs-tooltip';
  tip.setAttribute('role', 'tooltip');
  inner = document.createElement('div');
  inner.className = 'md-tooltip2__inner md-typeset';
  tip.append(inner);
  document.body.append(tip);

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = scoped(e.target);
    if (el === target || (target && target.contains(e.target))) return;
    hide();
    if (el) timer = setTimeout(() => show(el), DELAY);
  });
  document.addEventListener('pointerout', (e) => {
    const from = target || scoped(e.target);
    if (from && !from.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = scoped(e.target);
    if (el && el === e.target && el.matches(':focus-visible')) show(el);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}
