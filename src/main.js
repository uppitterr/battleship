import { createClient } from '@supabase/supabase-js';
import './style.css';

const $ = (s) => document.querySelector(s);
const envReady = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  && !import.meta.env.VITE_SUPABASE_URL.includes('YOUR_PROJECT');
const supabase = envReady
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
  : null;

const state = {
  nickname: localStorage.getItem('bs-nickname') || '',
  room: null, player: null, channel: null, board: [], enemyBoard: [],
  shots: [], enemyShots: [], placed: [], orientation: 'h', ready: false,
  phase: 'lobby', turn: 1, resultRecorded: false, stats: JSON.parse(localStorage.getItem('bs-stats') || '{"wins":0,"losses":0}')
};

const ships = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const emptyBoard = () => Array.from({length:10}, () => Array(10).fill(0));
const code = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function saveStats(){ localStorage.setItem('bs-stats', JSON.stringify(state.stats)); }
function notice(msg){ const n=$('#notice'); n.textContent=msg; n.classList.add('show'); setTimeout(()=>n.classList.remove('show'),2800); }

function render(){
  $('#app').innerHTML = `
    <header class="topbar"><a class="brand" href="#"><span class="brand-mark">⚓</span><span>BATTLESHIP<span class="brand-light"> / ONLINE</span></span></a><div class="top-right"><span class="status-dot"></span><span>ФЛОТ НА СВЯЗИ</span></div></header>
    <main>
      <section class="hero"><div class="eyebrow"><span></span> ТАКТИЧЕСКАЯ СИСТЕМА · 01</div><h1>МОРСКОЙ<br><em>БОЙ</em></h1><p class="lead">Два капитана. Два флота. Одна победа.</p>
      <div class="hero-rule"><span>ONLINE MULTIPLAYER</span><span>EST. 2026</span></div></section>
      <section class="panel" id="panel">
        <div class="panel-head"><div><div class="section-kicker">КОМАНДНЫЙ ПУНКТ</div><h2>Выход в море</h2></div><div class="live-pill"><i></i> LIVE</div></div>
        <label for="nickname">ПОЗЫВНОЙ КАПИТАНА</label><input id="nickname" maxlength="18" placeholder="Например, Адмирал" value="${escapeHtml(state.nickname)}"/>
        <div class="actions"><button class="primary" id="create">＋ СОЗДАТЬ КОМНАТУ</button><button class="secondary" id="join">ВОЙТИ ПО КОДУ</button></div>
        <div class="join-row" id="join-row" hidden><input id="room-code" maxlength="5" placeholder="КОД КОМНАТЫ"/><button class="secondary" id="join-confirm">ПОДКЛЮЧИТЬСЯ</button></div>
        <div class="stats"><div><strong>${state.stats.wins}</strong><span>ПОБЕДЫ</span></div><div><strong>${state.stats.losses}</strong><span>ПОРАЖЕНИЯ</span></div><div><strong>${state.stats.wins+state.stats.losses}</strong><span>МАТЧИ</span></div></div>
        ${!supabase ? '<div class="setup-warning">⚠ Онлайн пока не подключён. Добавьте ключи Supabase в файл <code>.env</code> — инструкция в README.</div>' : ''}
      </section>
      <footer><span>© BATTLESHIP ONLINE</span><span>УПРАВЛЯЙ ФЛОТОМ · ДУМАЙ НА ХОД ВПЕРЁД</span></footer>
    </main><div id="notice"></div>`;
  $('#nickname').addEventListener('input', e => state.nickname=e.target.value.trim());
  $('#create').onclick = createRoom;
  $('#join').onclick = () => { $('#join-row').hidden = !$('#join-row').hidden; };
  $('#join-confirm').onclick = () => joinRoom($('#room-code').value.trim().toUpperCase());
}
function requireSetup(){
  state.nickname = $('#nickname').value.trim();
  if(!state.nickname){ notice('Введите позывной капитана'); return false; }
  localStorage.setItem('bs-nickname', state.nickname);
  if(!supabase){ notice('Сначала подключите Supabase — см. README'); return false; }
  return true;
}
async function createRoom(){
  if(!requireSetup()) return;
  const roomCode=code(), board=emptyBoard();
  const {data,error}=await supabase.from('rooms').insert({
    code:roomCode, host_name:state.nickname, guest_name:null,
    host_board:board, guest_board:null, host_shots:[], guest_shots:[],
    status:'waiting', turn:'host'
  }).select().single();
  if(error){ notice(error.message); return; }
  state.room=data; state.player='host'; state.board=emptyBoard(); state.placed=[]; state.phase='waiting';
  subscribe(); renderRoom();
}
async function joinRoom(roomCode){
  if(!requireSetup()) return;
  if(!roomCode || roomCode.length!==5){ notice('Введите пятизначный код комнаты'); return; }
  const {data,error}=await supabase.from('rooms').select('*').eq('code',roomCode).maybeSingle();
  if(error || !data){ notice('Комната не найдена'); return; }
  if(data.guest_name){ notice('В этой комнате уже два игрока'); return; }
  const {data:updated,error:upErr}=await supabase.from('rooms').update({guest_name:state.nickname,status:'setup'}).eq('id',data.id).is('guest_name',null).select().single();
  if(upErr || !updated){ notice('Не удалось подключиться. Возможно, место уже занято.'); return; }
  state.room=updated; state.player='guest'; state.board=emptyBoard(); state.placed=[]; state.phase='setup';
  subscribe(); renderSetup();
}
function subscribe(){
  if(state.channel) supabase.removeChannel(state.channel);
  state.channel=supabase.channel('room-'+state.room.id)
    .on('postgres_changes',{event:'*',schema:'public',table:'rooms',filter:`id=eq.${state.room.id}`},payload=>{
      state.room=payload.new; syncRoom();
    }).subscribe();
}
function syncRoom(){
  if(!state.room) return;
  if(state.room.status==='finished') recordResult();
  if(state.room.status==='playing' || state.room.status==='finished') { state.phase='game'; renderGame(); }
  else if(state.room.status==='setup' && !state.room[(state.player==='host'?'host':'guest')+'_board']) {
    if(state.phase!=='setup') { state.phase='setup'; state.board=emptyBoard(); state.placed=[]; renderSetup(); }
  } else renderRoom();
}
function recordResult(){
  if(state.resultRecorded || !state.room || state.room.status!=='finished') return;
  const hostWon = state.room.host_shots.filter(s=>s.hit).length === 20;
  const iWon = (state.player==='host') === hostWon;
  if(iWon) state.stats.wins++; else state.stats.losses++;
  state.resultRecorded=true; saveStats();
  notice(iWon?'Победа! Вражеский флот уничтожен.':'Поражение. Ваш флот уничтожен.');
}
function renderRoom(){
  const opponent=state.player==='host'?state.room.guest_name:state.room.host_name;
  $('#app').innerHTML=`
    <header class="topbar"><a class="brand" href="#" id="home"><span class="brand-mark">⚓</span><span>BATTLESHIP<span class="brand-light"> / ONLINE</span></span></a><div class="top-right"><span class="status-dot"></span> КОМНАТА ${state.room.code}</div></header>
    <main class="room-main"><div class="room-title"><div class="eyebrow">ЗАКРЫТЫЙ КАНАЛ СВЯЗИ</div><h2>Комната <em>${state.room.code}</em></h2><p>Отправьте код другу, чтобы начать сражение.</p></div>
    <div class="room-card"><div class="room-code">${state.room.code}</div><button class="secondary copy" id="copy">КОПИРОВАТЬ КОД</button><div class="players"><div class="player"><span class="avatar">♙</span><div><small>КАПИТАН 01 · ВЫ</small><b>${escapeHtml(state.nickname)}</b></div><span class="ready-tag">НА СВЯЗИ</span></div><div class="player"><span class="avatar">♙</span><div><small>КАПИТАН 02 · СОПЕРНИК</small><b>${opponent?escapeHtml(opponent):'ОЖИДАНИЕ ИГРОКА…'}</b></div><span class="wait-tag">${opponent?'НА СВЯЗИ':'ОЖИДАНИЕ'}</span></div></div>
    ${opponent ? `<button class="primary wide" id="setup">ПЕРЕЙТИ К РАССТАНОВКЕ ФЛОТА →</button>` : `<div class="waiting"><span class="pulse"></span> ОЖИДАЕМ ВТОРОГО КАПИТАНА</div>`}</div></main>`;
  $('#home').onclick=e=>{e.preventDefault();location.reload()};
  $('#copy').onclick=()=>navigator.clipboard.writeText(state.room.code).then(()=>notice('Код скопирован'));
  if(opponent) $('#setup').onclick=()=>{state.phase='setup';state.board=emptyBoard();state.placed=[];renderSetup()};
}
function renderSetup(){
  const remaining=ships.length-state.placed.length;
  $('#app').innerHTML=`
    <header class="topbar"><div class="brand"><span class="brand-mark">⚓</span>BATTLESHIP <span class="brand-light">/ РАССТАНОВКА</span></div><div class="top-right">КОМНАТА ${state.room.code}</div></header>
    <main class="game-main"><div class="game-heading"><div><div class="eyebrow">ЭТАП 01 · ПОДГОТОВКА</div><h2>Разместите <em>флот</em></h2></div><div class="fleet-count">${state.placed.length}/10 <small>КОРАБЛЕЙ</small></div></div>
    <div class="instructions">Выберите клетки для кораблей. Корабли не должны соприкасаться, даже по диагонали.</div>
    <div class="board-wrap"><div class="board-label">ВАША АКВАТОРИЯ <span>10 × 10</span></div><div class="board" id="setup-board"></div></div>
    <div class="setup-controls"><button class="secondary" id="rotate">↻ ПОВОРОТ: ${state.orientation==='h'?'ГОРИЗОНТАЛЬНО':'ВЕРТИКАЛЬНО'}</button><button class="secondary" id="random">↯ СЛУЧАЙНО</button><button class="primary" id="ready" ${remaining?'disabled':''}>ФЛОТ ГОТОВ →</button></div>
    <p class="hint">Следующий корабль: ${remaining?ships[state.placed.length]+' палубы':'все корабли размещены'}</p></main>`;
  drawSetupBoard();
  $('#rotate').onclick=()=>{state.orientation=state.orientation==='h'?'v':'h';renderSetup()};
  $('#random').onclick=randomize;
  $('#ready').onclick=submitReady;
}
function drawSetupBoard(){
  const el=$('#setup-board'); el.innerHTML='';
  for(let r=0;r<10;r++)for(let c=0;c<10;c++){
    const b=document.createElement('button'); b.className='cell'+(state.board[r][c]?' ship':''); b.textContent=state.board[r][c]?'◆':'';
    b.onclick=()=>placeShip(r,c); el.append(b);
  }
}
function canPlace(board,r,c,len,ori){
  for(let i=0;i<len;i++){const y=r+(ori==='v'?i:0),x=c+(ori==='h'?i:0);if(y>9||x>9)return false;
    for(let yy=Math.max(0,y-1);yy<=Math.min(9,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(9,x+1);xx++)if(board[yy][xx])return false;}
  return true;
}
function placeShip(r,c){
  if(state.placed.length>=ships.length)return;
  const len=ships[state.placed.length];
  if(!canPlace(state.board,r,c,len,state.orientation)){notice('Здесь корабль разместить нельзя');return;}
  for(let i=0;i<len;i++)state.board[r+(state.orientation==='v'?i:0)][c+(state.orientation==='h'?i:0)]=1;
  state.placed.push(len); drawSetupBoard(); $('#ready').disabled=state.placed.length!==10;
  $('.hint').textContent=state.placed.length===10?'Флот готов к выходу!':`Следующий корабль: ${ships[state.placed.length]} палубы`;
}
function randomize(){
  state.board=emptyBoard();state.placed=[];
  for(const len of ships){let ok=false,tries=0;while(!ok&&tries++<1000){const r=Math.floor(Math.random()*10),c=Math.floor(Math.random()*10),o=Math.random()<.5?'h':'v';if(canPlace(state.board,r,c,len,o)){for(let i=0;i<len;i++)state.board[r+(o==='v'?i:0)][c+(o==='h'?i:0)]=1;ok=true;}}if(!ok){notice('Не удалось расставить флот, попробуйте ещё раз');return;}state.placed.push(len);}
  renderSetup();
}
async function submitReady(){
  const field=state.player==='host'?'host_board':'guest_board';
  const update={[field]:state.board};
  const other=state.player==='host'?state.room.guest_board:state.room.host_board;
  if(other) update.status='playing';
  const {data,error}=await supabase.from('rooms').update(update).eq('id',state.room.id).select().single();
  if(error){notice(error.message);return;}
  state.room=data;
  if(data.status==='playing'){state.phase='game';renderGame();}else {state.phase='waiting-ready';notice('Флот готов. Ждём соперника.');renderRoom();}
}
function renderGame(){
  const myTurn=state.room.turn===state.player;
  const enemyName=state.player==='host'?state.room.guest_name:state.room.host_name;
  const enemyShots=state.player==='host'?state.room.guest_shots:state.room.host_shots;
  const myShots=state.player==='host'?state.room.host_shots:state.room.guest_shots;
  const enemyBoard=state.player==='host'?state.room.guest_board:state.room.host_board;
  $('#app').innerHTML=`
    <header class="topbar"><div class="brand"><span class="brand-mark">⚓</span>BATTLESHIP <span class="brand-light">/ БОЕВОЙ РЕЖИМ</span></div><div class="top-right">КОМНАТА ${state.room.code}</div></header>
    <main class="game-main"><div class="game-heading"><div><div class="eyebrow">БОЕВОЙ ЭФИР · ${state.room.code}</div><h2>Морское <em>сражение</em></h2></div><div class="turn-pill ${myTurn?'my-turn':''}">${myTurn?'ВАШ ХОД':'ХОД СОПЕРНИКА'}</div></div>
    <div class="battle-layout"><div class="board-wrap"><div class="board-label">АКВАТОРИЯ СОПЕРНИКА <span>${escapeHtml(enemyName)}</span></div><div class="board enemy-board" id="enemy-board"></div></div><aside class="battle-info"><div class="radar">⌖<span></span></div><h3>${myTurn?'ОЖИДАНИЕ ПРИКАЗА':'ПЕРЕХВАТ ХОДА'}</h3><p>${myTurn?'Выберите клетку на карте противника.':'Соперник готовит следующий манёвр.'}</p><div class="legend"><span><i class="hit"></i> ПОПАДАНИЕ</span><span><i class="miss"></i> МИМО</span></div></aside></div>
    <div class="board-wrap own-wrap"><div class="board-label">ВАШ ФЛОТ <span>ЗАЩИТА</span></div><div class="board own-board" id="own-board"></div></div></main>`;
  const eb=$('#enemy-board'), ob=$('#own-board');
  const shots=state.player==='host'?state.room.host_shots:state.room.guest_shots;
  const incoming=state.player==='host'?state.room.guest_shots:state.room.host_shots;
  for(let r=0;r<10;r++)for(let c=0;c<10;c++){
    const idx=r*10+c, shot=shots.find(s=>s.i===idx), b=document.createElement('button');
    b.className='cell'+(shot?(shot.hit?' hit-cell':' miss-cell'):'');
    b.textContent=shot?(shot.hit?'✕':'·'):'';
    b.disabled=!!shot||!myTurn||state.room.status!=='playing';
    b.onclick=()=>fire(idx);eb.append(b);
    const own=document.createElement('div'), incomingShot=incoming.find(s=>s.i===idx);
    own.className='cell'+(state.room[(state.player==='host'?'host':'guest')+'_board']?.[r]?.[c]?' ship':'')+(incomingShot?(incomingShot.hit?' hit-cell':' miss-cell'):'');
    own.textContent=incomingShot?(incomingShot.hit?'✕':'·'):(own.classList.contains('ship')?'◆':'');ob.append(own);
  }
}
async function fire(idx){
  if(state.room.turn!==state.player)return;
  const ownBoard=state.player==='host'?state.room.guest_board:state.room.host_board;
  const shots=state.player==='host'?[...state.room.host_shots]:[...state.room.guest_shots];
  if(shots.some(s=>s.i===idx))return;
  const hit=ownBoard[Math.floor(idx/10)][idx%10]===1;
  shots.push({i:idx,hit});
  const allHits=shots.filter(s=>s.hit).length;
  const finished=allHits===20;
  const nextTurn = hit ? state.player : (state.player==='host'?'guest':'host');
  const update=state.player==='host'?{host_shots:shots,turn:nextTurn}:{guest_shots:shots,turn:nextTurn};
  if(finished)update.status='finished';
  const {data,error}=await supabase.from('rooms').update(update).eq('id',state.room.id).eq('turn',state.player).select().single();
  if(error||!data){notice('Ход не прошёл. Обновите страницу и попробуйте снова.');return;}
  state.room=data;
  if(finished) recordResult();
  else renderGame();
}
render();
