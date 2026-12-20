/* La portada alternativa utiliza el estado y las fichas del catálogo existente.
   No modifica los datos, los perfiles ni los filtros de la portada original. */
(function(){
  'use strict';
  const grid = document.getElementById('routeResults');
  const mountainBox = document.getElementById('altMontes');
  const listHeading = document.getElementById('altListado');
  const totals = document.querySelector('[data-route-totals]');
  if (!grid || !mountainBox || !listHeading || !totals) return;
  const eu = document.documentElement.lang === 'eu';
  const t = (es, euskara) => eu ? euskara : es;
  const cards = Array.from(grid.querySelectorAll('.route-card[data-activity]'));
  const bySlug = new Map(cards.map(c => [
    c.getAttribute('href').split('?')[0].replace(/\.eu\.html$/, '').replace(/\.html$/, ''), c
  ]));
  const el = (tag, cls, content) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  const icons = [
    'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10zM12 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3',
    'M5 19l5-6 4 2 5-9M5 19a2 2 0 1 0 0 .1M19 6a2 2 0 1 0 0 .1',
    'M2 19l7-12 5 7 3-4 5 9H2'
  ];
  const stats = el('div','alt-stats');
  stats.setAttribute('aria-hidden','true');
  const slots = icons.map(path => {
    const box = el('div','alt-stat');
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('fill','none'); icon.setAttribute('stroke','currentColor');
    icon.setAttribute('stroke-width','1.8'); icon.setAttribute('stroke-linecap','round');
    icon.setAttribute('stroke-linejoin','round');
    const p = document.createElementNS(icon.namespaceURI,'path'); p.setAttribute('d',path); icon.appendChild(p);
    const value = el('b'); box.append(icon,value); stats.appendChild(box); return value;
  });
  totals.after(stats); totals.classList.add('alt-total-source');
  const heading = el('h2','',t('Últimas rutas','Azken ibilbideak'));
  const count = el('span','alt-list-count');
  listHeading.append(heading,count);
  const tabs = Array.from(document.querySelectorAll('.alt-actividades .activity-chip'));
  tabs.forEach(b => {
    const n = cards.filter(c => b.dataset.activity === 'all' || c.dataset.activity.split(',').includes(b.dataset.activity)).length;
    if (b.dataset.activity !== 'all') b.dataset.cuenta = '(' + n + ')';
  });
  let summits = [], selected = null, expanded = false;
  const selector = el('div','alt-mountain-selector');
  const title = el('h2','',t('Elige un monte','Aukeratu mendi bat'));
  const list = el('div','alt-mountain-list');
  const all = el('button','alt-mountain-all',t('Ver todos','Guztiak ikusi')); all.type='button';
  all.setAttribute('aria-expanded','false');
  selector.append(title,list,all);
  const detail = el('div','alt-mountain-detail');
  const name = el('h3','alt-mountain-name');
  const altitude = el('b','alt-mountain-alt');
  const routes = el('p','alt-mountain-count');
  const profileLink = el('a','alt-profile-link');
  const profileLabel = el('span','alt-profile-label',t('Perfil de la ruta más corta','Ibilbide laburrenaren profila'));
  const profileTitle = el('span','alt-profile-title');
  const graph = el('div','alt-profile-graph');
  profileLink.append(profileLabel,profileTitle,graph);
  const more = el('details','alt-mountain-routes');
  const summary = el('summary','',t('Ver rutas','Ibilbideak ikusi'));
  const related = el('ul'); more.append(summary,related);
  detail.append(name,altitude,routes,profileLink,more);
  mountainBox.append(selector,detail);
  const visible = c => !c.classList.contains('is-hidden');
  const enFilas = () => grid.classList.contains('en-filas');
  const available = m => m.cards.filter(visible);
  function paintSelection(){
    if (!selected) return;
    list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.value===selected.n)));
    const chosen = available(selected).slice().sort((a,b)=>Number(a.dataset.distanceKm)-Number(b.dataset.distanceKm));
    name.textContent=selected.n;
    altitude.textContent=selected.e.toLocaleString('es-ES')+' m';
    routes.textContent=eu ? chosen.length+' ibilbidek igotzen dute' : chosen.length===1 ? 'Una ruta sube' : chosen.length+' rutas suben';
    const route = chosen.find(c=>c.querySelector('.route-card-chart svg'));
    profileLink.hidden=!route;
    graph.replaceChildren();
    if(route){
      profileLink.href=route.getAttribute('href');
      profileTitle.textContent=route.querySelector('.route-card-name').textContent.trim();
      graph.appendChild(route.querySelector('.route-card-chart svg').cloneNode(true));
    }
    related.replaceChildren(...chosen.map(c=>{
      const li=el('li');const a=el('a','',c.querySelector('.route-card-name').textContent.trim());
      a.href=c.getAttribute('href');li.appendChild(a);return li;
    }));
    summary.textContent=t('Ver rutas','Ibilbideak ikusi')+' ('+chosen.length+')';
  }
  function paintMountains(){
    const choices=summits.filter(m=>available(m).length)
      .sort((a,b)=>available(b).length-available(a).length||b.e-a.e);
    mountainBox.hidden=grid.hidden||enFilas()||!choices.length;
    if(!choices.length) return;
    if(!choices.includes(selected)) selected=choices[0];
    const short=choices.slice(0,5);
    const shown=expanded?choices:short.includes(selected)?short:[selected,...short.slice(0,4)];
    list.replaceChildren(...shown.map(m=>{
      const b=el('button','alt-mountain-button',m.n);b.type='button';b.value=m.n;
      b.addEventListener('click',()=>{selected=m;more.open=false;paintSelection()});
      return b;
    }));
    all.hidden=choices.length<=5;all.setAttribute('aria-expanded',String(expanded));
    all.textContent=expanded?t('Ver menos','Gutxiago ikusi'):t('Ver todos','Guztiak ikusi');
    paintSelection();
  }
  all.addEventListener('click',()=>{expanded=!expanded;paintMountains()});
  function refresh(){
    totals.textContent.split('·').forEach((value,i)=>{if(slots[i]) slots[i].textContent=value.trim()});
    const n=cards.filter(visible).length;
    const filtered=n!==cards.length;
    heading.textContent=filtered?t('Rutas','Ibilbideak'):t('Últimas rutas','Azken ibilbideak');
    count.textContent=n+' '+t('rutas','ibilbide');
    listHeading.hidden=grid.hidden||enFilas()||!n;
    paintMountains();
  }
  new MutationObserver(refresh).observe(totals,{childList:true,characterData:true,subtree:true});
  new MutationObserver(refresh).observe(grid,{attributes:true,attributeFilter:['class','hidden']});
  refresh();
  fetch(grid.dataset.montes).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(data=>{
    summits=data.c.map(m=>({...m,cards:m.r.map(s=>bySlug.get(s)).filter(Boolean)}))
      .filter(m=>m.cards.length);
    document.body.classList.add('alt-diseno-activo');refresh();
  }).catch(()=>{ /* Sin datos de montes siguen disponibles las fichas reales. */ });
  document.body.classList.add('alt-diseno-activo');

  /* Cielo con el tiempo de ahora en Trabakua (Open-Meteo, el mismo servicio
     que el pronostico de las fichas, ya nombrado en el aviso legal). Solo en
     esta portada de prueba. Si no hay respuesta, se queda el cielo de la hora.
     ?tiempo=lluvia (despejado, nubes, cubierto, niebla, llovizna, lluvia,
     nieve, tormenta) fuerza una plantilla para verla. */
  (function(){
    const TIPOS=['despejado','nubes','cubierto','niebla','llovizna','lluvia','nieve','tormenta'];
    const NOMBRE={despejado:['Despejado','Oskarbi'],nubes:['Algunas nubes','Hodei batzuk'],
      cubierto:['Cubierto','Estalita'],niebla:['Niebla','Lainoa'],llovizna:['Llovizna','Zirimiria'],
      lluvia:['Lluvia','Euria'],nieve:['Nieve','Elurra'],tormenta:['Tormenta','Ekaitza']};
    const deCodigo=c=>c<=1?'despejado':c===2?'nubes':c===3?'cubierto':c<=48?'niebla':c<=57?'llovizna'
      :c<=67?'lluvia':c<=77?'nieve':c<=82?'lluvia':c<=86?'nieve':'tormenta';
    const forzado=new URLSearchParams(location.search).get('tiempo');
    function pon(tipo,temp){
      const monte=document.querySelector('.monte');
      const cielo=monte&&monte.querySelector('.monte-cielo');
      if(!cielo) return false;
      monte.dataset.tiempo=tipo;
      monte.dataset.fase=cielo.dataset.fase||'dia';
      if(!cielo.querySelector('.cielo-fondo')){
        cielo.prepend(el('div','cielo-fondo'));
        cielo.appendChild(el('div','cielo-frente'));
        cielo.querySelector('.cielo-fondo').setAttribute('aria-hidden','true');
        cielo.querySelector('.cielo-frente').setAttribute('aria-hidden','true');
      }
      let linea=monte.querySelector('.monte-ahora');
      if(!linea){linea=el('span','monte-ahora');monte.querySelector('.monte-cabecera').appendChild(linea);}
      linea.textContent=t('Ahora en Trabakua: ','Orain Trabakuan: ')+(temp!=null?Math.round(temp)+' °C, ':'')+NOMBRE[tipo][eu?1:0].toLowerCase();
      return true;
    }
    function cuando(listo){
      if(document.querySelector('.monte-cielo')){listo();return;}
      const ob=new MutationObserver(()=>{if(document.querySelector('.monte-cielo')){ob.disconnect();listo();}});
      ob.observe(document.body,{childList:true,subtree:true});
    }
    if(TIPOS.includes(forzado)){cuando(()=>pon(forzado,null));return;}
    const clave='cielo-ahora';
    try{const g=JSON.parse(sessionStorage.getItem(clave)||'null');
      if(g&&Date.now()-g.t<30*60e3){cuando(()=>pon(g.tipo,g.temp));return;}}catch(e){}
    fetch('https://api.open-meteo.com/v1/forecast?latitude=43.21&longitude=-2.55&current=weather_code,temperature_2m&timezone=Europe%2FMadrid',{mode:'cors'})
      .then(r=>r.ok?r.json():Promise.reject(r.status))
      .then(d=>{const c=d&&d.current;if(!c||typeof c.weather_code!=='number')return;
        const tipo=deCodigo(c.weather_code),temp=c.temperature_2m;
        try{sessionStorage.setItem(clave,JSON.stringify({t:Date.now(),tipo,temp}));}catch(e){}
        cuando(()=>pon(tipo,temp));})
      .catch(()=>{});
  })();
})();
