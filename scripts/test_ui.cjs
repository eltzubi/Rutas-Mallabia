// Run with node scripts/test_ui.cjs. Executes production JS against generated
// HTML in a minimal DOM/Leaflet test double; does not test browser layout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
const {test} = require('node:test');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
class Element {
  constructor(node, doc) {
    this.tag = node.tag; this.attrs = {...node.attrs}; this.ownerDocument = doc;
    this.listeners = {}; this.style = {setProperty(k,v){this[k]=v;}};
    this.children = (node.children || []).map(c => {
      if(typeof c === 'string') return c;
      const el = new Element(c,doc); el.parentElement = this; return el;
    });
    this.classList = {
      contains: c => this.className.split(/\s+/).includes(c),
      add: c => this.classList.toggle(c,true), remove: c => this.classList.toggle(c,false),
      toggle: (c,on) => {
        const set = new Set(this.className.split(/\s+/).filter(Boolean));
        on = on === undefined ? !set.has(c) : !!on;
        if(on) set.add(c); else set.delete(c);
        this.className = [...set].join(' '); return on;
      }
    };
  }
  get className(){return this.attrs.class || '';}
  set className(v){this.attrs.class=v;}
  get dataset(){return Object.fromEntries(Object.entries(this.attrs).filter(([k])=>k.startsWith('data-')).map(([k,v])=>[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));}
  get textContent(){return this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
  set textContent(v){this.children=[String(v)];}
  get innerText(){return this.textContent;}
  set innerHTML(v){this.textContent=v;}
  get outerHTML(){return `<${this.tag}>${this.textContent}</${this.tag}>`;}
  get hidden(){return this.hasAttribute('hidden');}
  set hidden(v){if(v)this.setAttribute('hidden','');else this.removeAttribute('hidden');}
  get lang(){return this.attrs.lang;}
  get hreflang(){return this.attrs.hreflang;}
  get value(){return this.attrs.value || '';}
  set value(v){this.attrs.value=String(v);}
  hasAttribute(k){return k in this.attrs;}
  getAttribute(k){return this.attrs[k] ?? null;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  removeAttribute(k){delete this.attrs[k];}
  matches(selector){return selector.split(/,\s*/).some(s=>{
    s=s.trim();
    if(s.includes(' ')) {const parts=s.split(/\s+/);return this.matches(parts.pop()) && !!this.parentElement?.closest(parts.join(' '));}
    let valid=true;
    s=s.replace(/:not\(([^)]+)\)/g,(_,q)=>{if(this.matches(q))valid=false;return '';});
    s=s.replace(/\[([^=\]]+)(?:="([^"]*)")?\]/g,(_,k,v)=>{if(!this.hasAttribute(k)||(v!==undefined&&this.getAttribute(k)!==v))valid=false;return '';});
    s=s.replace(/([.#])([\w-]+)/g,(_,kind,key)=>{if(kind==='.'?!this.classList.contains(key):this.attrs.id!==key)valid=false;return '';});
    return valid && (!s || s===this.tag);
  });}
  querySelectorAll(s){return this.children.flatMap(c=>typeof c==='string'?[]:[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)]);}
  querySelector(s){return this.querySelectorAll(s)[0] || null;}
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null;}
  addEventListener(t,fn){(this.listeners[t] ||= []).push(fn);}
  removeEventListener(t,fn){this.listeners[t]=(this.listeners[t]||[]).filter(f=>f!==fn);}
  dispatchEvent(e){e.target ||= this; e.preventDefault ||= ()=>{};e.stopPropagation ||= ()=>{};(this.listeners[e.type]||[]).slice().forEach(fn=>fn(e));}
  click(){this.dispatchEvent({type:'click'});}
  focus(){this.ownerDocument.activeElement=this;}
  contains(el){return el===this || this.children.some(c=>typeof c!=='string'&&c.contains(el));}
  // Un nodo de texto aqui es la propia cadena, como en el resto del arbol
  // de prueba (ver attach()).
  insertBefore(el,ref){if(el.parentElement)el.remove();el.parentElement=this;const i=ref?this.children.indexOf(ref):-1;if(i<0)this.children.push(el);else this.children.splice(i,0,el);return el;}
  get firstChild(){return this.children[0]||null;}
  get nextSibling(){const p=this.parentElement;if(!p)return null;const i=p.children.indexOf(this);return p.children[i+1]||null;}
  appendChild(el){if(typeof el==='string'){this.children.push(el);return el;}if(el.parentElement)el.remove();el.parentElement=this;this.children.push(el);return el;}
  remove(){this.parentElement.children=this.parentElement.children.filter(c=>c!==this);}
  getBoundingClientRect(){return {top:0,width:800,height:200};}
  scrollIntoView(){}
  reset(){}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatchEvent({type:'close'});}
}
const fixtures = new Map();
function env(page='index.html', storage=new Map()) {
  if(!fixtures.has(page)) fixtures.set(page, JSON.parse(execFileSync('python3',[path.join(__dirname,'check_site.py'),'--fixture',page],{maxBuffer:8e6})));
  const doc=new Element(fixtures.get(page));
  function attach(el){el.ownerDocument=doc;el.children.filter(c=>typeof c!=='string').forEach(attach);} attach(doc);
  doc.documentElement=doc.querySelector('html'); doc.documentElement.clientWidth=1348;
  doc.body=doc.querySelector('body'); doc.activeElement=doc.body;
  doc.getElementById=id=>doc.querySelector('#'+id);
  doc.createElement=tag=>new Element({tag,attrs:{},children:[]},doc);
  doc.createTextNode=s=>String(s);
  const timers=new Map(); let timerId=0;
  const win=new Element({tag:'window',attrs:{},children:[]},doc);
  Object.assign(win,{document:doc,scrollY:0,pageYOffset:0,innerHeight:800,scrollTo(){},matchMedia:()=>({matches:false}),location:{reload(){win.reloaded=true;}}});
  const maps=[],lines=[],errors=[];
  function makeBounds(points) {
    return {points: points.slice(), extend(other){this.points.push(...other.points);return this;},
      pad(){return makeBounds(this.points);}};
  }
  const L={
    // El stub guarda los manejadores y deja fijar el zoom, para poder probar
    // que la portada cambia sola de capa al acercarse (map.js escucha zoomend).
    map(el){
      const h={}, markers=new Set();
      const m={
        el,_z:10,
        on(ev,fn){(h[ev]=h[ev]||[]).push(fn);return this;},
        fire(ev){(h[ev]||[]).forEach(fn=>fn());},
        setZoom(z){this._z=z;this.fire('zoomend');},
        getContainer(){return el;},
        getZoom(){return this._z;},
        latLngToContainerPoint(){return {x:0,y:0};},
        latLngToLayerPoint([lat,lng]){
          const scale=2**this._z;
          return {x:lng*scale,y:-lat*scale,
            distanceTo(other){return Math.hypot(this.x-other.x,this.y-other.y);}};
        },
        containerPointToLatLng(){return [0,0];},
        getBounds(){return {pad(){return this;},contains(){return true;}};},
        invalidateSize(){},fitBounds(){},flyToBounds(){},
        whenReady(fn){fn();return this;},
        addLayer(layer){markers.add(layer);return this;},
        hasLayer(layer){return markers.has(layer);},
        removeLayer(layer){if(!markers.delete(layer))this.capas=(this.capas||0)-1;return this;},
        remove(){this.removed=true;}
      };
      maps.push(m);
      return m;
    },
    // El stub cuenta las capas de teselas que tiene puesto el mapa: asi se
    // puede comprobar que los senderos señalizados se ponen ENCIMA del mapa de
    // fondo y no en su lugar.
    tileLayer(){return {addTo(m){m.capas=(m.capas||0)+1;return this;}};},
    polyline(points,style){const line={points,bounds:makeBounds(points),style:{...style},events:{},path:doc.createElement('path'),addTo(m){if(m&&m.el)m.el.appendChild(this.path);return this;},getElement(){return this.path;},getBounds(){return this.bounds;},setStyle(s){Object.assign(this.style,s);},on(t,fn){this.events[t]=fn;return this;}};lines.push(line);return line;},
    // getLatLng y latLngToContainerPoint los necesita repositionLabels, que
    // salta en cada zoomend desde que el stub sabe disparar eventos.
    marker(latlng){return {addTo(){return this;},on(){return this;},getElement(){return null;},getLatLng(){return latlng||[0,0];}};},
    // La capa de pendiente es un grupo de trazos sueltos.
    layerGroup(){return {trazos:[],addLayer(){return this;},addTo(m){m.capas=(m.capas||0)+1;return this;}};},
    circleMarker(){return {addTo(){return this;},setLatLng(){},setStyle(){}};},
    divIcon:o=>o,DomEvent:{stopPropagation(){}},point:(x,y)=>({x,y}),latLngBounds:p=>({pad(){return this;}}),layerGroup(){return {_c:[],addLayer(l){this._c.push(l);return this;},addTo(m){return this;}};}
  };
  // La ficha saca su slug de location.pathname y comparte location.href; sin
  // esto el banco de pruebas no tiene location y app.js revienta al cargarse.
  // win.location ya traia reload() para la prueba del mapa sin Leaflet; se le
  // anaden los campos que usa la ficha para su slug y para compartir.
  Object.assign(win.location,{pathname:'/trabakua.html',search:'',
    href:'https://trabakutik.com/trabakua.html',origin:'https://trabakutik.com'});
  const location=win.location;
  const context=vm.createContext({window:win,document:doc,L,AbortController,navigator:{},location,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    CustomEvent:class {constructor(type,options){this.type=type;Object.assign(this,options);}},
    FormData:class {constructor(form){this.form=form;}},
    getComputedStyle:()=>({getPropertyValue:()=>''}),requestAnimationFrame:fn=>fn(),
    setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id),
    console:{error:(...args)=>errors.push(args)},
    fetch:async()=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'data/trailhead.json'),'utf8'))})
  });
  win.console=context.console;
  // Desde que la portada dibuja un reborde oscuro bajo cada track, `lines`
  // trae el doble: los rebordes van con pane:'rebordes' y no cuentan como
  // rutas. `trazados()` deja solo los de verdad.
  const trazados=()=>lines.filter(l=>l.style.pane!=='rebordes');
  return {doc,win,context,storage,timers,maps,lines,trazados,errors,
    run(file){vm.runInContext(fs.readFileSync(path.join(root,'src/js',file),'utf8'),context,{filename:file});},
    one:s=>doc.querySelector(s),all:s=>doc.querySelectorAll(s)};
}
const settle=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
const visible=e=>e.all('.route-card').filter(c=>!c.classList.contains('is-hidden'));
const totalRoutes=e=>e.all('.route-card').length;
const activityRoutes=(e,activity)=>e.all('.route-card').filter(c=>c.dataset.activity.split(',').includes(activity)).length;
const shortActivityRoutes=(e,activity)=>e.all('.route-card').filter(c=>c.dataset.activity.split(',').includes(activity)&&Number(c.dataset.distanceKm)<=10).length;

test('exclusive filters persist across languages and list/map',()=>{
  const e=env();e.run('filters.js');assert.equal(visible(e).length,totalRoutes(e));
  e.one('.activity-chip[data-activity="bici"]').click();assert.equal(visible(e).length,activityRoutes(e,'bici'));
  assert.equal(e.all('.activity-chip.active').length,e.all('.activity-filter').length);
  e.one('[data-distance-preset="larga"]').click();
  e.one('#difficultySelect').value='dificil';e.one('#difficultySelect').dispatchEvent({type:'change'});
  e.one('#elevationSelect').value='high';e.one('#elevationSelect').dispatchEvent({type:'change'});
  const selected=Array.from(e.win.trabakutikVisibleRoutes);assert(selected.length>0);
  e.one('[data-view="map"]').click();const eu=env('index.eu.html',e.storage);eu.run('filters.js');
  assert.deepEqual(Array.from(eu.win.trabakutikVisibleRoutes),selected);
  assert.match(eu.one('[data-route-totals]').textContent,/ibilbide/);
  assert.equal(eu.one('#difficultySelect').value,'dificil');assert.equal(eu.one('#elevationSelect').value,'high');
  assert.equal(eu.one('[data-view="map"]').getAttribute('aria-pressed'),'true');
  eu.one('.activity-chip[data-activity="all"]').click();
  eu.one('[data-distance-preset="all"]').click();
  eu.one('#difficultySelect').value='all';eu.one('#difficultySelect').dispatchEvent({type:'change'});
  eu.one('#elevationSelect').value='all';eu.one('#elevationSelect').dispatchEvent({type:'change'});
  assert.equal(visible(eu).length,totalRoutes(eu));
  assert.equal(eu.one('#routeMapWrap').hidden,false);
});
test('la fila de filtros activos dice que hay puesto y lo quita todo',()=>{
  // La unica salida estaba al fondo del dialogo de filtros, detras del boton
  // «Filtrar»: nadie la encontraba. Esta sale encima de las tarjetas.
  const e=env();e.run('filters.js');
  const fila=e.one('#activeFilters');
  const texto=()=>fila.querySelector('.filters-active-text').textContent;
  assert(fila.hidden,'sin filtros no se ve');
  e.one('.activity-chip[data-activity="bici"]').click();
  assert(!fila.hidden,'con un filtro puesto se ve');
  assert.match(texto(),/E-bike/);
  e.one('#routeSearch').value='oiz';e.one('#routeSearch').dispatchEvent({type:'input'});
  assert.match(texto(),/Buscando/,'tambien dice lo que se esta buscando');
  e.one('#clearFilters').click();
  assert(fila.hidden,'tras «Ver todas» desaparece');
  assert.equal(e.one('#routeSearch').value,'','y vacia el buscador');
  assert.equal(visible(e).length,totalRoutes(e),'y vuelven todas');
});
test('empty-result recovery finds results while keeping activity',()=>{
  const e=env();e.run('filters.js');e.one('.activity-chip[data-activity="bici"]').click();
  e.one('#difficultySelect').value='dificil';e.one('#difficultySelect').dispatchEvent({type:'change'});
  e.one('[data-distance-preset="corto"]').click();assert.equal(visible(e).length,0);
  assert.equal(e.one('#recoverFilters').textContent,'Ampliar distancia');
  e.one('#recoverFilters').click();assert(visible(e).length>0);
  assert.equal(e.one('.activity-chip[data-activity="bici"]').getAttribute('aria-pressed'),'true');
});
test('search ignores accents and case, needs every word and finds places only in data-places',()=>{
  const e=env();e.run('filters.js');const box=e.one('#routeSearch');
  const find=q=>{box.value=q;box.dispatchEvent({type:'input'});return visible(e).map(c=>c.getAttribute('href'));};
  const kort=find('KORTAGUREN');assert.ok(kort.includes('astorkigane.html'),'place only in data-places');
  assert.deepEqual(find('kórtagúren'),kort,'accents and case do not matter');
  const oiz=find('oiz'),both=find('zenarruza oiz');
  assert.ok(both.length>0 && both.length<=oiz.length && both.every(h=>oiz.includes(h)),'every word must match');
  assert.deepEqual(find('markina xemein'),find('Markina-Xemein'),'hyphens are spaces');
  assert.equal(find('zzzz no existe').length,0);
  assert.equal(find('').length,totalRoutes(e));
});
test('la lupa abre el buscador encima de la barra, y al cerrar vuelven todas',()=>{
  // El buscador dejo de ser una caja fija encima del listado: ahora es una
  // lupa en la cabecera. Sin JavaScript no se ve ninguna de las dos cosas,
  // asi que lo primero que se comprueba es que el JS las saca del hidden.
  const e=env();
  assert(e.one('#openSearch').hidden,'sin JS la lupa no esta');
  assert(e.one('#searchBar').hidden,'ni el campo');
  e.run('filters.js');
  assert(!e.one('#openSearch').hidden,'con JS aparece la lupa');
  assert(!e.one('#searchBar').classList.contains('is-open'),'pero cerrada');
  e.one('#openSearch').click();
  assert(e.one('#searchBar').classList.contains('is-open'),'al pulsarla se abre');
  assert.equal(e.one('#openSearch').getAttribute('aria-expanded'),'true');
  const box=e.one('#routeSearch');
  box.value='oiz';box.dispatchEvent({type:'input'});
  const conFiltro=visible(e).length;
  assert.ok(conFiltro>0 && conFiltro<totalRoutes(e),'y filtra');
  e.one('#closeSearch').click();
  assert(!e.one('#searchBar').classList.contains('is-open'),'la X la cierra');
  assert.equal(e.one('#openSearch').getAttribute('aria-expanded'),'false');
  assert.equal(box.value,'','vacia lo escrito');
  assert.equal(visible(e).length,totalRoutes(e),'y vuelven todas las rutas');
});
test('invalid storage is safe; old preferences migrate',()=>{
  for(const value of ['null','{broken',JSON.stringify({activities:['unknown'],view:'unknown'})]){
    const e=env('index.eu.html',new Map([['trabakutik_filters',value]]));e.run('filters.js');assert.equal(visible(e).length,totalRoutes(e));
  }
  const e=env('index.eu.html',new Map([['trabakutik_filters',JSON.stringify({activities:['bici'],distancePreset:'media1',view:'map'})]]));e.run('filters.js');
  assert(visible(e).length>0);assert(visible(e).every(c=>Number(c.dataset.distanceKm)>10&&Number(c.dataset.distanceKm)<=20));
  assert.equal(e.one('#routeMapWrap').hidden,false);
});
test('mobile dialog reuses controls and reset keeps activity',()=>{
  const e=env();let changed;const media={matches:true,addEventListener(t,fn){changed=fn;}};
  e.win.matchMedia=()=>media;e.run('filters.js');
  assert.equal(e.one('#filterControls').parentElement,e.one('#mobileFilters'));
  e.one('.activity-chip[data-activity="bici"]').click();e.one('#openFilters').click();assert.equal(e.one('#filterDialog').open,true);
  e.one('[data-distance-preset="corto"]').click();
  const shortBici=shortActivityRoutes(e,'bici');
  assert.equal(e.one('#showResults').textContent,shortBici===1?'Ver 1 ruta':`Ver ${shortBici} rutas`);
  e.one('[data-extra-reset]').click();assert.equal(visible(e).length,activityRoutes(e,'bici'));
  e.one('#showResults').click();assert.equal(e.one('#filterDialog').open,false);assert(e.doc.activeElement===e.one('#openFilters'),'Focus returns to filter button');
  media.matches=false;changed();assert.equal(e.one('#filterControls').parentElement,e.one('#desktopFilters'));
  assert.equal(e.all('#filterControls').length,1);
});
test('map catches filters loaded earlier; keyboard opens/closes and hidden routes leave tab order',async()=>{
  const e=env();e.run('filters.js');e.one('.activity-chip[data-activity="bici"]').click();
  e.run('map.js');await settle();assert.equal(e.errors.length,0);assert.equal(e.trazados().length,totalRoutes(e));
  assert.equal(e.trazados().filter(l=>l.path.getAttribute('tabindex')==='0').length,activityRoutes(e,'bici'));
  const line=e.lines.find(l=>l.path.getAttribute('tabindex')==='0');line.path.focus();
  line.path.dispatchEvent({type:'keydown',key:'Enter'});
  const panel=e.one('.route-info-panel');assert.equal(panel.hidden,false);
  assert.equal(line.path.getAttribute('aria-pressed'),'true');assert(e.doc.activeElement===e.one('.route-info-panel-close'),'Focus moves to panel close button');
  panel.dispatchEvent({type:'keydown',key:'Escape'});assert.equal(panel.hidden,true);assert(e.doc.activeElement===line.path,'Focus returns to route');
  e.one('[data-distance-preset="corto"]').click();assert.equal(e.trazados().filter(l=>l.path.getAttribute('tabindex')==='0').length,shortActivityRoutes(e,'bici'));
  e.one('[data-distance-preset="all"]').click();assert.equal(e.trazados().filter(l=>l.path.getAttribute('tabindex')==='0').length,activityRoutes(e,'bici'));
  // Las capas ya no son un menu que se abre: son tres botones a la vista,
  // con el activo marcado. La portada arranca en Bici (el segundo) y de ahi
  // no se mueve sola.
  const capas=e.all('.map-layers .map-layer-btn').filter(b=>!/map-rutas-btn/.test(b.className||''));assert.equal(capas.length,4);
  assert.deepEqual(capas.map(b=>b.textContent),['IGN','Bici','Topo','Sat']);
  assert.equal(capas[1].getAttribute('aria-pressed'),'true','la portada abre en Bici');
  capas[0].click();
  assert.equal(capas[1].getAttribute('aria-pressed'),'false');
  assert.equal(capas[0].getAttribute('aria-pressed'),'true');
  capas[1].click();
  // El boton de pintar por pendiente es cosa de la ficha de una ruta: aqui
  // son 57 tracks a la vez y sin alturas, asi que la pastilla lleva las
  // tres capas y nada mas.
  // La portada sigue sin «Pendiente», pero desde que existe el interruptor de
  // «Rutas» si lleva la raya que lo separa de las capas.
  assert.equal(e.all('.map-layers .map-layers-sep').length,1,'la raya antes de «Rutas»');
  assert.equal(e.all('.map-layers .map-layer-btn').filter(b=>/Pendiente|Malda/.test(b.textContent||'')).length,0,'la portada no lleva pendiente');
  // La portada abre en Bici y ahi se queda: ni el zoom ni elegir una ruta
  // se la cambian. Solo los botones.
  const e2=env();e2.run('map.js');await settle();
  const c2=e2.all('.map-layers .map-layer-btn').filter(b=>!/map-rutas-btn/.test(b.className||''));
  const abre=()=>{const l=e2.lines.find(l=>l.path.getAttribute('tabindex')==='0');
                  l.path.focus();l.path.dispatchEvent({type:'keydown',key:'Enter'});};
  assert.equal(c2[1].getAttribute('aria-pressed'),'true','abre en Bici');
  e2.maps[0].setZoom(16);
  assert.equal(c2[1].getAttribute('aria-pressed'),'true','acercarse no la cambia');
  abre();
  assert.equal(c2[1].getAttribute('aria-pressed'),'true','elegir una ruta tampoco');
  c2[0].click();
  assert.equal(c2[0].getAttribute('aria-pressed'),'true','el boton si');
  e.one('.map-expand-btn').click();assert.equal(e.one('[data-map-src]').parentElement.style['--map-viewport-width'],'1348px');
});
test('map also catches filters changed while its request is pending',async()=>{
  const e=env();let release;e.context.fetch=()=>new Promise(r=>{release=r;});e.run('map.js');e.run('filters.js');
  e.one('.activity-chip[data-activity="bici"]').click();
  release({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,'data/trailhead.json')))});await settle();
  assert.equal(e.errors.length,0);assert.equal(e.trazados().filter(l=>l.path.getAttribute('tabindex')==='0').length,activityRoutes(e,'bici'));
});
test('HTTP, invalid JSON, invalid data and stalled map requests display an error and can retry',async()=>{
  for(const failure of ['http','json','data','timeout']){
    const e=env();const success=e.context.fetch;
    e.context.fetch=()=>failure==='timeout'?new Promise(()=>{}):Promise.resolve({ok:failure!=='http',status:500,json:async()=>{if(failure==='json')throw Error('bad JSON');return {};}});
    e.run('map.js');if(failure==='timeout')[...e.timers.values()].find(t=>t.ms===15000).fn();await settle();
    assert.match(e.one('[data-map-src]').querySelector('[role="status"]').textContent,/No se ha podido cargar/);assert(e.one('.map-retry'));assert.equal(e.one('.map-expand-btn').hidden,true);
    e.context.fetch=success;e.one('.map-retry').click();await settle();
    assert.equal(e.one('.map-retry'),null);assert.equal(e.trazados().length,totalRoutes(e));
    assert.equal(e.all('.map-layers').length,1);assert.equal(e.all('.map-layers .map-layer-btn').filter(b=>!/map-rutas-btn/.test(b.className||'')).length,4);assert.equal(e.all('.map-layers .map-layers-sep').length,1,'la raya que separa el interruptor de «Rutas»');assert.equal(e.one('.map-expand-btn').hidden,false);
  }
});
test('missing Leaflet provides a localized reload action',()=>{
  const e=env('index.eu.html');delete e.context.L;e.run('map.js');
  assert.match(e.one('[data-map-src]').querySelector('[role="status"]').textContent,/Ezin izan da mapa/);
  e.one('.map-retry').click();assert.equal(e.win.reloaded,true);
});
test('theme and report runtime messages use the page language without sending real reports',async()=>{
  const e=env('trabakuamallabia.eu.html');e.run('app.js');const theme=e.one('#themeToggle');
  theme.click();assert.match(theme.getAttribute('aria-label'),/^Aldatu gai/);
  e.one('#reportTrigger').click();assert.match(e.one('input[name="_subject"]').value,/^Ibilbideko gorabehera:/);
  const form=e.one('#reportForm');let release;e.context.fetch=()=>new Promise(r=>{release=r;});
  form.dispatchEvent({type:'submit'});assert.equal(e.one('#reportStatus').textContent,'Bidaltzen…');
  release({ok:true});await settle();assert.equal(e.one('#reportStatus').textContent,form.dataset.success);
  e.context.fetch=async()=>({ok:false});form.dispatchEvent({type:'submit'});await settle();
  assert.equal(e.one('#reportStatus').textContent,form.dataset.error);assert.equal(e.one('.report-submit').disabled,false);
});
test('la portada no se baja los tracks hasta que se abre el mapa',async()=>{
  // 399 kB, mas que todas las fotos de la portada juntas, para una vista que
  // mucha gente no abre. El mapa nace en un bloque oculto (mide 0x0) y
  // map.js espera al ResizeObserver que ya avisa de cuando aparece.
  const e=env();
  let pedidas=0;const real=e.context.fetch;
  e.context.fetch=(...a)=>{pedidas++;return real(...a);};
  const observados=[];
  e.context.ResizeObserver=class {
    constructor(cb){this.cb=cb;}
    observe(el){this.el=el;observados.push(this);}
    disconnect(){this.muerto=true;}
  };
  e.run('map.js');await settle();
  assert.equal(pedidas,0,'oculto: no pide nada');
  assert.equal(observados.length,1,'se queda esperando a que se vea');
  // Se pulsa «mapa»: la caja pasa a medir algo y el observador salta.
  const caja=e.one('[data-map-src]');caja.clientWidth=800;caja.clientHeight=400;
  observados[0].cb();await settle();
  assert.equal(pedidas,1,'visible: ahora si');
  assert.equal(e.trazados().length,totalRoutes(e),'y pinta las 65 rutas');
  assert.equal(observados[0].muerto,true,'y deja de escuchar');
});
test('la ficha de una ruta carga el mapa de inmediato, que ahi se ve desde el principio',async()=>{
  const e=env('trabakua.html');
  // Su propio data/<ruta>.json, no el de la portada: un solo track y con
  // alturas, que es lo que hace falta para pintar la pendiente.
  let pedidas=0;
  e.context.fetch=async()=>{pedidas++;return {ok:true,
    json:async()=>JSON.parse(fs.readFileSync(path.join(root,'data/trabakua.json'),'utf8'))};};
  e.context.ResizeObserver=class {constructor(cb){this.cb=cb;}observe(){}disconnect(){}};
  const caja=e.one('[data-map-src]');caja.clientWidth=800;caja.clientHeight=400;
  e.run('map.js');await settle();
  assert.equal(pedidas,1,'pide su track sin esperar a nadie');
  assert.equal(e.errors.length,0);
  // Con «Bici», que vuelve a las fichas: es el mapa que el autor quiere y
  // la tardanza ya le da igual. La pendiente va en la misma pastilla,
  // detras de la raya, no en otra debajo.
  assert.deepEqual(e.all('.map-layers .map-layer-btn').filter(b=>!/map-rutas-btn/.test(b.className||'')).map(b=>b.textContent),
                   ['IGN','Bici','Topo','Sat','Pendiente']);
  assert.equal(e.all('.map-layers .map-layers-sep').length,1);
});

// El encuadre general no debe modificar los limites de la primera ruta.
test('la primera ruta conserva su encuadre al añadir las demás al mapa',async()=>{
  const e=env();e.run('map.js');await settle();
  assert.equal(e.errors.length,0);
  const first=e.trazados()[0];
  assert.equal(first.getBounds().points.length,first.points.length);
});

test('el panel de salida reutiliza el contenido y vuelve al botón al cerrar',()=>{
  const e=env();
  const original=e.one('#info-comer .info-details-body');
  e.run('app.js');e.run('info-panel.js');
  assert(e.doc.body.classList.contains('trip-info-ready'));
  assert(e.one('#tripPanel-comer').contains(original),'conserva el mismo nodo, con sus enlaces');
  assert.equal(e.all('#tripInfoDialog .info-details-body').length,6);
  const trigger=e.one('#tripInfoBadge button');trigger.click();
  assert.equal(e.one('#tripInfoDialog').open,true);
  const tabs=e.all('#tripInfoDialog [role="tab"]');
  tabs.forEach((tab,i)=>{
    // Agua no abre dentro: lleva al mapa de fuentes (21 dic 2026).
    if(tab.getAttribute('aria-controls')==='tripPanel-agua'){
      tab.click();
      assert.match(String(e.context.location.href),/agua(\.eu)?\.html$/);
      return;
    }
    tab.click();
    assert.equal(tab.getAttribute('aria-selected'),'true');
    assert.equal(e.all('#tripInfoDialog [role="tabpanel"]').filter(p=>!p.hidden).length,1);
    assert.equal(e.one('#'+tab.getAttribute('aria-controls')).hidden,false);
  });
  // Las pestañas van en una fila: abajo pasa a la siguiente.
  tabs[0].dispatchEvent({type:'keydown',key:'ArrowDown'});
  assert.equal(tabs[1].getAttribute('aria-selected'),'true');
  e.one('#tripInfoClose').click();
  assert.equal(e.one('#tripInfoDialog').open,false);
  assert.equal(trigger.getAttribute('aria-expanded'),'false');
  assert.equal(e.doc.activeElement,trigger);
});

test('sin diálogo nativo permanece la información original accesible',()=>{
  const e=env();e.one('#tripInfoDialog').showModal=null;e.run('info-panel.js');
  assert.equal(e.doc.body.classList.contains('trip-info-ready'),false);
  assert(e.one('#info-comer .info-details-body'));
  assert(e.one('#beforeYouGo .info-details-body'));
});

test('Topo mantiene el fondo mientras carga y vuelve a él si falla',async()=>{
  const e=env('trabakua.html');
  const layers=[];
  e.context.L.tileLayer=(url,options)=>{
    const handlers=new Map();
    const layer={
      url,options,opacity:1,
      addTo(map){map.addLayer(this);return this;},
      on(name,fn){handlers.set(name,fn);return this;},
      off(name){handlers.delete(name);return this;},
      fire(name){handlers.get(name)?.();},
      setOpacity(opacity){this.opacity=opacity;return this;}
    };
    layers.push(layer);
    return layer;
  };
  e.context.fetch=async()=>({ok:true,
    json:async()=>JSON.parse(fs.readFileSync(path.join(root,'data/trabakua.json'),'utf8'))});
  const caja=e.one('[data-map-src]');
  caja.clientWidth=800;
  caja.clientHeight=400;
  e.run('map.js');
  await settle();
  assert.equal(e.errors.length,0);
  const map=e.maps[0];
  const bici=layers.find(l=>l.url.includes('cyc'));
  const topo=layers.find(l=>l.url.includes('tile.opentopomap'));
  assert.equal(topo.options.maxNativeZoom,17);
  assert.equal(topo.options.maxZoom,20);
  const biciBtn=e.all('.map-layer-btn').find(b=>b.textContent==='Bici');
  const topoBtn=e.all('.map-layer-btn').find(b=>b.textContent==='Topo');
  assert.ok(map.hasLayer(bici));

  topoBtn.click();
  assert.ok(map.hasLayer(bici));
  assert.equal(topo.opacity,0);
  topo.fire('tileerror');
  topo.fire('load');
  assert.ok(map.hasLayer(bici));
  assert.ok(!map.hasLayer(topo));
  assert.equal(biciBtn.getAttribute('aria-pressed'),'true');

  topoBtn.click();
  const timer=[...e.timers.values()].find(t=>t.ms===15000);
  assert.ok(timer);
  timer.fn();
  assert.ok(map.hasLayer(bici));
  assert.ok(!map.hasLayer(topo));

  topoBtn.click();
  biciBtn.click();
  assert.ok(map.hasLayer(bici));
  assert.ok(!map.hasLayer(topo));

  topoBtn.click();
  topo.fire('load');
  assert.ok(!map.hasLayer(bici));
  assert.ok(map.hasLayer(topo));
  assert.equal(topo.opacity,1);
  assert.equal(topoBtn.getAttribute('aria-pressed'),'true');
});
