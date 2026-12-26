
(function(){function boot(){
var cur=document.body.dataset.page;document.querySelectorAll('.menu a').forEach(function(a){if(a.dataset.f===cur)a.classList.add('on')});
var links=[].slice.call(document.querySelectorAll('.toc a')),heads=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1))});
document.querySelectorAll('.content h2[id],.content h3[id]').forEach(function(h){var a=document.createElement('a');a.className='ha';a.href='#'+h.id;a.textContent='#';a.title='Lien vers cette section';h.appendChild(a)});
var up=document.getElementById('up');up.onclick=function(){window.scrollTo({top:0})};
function spy(){up.hidden=window.scrollY<700;var cur_=-1;for(var i=0;i<heads.length;i++){if(heads[i]&&heads[i].getBoundingClientRect().top<140)cur_=i}links.forEach(function(a,i){a.classList.toggle('on',i===cur_)});if(cur_>=0&&links[cur_].scrollIntoView&&links[cur_].offsetParent){var t=links[cur_].parentNode;var r=links[cur_].getBoundingClientRect(),pr=t.getBoundingClientRect();if(r.top<pr.top||r.bottom>pr.bottom)t.scrollTop=links[cur_].offsetTop-60}}
window.addEventListener('scroll',spy,{passive:true});spy();
var burger=document.getElementById('burger'),menu=document.getElementById('menu');burger.onclick=function(){menu.classList.toggle('open')};
window.omSlugs=function(arr){var seen={};return arr.map(function(r){var b=r.nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'recette';seen[b]=(seen[b]||0)+1;return 'r-'+b+(seen[b]>1?'-'+seen[b]:'')})};
var box=document.getElementById('search'),q=document.getElementById('q'),res=document.getElementById('res'),data=null,sel=-1;
function norm(s){return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function open_(){box.hidden=false;q.value='';res.innerHTML='';q.focus();if(!data){var O=window.OM;if(!O||!O.sb)return;O.sb.from('pages').select('html').eq('slug','search').maybeSingle().then(function(r){var d=[];try{d=JSON.parse(r.data.html)}catch(e){}if(!O.canSeeCourses||!O.canSeeCourses())return d;return O.sb.from('pages').select('html').eq('slug','search_formation').maybeSingle().then(function(r2){try{d=d.concat(JSON.parse(r2.data.html))}catch(e){}return d})}).then(function(d){return O.sb.from('recipes').select('nom,effet,description,ingredients').eq('status','approved').then(function(rr){var rec=(rr&&rr.data)||[];var ids=window.omSlugs(rec);rec.forEach(function(x,i){d.push({p:'pharmacie.html',c:'Pôle pharmaceutique',t:x.nom,i:ids[i],x:[x.effet,x.description||'',(x.ingredients||[]).join(' ')].join(' ')})});data=d;render()})})}}
function close_(){box.hidden=true}
document.getElementById('sbtn').onclick=open_;
document.addEventListener('keydown',function(e){var t=(e.target.tagName||'').toLowerCase();if(e.key==='/'&&t!=='input'){e.preventDefault();open_()}else if(e.key==='Escape'){close_()}});
box.addEventListener('click',function(e){if(e.target===box)close_()});
function esc(s){return s.replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
function render(){if(!data)return;var terms=norm(q.value).split(/\s+/).filter(Boolean);if(!terms.length){res.innerHTML='';return}
var hits=[];data.forEach(function(d){var tt=norm(d.t),xx=norm(d.x),score=0;for(var i=0;i<terms.length;i++){var a=tt.indexOf(terms[i])>=0,b=xx.indexOf(terms[i])>=0;if(!a&&!b)return;score+=a?3:1}hits.push([score,d])});
hits.sort(function(a,b){return b[0]-a[0]});hits=hits.slice(0,12);
if(!hits.length){res.innerHTML='<span style="padding:10px 12px">Aucun résultat.</span>';return}
res.innerHTML=hits.map(function(h){var d=h[1],x=d.x,n=norm(x),p=n.indexOf(terms[0]),s=p>40?p-40:0,sn=esc(x.substr(s,150));return '<a href="'+d.p+(d.i?'#'+d.i:'')+'"><small>'+esc(d.c)+'</small><b>'+esc(d.t)+'</b><span>'+(s?'…':'')+sn+'…</span></a>'}).join('')}
q.addEventListener('input',render);
q.addEventListener('keydown',function(e){var l=res.querySelectorAll('a');if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!l.length)return;sel=(sel+(e.key==='ArrowDown'?1:-1)+l.length)%l.length;l.forEach(function(a,i){a.classList.toggle('sel',i===sel)})}else if(e.key==='Enter'){var a=l[sel>=0?sel:0];if(a)location.href=a.getAttribute('href')}});
}
if(document.getElementById('om-content')&&!document.querySelector('#om-content>*'))document.addEventListener('om:content',boot,{once:true});else boot();
})();
