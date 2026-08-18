const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const KEY="kedaijasa_iptv_pro";
const defaults={playlists:[],active:null,favorites:[],history:[],settings:{autoplay:true,remember:true,compact:false},lastChannel:null};
let state=Object.assign({},defaults,JSON.parse(localStorage.getItem(KEY)||"{}")); state.settings=Object.assign(defaults.settings,state.settings);
let channels=[],view="all",hls=null;
function save(){localStorage.setItem(KEY,JSON.stringify(state))}
function toast(t){let x=$("#toast");x.textContent=t;x.classList.add("show");setTimeout(()=>x.classList.remove("show"),2200)}
function parseM3U(text,baseUrl=""){
  let lines=text.replace(/\r/g,"").split("\n"),out=[],m=null;
  for(let raw of lines){
    let l=raw.trim(); if(!l)continue;
    if(l.startsWith("#EXTINF")){
      m={name:(l.match(/,(.*)$/)||["","Unknown"])[1].trim(),group:(l.match(/group-title="([^"]*)"/i)||["",""])[1],logo:(l.match(/tvg-logo="([^"]*)"/i)||["",""])[1],tvg:(l.match(/tvg-id="([^"]*)"/i)||["",""])[1]};
    }else if(!l.startsWith("#")&&m){
      l=l.replace(/^['"]|['"]$/g,"").trim();
      try{if(baseUrl)l=new URL(l,baseUrl).href}catch(e){}
      if(/^https?:\/\//i.test(l)||/^blob:/i.test(l)||/^data:/i.test(l))out.push({...m,url:l,id:crypto.randomUUID()});
      m=null;
    }
  }
  return out;
}
async function fetchText(url){
  const r=await fetch(url,{cache:"no-store"});
  if(!r.ok)throw Error("HTTP "+r.status);
  const text=await r.text();
  if(!text.trim())throw Error("Playlist kosong");
  return text;
}
function activePlaylist(){return state.playlists.find(p=>p.id===state.active)}
function selectPlaylist(id){
  const p=state.playlists.find(x=>x.id===id);
  if(!p){channels=[];state.active=null;save();renderAll();return}
  state.active=id;
  channels=p.channels||[];
  save();
  renderAll();
  $("#sectionTitle").textContent=p.name;
  closeMobileMenu();
}
function renderPlaylists(){
  let b=$("#playlistList");
  b.innerHTML=state.playlists.map(p=>`<button class="playlist ${p.id===state.active?"active":""}" data-id="${p.id}">
    <i class="dot"></i><span>${esc(p.name)}</span><small>${p.channels?.length||0}</small>
  </button>`).join("") || `<div style="padding:15px;color:#56616d;font-size:10px">Belum ada playlist.</div>`;
  $$(".playlist").forEach(x=>x.onclick=()=>selectPlaylist(x.dataset.id));
  $("#removePlaylist").disabled=!state.playlists.length;
  renderManager();
}
function renderManager(){
  let box=$("#managerList");
  if(!box)return;
  if(!state.playlists.length){
    box.innerHTML='<div class="empty" style="margin:8px 0">Belum ada playlist.<br><small>Tambahkan playlist M3U/M3U8 untuk memulai.</small></div>';
    return;
  }
  box.innerHTML=state.playlists.map(p=>`<div class="manager-row ${p.id===state.active?"active":""}">
    <div class="mgr-name"><b>${esc(p.name)}</b><small>${p.channels?.length||0} channel${(p.channels?.length||0)!==1?"":""}${p.url?" • URL":" • File"}</small></div>
    <button class="mgr-select" data-select="${p.id}">${p.id===state.active?"Aktif":"Pilih"}</button>
    <button class="mgr-delete" data-delete="${p.id}">Hapus</button>
  </div>`).join("");
  $$(".mgr-select").forEach(b=>b.onclick=()=>{selectPlaylist(b.dataset.select);renderManager();});
  $$(".mgr-delete").forEach(b=>b.onclick=()=>removePlaylist(b.dataset.delete));
}
function removePlaylist(id){
  const p=state.playlists.find(x=>x.id===id);
  if(!p)return;
  if(!confirm(`Hapus playlist "${p.name}"?`))return;
  state.playlists=state.playlists.filter(x=>x.id!==id);
  if(state.active===id){
    state.active=state.playlists[0]?.id||null;
    channels=state.playlists[0]?.channels||[];
  }
  if(!state.active){channels=[];$("#sectionTitle").textContent="Semua Channel";}
  save();renderAll();toast("Playlist dihapus");
  if($("#managerDialog")?.open)renderManager();
}
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
function groups(){return [...new Set(channels.map(c=>c.group).filter(Boolean))].sort()}
function isFav(c){return state.favorites.includes(c.id)}
function filtered(){let q=$("#search").value.toLowerCase(),g=$("#group").value;let a=channels.filter(c=>(!q||c.name.toLowerCase().includes(q)||c.group.toLowerCase().includes(q))&&(!g||c.group===g));if(view==="favorites")a=a.filter(isFav);if(view==="history")a=a.filter(c=>state.history.includes(c.id));return a}
function renderChannels(){let gs=groups(),old=$("#group").value;$("#group").innerHTML='<option value="">All groups</option>'+gs.map(g=>`<option>${esc(g)}</option>`).join("");$("#group").value=gs.includes(old)?old:"";let a=filtered();$("#count").textContent=a.length;$("#allCount").textContent=channels.length;$("#favCount").textContent=state.favorites.length;$("#historyCount").textContent=state.history.length;$("#statChannels").textContent=channels.length;$("#statGroups").textContent=gs.length;$("#statFav").textContent=state.favorites.length;let title=view==="favorites"?"Favorit":view==="history"?"Baru Ditonton":"Semua Channel";$("#sectionTitle").textContent=title;let box=$("#channels");if(!a.length){box.innerHTML=`<div class="empty"><div style="font-size:25px">▣</div><h3>${channels.length?"Nothing here":"No channel berhasil dimuat"}</h3><p>${channels.length?"Try another search or add a favorite.":"Import an M3U playlist to get started."}</p><button class="primary" onclick="openPlaylist()">＋ Add Playlist</button></div>`;return}box.innerHTML=a.map(c=>`<article class="card"><div class="cardtop"><div class="logo">${c.logo?`<img src="${esc(c.logo)}" onerror="this.style.display='none'">`:"TV"}</div><div><div class="name">${esc(c.name)}</div><div class="groupname">${esc(c.group||"General")}</div></div></div><div class="cardbottom"><button class="watch" data-id="${c.id}">▶ Tonton</button><button class="star ${isFav(c)?"on":""}" data-fav="${c.id}">★</button></div></article>`).join("");$$(".watch").forEach(x=>x.onclick=()=>play(channels.find(c=>c.id===x.dataset.id)));$$(".star").forEach(x=>x.onclick=(e)=>{e.stopPropagation();toggleFav(x.dataset.fav)});$$(".card").forEach(card=>card.onclick=(e)=>{if(e.target.closest(".watch,.star"))return;let b=card.querySelector(".watch");if(b)b.click()})}
function toggleFav(id){state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];save();renderChannels()}


let playerRequest=0;
let currentChannel=null;

function playerMessage(text,show=true){
  const el=$("#playerStatus");
  if(!el)return;
  el.textContent=text;
  el.classList.toggle("show",show);
  if(show)setTimeout(()=>el.classList.remove("show"),2600);
}
function playerError(text){
  playerMessage(text,true);
  if($("#retryBtn"))$("#retryBtn").hidden=false;
}
function stopPlayer(){
  playerRequest++;
  if(window.hls){try{window.hls.destroy()}catch(e){}window.hls=null}
  const v=$("#video");
  if(v){
    v.pause();
    v.removeAttribute("src");
    v.load();
  }
}
function isHls(url){return /\.m3u8(?:$|[?#])/i.test(url)||/application\/vnd\.apple\.mpegurl/i.test(url)}
function isHttp(url){return /^http:\/\//i.test(url)}
function canNativeHls(v){return !!v?.canPlayType && !!v.canPlayType("application/vnd.apple.mpegurl")}
async function autoplayNative(v){
  v.autoplay=true; v.muted=false; v.volume=1;
  try{await v.play(); if($("#unmuteBtn"))$("#unmuteBtn").hidden=true; playerMessage("Memutar otomatis • suara aktif",true); return}
  catch(e){}
  try{v.muted=true; await v.play(); if($("#unmuteBtn"))$("#unmuteBtn").hidden=false; playerMessage("Memutar otomatis • klik 🔊 untuk suara",true)}
  catch(e){playerMessage("Klik Play untuk memulai",true); if($("#unmuteBtn"))$("#unmuteBtn").hidden=false}
}
function bindNativeEvents(v,token){
  const ready=()=>{if(token===playerRequest)autoplayNative(v)};
  v.addEventListener("loadedmetadata",ready,{once:true});
  v.addEventListener("canplay",ready,{once:true});
  v.addEventListener("playing",()=>{if(token===playerRequest){if($("#retryBtn"))$("#retryBtn").hidden=true; $("#playerStatus")?.classList.remove("show")}});
  v.addEventListener("error",()=>{if(token!==playerRequest)return; const code=v.error?.code; playerError(code===4?"Format stream tidak didukung browser ini.":"Stream gagal dimuat atau sumber sedang offline.")},{once:true});
}
function loadNative(url,token){
  const v=$("#video"); bindNativeEvents(v,token); v.autoplay=true; v.controls=true; v.playsInline=true; v.preload="metadata"; v.src=url; v.load();
}
function loadHls(url,token){
  const v=$("#video");
  if(canNativeHls(v)){loadNative(url,token);return true}
  if(!window.Hls || !Hls.isSupported()){playerError("Browser ini tidak mendukung HLS (.m3u8). Coba Chrome/Edge/Firefox terbaru.");return false}
  try{
    const engine=new Hls({enableWorker:true,lowLatencyMode:true,backBufferLength:30,liveSyncDurationCount:3,manifestLoadingMaxRetry:2,levelLoadingMaxRetry:2,fragLoadingMaxRetry:2});
    window.hls=engine;
    engine.on(Hls.Events.MEDIA_ATTACHED,()=>engine.loadSource(url));
    engine.on(Hls.Events.MANIFEST_PARSED,()=>{if(token===playerRequest)autoplayNative(v)});
    engine.on(Hls.Events.ERROR,(_,data)=>{
      if(token!==playerRequest)return;
      if(data.fatal){
        if(data.type===Hls.ErrorTypes.NETWORK_ERROR){playerMessage("Koneksi stream gagal • mencoba ulang...",true); try{engine.startLoad()}catch(e){}}
        else if(data.type===Hls.ErrorTypes.MEDIA_ERROR){try{engine.recoverMediaError()}catch(e){playerError("Media HLS rusak atau format tidak kompatibel.")}}
        else playerError("Stream HLS tidak dapat diputar.");
      }
    });
    engine.attachMedia(v);
    return true;
  }catch(e){playerError("Player HLS gagal dijalankan.");return false}
}
function play(c){
  if(!c||!c.url){toast("Channel tidak memiliki URL stream");return}
  const url=String(c.url).trim().replace(/^['"]|['"]$/g,"");
  if(!/^https?:\/\//i.test(url)){toast("URL channel tidak valid");return}
  currentChannel=c;
  if($("#retryBtn"))$("#retryBtn").hidden=true; if($("#unmuteBtn"))$("#unmuteBtn").hidden=true;
  $("#emptyPlayer").style.display="none"; $("#playerInfo").style.display="flex"; $("#playingName").textContent=c.name; $("#playingGroup").textContent=c.group||"Umum"; $("#liveText").textContent="SIARAN LANGSUNG"; $(".nowbar").classList.add("live"); $("#streamUrl").textContent=url;
  stopPlayer(); const token=playerRequest; playerMessage("Menghubungkan ke stream...",true);
  if(location.protocol==="https:" && isHttp(url)){
    playerError("Sumber HTTP diblokir browser karena halaman HTTPS (mixed content). Agar HTTP bisa diputar, situs harus dibuka lewat HTTP atau stream harus menyediakan HTTPS.");
    return;
  }
  if(isHls(url)) loadHls(url,token); else loadNative(url,token);
  state.history=[c.id,...state.history.filter(x=>x!==c.id)].slice(0,30); state.lastChannel=c.id; save(); renderChannels();
}

async function activateSound(v){
  if(!v)return false;
  try{
    v.muted=false;
    v.volume=1;
    await v.play();
    if($("#unmuteBtn"))$("#unmuteBtn").hidden=true;
    return true;
  }catch(e){
    // Browser autoplay policy may require a user gesture. Keep playback alive muted.
    v.muted=true;
    if($("#unmuteBtn"))$("#unmuteBtn").hidden=false;
    return false;
  }
}
$("#unmuteBtn")?.addEventListener("click",async()=>{
  const v=$("#video");
  if(await activateSound(v)) playerMessage("Suara aktif",true);
  else playerMessage("Browser meminta interaksi untuk mengaktifkan suara.",true);
});
$("#retryBtn")?.addEventListener("click",()=>{
  if(currentChannel)play(currentChannel);
});
$("#video")?.addEventListener("click",()=>{
  const v=$("#video");
  if(v.paused && currentChannel)v.play().catch(()=>{});
});

function openPlaylist(){
  $("#playlistDialog").showModal();
  setTimeout(()=>$("#pUrl")?.focus(),60);
}
async function addPlaylist(name,url,text){
  const cleanUrl=(url||"").trim();
  const cleanName=(name||"").trim() || (cleanUrl ? (new URL(cleanUrl).hostname.replace(/^www\./,"") + " Playlist") : "Playlist Baru");
  const ch=text?parseM3U(text):[];
  const p={id:crypto.randomUUID(),name:cleanName,url:cleanUrl,channels:ch};
  state.playlists.push(p);
  state.active=p.id;
  channels=ch;
  save();
  renderAll();
  $("#sectionTitle").textContent=cleanName;
  return p;
}
$("#playlistForm").onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const n=$("#pName").value.trim();
  const u=$("#pUrl").value.trim();
  const submit=form.querySelector('button[type="submit"]');
  if(submit){submit.disabled=true;submit.textContent="Menyimpan...";}
  try{
    // Save the playlist first so CORS/network problems never prevent saving.
    const p=await addPlaylist(n,u,"");
    $("#playlistDialog").close();
    form.reset();
    if(!u){
      toast("Playlist berhasil disimpan");
      return;
    }
    try{
      const t=await fetchText(u);
      const loaded=parseM3U(t,u);
      const saved=state.playlists.find(x=>x.id===p.id);
      if(saved){
        saved.channels=loaded;
        save();
        channels=loaded;
        renderAll();
      }
      toast(`${loaded.length} channel berhasil dimuat`);
    }catch(loadErr){
      toast("Playlist tersimpan, tetapi channel belum dapat dimuat. Periksa CORS/URL.");
    }
  }catch(err){
    alert("Playlist gagal disimpan: "+err.message);
  }finally{
    if(submit){submit.disabled=false;submit.textContent="Simpan Playlist";}
  }
};
$$(".example-url").forEach(btn=>btn.addEventListener("click",()=>{
  $("#pUrl").value=btn.dataset.url;
  $("#pName").focus();
}));

$("#manageBtn").onclick=()=>{renderManager();$("#managerDialog").showModal()};
$("#managerAdd").onclick=()=>{managerDialog.close();openPlaylist()};
$("#removePlaylist").onclick=()=>{
  const p=activePlaylist();
  if(p)removePlaylist(p.id);
};

$("#fileBtn").onclick=()=>$("#fileInput").click();$("#fileInput").onchange=async e=>{let f=e.target.files[0];if(f){await addPlaylist(f.name.replace(/\.(m3u8?|txt)$/i,""),"",await f.text());e.target.value=""}};
$("#urlBtn").onclick=openPlaylist;$("#addBtn").onclick=openPlaylist;$("#sideAdd").onclick=openPlaylist;
function searchSuggestions(inputId,listId){
  const input=$("#"+inputId), wrap=input?.closest(".search-wrap"), list=$("#"+listId), clear=$("#"+inputId+"Clear");
  if(!input)return;
  let active=-1;
  function matches(){
    const q=input.value.trim().toLowerCase();
    if(!q)return [];
    return channels.filter(c=>{
      const n=(c.name||"").toLowerCase(), g=(c.group||"").toLowerCase();
      return n.includes(q)||g.includes(q);
    }).sort((a,b)=>{
      const q=input.value.trim().toLowerCase(), an=(a.name||"").toLowerCase(), bn=(b.name||"").toLowerCase();
      return (an.startsWith(q)?0:1)-(bn.startsWith(q)?0:1);
    }).slice(0,8);
  }
  function draw(){
    wrap.classList.toggle("has-value",!!input.value);
    const q=input.value.trim();
    const a=matches();
    active=-1;
    if(!a.length){list.innerHTML="";wrap.classList.remove("show-suggestions");return}
    list.innerHTML=(q?'<div class="suggestion-hint">Channel yang cocok</div>':'<div class="suggestion-hint">Channel tersedia</div>')+
      a.map(c=>`<button type="button" class="suggestion" data-id="${c.id}">
        <span class="suggestion-logo">${c.logo?`<img src="${esc(c.logo)}" onerror="this.style.display='none'">`:"TV"}</span>
        <span class="suggestion-info"><span class="suggestion-name">${esc(c.name)}</span><span class="suggestion-group">${esc(c.group||"Umum")}</span></span>
      </button>`).join("");
    list.querySelectorAll(".suggestion").forEach(b=>b.onclick=()=>{
      const c=channels.find(x=>x.id===b.dataset.id);
      if(c){input.value=c.name; syncSearches(input); renderChannels(); play(c);}
      wrap.classList.remove("show-suggestions");
    });
    wrap.classList.add("show-suggestions");
  }
  function syncSearches(source){
    if(source===input)return;
    if(source.id==="search"){$("#sideSearch").value=source.value;$("#sideSearch").closest(".search-wrap")?.classList.toggle("has-value",!!source.value)}
    else{$("#search").value=source.value;$("#search").closest(".search-wrap")?.classList.toggle("has-value",!!source.value)}
  }
  input.addEventListener("input",()=>{syncSearches(input);draw();renderChannels()});
  input.addEventListener("focus",()=>{ if(input.value.trim()) draw(); });
  input.addEventListener("keydown",e=>{
    const items=[...list.querySelectorAll(".suggestion")];
    if(e.key==="ArrowDown"&&items.length){e.preventDefault();active=Math.min(active+1,items.length-1);items.forEach((x,i)=>x.classList.toggle("active",i===active));return}
    if(e.key==="ArrowUp"&&items.length){e.preventDefault();active=Math.max(active-1,0);items.forEach((x,i)=>x.classList.toggle("active",i===active));return}
    if(e.key==="Enter"&&active>=0&&items[active]){e.preventDefault();items[active].click();return}
    if(e.key==="Escape")wrap.classList.remove("show-suggestions");
  });
  clear?.addEventListener("click",()=>{
    input.value="";
    syncSearches(input);
    wrap.classList.remove("show-suggestions");
    input.focus();
    renderChannels();
  });
  return draw;
}
function syncSearches(source){
  if(!source)return;
  const other=source.id==="search"?$("#sideSearch"):$("#search");
  if(other){other.value=source.value;other.closest(".search-wrap")?.classList.toggle("has-value",!!source.value)}
}
const drawMainSuggestions=searchSuggestions("search","suggestions");
const drawSideSuggestions=searchSuggestions("sideSearch","sideSuggestions");
$("#group").onchange=renderChannels;
$("#search").oninput=()=>{syncSearches($("#search"));renderChannels();};
$("#sideSearch").oninput=()=>{syncSearches($("#sideSearch"));renderChannels();};
document.addEventListener("click",e=>{
  $$(".search-wrap").forEach(w=>{if(!w.contains(e.target))w.classList.remove("show-suggestions")});
});

function closeMobileMenu(){ $("#sidebar").classList.remove("open"); $("#mobileBackdrop")?.classList.remove("show"); }
function openMobileMenu(){ $("#sidebar").classList.add("open"); $("#mobileBackdrop")?.classList.add("show"); }
$("#menuBtn").onclick=()=>$("#sidebar").classList.contains("open")?closeMobileMenu():openMobileMenu();
$("#mobileBackdrop")?.addEventListener("click",closeMobileMenu);
$("#search").addEventListener("focus",()=>{ if(window.innerWidth<=850) closeMobileMenu(); });
$$(".nav").forEach(x=>x.onclick=()=>{view=x.dataset.view;$$(".nav").forEach(n=>n.classList.remove("active"));x.classList.add("active");renderChannels();closeMobileMenu()});
$("#favBtn").onclick=()=>{view="favorites";renderChannels()};$("#historyBtn").onclick=()=>{view="history";renderChannels()};$("#epgBtn").onclick=()=>showEpg();
$("#settingsBtn").onclick=()=>{$("#autoplay").checked=state.settings.autoplay;$("#remember").checked=state.settings.remember;$("#compact").checked=state.settings.compact;$("#settingsDialog").showModal()};
["autoplay","remember","compact"].forEach(k=>$("#"+k).onchange=e=>{state.settings[k]=e.target.checked;document.body.classList.toggle("compact",state.settings.compact);save()});
$("#pipBtn").onclick=async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await $("#video").requestPictureInPicture()}catch(e){toast("Picture-in-picture tidak didukung")}};
function showEpg(){let a=channels.slice(0,12);$("#epg").innerHTML=a.length?a.map((c,i)=>`<div class="epgrow"><div class="epgtime">${String(6+i).padStart(2,"0")}:00</div><div><div class="epgtitle">${esc(c.name)} — Siaran Langsung</div><div class="epgdesc">${esc(c.group||"General")} • Program information depends on playlist EPG data.</div></div></div>`).join(""):`<div class="empty">Belum ada channel tersedia.</div>`;$("#epgDialog").showModal()}
function renderAll(){renderPlaylists();renderChannels();document.body.classList.toggle("compact",state.settings.compact)}
if(state.playlists.length){let p=state.playlists.find(x=>x.id===state.active)||state.playlists[0];selectPlaylist(p.id)}else renderAll();
if(state.settings.remember&&state.lastChannel){let c=channels.find(x=>x.id===state.lastChannel);if(c)setTimeout(()=>play(c),300)}

window.openPlaylist=openPlaylist;
window.removePlaylist=removePlaylist;

document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible" && currentChannel && $("#video")?.paused && state.settings.autoplay){
    // Do not force-restart a stream after the user intentionally paused it.
  }
});

function setupFloatingPlayer(){
  const host=$("#floatingVideoHost"), box=$("#floatingPlayer"), close=$("#floatingClose");
  const player=$("#nativePlayer");
  if(!host||!box||!player)return;
  const anchor=player.parentElement;
  let closed=false, floating=false;

  function setFloating(on){
    if(closed)return;
    if(on===floating)return;
    floating=on;
    if(on){
      $("#floatingTitle").textContent=$("#playingName")?.textContent || "Kedaijasa IPTV";
      host.appendChild(player);
      box.classList.add("is-visible");
    }else{
      anchor.appendChild(player);
      box.classList.remove("is-visible");
    }
  }
  function update(){
    if(closed)return;
    const r=anchor.getBoundingClientRect();
    const outOfView=(r.bottom<70 || r.top>window.innerHeight-70);
    setFloating(outOfView && currentChannel);
    if(floating)$("#floatingTitle").textContent=$("#playingName")?.textContent || "Kedaijasa IPTV";
  }
  close?.addEventListener("click",()=>{
    closed=true;
    box.classList.remove("is-visible");
    anchor.appendChild(player);
  });
  window.addEventListener("scroll",update,{passive:true});
  window.addEventListener("resize",update,{passive:true});
  update();
}
document.addEventListener("DOMContentLoaded",setupFloatingPlayer);

/* Elegant floating "back to top" navigation */
(function setupScrollTop(){
  const btn=$("#scrollTopBtn");
  if(!btn)return;
  const threshold=420;
  const sync=()=>{
    btn.classList.toggle("is-visible",window.scrollY>threshold);
  };
  btn.addEventListener("click",()=>{
    window.scrollTo({top:0,behavior:"smooth"});
  });
  window.addEventListener("scroll",sync,{passive:true});
  sync();
})();


// Lock page zoom while preserving normal vertical scrolling.
(function lockHomepageZoom(){
  const prevent=e=>{
    if(e.ctrlKey || e.metaKey)e.preventDefault();
  };
  window.addEventListener("wheel",prevent,{passive:false});
  window.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey) && ["+","-","=","_","0"].includes(e.key))e.preventDefault();
  });
  window.addEventListener("gesturestart",e=>e.preventDefault(),{passive:false});
  window.addEventListener("gesturechange",e=>e.preventDefault(),{passive:false});
  window.addEventListener("gestureend",e=>e.preventDefault(),{passive:false});
})();
