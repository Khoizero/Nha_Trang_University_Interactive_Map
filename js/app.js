/* ===== CẤU HÌNH ===== */
const API = '/api';
const PHOTO_DIR = 'photos/';
const COLORS = {'Giảng đường':'#2f6db5','Ký túc xá':'#6d5bc2','Thư viện':'#1fa3c7','Hội trường':'#d98a3d',
                'Khu tự học':'#2fb3a5','Hành chính':'#3f4fa3','Thể thao':'#6bbf8a'};
const EXPECT_ROOMS_TYPES = ['Giảng đường'];
const EXPECT_ROOMS_IDS   = ['NDN'];
const DEFAULT_COLOR = '#7fa6cf';
const CAMPUS_COLOR = '#f8fcf7';
const CAMPUS_OPACITY = .88;
const REF_COLOR = '#d5e3f0';
const VEG_COLOR = '#a7c888';
const GATE_COLOR = '#2868ad';

// Từ khóa nhu cầu sinh viên bổ sung cho tìm kiếm (khi DB chưa điền descr)
const NEED_KEYWORDS = {
  A1: 'lam the sinh vien hoc phi xac nhan giay to dao tao ctsv tai chinh hanh chinh',
  CT: 'cantine an trua an uong ca phe giai khat',
  TV: 'thu vien muon sach doc sach on thi tu hoc',
  G8: 'xuong in photo in an tai lieu',
  CLB: 'cau lac bo sinh vien doan hoi',
  NTD: 'nha thi dau the duc the thao cau long bong ro',
  SBD: 'san bong da the duc',
  NDN: 'nha da nang kinh te ngoai ngu cntt du lich lab'
};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[\s.\-_·/]/g,'').toLowerCase();

const map = L.map('map',{zoomControl:false, minZoom:15, maxZoom:19, zoomSnap:.25, zoomDelta:.5, preferCanvas:true, tapTolerance:15}).setView([12.2685,109.2020],17);
L.control.zoom({position:'topright', zoomInTitle:'Phóng to', zoomOutTitle:'Thu nhỏ'}).addTo(map);
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('Dữ liệu © OpenStreetMap contributors');
['pArea','pLine','pStreet','pRef','pBuilding','pRoute'].forEach((n,i)=>{ map.createPane(n).style.zIndex = 340 + i*10; });
map.getPane('pRoute').style.pointerEvents = 'none';
map.createPane('pVegetation').style.zIndex = 345; // trên nền trường, dưới đường và tòa nhà
map.getPane('pVegetation').style.pointerEvents = 'none';
map.createPane('pGates').style.zIndex = 395; // trên tòa nhà và tuyến đường

const colorOf = p => p.type ? (COLORS[p.type] || DEFAULT_COLOR) : DEFAULT_COLOR;
let activeFilter = null;
const baseStyle = f => {
  const dim = activeFilter && f.properties.type !== activeFilter;
  return {pane:'pBuilding', color:'#2c3e66', weight:1, fillColor:colorOf(f.properties), fillOpacity: dim ? 0.18 : 0.92, opacity: dim ? 0.35 : 1};
};
const HIT = {color:'#d9433a', weight:4, fillOpacity:.95, opacity:1};

const layerById = {}, infoById = {}, roomsByBld = {};
const gateById = Object.create(null);
let gatesLayer = null;
let rooms = [], current = null, marker = null, campusBounds = null;
let userLatLng = null, userMarker = null, routeLayer = null, altRouteLayer = null;

const pinIcon = L.divIcon({className:'pin', iconSize:[30,40], iconAnchor:[15,38],
  html:'<svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 1C7.8 1 2 6.8 2 14c0 9.6 13 24 13 24s13-14.4 13-24C28 6.8 22.2 1 15 1z" fill="#d9433a" stroke="#7f1d1d" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>'});

async function api(path){
  const name = path.replace('/', '');
  try {
    const r = await fetch(API + path);
    if(r.ok) return await r.json();
    if(r.status !== 404){
      let m = ''; try{ m = (await r.json()).error }catch(e){}
      throw Object.assign(new Error(m || ('Lỗi máy chủ (' + r.status + ')')), {fatal:true});
    }
  } catch(e){ if(e.fatal) throw e; }
  const r2 = await fetch('data/' + name + '.json');
  if(!r2.ok) throw new Error('Không đọc được data/' + name + '.json');
  return r2.json();
}

/* ---------- Thảm thực vật và cổng trường ---------- */
const gateTypeLabel = p => p.gate_type === 'main' ? 'Cổng chính' : 'Cổng phụ';
const gateIconHTML = main => `<span class="gate-symbol ${main ? 'main' : 'secondary'}" style="--gate-color:${GATE_COLOR}"><span class="gate-glyph ${main ? 'main' : 'secondary'}" aria-hidden="true"></span></span>`;

function addVegetation(data){
  return L.geoJSON(data, {
    pane:'pVegetation', interactive:false,
    // Nền cỏ sáng, viền rất nhẹ để tiếp giáp tự nhiên với nền khuôn viên.
    style:{color:'#9bbd82', weight:.6, opacity:.23, fillColor:VEG_COLOR, fillOpacity:.74, lineJoin:'round'}
  }).addTo(map);
}

function addGates(data){
  return L.geoJSON(data, {
    pointToLayer:(feature, latlng) => {
      const p = feature.properties || {};
      const main = p.gate_type === 'main';
      const size = main ? 32 : 28;
      return L.marker(latlng, {
        pane:'pGates', title:p.name || gateTypeLabel(p),
        alt:p.name || gateTypeLabel(p),
        icon:L.divIcon({
          className:'gate-icon',
          iconSize:[size,size], iconAnchor:[size/2,size/2],
          popupAnchor:[0,-size/2], tooltipAnchor:[0,-size/2],
          html:gateIconHTML(main)
        })
      });
    },
    onEachFeature:(f, layer) => {
      const p = f.properties || {};
      if(p.gate_id) gateById[p.gate_id] = layer;
      layer.on('click', () => { if(current) closePanel(); });
      layer.bindPopup(`<div class="gate-popup"><strong>${esc(p.name || gateTypeLabel(p))}</strong><small>${esc(gateTypeLabel(p))}</small></div>`);
      layer.bindTooltip(esc(p.name || gateTypeLabel(p)), {permanent:false, direction:'top', offset:[0,-4], className:'gate-tip', opacity:1});
    }
  }).addTo(map);
}

/* ---------- Điều hướng và hiển thị tuyến ---------- */
let routeGraphInputs = null;
let routeGraphReady = false;
function ensureRouteGraph(){
  if(routeGraphReady)return true;
  if(!routeGraphInputs)return false;
  buildGraph(...routeGraphInputs);
  routeGraphReady=true;
  routeGraphInputs=null;
  return true;
}
// Dời bước dựng mạng đường ra sau khi bản đồ đã được vẽ; nếu cần tìm đường
// ngay lập tức thì dựng đồng bộ đúng một lần, không chờ tác vụ nền.
function warmRouteGraph(){
  const run=()=>{try{ensureRouteGraph();}catch(e){console.warn('Chưa dựng được mạng đường',e);}};
  if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:1500});
  else if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>setTimeout(run,0));
  else setTimeout(run,0);
}
function clearRoute(){
  if(altRouteLayer){map.removeLayer(altRouteLayer);altRouteLayer=null;}
  if(routeLayer){map.removeLayer(routeLayer);routeLayer=null;}
  const info=$('route-info');if(info)info.innerHTML='';
}
function drawRouteTo(destId,fromVal){
  clearRoute();
  const info=$('route-info'),dest=layerById[destId];if(!dest||!info)return;
  let fromLL=null,start=null;
  if(fromVal==='__GPS__'){
    if(!userLatLng){info.textContent='Chưa có vị trí GPS. Hãy bấm nút định vị góc phải.';return;}
    fromLL=userLatLng;start={kind:'point',latlng:fromLL};
  }else if(fromVal.startsWith('__GATE__:')){
    const gate=gateById[fromVal.slice(9)];
    if(gate){fromLL=gate.getLatLng();start={kind:'point',latlng:fromLL};}
  }else if(layerById[fromVal]){
    fromLL=layerById[fromVal].getBounds().getCenter();start={kind:'building',id:fromVal};
  }
  if(!start)return;
  if(!ensureRouteGraph()){info.textContent='Đang chuẩn bị dữ liệu đường, vui lòng thử lại.';return;}
  const s=accessFor(start),t=accessFor({kind:'building',id:destId});
  if(s.inside===destId){info.textContent='Điểm xuất phát đã nằm tại công trình này. Bản đồ chưa có dữ liệu chỉ đường trong nhà.';return;}
  if(!s.candidates.length||!t.candidates.length){
    info.textContent=!s.candidates.length?'Chưa xác định được lối nối từ điểm xuất phát đến mạng đường.':'Chưa có lối tiếp cận phù hợp tới công trình này. Cần bổ sung vị trí cửa hoặc đường đi thực tế.';
    return;
  }
  const res=solveRoute(s.candidates,t.candidates);
  if(!res){info.textContent='Hai khu vực chưa có đường nối trong dữ liệu. Hãy thử điểm xuất phát khác hoặc bổ sung đoạn đường thực tế.';return;}
  const alt=solveRoute(s.candidates,t.candidates,res.keys);
  const extra=alt?[...alt.keys].filter(k=>!res.keys.has(k)).reduce((sum,k)=>sum+graph.edges[k].length,0):0;
  const hasAlt=!!(alt&&extra>=15&&alt.meters<=Math.max(res.meters*1.8,res.meters+35)&&alt.known.length);
  const opts={pane:'pRoute',interactive:false,lineCap:'round',lineJoin:'round'};
  const layers=[];
  if(hasAlt){
    const altLayers=[L.polyline(alt.known,{...opts,color:'#38936d',weight:3.5,opacity:.85,dashArray:'6 6'})];
    if(alt.estimated.length)altLayers.push(L.polyline(alt.estimated,{...opts,color:'#b87b25',weight:2.5,opacity:.6,dashArray:'3 6'}));
    altRouteLayer=L.featureGroup(altLayers).addTo(map);
  }
  if(res.known.length)layers.push(L.polyline(res.known,{...opts,color:'#d9433a',weight:4.5,opacity:.95}));
  if(res.estimated.length)layers.push(L.polyline(res.estimated,{...opts,color:'#b87720',weight:3,opacity:.95,dashArray:'5 5'}));
  if(res.end)layers.push(L.circleMarker(res.end,{...opts,radius:5,color:'#fff',weight:2,fillColor:'#b87720',fillOpacity:1}));
  routeLayer=L.featureGroup(layers).addTo(map);
  if(layers.length&&(!campusBounds||campusBounds.pad(.4).contains(fromLL))){
    const grp=hasAlt?L.featureGroup([altRouteLayer,routeLayer]):routeLayer;
    if(grp.getBounds().isValid())map.fitBounds(grp.getBounds(),{paddingTopLeft:innerWidth<=700?[25,105]:[420,105],paddingBottomRight:innerWidth<=700?[25,innerHeight*.49]:[35,35],maxZoom:18});
  }
  const mins=Math.max(1,Math.round(res.meters/75));
  let html=`<div>Tuyến chính: ~${res.meters} m · ${mins} phút đi bộ</div>`;
  if(hasAlt)html+=`<div style="color:#2f855a;font-size:12px;margin-top:4px">Tuyến khác (xanh): ~${alt.meters} m · ${Math.max(1,Math.round(alt.meters/75))} phút</div>`;
  if(res.estimatedM>0)html+=`<div class="route-estimate">Nét đứt vàng: ~${res.estimatedM} m nối ước tính, hãy kiểm tra lối đi thực tế.</div>`;
  if(res.walkM>0)html+='<div class="route-note">Có đoạn chuyển tiếp đi bộ qua đường Thanh Niên; hãy chọn nơi qua đường an toàn.</div>';
  if(destId==='A3')html+='<div class="route-note">A3: bắt buộc qua cổng chính C01, sau đó theo lối riêng (bản sửa 7).</div>';
  else if(BUILDING_APPROACHES[destId]&&!t.verified)html+='<div class="route-note">Lối vào G1 ở phía dưới, hướng đường gần G2. Chỉ đường đến điểm tiếp cận trên đường; tọa độ cửa chưa được đo.</div>';
  else if(!t.verified)html+='<div class="route-note">Điểm đến là mép công trình gần đường; cửa ra vào chưa được khảo sát.</div>';
  if(s.inside==='A3')html+='<div class="route-note">Xuất phát A3: đi theo lối riêng về cổng chính.</div>';
  else if(BUILDING_APPROACHES[s.inside]&&!s.verified)html+='<div class="route-note">Điểm xuất phát G1 là điểm tiếp cận tạm trên đường.</div>';
  if(start.kind==='point'&&s.inside)html+='<div class="route-note">GPS ở trong công trình; bắt đầu từ mép công trình, chưa có chỉ đường trong nhà.</div>';
  info.innerHTML=html;
}

/* ---------- Bộ lọc loại công trình ---------- */
function applyFilter(type){
  activeFilter = (activeFilter === type) ? null : type;
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', (c.dataset.t || null) === activeFilter));
  Object.keys(layerById).forEach(id => {
    if(id !== current) layerById[id].setStyle(baseStyle(layerById[id].feature));
  });
}

/* ---------- Chọn tòa nhà ---------- */
function clearSel(){
  clearRoute();
  if(current && layerById[current]) layerById[current].setStyle(baseStyle(layerById[current].feature));
  if(marker){ map.removeLayer(marker); marker = null; }
  current = null;
}
function select(id, hitUid){
  const layer = layerById[id]; if(!layer) return;
  $('sugg').innerHTML = '';
  clearSel();
  current = id;
  layer.setStyle(HIT); layer.bringToFront();
  const b = layer.getBounds();
  marker = L.marker(b.getCenter(), {icon:pinIcon, interactive:false, keyboard:false}).addTo(map);
  renderPanel(id, hitUid);
  const mobile = innerWidth <= 700;
  map.fitBounds(b, {paddingTopLeft: mobile ? [20,100] : [416,100], paddingBottomRight: mobile ? [20, innerHeight*0.48] : [20,20], maxZoom:19});
  history.replaceState(null, '', '?b=' + encodeURIComponent(id));
}
function closePanel(){
  $('panel').classList.remove('open');
  clearSel();
  history.replaceState(null, '', location.pathname);
}
function renderPanel(id, hitUid){
  const p = infoById[id], list = roomsByBld[id] || [];
  const floors = {};
  list.forEach(r => (floors[r.floor] = floors[r.floor] || []).push(r));
  const floorHtml = Object.keys(floors).map(Number).sort((a,b)=>a-b).map(fl =>
    `<div class="floor"><b>Tầng ${fl}</b><div class="rms">${floors[fl].map(r => {
      const short = r.room_id ? r.room_id.slice(id.length + 1) : '';
      return `<div class="rm${r.uid===hitUid?' hit':''}" data-u="${r.uid}" title="${esc(r.room_id || r.name)}">` +
        (short ? `<b>${esc(short)}</b>` : '') + (r.name ? `<span>${esc(r.name)}</span>` : '') + '</div>';
    }).join('')}</div></div>`).join('');
  const expectRooms = EXPECT_ROOMS_TYPES.includes(p.type) || EXPECT_ROOMS_IDS.includes(id);
  const roomsHtml = list.length ? '<h3>Phòng học</h3>' + floorHtml
                  : (expectRooms ? '<h3>Phòng học</h3><p>Chưa có danh sách phòng.</p>' : '');
  const photo = p.photo ? `<img src="${esc(PHOTO_DIR + p.photo)}" alt="${esc(p.name)}" loading="lazy" decoding="async" onerror="this.remove()">` : '';

  $('panel').innerHTML = `<button class="close" aria-label="Đóng">×</button>${photo}
    <div class="body">
      <span class="tag" style="background:${colorOf(p)}">${esc(p.type || 'Tòa ' + id)}</span>
      <h2>${esc(p.name || id)}</h2>
      ${p.descr ? `<p>${esc(p.descr)}</p>` : ''}
      <div class="actions">
        <button class="btn primary" type="button" id="btn-route">Chỉ đường tới đây</button>
        <button class="btn" type="button" id="btn-share">Sao chép link</button>
      </div>
      <div class="route-box" id="route-box" hidden>
        <button class="route-gps" type="button" id="route-gps">📍 Từ vị trí của tôi (GPS)</button>
        <input id="route-from-q" type="search" placeholder="Hoặc chọn tòa nhà, cổng trường..." autocomplete="off">
        <ul class="route-sugg" id="route-sugg"></ul>
        <div class="route-info" id="route-info"></div>
      </div>
      ${roomsHtml}
    </div>`;
  $('panel').classList.add('open');
  $('panel').scrollTop = 0;
  $('panel').querySelector('.close').onclick = closePanel;
  $('btn-route').onclick = () => {
    const box = $('route-box');
    box.hidden = !box.hidden;
    if(!box.hidden && userLatLng) drawRouteTo(id, '__GPS__');
  };
  $('route-gps').onclick = () => {
    $('route-sugg').innerHTML = '';
    if(userLatLng){ drawRouteTo(id, '__GPS__'); return; }
    if(!navigator.geolocation){ $('route-info').innerHTML = '<span>Trình duyệt không hỗ trợ GPS.</span>'; return; }
    $('route-info').innerHTML = '<span>Đang lấy vị trí GPS...</span>';
    navigator.geolocation.getCurrentPosition(pos => {
      userLatLng = L.latLng(pos.coords.latitude, pos.coords.longitude);
      if(userMarker) map.removeLayer(userMarker);
      userMarker = L.marker(userLatLng, {icon: L.divIcon({className:'', iconSize:[14,14], iconAnchor:[7,7], html:'<div class="gps-dot"></div>'})}).addTo(map);
      if(current===id)drawRouteTo(id, '__GPS__');
    }, err => {
      if(current!==id)return;
      $('route-info').innerHTML = '<span>Không lấy được GPS: ' + esc(err.message) + '</span>';
    }, {enableHighAccuracy:true, timeout:8000});
  };
  const origins = [
    ...Object.keys(infoById).filter(k=>k!==id).sort().map(bid=>({bid, nm:infoById[bid].name||bid, label:bid, searchId:bid})),
    ...Object.entries(gateById).map(([gid,layer])=>({bid:'__GATE__:'+gid, nm:layer.feature.properties.name||gateTypeLabel(layer.feature.properties), label:gateTypeLabel(layer.feature.properties), searchId:gid}))
  ].map(m=>({...m,kb:key(m.searchId),kn:key(m.nm),kl:key(m.label)}));
  let rMatches = [];
  $('route-from-q').oninput = () => {
    const k = key($('route-from-q').value);
    if(!k){ rMatches = []; $('route-sugg').innerHTML = ''; return; }
    rMatches = origins.map(m => {
      const {kb,kn,kl}=m;
      let s = 9;
      if(kb.startsWith(k)) s = 0;
      else if(kn.startsWith(k)||kl.startsWith(k)) s = 1;
      else if(kb.includes(k)||kn.includes(k)||kl.includes(k)) s = 2;
      return {...m,s};
    }).filter(x => x.s < 9).sort((a,b) => a.s - b.s || a.label.localeCompare(b.label)).slice(0, 5);
    $('route-sugg').innerHTML = rMatches.map((m,i) => `<li data-i="${i}"><b>${esc(m.label)}</b><span>${esc(m.nm)}</span></li>`).join('');
  };
  const pickOrigin = m => {
    if(!m) return;
    $('route-from-q').value = m.bid.startsWith('__GATE__:') ? m.nm : m.label + ' - ' + m.nm;
    $('route-sugg').innerHTML = '';
    $('route-from-q').blur();
    drawRouteTo(id, m.bid);
  };
  $('route-from-q').onkeydown = e => { if(e.key === 'Enter' && rMatches.length) pickOrigin(rMatches[0]); };
  $('route-sugg').onclick = e => { const li = e.target.closest('li[data-i]'); if(li) pickOrigin(rMatches[+li.dataset.i]); };
  $('btn-share').onclick = async () => {
    const url = location.origin + location.pathname + '?b=' + encodeURIComponent(id);
    try { await navigator.clipboard.writeText(url); $('btn-share').textContent = 'Đã chép link!'; }
    catch { prompt('Sao chép link tòa nhà:', url); }
    setTimeout(() => { if($('btn-share')) $('btn-share').textContent = 'Sao chép link'; }, 1800);
  };
  const hit = $('panel').querySelector('.rm.hit'); if(hit) hit.scrollIntoView({block:'nearest'});
}

/* ---------- Tìm kiếm ---------- */
let index = [], items = [], sel = -1;
function buildIndex(){
  index = [];
  Object.keys(infoById).forEach(id => {
    const p = infoById[id];
    index.push({label:p.name || id, sub:'Tòa ' + id, id, keys:[key(id), key(p.name), key(p.descr), key(NEED_KEYWORDS[id])], rank:0});
  });
  Object.entries(gateById).forEach(([id, layer]) => {
    const p = layer.feature.properties;
    index.push({label:p.name || gateTypeLabel(p), sub:gateTypeLabel(p),
      gateId:id, keys:[key(id), key(p.name), key(gateTypeLabel(p))], rank:0});
  });
  rooms.forEach(r => {
    const bn = infoById[r.bld_id] ? (infoById[r.bld_id].name || r.bld_id) : r.bld_id;
    index.push({label:r.room_id || r.name, sub:(r.room_id && r.name ? r.name + ' · ' : '') + 'Tầng ' + r.floor + ' · ' + bn,
      id:r.bld_id, uid:r.uid, keys:[key(r.room_id), key(r.name)], rank:r.room_id ? 1 : 2});
  });
}
function search(text){
  const k = key(text); if(!k) return [];
  const buckets = Array.from({length:9},()=>[]);
  index.forEach(it => {
    let s = 9;
    it.keys.forEach((x, idx) => {
      if(!x) return;
      if(x.startsWith(k)) s = Math.min(s, idx <= 1 ? 0 : 1);
      else if(x.includes(k)) s = Math.min(s, idx <= 1 ? 1 : 2);
    });
    if(s < 9){
      const bucket=buckets[s*3+it.rank];
      if(bucket.length<8)bucket.push(it);
    }
  });
  return buckets.flat().slice(0,8);
}
function showSugg(){
  const t = $('q').value.trim();
  items = search(t); sel = -1;
  $('sugg').innerHTML = !t ? '' : items.length
    ? items.map((it,i) => `<li data-i="${i}">${esc(it.label)}<small>${esc(it.sub)}</small></li>`).join('')
    : '<li class="none">Không tìm thấy. Thử nhập mã phòng (G2.304) hoặc tên cổng.</li>';
}
function pick(it){
  if(!it) return;
  cancelSuggestionFrame();
  $('q').value = it.label; $('sugg').innerHTML = ''; $('q').blur();
  if(it.gateId){
    const gate = gateById[it.gateId];
    if(!gate) return;
    closePanel();
    if(gatesLayer && !map.hasLayer(gatesLayer)) gatesLayer.addTo(map);
    map.setView(gate.getLatLng(), 18);
    gate.openPopup();
    return;
  }
  select(it.id, it.uid);
}
let suggestionFrame = null;
function cancelSuggestionFrame(){
  if(suggestionFrame!==null){cancelAnimationFrame(suggestionFrame);suggestionFrame=null;}
}
function scheduleSuggestions(){
  if(typeof requestAnimationFrame!=='function'||typeof cancelAnimationFrame!=='function'){showSugg();return;}
  cancelSuggestionFrame();
  suggestionFrame=requestAnimationFrame(()=>{suggestionFrame=null;showSugg();});
}
$('q').addEventListener('input',scheduleSuggestions);
$('q').addEventListener('keydown', e => {
  if(suggestionFrame!==null){cancelSuggestionFrame();showSugg();}
  const lis = [...$('sugg').querySelectorAll('li[data-i]')];
  if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    e.preventDefault(); if(!lis.length) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length;
    lis.forEach((l,i) => l.classList.toggle('on', i === sel));
  } else if(e.key === 'Enter'){ pick(items[sel >= 0 ? sel : 0]); }
  else if(e.key === 'Escape'){ $('sugg').innerHTML = ''; closePanel(); }
});
$('sugg').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if(li) pick(items[+li.dataset.i]); });

/* ---------- Nút GPS định vị ---------- */
const gpsCtrl = L.control({position:'topright'});
gpsCtrl.onAdd = () => {
  const wrap = L.DomUtil.create('div', 'leaflet-bar gps-control');
  const btn = L.DomUtil.create('button', 'gps-btn', wrap);
  btn.type = 'button'; btn.title = 'Vị trí của tôi (GPS)';
  btn.setAttribute('aria-label','Vị trí của tôi (GPS)');
  btn.setAttribute('aria-pressed','false');
  btn.innerHTML = '<span class="gps-target" aria-hidden="true"></span>';
  L.DomEvent.disableClickPropagation(wrap);
  btn.onclick = () => {
    if(!navigator.geolocation){ alert('Trình duyệt không hỗ trợ định vị GPS.'); return; }
    btn.disabled = true;
    btn.setAttribute('aria-busy','true');
    btn.classList.add('loading');
    const done = () => {
      btn.disabled = false;
      btn.setAttribute('aria-busy','false');
      btn.classList.remove('loading');
    };
    navigator.geolocation.getCurrentPosition(pos => {
      userLatLng = L.latLng(pos.coords.latitude, pos.coords.longitude);
      if(userMarker) map.removeLayer(userMarker);
      userMarker = L.marker(userLatLng, {icon: L.divIcon({className:'', iconSize:[14,14], iconAnchor:[7,7], html:'<div class="gps-dot"></div>'})}).addTo(map);
      map.setView(userLatLng, 18);
      btn.classList.add('active');
      btn.setAttribute('aria-pressed','true');
      done();
    }, err => {
      done();
      alert('Không lấy được vị trí GPS: ' + err.message);
    }, {enableHighAccuracy:true, timeout:8000});
  };
  return wrap;
};
gpsCtrl.addTo(map);

/* ---------- Khởi động ---------- */
(async () => {
  try {
    const extraData = Promise.allSettled([api('/vegetation'), api('/gates')]);
    const [bd, st, bg, rm] = await Promise.all([api('/boundary'), api('/streets'), api('/buildings'), api('/rooms')]);

    const area = L.geoJSON(bd.area, {pane:'pArea', interactive:false, style:{color:'#3f4fa3', weight:0, fillColor:CAMPUS_COLOR, fillOpacity:CAMPUS_OPACITY}}).addTo(map);
    L.geoJSON(bd.line, {pane:'pLine', interactive:false, style:{color:'#3f4fa3', weight:2.1, opacity:.92, dashArray:'7 5', lineCap:'round'}}).addTo(map);
    // Lòng đường sáng và mép xanh xám vẫn đồng bộ với bảng màu NTU gốc.
    L.geoJSON(st, {pane:'pStreet', interactive:false, style:{color:'#8197b0', weight:4.6, opacity:.92, lineCap:'round', lineJoin:'round'}}).addTo(map);
    L.geoJSON(st, {pane:'pStreet', interactive:false, style:{color:'#f9fbff', weight:2.8, opacity:1, lineCap:'round', lineJoin:'round'}}).addTo(map);

    L.geoJSON(bg, {pane:'pRef', interactive:false, filter:f => !f.properties.bld_id,
      style:{pane:'pRef', color:'#9db4cc', weight:1, fillColor:REF_COLOR, fillOpacity:.85}}).addTo(map);

    L.geoJSON(bg, {
      filter: f => !!f.properties.bld_id,
      style: baseStyle,
      onEachFeature: (f, layer) => {
        const id = f.properties.bld_id;
        layerById[id] = layer; infoById[id] = f.properties;
        layer.on('click', () => select(id));
        layer.bindTooltip(id, {permanent:true, direction:'center', className:'lbl'});
      }
    }).addTo(map);

    // Nạp hai lớp độc lập để lỗi dữ liệu mới không làm mất bản đồ chính.
    const [vegResult, gateResult] = await extraData;
    routeGraphInputs=[st,bg,vegResult.status === 'fulfilled' ? vegResult.value : null];
    const missingLayers = [];
    let vegetationLayer = null;
    if(vegResult.status === 'fulfilled'){
      vegetationLayer = addVegetation(vegResult.value);
    } else {
      missingLayers.push('thảm thực vật');
      console.warn('Không tải được thảm thực vật', vegResult.reason);
    }
    if(gateResult.status === 'fulfilled'){
      gatesLayer = addGates(gateResult.value);
    } else {
      missingLayers.push('cổng trường');
      console.warn('Không tải được cổng trường', gateResult.reason);
    }
    if(missingLayers.length){
      const status = L.control({position:'bottomleft'});
      status.onAdd = () => {
        const el = L.DomUtil.create('div','layer-status');
        el.textContent = 'Chưa tải được ' + missingLayers.join(', ') + '. Kiểm tra API hoặc thư mục data.';
        el.setAttribute('role','status');
        return el;
      };
      status.addTo(map);
    }

    rooms = rm.map((r,i) => ({...r, uid:i}));
    rooms.forEach(r => (roomsByBld[r.bld_id] = roomsByBld[r.bld_id] || []).push(r));
    buildIndex();

    const types = [...new Set(Object.values(infoById).map(p => p.type).filter(Boolean))];
    if(types.length){
      $('filters').innerHTML = `<button class="chip on" data-t="">Tất cả</button>` +
        types.map(t => `<button class="chip" data-t="${esc(t)}"><i style="background:${COLORS[t] || DEFAULT_COLOR}"></i>${esc(t)}</button>`).join('');
      $('filters').onclick = e => { const b = e.target.closest('.chip'); if(b) applyFilter(b.dataset.t || null); };

    }
    const lg = L.control({position:'bottomright'});
    lg.onAdd = () => {
      const d = L.DomUtil.create('div','legend');
      d.innerHTML = types.map(t => `<div><i style="background:${COLORS[t] || DEFAULT_COLOR}"></i>${esc(t)}</div>`).join('') +
        `<div><i style="background:${REF_COLOR}"></i>Công trình khác</div>` +
        (vegetationLayer ? `<div><i style="background:${VEG_COLOR}"></i>Thảm thực vật</div>` : '') +
        (gatesLayer ? `<div>${gateIconHTML(true)}Cổng chính</div><div>${gateIconHTML(false)}Cổng phụ</div>` : '');
      return d;
    };
    lg.addTo(map);

    const bounds = area.getBounds();
    campusBounds = bounds;
    map.fitBounds(bounds, {
      paddingTopLeft: innerWidth <= 700 ? [22,95] : [65,120],
      paddingBottomRight: innerWidth <= 700 ? [22,50] : [85,80]
    });
    map.setMaxBounds(bounds.pad(0.4));
    const toggle = () => $('map').classList.toggle('hide-lbl', map.getZoom() < 17);
    map.on('zoomend', toggle); toggle();
    map.on('click', () => { cancelSuggestionFrame(); $('sugg').innerHTML = ''; });

    const want = new URLSearchParams(location.search).get('b');
    if(want){ const id = Object.keys(layerById).find(k => k.toLowerCase() === want.toLowerCase()); if(id) select(id); }
    warmRouteGraph();
  } catch(e){
    $('msgtxt').textContent = e.message + '. Chạy trên máy bạn: kiểm tra SQL Server LocalDB và appsettings.json. Bản đưa lên mạng: kiểm tra thư mục data.';
    $('msg').classList.add('show');
  }
})();
