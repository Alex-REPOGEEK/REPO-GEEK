// ===== IMPORTS =====
import { SB_URL, SB_KEY, RAWG_KEY, TMDB_KEY, TMDB_IMG, CREATE_SQL } from './config.js';

// ===== SUPABASE =====
let sb = null;
let supabaseInitError = null;
try {
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    throw new Error('Biblioteca do Supabase não carregou. Verifique a conexão e o bloqueio de scripts externos.');
  }
  sb = window.supabase.createClient(SB_URL, SB_KEY);
} catch(e) {
  supabaseInitError = e;
  console.error('[Repo Geek] Não foi possível criar o cliente Supabase:', e);
}

// ===== STATE =====
let profile = 'ahee', navTab = 'explore', expCat = 'all', libCat = 'all';
let profPage = 'ahee', profTab = 'all', libSearch = '';
let lib = [], coverUrl = null, addType = 'movie', openItem = null, swipePending = null;
let searchTimer = null, searchResults = [], showingSearch = false;

// ---- Novo modo swipe 4 direções ----
let swipeDeck = [];      // fila de títulos para o swipe
let swipeIdx = 0;        // índice atual no deck
let apiPage = { movie: 1, tv: 1, anime: 1, game: 1 }; // paginação por categoria
let isLoadingMore = false;
let realtimeSub = null;

// ===== HELPERS =====
const TL={movie:'🎬 Filme',tv:'📺 Série',anime:'⛩ Anime',game:'🎮 Jogo'};
const TBC={movie:'bm',tv:'bs',anime:'ba',game:'bg'};
const TBG={movie:'bg-m',tv:'bg-s',anime:'bg-a',game:'bg-g'};
const TICON={movie:'🎬',tv:'📺',anime:'⛩',game:'🎮'};
const tl=t=>TL[t]||t, tbc=t=>TBC[t]||'bm', tbg=t=>TBG[t]||'bg-m';

function sopts(type){
  const g=type==='game';
  return [{v:'none',l:'— não definido'},{v:'want',l:g?'🎯 Pretendo jogar':'♡ Quero assistir'},
    {v:'doing',l:g?'▶ Jogando':'▶ Assistindo'},{v:'done',l:g?'🏆 Já joguei':'✓ Já assisti'},{v:'dropped',l:'✕ Tô nem aí'}];
}
function sBC(p,st){
  // Ahee = Verde, Mare = Roxo
  if(p==='ahee'){
    if(st==='done')return 'pbadge pb-ad';     // verde
    if(st==='want')return 'pbadge pb-aw';     // roxo claro
    if(st==='doing')return 'pbadge pb-ao';    // roxo
  } else {
    if(st==='done')return 'pbadge pb-ad2';    // verde claro (mare)
    if(st==='want')return 'pbadge pb-mw';     // roxo
    if(st==='doing')return 'pbadge pb-mo';    // roxo claro
  }
  return '';
}
function sBT(p,st,type){const g=type==='game',px=p==='ahee'?'A':'M';if(st==='done')return`${px} ${g?'🏆':'✓'}`;if(st==='want')return`${px} ♡`;if(st==='doing')return`${px} ▶`;return'';}
function iid(item){return item.id||item.catalogId;}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1);}
function emoSt(s,t){const g=t==='game';if(s==='done')return g?'🏆':'✓';if(s==='want')return g?'🎯':'♡';if(s==='doing')return'▶';return'';}

// Palavras que bloqueiam títulos adultos (conteúdo impróprio)
const BLOCKED_WORDS = [
  'hentai','henta','ecchi','porn','porno','xxx','nsfw','nude','naked','sex',
  'boobs','tits','pussy','dick','cock','orgasm','bdsm','futanari','yuri hentai',
  'yaoi hentai','milf','ahegao','tentacle','uncensored','raw','18+','ero',
  'erotico','erótico','softcore','hardcore','jav','onahole','paizuri',
  'clit','vagina','penis','semen','cumshot','creampie','gangbang','bukkake',
  'femdom','shotacon','lolicon','incest','bestiality'
];

function isSafeTitle(item){
  const text = ((item.title||'') + ' ' + (item.syn||'') + ' ' + (item.genres||[]).join(' ')).toLowerCase();
  return !BLOCKED_WORDS.some(w => text.includes(w));
}

// Detecta se o item é anime, independente do type (movie/tv/anime/game)
// One Piece filme e One Piece série -> ambos vão para a aba Animes
function isAnimeItem(item){
  if(item.type === 'anime') return true;
  const genres = (item.genres||[]).map(g=>g.toLowerCase());
  if(genres.includes('animação') || genres.includes('anime') || genres.includes('animation')) return true;
  return false;
}

// Direções do swipe -> status
// Direita = Já assisti / Já joguei | Esquerda = Quero assistir / Quero jogar | Cima = Em andamento / Jogando | Baixo = Tô nem aí
const SWIPE_ACTIONS = {
  right:  { v:'done',  label:'Já assisti/joguei',   color:'var(--ahee)', icon:'✓', deg: 20 },
  left:   { v:'want',  label:'Quero assistir/jogar', color:'var(--mare)', icon:'♡', deg: -20 },
  up:     { v:'doing', label:'Em andamento',         color:'var(--ahee)', icon:'▶', deg: -25 },
  down:   { v:'dropped',label:'Tô nem aí',          color:'var(--red)',   icon:'✕', deg: 25 },
};

function toast(msg){
  const el=document.getElementById('toast');
  el.textContent=msg;el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'),2400);
}

function setConn(state){
  const d=document.getElementById('conn-dot');
  d.className='conn-dot '+(state==='ok'?'conn-ok':state==='err'?'conn-err':'conn-load');
}

// ===== SETUP / INIT SUPABASE =====
async function initSupabase(){
  const overlay=document.getElementById('setup-overlay');
  const sub=document.getElementById('setup-sub');
  if(sub) sub.textContent='Iniciando o aplicativo...';

  // Sempre inicia offline primeiro para não travar a tela
  loadLocal();
  initSwipeDeck(expCat);
  renderExplore();

  if(!sb){
    showSetupError('Não foi possível iniciar o cliente Supabase: '+(supabaseInitError?.message||'cliente indisponível'));
    return;
  }

  const status=document.getElementById('setup-status');
  const body=document.getElementById('setup-body');

  sub.textContent='Verificando banco de dados...';
  try {
    const {data,error} = await sb.from('library').select('id').limit(1);
    if(error){
      if(error.code==='42P01'||error.message?.includes('does not exist')||error.message?.includes('relation')){
        overlay.classList.remove('hidden');
        showTableSetup(body,sub,status);
        setConn('err');
      } else {
        showSetupError('O Supabase recusou a consulta ('+(error.code||'sem código')+'): '+error.message);
      }
      return;
    }
    overlay.classList.add('hidden');
    setConn('ok');
    await loadLibrary();
    initSwipeDeck(expCat);
    renderExplore();
  } catch(e){
    showSetupError('Erro ao consultar o Supabase: '+(e?.message||String(e)));
  }
}

function showTableSetup(body,sub,status){
  sub.textContent='Tabela não encontrada. Crie ela no Supabase.';
  status.textContent='';
  body.innerHTML=`
    <div class="setup-steps">
      <div class="sstep"><div class="sstep-num">1</div><div>Acesse <strong>supabase.com</strong> e abra seu projeto</div></div>
      <div class="sstep"><div class="sstep-num">2</div><div>Vá em <strong>SQL Editor</strong> → <strong>New query</strong></div></div>
      <div class="sstep"><div class="sstep-num">3</div><div>Cole o SQL abaixo e clique em <strong>Run</strong></div></div>
      <div class="sstep"><div class="sstep-num">4</div><div>Volte aqui e clique em <strong>Pronto, conectar</strong></div></div>
    </div>
    <div class="setup-sql" id="setup-sql-box">${CREATE_SQL}</div>
    <button class="btn-primary" style="margin-bottom:8px;" onclick="copySql()">📋 Copiar SQL</button>
    <button class="btn-primary" id="setup-retry-btn" onclick="retrySetup()">✓ Pronto, conectar</button>`;
}

window.copySql = function(){
  navigator.clipboard.writeText(CREATE_SQL).then(()=>toast('SQL copiado!')).catch(()=>{
    document.getElementById('setup-sql-box').select?.();
  });
};

window.retrySetup = async function(){
  const btn=document.getElementById('setup-retry-btn');
  if(btn){btn.disabled=true;btn.textContent='Verificando...';}
  await initSupabase();
};

function showSetupError(msg){
  const sub=document.getElementById('setup-sub');
  const status=document.getElementById('setup-status');
  const body=document.getElementById('setup-body');
  if(sub) sub.textContent='Problema na conexão';
  if(status){
    status.textContent=msg;
    status.className='setup-status err';
  }
  if(body) body.innerHTML=`
    <button class="btn-primary" onclick="retrySetup()">↻ Tentar novamente</button>
    <button class="btn-primary" style="margin-top:8px;background:#292630;" onclick="continueOffline()">Continuar offline</button>
    <p style="margin-top:12px;font-size:11px;color:var(--muted);">A mensagem acima identifica a falha. Envie uma captura para análise.</p>`;
  setConn('err');
}

window.continueOffline=function(){
  loadLocal();
  document.getElementById('setup-overlay').classList.add('hidden');
  initSwipeDeck(expCat);
  renderExplore();
};

// ===== PROFILE UI =====
document.getElementById('pswitch').addEventListener('click',()=>{
  profile=profile==='ahee'?'mare':'ahee';
  const av=document.getElementById('tav'),nm=document.getElementById('tnm');
  av.className='mav '+(profile==='ahee'?'av-a':'av-m');
  av.textContent=profile==='ahee'?'A':'M';
  nm.className='pname '+(profile==='ahee'?'tc-a':'tc-m');
  nm.textContent=profile;
  renderLibrary();renderProfile();
});

// ===== NAV =====
document.querySelectorAll('.ntab').forEach(tab=>{
  tab.addEventListener('click',()=>{
    document.querySelectorAll('.ntab').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
    tab.classList.add('active');navTab=tab.dataset.s;
    document.getElementById('screen-'+navTab).classList.add('active');
    if(navTab==='library')renderLibrary();
    if(navTab==='profile')renderProfile();
    if(navTab==='explore'&&!showingSearch){
      if(swipeDeck.length===0) initSwipeDeck(expCat);
      renderExplore();
    }
  });
});

// ===== EXPLORE CAT =====
document.getElementById('exp-cat').addEventListener('click',e=>{
  const btn=e.target.closest('[data-cat]');if(!btn)return;
  expCat=btn.dataset.cat;
  document.querySelectorAll('[data-cat]').forEach(b=>b.className=b.dataset.cat===expCat?'cat-btn on':'cat-btn off');
  if(showingSearch){clearSearch();}
  swipeDeck=[];swipeIdx=0;apiPage={movie:1,tv:1,anime:1,game:1};
  initSwipeDeck(expCat);
  renderExplore();
});

// ===== SEARCH =====
document.getElementById('exp-search').addEventListener('input',e=>{
  const q=e.target.value.trim();
  clearTimeout(searchTimer);
  if(!q){clearSearch();renderExplore();return;}
  document.getElementById('exp-spin').style.display='';
  searchTimer=setTimeout(()=>doSearch(q),600);
});

function clearSearch(){
  searchResults=[];showingSearch=false;
  document.getElementById('exp-search').value='';
  document.getElementById('exp-spin').style.display='none';
}

async function doSearch(q){
  const cat=expCat;
  let results=[];
  const fetches=[];
  if(cat==='all'||cat==='movie') fetches.push(searchTMDB(q,'movie',1));
  if(cat==='all'||cat==='tv')    fetches.push(searchTMDB(q,'tv',1));
  if(cat==='all'||cat==='anime') fetches.push(searchJikan(q,1));
  if(cat==='all'||cat==='game')  fetches.push(searchRAWG(q,1));
  const all=await Promise.allSettled(fetches);
  all.forEach(r=>{if(r.status==='fulfilled')results.push(...r.value);});
  // Filtrar títulos adultos dos resultados de busca
  results = results.filter(isSafeTitle);
  document.getElementById('exp-spin').style.display='none';
  searchResults=results;showingSearch=true;
  renderSearchResults();
}

// ===== APIS DE TÍTULOS =====

// TMDB (filmes e séries) - trending popular
async function fetchPopularTMDB(type, page){
  const path = type==='movie' ? '/trending/movie/week' : '/trending/tv/week';
  const url = `https://api.themoviedb.org/3${path}?api_key=${TMDB_KEY}&language=pt-BR&page=${page}`;
  try{
    const r=await fetch(url);const d=await r.json();
    return (d.results||[]).map(m=>tmdbToItem(m,type));
  }catch(e){return [];}
}

function tmdbToItem(m,type){
  const title=m.title||m.name||'';
  const year=parseInt((m.release_date||m.first_air_date||'').slice(0,4))||0;
  const genres=(m.genre_ids||[]).slice(0,3).map(id=>TMDB_G[id]).filter(Boolean);
  return {id:`tmdb_${type}_${m.id}`,catalogId:`tmdb_${type}_${m.id}`,type,title,year,genres,
    syn:m.overview||'',poster:m.poster_path?TMDB_IMG+m.poster_path:'',
    statusAhee:'none',statusMare:'none',reviewAhee:null,reviewMare:null,addedAt:Date.now()};
}

const TMDB_G={28:'Ação',12:'Aventura',16:'Animação',35:'Comédia',80:'Crime',99:'Documentário',18:'Drama',10751:'Família',14:'Fantasia',36:'Histórico',27:'Terror',10402:'Música',9648:'Mistério',10749:'Romance',878:'Ficção científica',53:'Thriller',10752:'Guerra',37:'Faroeste',10759:'Ação e aventura',10762:'Infantil',10765:'Ficção científica e fantasia',10768:'Guerra e política'};

// Busca TMDB por termo
async function searchTMDB(q,type,page=1){
  const path=type==='movie'?'/search/movie':'/search/tv';
  const url=`https://api.themoviedb.org/3${path}?api_key=${TMDB_KEY}&language=pt-BR&query=${encodeURIComponent(q)}&page=${page}`;
  const r=await fetch(url);const d=await r.json();
  return (d.results||[]).slice(0,6).map(m=>tmdbToItem(m,type));
}

// Jikan (animes) - top/popular
async function fetchPopularJikan(page){
  try{
    const r=await fetch(`https://api.jikan.moe/v4/top/anime?page=${page}&sfw=true`);
    const d=await r.json();
    return (d.data||[]).map(m=>({
      id:`jikan_${m.mal_id}`,catalogId:`jikan_${m.mal_id}`,type:'anime',
      title:m.title_english||m.title||'',
      year:m.year||(m.aired?.from?parseInt(m.aired.from.slice(0,4)):0),
      genres:(m.genres||[]).slice(0,3).map(g=>g.name),
      syn:m.synopsis?m.synopsis.replace(/\[Written.*?\]/,'').trim():'',
      poster:m.images?.jpg?.large_image_url||m.images?.jpg?.image_url||'',
      statusAhee:'none',statusMare:'none',reviewAhee:null,reviewMare:null,addedAt:Date.now(),
    }));
  }catch(e){return [];}
}

async function searchJikan(q,page=1){
  try{
    const r=await fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(q)}&limit=6&page=${page}&sfw=true`);
    const d=await r.json();
    return (d.data||[]).map(m=>({
      id:`jikan_${m.mal_id}`,catalogId:`jikan_${m.mal_id}`,type:'anime',
      title:m.title_english||m.title||'',
      year:m.year||(m.aired?.from?parseInt(m.aired.from.slice(0,4)):0),
      genres:(m.genres||[]).slice(0,3).map(g=>g.name),
      syn:m.synopsis?m.synopsis.replace(/\[Written.*?\]/,'').trim():'',
      poster:m.images?.jpg?.large_image_url||m.images?.jpg?.image_url||'',
      statusAhee:'none',statusMare:'none',reviewAhee:null,reviewMare:null,addedAt:Date.now(),
    }));
  }catch(e){return [];}
}

// RAWG (jogos) - popular
async function fetchPopularRAWG(page){
  try{
    const r=await fetch(`https://api.rawg.io/api/games?key=${RAWG_KEY}&page_size=20&page=${page}&ordering=-rating`);
    const d=await r.json();
    return (d.results||[]).map(m=>({
      id:`rawg_${m.id}`,catalogId:`rawg_${m.id}`,type:'game',
      title:m.name||'',
      year:m.released?parseInt(m.released.slice(0,4)):0,
      genres:(m.genres||[]).slice(0,3).map(g=>g.name),
      syn:'',poster:m.background_image||'',
      statusAhee:'none',statusMare:'none',reviewAhee:null,reviewMare:null,addedAt:Date.now(),
    }));
  }catch(e){return [];}
}

async function searchRAWG(q,page=1){
  try{
    const r=await fetch(`https://api.rawg.io/api/games?search=${encodeURIComponent(q)}&key=${RAWG_KEY}&page_size=6&page=${page}&search_precise=true`);
    const d=await r.json();
    return (d.results||[]).map(m=>({
      id:`rawg_${m.id}`,catalogId:`rawg_${m.id}`,type:'game',
      title:m.name||'',
      year:m.released?parseInt(m.released.slice(0,4)):0,
      genres:(m.genres||[]).slice(0,3).map(g=>g.name),
      syn:'',poster:m.background_image||'',
      statusAhee:'none',statusMare:'none',reviewAhee:null,reviewMare:null,addedAt:Date.now(),
    }));
  }catch(e){return [];}
}

// ===== MODAL STATUS RÁPIDO (busca) =====
window.openStatusModal=function(item){
  if(typeof item==='string')try{item=JSON.parse(item);}catch(e){return;}
  swipePending=item;
  document.getElementById('sm-ttl').textContent=item.title;
  document.getElementById('sm-yr').textContent=tl(item.type)+(item.year?' · '+item.year:'');
  const img=document.getElementById('sm-poster');
  if(item.poster){img.src=item.poster;img.style.display='';}else{img.style.display='none';}
  const g=item.type==='game';
  const btns=[
    g?{cl:'sm-want',ic:'🎯',lb:'Pretendo jogar',v:'want'}:{cl:'sm-want',ic:'♡',lb:'Quero assistir',v:'want'},
    item.type!=='movie'?(g?{cl:'sm-doing',ic:'▶',lb:'Jogando',v:'doing'}:{cl:'sm-doing',ic:'▶',lb:'Assistindo',v:'doing'}):null,
    g?{cl:'sm-done',ic:'🏆',lb:'Já joguei',v:'done'}:{cl:'sm-done',ic:'✓',lb:'Já assisti',v:'done'},
    {cl:'sm-pass',ic:'✕',lb:'Passar',v:'pass'},
  ].filter(Boolean);
  document.getElementById('sm-btns').innerHTML=btns.map(b=>`<button class="sm-btn ${b.cl}" onclick="chooseStatus('${b.v}')">${b.ic} ${b.lb}</button>`).join('');
  document.getElementById('status-modal').classList.add('open');
};

window.chooseStatus=async function(status){
  document.getElementById('status-modal').classList.remove('open');
  if(!swipePending||status==='pass'){swipePending=null;return;}
  const item={...swipePending};
  swipePending=null;
  item.statusAhee=item.statusAhee||'none';
  item.statusMare=item.statusMare||'none';
  if(profile==='ahee') item.statusAhee=status;
  else item.statusMare=status;

  const existing=lib.find(i=>i.catalogId===item.catalogId);
  if(existing){
    if(profile==='ahee') existing.statusAhee=status;
    else existing.statusMare=status;
    await saveItem(existing);
    toast(`Status de "${existing.title}" atualizado! ${emoSt(status,existing.type)}`);
  }else{
    lib.unshift(item);
    await saveItem(item);
    toast(`"${item.title}" adicionado! ${emoSt(status,item.type)}`);
  }
  renderLibrary();
  renderProfile();
  renderSearchResults();
};

document.getElementById('status-modal').addEventListener('click',e=>{if(e.target===document.getElementById('status-modal')){document.getElementById('status-modal').classList.remove('open');swipePending=null;}});

// ===== SWIPE DECK (Tinder-style 4 direções) =====

async function initSwipeDeck(cat){
  if(isLoadingMore) return;
  swipeDeck=[];swipeIdx=0;
  apiPage={movie:1,tv:1,anime:1,game:1};

  // Carrega built-in imediatamente (síncrono) para não travar
  const built = BUILTIN.filter(b=>{
    if(cat!=='all' && b.type!==cat) return false;
    return true;
  });
  swipeDeck.push(...built);
  renderExplore();

  // Depois tenta enriquecer com APIs em segundo plano (não bloqueia)
  loadMoreTitles(cat);
}

async function loadMoreTitles(cat){
  if(isLoadingMore) return;
  isLoadingMore=true;

  const cats = cat==='all' ? ['movie','tv','anime','game'] : [cat];
  const fetched=[];

  // Timeout de 8s para não travar se as APIs não responderem
  const timeout = ms => new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')), ms));

  for(const c of cats){
    let batch=[];
    try{
      if(c==='movie') batch=await Promise.race([fetchPopularTMDB('movie', apiPage.movie++), timeout(8000)]);
      if(c==='tv')    batch=await Promise.race([fetchPopularTMDB('tv', apiPage.tv++), timeout(8000)]);
      if(c==='anime') batch=await Promise.race([fetchPopularJikan(apiPage.anime++), timeout(8000)]);
      if(c==='game')  batch=await Promise.race([fetchPopularRAWG(apiPage.game++), timeout(8000)]);
    }catch(e){ batch=[]; }
    fetched.push(...batch);
  }

  // Se as APIs não responderam, usa o catálogo built-in como fallback
  let novos;
  if(fetched.length===0){
    console.log('[DEBUG] APIs vazias, usando built-in');
    const built = BUILTIN.filter(b=>{
      if(cat!=='all' && b.type!==cat) return false;
      return isSafeTitle(b);
    });
    novos=built;
    console.log('[DEBUG] built-in filtrados:', novos.length);
  } else {
    const libIds=new Set(lib.map(i=>i.catalogId));
    novos=fetched.filter(i=>!libIds.has(i.catalogId) && isSafeTitle(i));
  }
  swipeDeck.push(...novos);
  isLoadingMore=false;
}

function renderExplore(){
  const c=document.getElementById('explore-content');
  if(showingSearch){renderSearchResults();return;}

  // Carrega mais se chegou perto do fim
  if(swipeIdx >= swipeDeck.length - 3){
    loadMoreTitles(expCat);
  }

  if(swipeDeck.length===0){
    c.innerHTML=`<div class="empty-state"><div class="be">🎲</div><h3>Carregando catálogo...</h3><p>Aguarde enquanto buscamos títulos.</p></div>`;
    return;
  }

  renderSwipeCard(c);
}

function renderSwipeCard(c){
  if(swipeIdx>=swipeDeck.length){
    c.innerHTML=`<div class="empty-state"><div class="be">✨</div><h3>Catálogo esgotado por enquanto!</h3><p>Tente outra categoria ou adicione manualmente.</p></div>`;
    return;
  }

  const item=swipeDeck[swipeIdx];
  const type=item.type;const g=type==='game';
  const remaining=Math.max(0,swipeDeck.length-swipeIdx-1);

  // Cartões fantasma atrás (efeito pilha)
  const stackHTML=[];
  for(let i=1;i<=2 && swipeIdx+i<swipeDeck.length;i++){
    const bg=swipeDeck[swipeIdx+i];
    stackHTML.push(`<div class="cb cb${i===1?'2':'1'}" style="z-index:${10-i};">
      <div class="card-poster ${bg.poster?'':tbg(bg.type)}" style="${bg.poster?`background-image:url('${bg.poster}');background-size:cover;background-position:center;`:''}"></div>
    </div>`);
  }

  const ps=item.poster?`background-image:url('${item.poster}');background-size:cover;background-position:center;`:'';
  const pc=item.poster?'':tbg(type);

  c.innerHTML=`
    <div class="stack-wrap">
      <div class="card-stack" style="position:relative;">
        ${stackHTML.join('')}
        <div class="swipe-card" id="sc" style="z-index:20;">
          <div class="card-poster ${pc}" style="${ps}"></div>
          <div class="swipe-dir up" id="dir-up">${SWIPE_ACTIONS.up.icon}</div>
          <div class="swipe-dir right" id="dir-right">${SWIPE_ACTIONS.right.icon}</div>
          <div class="swipe-dir down" id="dir-down">${SWIPE_ACTIONS.down.icon}</div>
          <div class="swipe-dir left" id="dir-left">${SWIPE_ACTIONS.left.icon}</div>
          <div class="card-gradient"></div>
          <div class="card-info">
            <div class="ctb ${tbc(type)}">${tl(type)}</div>
            <div class="card-title">${item.title}</div>
            <div class="card-meta">${item.year||''}${(item.genres||[])[0]?' · '+item.genres[0]:''}</div>
            <div class="card-genres">${(item.genres||[]).slice(0,3).map(g=>`<span class="gchip">${g}</span>`).join('')}</div>
            <div class="card-synopsis">${item.syn||''}</div>
          </div>
        </div>
      </div>
      <div class="swipe-hints">
        <div class="hint up">${SWIPE_ACTIONS.up.label}</div>
        <div class="hint right">${SWIPE_ACTIONS.right.label}</div>
        <div class="hint down">${SWIPE_ACTIONS.down.label}</div>
        <div class="hint left">${SWIPE_ACTIONS.left.label}</div>
      </div>
      <div class="swipe-counter">${remaining} título${remaining!==1?'s':''} restante${remaining!==1?'s':''}</div>
    </div>
  `;

  setupSwipe4Way(item,c);
}

function setupSwipe4Way(item,c){
  const card=document.getElementById('sc');
  const dirs={up:document.getElementById('dir-up'),right:document.getElementById('dir-right'),down:document.getElementById('dir-down'),left:document.getElementById('dir-left')};
  const hints={up:document.querySelector('.swipe-hints .hint.up'),right:document.querySelector('.swipe-hints .hint.right'),down:document.querySelector('.swipe-hints .hint.down'),left:document.querySelector('.swipe-hints .hint.left')};

  if(!card)return;

  // Atalhos de teclado
  document.removeEventListener('keydown',window._rgKeydown);
  window._rgKeydown=e=>{
    if(e.key==='ArrowRight') handleSwipe(item,c,'right');
    else if(e.key==='ArrowLeft') handleSwipe(item,c,'left');
    else if(e.key==='ArrowUp') handleSwipe(item,c,'up');
    else if(e.key==='ArrowDown') handleSwipe(item,c,'down');
  };
  document.addEventListener('keydown',window._rgKeydown);

  let sx=0,sy=0,cx=0,cy=0,drag=false,startTime=0;
  function onS(x,y){sx=x;sy=y;cx=0;cy=0;drag=true;startTime=Date.now();card.style.transition='none';Object.values(dirs).forEach(d=>d.style.opacity='0.45');}
  function onM(x,y){if(!drag)return;cx=x-sx;cy=y-sy;
    const rot=cx*0.1;
    card.style.transform=`translate(${cx}px,${cy}px) rotate(${rot}deg)`;

    // Mostrar seta na direção do arrasto com intensidade proporcional
    const dist=Math.sqrt(cx*cx+cy*cy);
    const intensity=Math.min(dist/120,1);

    Object.values(dirs).forEach(d=>d.style.opacity='0');
    if(cx>40){dirs.right.style.opacity=intensity;dirs.right.style.color=SWIPE_ACTIONS.right.color;}
    else if(cx<-40){dirs.left.style.opacity=intensity;dirs.left.style.color=SWIPE_ACTIONS.left.color;}
    if(cy<-40){dirs.up.style.opacity=intensity;dirs.up.style.color=SWIPE_ACTIONS.up.color;}
    else if(cy>40){dirs.down.style.opacity=intensity;dirs.down.style.color=SWIPE_ACTIONS.down.color;}

    // Dicas laterais
    Object.values(hints).forEach(h=>h.style.opacity='0');
    if(cx>40) hints.right.style.opacity=intensity;
    else if(cx<-40) hints.left.style.opacity=intensity;
    if(cy<-40) hints.up.style.opacity=intensity;
    else if(cy>40) hints.down.style.opacity=intensity;
  }
  function onE(){
    if(!drag)return;drag=false;
    card.style.transition='';
    Object.values(dirs).forEach(d=>d.style.opacity='0.45');
    Object.values(hints).forEach(h=>h.style.opacity='0.45');

    const dist=Math.sqrt(cx*cx+cy*cy);
    const elapsed=Date.now()-startTime;
    const fastSwipe=elapsed<300 && dist>60;

    let dir=null;
    if(dist>100 || fastSwipe){
      if(Math.abs(cx)>Math.abs(cy)){
        dir=cx>0?'right':'left';
      }else{
        dir=cy<0?'up':'down';
      }
    }

    if(dir){
      handleSwipe(item,c,dir);
    }else{
      card.style.transform='';
    }
  }

  card.addEventListener('mousedown',e=>onS(e.clientX,e.clientY));
  window.addEventListener('mousemove',e=>{if(drag)onM(e.clientX,e.clientY);});
  window.addEventListener('mouseup',onE);
  card.addEventListener('touchstart',e=>onS(e.touches[0].clientX,e.touches[0].clientY),{passive:true});
  card.addEventListener('touchmove',e=>onM(e.touches[0].clientX,e.touches[0].clientY),{passive:true});
  card.addEventListener('touchend',onE);
}

async function handleSwipe(item,c,dir){
  const card=document.getElementById('sc');
  const action=SWIPE_ACTIONS[dir];
  if(!action)return;

  // Animação de saída na direção
  if(card){
    card.style.transition='transform .35s ease,opacity .25s ease';
    let tx=0,ty=0,rot=action.deg;
    if(dir==='right'){tx=700;}
    if(dir==='left'){tx=-700;}
    if(dir==='up'){ty=-700;rot=-25;}
    if(dir==='down'){ty=700;rot=25;}
    card.style.transform=`translate(${tx}px,${ty}px) rotate(${rot}deg)`;
    card.style.opacity='0';
  }

  // Aplicar status após animação
  setTimeout(async()=>{
    if(card)card.style.transform='';card&&(card.style.opacity='1');

    const status=action.v;
    const existing=lib.find(i=>i.catalogId===item.catalogId);
    if(existing){
      if(profile==='ahee') existing.statusAhee=status;
      else existing.statusMare=status;
      await saveItem(existing);
      toast(`"${existing.title}" → ${action.label}!`);
    }else{
      const novo={
        id:item.id,catalogId:item.catalogId,type:item.type,title:item.title,year:item.year,
        genres:item.genres||[],syn:item.syn||'',poster:item.poster||'',
        statusAhee:profile==='ahee'?status:'none',
        statusMare:profile==='mare'?status:'none',
        reviewAhee:null,reviewMare:null,addedAt:Date.now(),
      };
      lib.unshift(novo);
      await saveItem(novo);
      toast(`"${novo.title}" adicionado → ${action.label}!`);
    }

    swipeIdx++;
    renderLibrary();
    renderProfile();
    renderExplore();
  },350);
}

// ===== RENDER SEARCH RESULTS (busca textual) =====
function renderSearchResults(){
  const c=document.getElementById('explore-content');
  if(!searchResults.length){
    c.innerHTML=`<div class="empty-state"><div class="be">🔍</div><h3>Sem resultados</h3><p>Nenhum título encontrado. Tente outro termo ou adicione manualmente.</p><button class="ebtn" onclick="clearSearch();renderExplore();">← Voltar ao explorar</button></div>`;
    return;
  }
  const libIds=new Set(lib.map(i=>i.catalogId));
  c.innerHTML=`<div class="search-results" style="align-self:stretch;">${
    searchResults.map(item=>{
      const inLib=libIds.has(item.catalogId);
      const safe=JSON.stringify(item).replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      return `<div class="sr-item">
        ${item.poster?`<img class="sr-poster" src="${item.poster}" onerror="this.className='sr-poster ${tbg(item.type)}';">`:`<div class="sr-poster ${tbg(item.type)}"></div>`}
        <div class="sr-info">
          <div class="sr-title">${item.title}</div>
          <div class="sr-meta">${tl(item.type)}${item.year?' · '+item.year:''}</div>
        </div>
        ${inLib?`<span class="sr-inlib">✓ Na lista</span>`:`<button class="sr-add" onclick='openStatusModal(${safe})'>+ Add</button>`}
      </div>`;
    }).join('')
  }</div>`;
}

// ===== BUILTIN CATALOG (fallback / seed) =====
const BUILTIN=[
  {id:'b1',type:'movie',title:'Dune: Part Two',year:2024,genres:['Ficção científica','Épico'],syn:'Paul Atreides se une a Chani e aos Fremen enquanto tece um caminho de vingança.',poster:'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg'},
  {id:'b2',type:'movie',title:'Oppenheimer',year:2023,genres:['Drama','Histórico'],syn:'A história de J. Robert Oppenheimer e do desenvolvimento da primeira bomba atômica.',poster:'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg'},
  {id:'b3',type:'movie',title:'Alien: Romulus',year:2024,genres:['Terror','Ficção científica'],syn:'Um grupo de jovens colonizadores do espaço enfrenta alienígenas numa estação abandonada.',poster:'https://image.tmdb.org/t/p/w500/b33nnKl1GSFbao4l3fZDDqsMx0F.jpg'},
  {id:'b4',type:'movie',title:'Poor Things',year:2023,genres:['Fantasia','Romance'],syn:'A história incrível da jovem Bella Baxter, trazida de volta à vida por um excêntrico cientista.',poster:'https://image.tmdb.org/t/p/w500/kCGlIMHnOm8JPXIChildqAaBkqL3.jpg'},
  {id:'b5',type:'movie',title:'Dune: Part One',year:2021,genres:['Ficção científica','Épico'],syn:'Paul Atreides viaja ao planeta mais perigoso do universo.',poster:'https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV24BE9xo9bo.jpg'},
  {id:'b6',type:'movie',title:'Everything Everywhere All at Once',year:2022,genres:['Ficção científica','Ação'],syn:'Uma mulher descobre que pode salvar o multiverso viajando por universos alternativos.',poster:'https://image.tmdb.org/t/p/w500/w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg'},
  {id:'b7',type:'movie',title:'Interstellar',year:2014,genres:['Ficção científica','Drama'],syn:'Exploradores usam um buraco de minhoca para superar as limitações das viagens espaciais.',poster:'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'},
  {id:'b8',type:'movie',title:'The Batman',year:2022,genres:['Ação','Crime'],syn:'Batman luta para desvendar um psicopata serial enquanto descobre pistas sobre a corrupção em Gotham.',poster:'https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg'},
  {id:'b9',type:'tv',title:'The Last of Us',year:2023,genres:['Drama','Terror'],syn:'Joel é contratado para contrabandear Ellie para fora de uma zona de quarentena opressiva.',poster:'https://image.tmdb.org/t/p/w500/uKvVjHNqB5VmOrdxqAt2F7J78ED.jpg'},
  {id:'b10',type:'tv',title:'Shogun',year:2024,genres:['Drama','Histórico'],syn:'Um lord japonês aliado a um navegador inglês busca reconquistar o controle de um país turbulento.',poster:'https://image.tmdb.org/t/p/w500/7O4iVfOMQmdCSPLMNcCpldjLgDD.jpg'},
  {id:'b11',type:'tv',title:'The Bear',year:2022,genres:['Drama','Comédia'],syn:'Um jovem chef retorna para administrar o sanduíche de família de seu irmão falecido.',poster:'https://image.tmdb.org/t/p/w500/sHm0NSmfvlULNHmhc6DqaRTEBzD.jpg'},
  {id:'b12',type:'tv',title:'Severance',year:2022,genres:['Ficção científica','Thriller'],syn:'Trabalhadores da Lumon Industries têm memórias cirurgicamente divididas entre vidas pessoais e profissionais.',poster:'https://image.tmdb.org/t/p/w500/gJCYMNFgrk7CFMjCpeDHZKYpJLH.jpg'},
  {id:'b13',type:'tv',title:'Dark',year:2017,genres:['Ficção científica','Mistério'],syn:'Quatro famílias interconectadas numa cidade onde um desaparecimento expõe segredos de tempos sobrepostos.',poster:'https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg'},
  {id:'b14',type:'tv',title:'House of the Dragon',year:2022,genres:['Fantasia','Drama'],syn:'A história da Casa Targaryen e da guerra civil conhecida como Dança dos Dragões.',poster:'https://image.tmdb.org/t/p/w500/t9XkeE7HzOsdQcDDDapDYh8Rrmt.jpg'},
  {id:'b15',type:'anime',title:'Attack on Titan',year:2013,genres:['Ação','Dark fantasy'],syn:'Eren Yeager jura se vingar dos Titãs que destruíram sua cidade cercada por enormes muralhas.',poster:'https://cdn.myanimelist.net/images/anime/10/47347l.jpg'},
  {id:'b16',type:'anime',title:'Demon Slayer',year:2019,genres:['Ação','Histórico'],syn:'Tanjiro Kamado embarca numa jornada para tornar-se um Demon Slayer depois que sua família é massacrada.',poster:'https://cdn.myanimelist.net/images/anime/1286/99889l.jpg'},
  {id:'b17',type:'anime',title:'Solo Leveling',year:2024,genres:['Ação','Fantasia'],syn:'Sung Jinwoo, o caçador mais fraco, obtém um sistema misterioso após sobreviver a uma masmorra dupla.',poster:'https://cdn.myanimelist.net/images/anime/1823/138179l.jpg'},
  {id:'b18',type:'anime',title:'Jujutsu Kaisen',year:2020,genres:['Ação','Dark fantasy'],syn:'Yuji Itadori engole um dedo amaldiçoado e deve ingressar no mundo do Jujutsu.',poster:'https://cdn.myanimelist.net/images/anime/1171/109222l.jpg'},
  {id:'b19',type:'anime',title:'Chainsaw Man',year:2022,genres:['Ação','Dark fantasy'],syn:'Denji, um jovem endividado, se funde com seu cão Pochita e se torna o Homem-Motosserra.',poster:'https://cdn.myanimelist.net/images/anime/1806/126216l.jpg'},
  {id:'b20',type:'anime',title:'Vinland Saga',year:2019,genres:['Ação','Histórico'],syn:'Thorfinn embarca numa jornada de vingança após seu pai ser assassinado por um mercenário viking.',poster:'https://cdn.myanimelist.net/images/anime/1500/103005l.jpg'},
  {id:'b21',type:'anime',title:'Bocchi the Rock',year:2022,genres:['Comédia','Música'],syn:'Hitori Goto é uma garota solitária que sonha em se conectar com as pessoas através da guitarra.',poster:'https://cdn.myanimelist.net/images/anime/1375/127228l.jpg'},
  {id:'b22',type:'game',title:'Elden Ring',year:2022,genres:['RPG de ação','Soulslike'],syn:'Percorre as Terras Intermédias em busca de poder para se tornar o Lorde Anciã.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/1245620/library_600x900.jpg'},
  {id:'b23',type:'game',title:'Hollow Knight',year:2017,genres:['Metroidvania','Aventura'],syn:'Explore um vasto reino subterrâneo de bugs e bestas num mundo profundo e obscuro.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/367520/library_600x900.jpg'},
  {id:'b24',type:'game',title:'Hades',year:2020,genres:['Roguelite','RPG de ação'],syn:'Desafie o deus do mundo subterrâneo enquanto tenta escapar da morte.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/1145360/library_600x900.jpg'},
  {id:'b25',type:'game',title:'Minecraft',year:2011,genres:['Sandbox','Sobrevivência'],syn:'Construa qualquer coisa, explore mundos infinitos e sobreviva à noite cheia de monstros.',poster:'https://www.minecraft.net/content/dam/games/minecraft/key-art/mc-og-1200x628.jpg'},
  {id:'b26',type:'game',title:"Baldur's Gate 3",year:2023,genres:['RPG','Fantasia'],syn:'Reúna sua tropa e retorne às Terras Esquecidas em uma história de companheirismo e traição.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/1086940/library_600x900.jpg'},
  {id:'b27',type:'game',title:'God of War Ragnarök',year:2022,genres:['Ação','Mitologia'],syn:'Kratos e Atreus enfrentam o Ragnarök enquanto viajam pelos Nove Reinos.',poster:'https://image.api.playstation.com/vulcan/ap/rnd/202207/1210/4xJ8XB3bi888QTLZYdl7Oi0s.png'},
  {id:'b28',type:'game',title:'Stardew Valley',year:2016,genres:['Simulação','Fazenda'],syn:'Você herdou a velha fazenda do seu avô. Comece uma nova vida no campo.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/413150/library_600x900.jpg'},
  {id:'b29',type:'game',title:'Celeste',year:2018,genres:['Plataforma','Indie'],syn:'Ajude Madeline a sobreviver à sua jornada interior enquanto sobe a Montanha Celeste.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/504230/library_600x900.jpg'},
  {id:'b30',type:'game',title:'Cyberpunk 2077',year:2020,genres:['RPG de ação','Ficção científica'],syn:'Você é V, um mercenário à beira da morte que implanta um chip de consciência experimental.',poster:'https://cdn.akamai.steamstatic.com/steam/apps/1091500/library_600x900.jpg'},
];

// ===== LIBRARY =====
document.getElementById('lib-cat').addEventListener('click',e=>{
  const btn=e.target.closest('[data-lc]');if(!btn)return;
  libCat=btn.dataset.lc;
  document.querySelectorAll('[data-lc]').forEach(b=>b.className=b.dataset.lc===libCat?'cat-btn on':'cat-btn off');
  renderLibrary();
});
document.getElementById('lib-search').addEventListener('input',e=>{libSearch=e.target.value;renderLibrary();});

// Status labels amigáveis por tipo
const STATUS_LABELS={
  movie:{done:'Já assisti',want:'Quero assistir',doing:'Assistindo',dropped:'Abandonei'},
  tv:{done:'Já assisti',want:'Quero assistir',doing:'Assistindo',dropped:'Abandonei'},
  anime:{done:'Já assisti',want:'Quero assistir',doing:'Assistindo',dropped:'Abandonei'},
  game:{done:'Já joguei',want:'Pretendo jogar',doing:'Jogando',dropped:'Abandonei'},
};
const STATUS_ICONS={done:'✓',want:'♡',doing:'▶',dropped:'✕'};

function renderLibrary(){
  const c=document.getElementById('library-content');
  let items=[...lib];

  // Filtro por categoria: 'anime' inclui type anime OU itens detectados como anime (gênero Animação/Anime)
  if(libCat!=='all'){
    if(libCat==='anime'){
      items=items.filter(i=>i.type==='anime' || isAnimeItem(i));
    } else {
      // Para séries/filmes/jogos, EXCLUIR itens que são animes
      items=items.filter(i=>i.type===libCat && !isAnimeItem(i));
    }
  }
  const q=libSearch.toLowerCase();
  if(q)items=items.filter(i=>(i.title||'').toLowerCase().includes(q));
  if(!items.length){
    c.innerHTML=`<div class="empty-state" style="min-height:200px;"><div class="be">📚</div><p>${q?`Sem resultados para "${libSearch}"`:'Nenhum título ainda.<br>Use <strong>Explorar</strong> para começar!'}</p></div>`;
    return;
  }

  const p=profile;
  const other=p==='ahee'?'mare':'ahee';

  // As 8 seções que o usuário pediu, nesta ordem
  // Séries e Filmes NÃO incluem animes (animes vão só para a aba Animes)
  const sections=[
    {type:'tv',    st:'done', label:'📺 Séries assistidas',      cls:'lib-sh done'},
    {type:'tv',    st:'want', label:'📺 Séries que quero assistir',cls:'lib-sh want'},
    {type:'movie', st:'done', label:'🎬 Filmes assistidos',        cls:'lib-sh done'},
    {type:'movie', st:'want', label:'🎬 Filmes que quero assistir',cls:'lib-sh want'},
    {type:'game',  st:'done', label:'🎮 Jogos já jogados',         cls:'lib-sh done'},
    {type:'game',  st:'want', label:'🎮 Jogos que quero jogar',    cls:'lib-sh want'},
    {type:'anime', st:'done', label:'⛩ Animes assistidos',         cls:'lib-sh done'},
    {type:'anime', st:'want', label:'⛩ Animes que quero assistir',cls:'lib-sh want'},
  ];

  let html='';
  sections.forEach(sec=>{
    // Para seções de anime, usar isAnimeItem. Para tv/movie/game, excluir animes.
    const typeMatch = sec.type==='anime'
      ? (i)=>i.type==='anime' || isAnimeItem(i)
      : (i)=>i.type===sec.type && !isAnimeItem(i);
    const stItems=items.filter(i=>typeMatch(i) && (p==='ahee'?i.statusAhee:i.statusMare)===sec.st);
    if(!stItems.length)return;
    html+=`<div class="lib-section"><div class="${sec.cls}">${sec.label} <span style="font-weight:400;opacity:.7;">(${stItems.length})</span></div><div class="poster-grid">`;
    stItems.forEach(item=>{
      const aS=item.statusAhee,mS=item.statusMare;
      const ps=item.poster?`background-image:url('${item.poster}');background-size:cover;background-position:center;`:'';
      const pc=item.poster?'':tbg(item.type);
      const bA=aS&&aS!=='none'?`<span class="${sBC('ahee',aS)}">${sBT('ahee',aS,item.type)}</span>`:'';
      const bM=mS&&mS!=='none'?`<span class="${sBC('mare',mS)}">${sBT('mare',mS,item.type)}</span>`:'';
      // Indicio do outro usuário no canto superior esquerdo
      const otherIcon=(p==='ahee'?mS:aS)&&(p==='ahee'?mS:aS)!=='none'?`<div style="position:absolute;top:6px;left:6px;width:16px;height:16px;border-radius:50%;background:rgba(0,0,0,.75);border:1px solid var(--green);display:flex;align-items:center;justify-content:center;font-size:7px;">${emoSt(p==='ahee'?mS:aS,item.type)}</div>`:'';
      html+=`<div class="poster-card" onclick="openDetail('${iid(item)}')">
        <div class="poster-fallback ${pc}" style="${ps}">${!item.poster?`<div class="pft">${item.title}</div>`:''}</div>
        ${item.poster?`<img class="poster-img" src="${item.poster}" alt="" loading="lazy" onerror="this.style.display='none'">`:``}
        <div class="poster-badges">${bA}${bM}</div>
        ${otherIcon}
      </div>`;
    });
    html+='</div></div>';
  });

  if(!html){
    c.innerHTML=`<div class="empty-state" style="min-height:200px;"><div class="be">📭</div><p>Nenhum título nas listas "Já vi/joguei" ou "Quero ver" ainda.</p></div>`;
    return;
  }
  c.innerHTML=html;
}

// ===== PROFILE =====
document.getElementById('profile-sel').addEventListener('click',e=>{
  const btn=e.target.closest('[data-pp]');if(!btn)return;
  profPage=btn.dataset.pp;
  document.querySelectorAll('[data-pp]').forEach(b=>b.className='psb '+(b.dataset.pp===profPage?(profPage==='ahee'?'ac-a':'ac-m'):''));
  renderProfile();
});
document.getElementById('ptabs').addEventListener('click',e=>{
  const tab=e.target.closest('[data-pt]');if(!tab)return;
  profTab=tab.dataset.pt;
  document.querySelectorAll('[data-pt]').forEach(t=>t.classList.toggle('active',t.dataset.pt===profTab));
  renderProfile();
});

function renderProfile(){
  const p=profPage;
  const other=p==='ahee'?'mare':'ahee';
  const counts={done:0,doing:0,want:0,dropped:0};
  lib.forEach(i=>{const st=p==='ahee'?i.statusAhee:i.statusMare;if(counts[st]!==undefined)counts[st]++;});
  // Conta também o que o outro já assistiu (para o indicio compartilhado)
  const otherDone=lib.filter(i=>(p==='ahee'?i.statusMare:i.statusAhee)==='done').length;
  document.getElementById('p-header').innerHTML=`<div class="p-header">
    <div class="pav-big ${p==='ahee'?'av-a':'av-m'}">${p==='ahee'?'A':'M'}</div>
    <div class="pid"><h3>${p}</h3><p>biblioteca pessoal</p>
      <div class="pstats">
        <div class="pstat"><strong>${counts.done}</strong> finalizados</div>
        <div class="pstat"><strong>${counts.doing}</strong> em andamento</div>
        <div class="pstat"><strong>${counts.want}</strong> na lista</div>
        ${otherDone>0?`<div class="pstat shared" style="color:#C9A8F5;"><strong>${otherDone}</strong> ${other} também assistiu/jogou</div>`:''}
      </div>
    </div>
  </div>`;
  document.querySelectorAll('[data-pt]').forEach(tab=>{
    const pt=tab.dataset.pt;
    const cnt=pt==='all'?lib.filter(i=>{const st=p==='ahee'?i.statusAhee:i.statusMare;return st&&st!=='none';}).length:lib.filter(i=>(p==='ahee'?i.statusAhee:i.statusMare)===pt).length;
    const ex=tab.querySelector('.ptab-cnt');if(ex)ex.remove();
    if(cnt>0)tab.insertAdjacentHTML('beforeend',`<span class="ptab-cnt">${cnt}</span>`);
  });
  const items=lib.filter(i=>{const st=p==='ahee'?i.statusAhee:i.statusMare;return profTab==='all'?(st&&st!=='none'):st===profTab;});
  const c=document.getElementById('profile-content');
  if(!items.length){c.innerHTML=`<div class="empty-state" style="min-height:140px;"><div class="be">📭</div><p>Nenhum título nesta lista ainda.</p></div>`;return;}
  c.innerHTML=`<div class="lib-section"><div class="poster-grid">${items.map(item=>{
    const st=p==='ahee'?item.statusAhee:item.statusMare;
    const otherSt=p==='ahee'?item.statusMare:item.statusAhee;
    const rv=p==='ahee'?item.reviewAhee:item.reviewMare;
    const ps=item.poster?`background-image:url('${item.poster}');background-size:cover;background-position:center;`:'';
    const pc=item.poster?'':tbg(item.type);
    const rvIcon=rv==='like'?'👍':rv==='dislike'?'👎':'';
    // Indicio do outro usuário no canto superior direito
    const otherIcon=otherSt&&otherSt!=='none'?`<div style="position:absolute;top:5px;left:5px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,.75);border:1px solid var(--green);display:flex;align-items:center;justify-content:center;font-size:8px;">${emoSt(otherSt,item.type)}</div>`:'';
    return `<div class="poster-card" onclick="openDetail('${iid(item)}')">
      <div class="poster-fallback ${pc}" style="${ps}">${!item.poster?`<div class="pft">${item.title}</div>`:''}</div>
      ${item.poster?`<img class="poster-img" src="${item.poster}" alt="" loading="lazy" onerror="this.style.display='none'">`:``}
      <div class="poster-badges"><span class="${sBC(p,st)}">${sBT(p,st,item.type)}</span></div>
      ${rvIcon?`<div style="position:absolute;top:5px;right:5px;width:18px;height:18px;border-radius:50%;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;font-size:9px;">${rvIcon}</div>`:''}
      ${otherIcon}
    </div>`;
  }).join('')}</div></div>`;
}

// ===== DETAIL =====
window.openDetail=function(itemId){
  openItem=lib.find(i=>iid(i)===itemId);if(!openItem)return;
  const item=openItem;
  const banner=document.getElementById('d-banner');
  banner.querySelectorAll('img,.d-bg').forEach(el=>el.remove());
  if(item.poster){const img=document.createElement('img');img.src=item.poster;img.onerror=()=>img.remove();banner.insertBefore(img,banner.firstChild);}
  else{const bg=document.createElement('div');bg.className=`d-bg ${tbg(item.type)}`;bg.textContent=TICON[item.type]||'🎬';banner.insertBefore(bg,banner.firstChild);}
  document.getElementById('d-badge').innerHTML=`<span class="ctb ${tbc(item.type)}">${tl(item.type)}</span>`;
  document.getElementById('d-title').textContent=item.title;
  document.getElementById('d-meta').textContent=[item.year,(item.genres||[])[0]].filter(Boolean).join(' · ');
  document.getElementById('d-genres').innerHTML=(item.genres||[]).map(g=>`<span class="gchip">${g}</span>`).join('');
  document.getElementById('d-synopsis').textContent=item.syn||item.synopsis||'';
  const opts=sopts(item.type);
  ['ahee','mare'].forEach(p=>{
    const sel=document.getElementById(`ds-${p}`);
    sel.innerHTML=opts.map(o=>`<option value="${o.v}">${o.l}</option>`).join('');
    sel.value=item[`status${cap(p)}`]||'none';
    sel.onchange=async()=>{
      item[`status${cap(p)}`]=sel.value;
      await saveItem(item);
      renderLibrary();
      if(navTab==='profile')renderProfile();
    };
  });
  ['ahee','mare'].forEach(p=>{
    const key=`review${cap(p)}`;
    const lBtn=document.getElementById(`rl-${p[0]}`),dBtn=document.getElementById(`rd-${p[0]}`);
    function upd(){lBtn.className='rbtn rlike'+(item[key]==='like'?' on':'');dBtn.className='rbtn rdis'+(item[key]==='dislike'?' on':'');}
    upd();
    lBtn.onclick=async()=>{item[key]=item[key]==='like'?null:'like';await saveItem(item);upd();};
    dBtn.onclick=async()=>{item[key]=item[key]==='dislike'?null:'dislike';await saveItem(item);upd();};
  });
  document.getElementById('detail-modal').classList.add('open');
};
document.getElementById('d-close').addEventListener('click',()=>{document.getElementById('detail-modal').classList.remove('open');openItem=null;});
document.getElementById('detail-modal').addEventListener('click',e=>{if(e.target===document.getElementById('detail-modal'))document.getElementById('detail-modal').classList.remove('open');});
document.getElementById('d-del').addEventListener('click',()=>{
  if(!openItem)return;
  showConfirm(`Remover "${openItem.title}" da biblioteca?`, async()=>{
    const id=iid(openItem);
    lib=lib.filter(i=>iid(i)!==id);
    if(sb){
      try{
        const{error}=await sb.from('library').delete().eq('id',id);
        if(error)console.error('delete error',error);
      }catch(e){console.error(e);}
    }
    localSave();
    document.getElementById('detail-modal').classList.remove('open');
    openItem=null;
    toast('Título removido da biblioteca');
    renderLibrary();
    if(navTab==='explore')renderExplore();
    if(navTab==='profile')renderProfile();
  });
});

// ===== ADD MANUAL =====
function populateAddStatus(){
  const opts=sopts(addType);
  ['a-sa','a-sm'].forEach(id=>{document.getElementById(id).innerHTML=opts.map(o=>`<option value="${o.v}">${o.l}</option>`).join('');});
}
populateAddStatus();
document.querySelectorAll('[data-tp]').forEach(btn=>{
  btn.addEventListener('click',()=>{addType=btn.dataset.tp;document.querySelectorAll('[data-tp]').forEach(b=>b.classList.remove('sel'));btn.classList.add('sel');populateAddStatus();});
});
document.getElementById('cfi').addEventListener('change',e=>{
  const file=e.target.files[0];if(!file)return;
  coverUrl=URL.createObjectURL(file);
  document.getElementById('cov-prev').innerHTML=`<img src="${coverUrl}" style="width:100%;height:100%;object-fit:cover;">`;
});
document.getElementById('url-use').addEventListener('click',()=>{
  const url=document.getElementById('a-url').value.trim();
  if(!url||!url.startsWith('https://'))return toast('URL inválida — precisa começar com https://');
  coverUrl=url;
  document.getElementById('cov-prev').innerHTML=`<img src="${url}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentElement.innerHTML='❌'">`;
});
document.getElementById('a-submit').addEventListener('click',async()=>{
  const title=document.getElementById('a-title').value.trim();
  if(!title)return toast('Informe o título');
  const year=parseInt(document.getElementById('a-year').value)||new Date().getFullYear();
  const genres=document.getElementById('a-genres').value.split(',').map(g=>g.trim()).filter(Boolean);
  const syn=document.getElementById('a-syn').value.trim();
  const statusAhee=document.getElementById('a-sa').value;
  const statusMare=document.getElementById('a-sm').value;
  const id='custom_'+Date.now();
  const item={id,catalogId:id,type:addType,title,year,genres,syn,poster:coverUrl||'',statusAhee,statusMare,reviewAhee:null,reviewMare:null,addedAt:Date.now(),custom:true};
  lib.unshift(item);await saveItem(item);
  toast(`"${title}" adicionado!`);
  ['a-title','a-year','a-genres','a-syn','a-url'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('cov-prev').innerHTML='🖼';coverUrl=null;
  document.querySelectorAll('.ntab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.querySelector('[data-s="library"]').classList.add('active');
  document.getElementById('screen-library').classList.add('active');
  navTab='library';renderLibrary();
});

// ===== SUPABASE SAVE/LOAD =====
function itemToRow(item){
  return{
    id:iid(item),
    catalog_id:item.catalogId||iid(item),
    type:item.type||'movie',
    title:item.title||'',
    year:item.year||null,
    genres:Array.isArray(item.genres)?item.genres:[],
    synopsis:item.syn||item.synopsis||'',
    poster:item.poster||'',
    status_ahee:item.statusAhee||'none',
    status_mare:item.statusMare||'none',
    review_ahee:item.reviewAhee||null,
    review_mare:item.reviewMare||null,
    added_at:item.addedAt?new Date(item.addedAt).toISOString():new Date().toISOString(),
  };
}

function sbRowToItem(row){
  return{
    id:row.id,
    catalogId:row.catalog_id||row.id,
    type:row.type||'movie',
    title:row.title||'',
    year:row.year||0,
    genres:Array.isArray(row.genres)?row.genres:[],
    syn:row.synopsis||'',
    synopsis:row.synopsis||'',
    poster:row.poster||'',
    statusAhee:row.status_ahee||'none',
    statusMare:row.status_mare||'none',
    reviewAhee:row.review_ahee||null,
    reviewMare:row.review_mare||null,
    addedAt:row.added_at?new Date(row.added_at).getTime():Date.now(),
  };
}

async function saveItem(item){
  localSave();
  if(!sb)return;
  try{
    const row=itemToRow(item);
    const{error}=await sb.from('library').upsert(row,{onConflict:'id'});
    if(error){
      console.error('[Repo Geek] Erro ao salvar no Supabase:', error.message, error.code);
      if(error.code==='42501'){
        toast('⚠️ Permissão negada — verifique a RLS policy no Supabase');
      }
    }
  }catch(e){
    console.error('[Repo Geek] Exceção ao salvar:', e);
  }
}

function localSave(){
  try{localStorage.setItem('rg_lib',JSON.stringify(lib));}catch(e){}
}
function loadLocal(){
  try{const s=localStorage.getItem('rg_lib');if(s)lib=JSON.parse(s);}catch(e){}
}

async function loadLibrary(){
  if(!sb){loadLocal();return;}
  try{
    const{data,error}=await sb.from('library').select('*').order('added_at',{ascending:false});
    if(error){
      console.error('[Repo Geek] Erro ao carregar biblioteca:', error.message);
      loadLocal();
    }else{
      lib=(data||[]).map(sbRowToItem);
      localSave();
    }
  }catch(e){
    console.error('[Repo Geek] Exceção ao carregar:', e);
    loadLocal();
  }
  subscribeRealtime();
}

function subscribeRealtime(){
  if(!sb||realtimeSub)return;
  try{
    realtimeSub=sb.channel('rg-lib-v2')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'library'},payload=>{
        const ni=sbRowToItem(payload.new);
        if(!lib.find(i=>i.id===ni.id))lib.unshift(ni);
        onLibChange();
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'library'},payload=>{
        const ni=sbRowToItem(payload.new);
        const idx=lib.findIndex(i=>i.id===ni.id);
        if(idx>=0)lib[idx]=ni; else lib.unshift(ni);
        if(openItem&&openItem.id===ni.id){
          openItem=ni;
          ['ahee','mare'].forEach(p=>{
            const sel=document.getElementById(`ds-${p}`);
            if(sel)sel.value=ni[`status${p.charAt(0).toUpperCase()+p.slice(1)}`]||'none';
          });
        }
        onLibChange();
      })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'library'},payload=>{
        lib=lib.filter(i=>i.id!==payload.old.id);
        if(openItem&&openItem.id===payload.old.id){
          document.getElementById('detail-modal').classList.remove('open');
          openItem=null;
        }
        onLibChange();
      })
      .subscribe(status=>{
        console.log('[Repo Geek] Realtime status:', status);
        if(status==='SUBSCRIBED')setConn('ok');
        else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')setConn('err');
        else setConn('load');
      });
  }catch(e){
    console.error('[Repo Geek] Erro no Realtime:', e);
    setConn('err');
  }
}

function onLibChange(){
  localSave();
  if(navTab==='library')renderLibrary();
  if(navTab==='profile')renderProfile();
  if(navTab==='explore'&&!showingSearch)renderExplore();
}

// ===== CONFIRM MODAL =====
function showConfirm(msg, onYes){
  let modal=document.getElementById('confirm-modal');
  if(!modal){
    modal=document.createElement('div');
    modal.id='confirm-modal';
    modal.style.cssText='position:fixed;inset:0;z-index:600;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:20px;';
    modal.innerHTML=`<div style="background:#1a1527;border:1px solid rgba(67,36,107,.5);border-radius:14px;padding:20px 18px;max-width:300px;width:100%;">
      <div id="cm-msg" style="font-size:14px;font-weight:500;color:#EDEAF3;margin-bottom:18px;line-height:1.5;"></div>
      <div style="display:flex;gap:8px;">
        <button id="cm-no"  style="flex:1;padding:10px;border-radius:9px;border:1px solid rgba(67,36,107,.4);background:rgba(40,48,68,.5);color:rgba(237,234,243,.7);font-family:var(--font);font-size:13px;font-weight:600;cursor:pointer;">Cancelar</button>
        <button id="cm-yes" style="flex:1;padding:10px;border-radius:9px;border:none;background:rgba(162,45,45,.5);color:#F09595;font-family:var(--font);font-size:13px;font-weight:600;cursor:pointer;">Remover</button>
      </div>
    </div>`;
    document.body.appendChild(modal);
  }
  document.getElementById('cm-msg').textContent=msg;
  modal.style.display='flex';
  const hide=()=>modal.style.display='none';
  document.getElementById('cm-no').onclick=hide;
  modal.onclick=e=>{if(e.target===modal)hide();};
  document.getElementById('cm-yes').onclick=()=>{hide();onYes();};
}

// ===== BOOT =====
initSupabase().catch(error=>{
  console.error('[Repo Geek] Falha na inicialização:', error);
  if(typeof showSetupError==='function'){
    showSetupError('Falha ao iniciar: '+(error?.message||String(error)));
  } else {
    const sub=document.getElementById('setup-sub');
    if(sub) sub.textContent='Falha ao iniciar o aplicativo';
    const status=document.getElementById('setup-status');
    if(status) status.textContent=error?.message||String(error);
  }
});
