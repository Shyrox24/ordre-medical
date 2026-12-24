(function(){
var d=document,R=d.documentElement,$=function(i){return d.getElementById(i)};
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
/* ---- boutons dans l'en-tête ---- */
var sb=$('sbtn'),host=sb&&sb.parentNode;
function mk(id,lab,html){var b=d.createElement('button');b.id=id;b.className='ibtn';b.type='button';b.setAttribute('aria-label',lab);b.title=lab;b.innerHTML=html;if(sb)host.insertBefore(b,sb);return b}
var SUN='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
var MOON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
var tb=mk('tbtn','Mode sombre',MOON);
/* ---- thème ---- */
function theme(){return R.getAttribute('data-theme')==='dark'?'dark':'light'}
function paint(){var dk=theme()==='dark';tb.innerHTML=dk?SUN:MOON;tb.title=dk?'Mode clair':'Mode sombre';tb.setAttribute('aria-label',tb.title);tb.setAttribute('aria-pressed',dk)}
tb.addEventListener('click',function(){var n=theme()==='dark'?'light':'dark';R.setAttribute('data-theme',n);ls('om_t',n);paint()});
paint();
/* ---- barre de lecture ---- */
var bar=d.createElement('div');bar.id='rbar';d.body.appendChild(bar);
function prog(){var h=R.scrollHeight-R.clientHeight;bar.style.transform='scaleX('+(h>0?Math.min(1,Math.max(0,scrollY/h)):0)+')'}
addEventListener('scroll',prog,{passive:true});addEventListener('resize',prog);prog();
/* ---- apparition au défilement ---- */
function reveal(){
var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
if('IntersectionObserver' in window&&!calm){
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -6% 0px',threshold:.04});
  var seen=d.querySelectorAll('.content h2,.content h3,.content .pc,.content .art,.content .memo,.content .zones,.card,.home h2,.home .lead,.bkw');
  seen.forEach(function(el,i){var r=el.getBoundingClientRect();if(r.top<innerHeight*.9&&r.bottom>0)return;el.classList.add('rv');io.observe(el)});
  addEventListener('hashchange',function(){var t=d.getElementById(location.hash.slice(1));if(t)(t.classList.contains('rv')?t:t.closest('.rv')||t).classList.add('in')});
}
}
if(d.getElementById('om-content')&&!d.querySelector('#om-content>*'))d.addEventListener('om:content',reveal,{once:true});else reveal();
})();
