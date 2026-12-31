/* ---------- Định tuyến đi bộ: nối tại giao điểm và tiếp cận mép công trình ---------- */
// Toạ độ phẳng địa phương (mét) dùng cho phép chiếu lên đoạn đường.
const graph = { nodes: [], edges: [], obstacles: [], buildings: {}, accessCache: {} };
const ROUTE_LAT = 12.2685, ROUTE_LON = 109.2020;
const ROUTE_Y = 111195, ROUTE_X = ROUTE_Y * Math.cos(ROUTE_LAT * Math.PI / 180);
const ROUTE_GAP = 1.5;      // chỉ nối khe hở nhỏ giữa các tuyến, nét đứt ước tính
const ROUTE_ACCESS_MAX = 50; // giới hạn đoạn tiếp cận chưa khảo sát (m)
const BUILDING_ENTRANCES = {}; // bld_id: [[lat, lng], ...] khi có cửa ra vào được khảo sát
// G1 có một lối vào: tạm dừng trên đường phía dưới đối diện G1, hướng G2, không tự vẽ đường đến mép nhà.
// Khi xác nhận tọa độ cửa, thay mục này bằng BUILDING_ENTRANCES.G1.
// A3: chỉ dùng đầu cuối đường 184, nối với cổng chính C01.
const A3_GATE = [12.2687799,109.2006105];
let a3Path = null;
const BUILDING_APPROACHES = {
  G1:[12.268645461143434,109.20382515064918],
  A3:[12.2688552,109.201007]
};
// Hai vị trí nối đi bộ ở Thanh Niên, theo hai lối trên dữ liệu đường hiện có.
// Tọa độ [lat,lng] của hai đầu; không thay đổi đường xe trong SQL hay GeoJSON.
const WALK_CROSSINGS = [
  [[12.2676478,109.2027523],[12.2675726,109.2027633]],
  [[12.2676885,109.2037208],[12.2676052,109.2037105]]
];
const toXY = ll => [(ll[1]-ROUTE_LON)*ROUTE_X, (ll[0]-ROUTE_LAT)*ROUTE_Y];
const toLL = p => [ROUTE_LAT+p[1]/ROUTE_Y, ROUTE_LON+p[0]/ROUTE_X];
const xyDist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const subXY = (a,b) => [a[0]-b[0],a[1]-b[1]];
const crossXY = (a,b) => a[0]*b[1]-a[1]*b[0];
const lerpXY = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const clamp01 = t => Math.max(0,Math.min(1,t));
function projectXY(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],vv=dx*dx+dy*dy;
  const t=vv ? clamp01(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/vv):0;
  const point=lerpXY(a,b,t);
  return {point,t,d:xyDist(p,point)};
}
function segmentBox(a,b,pad=0){
  return [Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,
          Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad];
}
function overlaps(a,b){
  return a[0]<=b[2] && a[2]>=b[0] && a[1]<=b[3] && a[3]>=b[1];
}
function crossing(a,b,c,d){
  const r=subXY(b,a),s=subXY(d,c),q=subXY(c,a),den=crossXY(r,s);
  if(Math.abs(den)<1e-9) return null;
  const t=crossXY(q,s)/den,u=crossXY(q,r)/den;
  if(t < -1e-8 || t > 1+1e-8 || u < -1e-8 || u > 1+1e-8) return null;
  return {t:clamp01(t),u:clamp01(u)};
}
function makePolygon(rings,id){
  const ps=rings.map(r=>r.map(c=>toXY([c[1],c[0]]))).filter(r=>r.length>=3);
  if(!ps.length) return null;
  const pts=ps.flat(), edges=[];
  for(const r of ps) for(let i=0;i<r.length;i++){
    const a=r[i],b=r[(i+1)%r.length]; if(xyDist(a,b)>.001) edges.push([a,b]);
  }
  return {id,rings:ps,edges,box:[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]};
}
function inRing(p,ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j];
    if(projectXY(p,a,b).d<.025) return 0; // ngay trên mép
    if((a[1]>p[1]) !== (b[1]>p[1]) && p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside?1:-1;
}
function inPolygon(p,poly){
  if(!overlaps([p[0],p[1],p[0],p[1]],poly.box))return false;
  if(inRing(p,poly.rings[0])!==1)return false;
  for(const hole of poly.rings.slice(1))if(inRing(p,hole)!==-1)return false;
  return true;
}
function connectorClear(a,b,obstacles=graph.obstacles){
  if(xyDist(a,b)<.03)return true;
  const box=segmentBox(a,b);
  for(const p of obstacles){
    if(!overlaps(box,p.box))continue;
    const ts=[0,1];
    for(const [c,d] of p.edges){
      const hit=crossing(a,b,c,d);
      if(hit)ts.push(hit.t);
    }
    ts.sort((x,y)=>x-y);
    for(let i=1;i<ts.length;i++){
      if(ts[i]-ts[i-1]>1e-7 && inPolygon(lerpXY(a,b,(ts[i]+ts[i-1])/2),p))return false;
    }
  }
  return true;
}
function buildGraph(streetGeo,buildingGeo,vegetationGeo){
  a3Path=null;
  graph.nodes=[];graph.edges=[];graph.obstacles=[];graph.buildings=Object.create(null);graph.accessCache=Object.create(null);
  for(const f of buildingGeo?.features||[]){
    const g=f.geometry,id=f.properties?.bld_id||null;
    const polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
    for(const rings of polys){
      const p=makePolygon(rings,id);if(!p)continue;
      graph.obstacles.push(p);
      if(id)(graph.buildings[id] ||= []).push(p);
    }
  }
  const segments=[],gaps=[],walkLinks=[],nodeMap=new Map(),edgeKeys=new Set();
  const greenery=[];
  for(const f of vegetationGeo?.features||[]){
    const g=f.geometry,polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
    for(const rings of polys){const p=makePolygon(rings,null);if(p)greenery.push(p);}
  }
  const node=p=>{
    const k=p.map(x=>Math.round(x*20)).join(',');
    if(nodeMap.has(k))return nodeMap.get(k);
    const id=graph.nodes.length;graph.nodes.push(p);nodeMap.set(k,id);return id;
  };
  const addEdge=(a,b,kind,privateA3=false)=>{
    const u=node(a),v=node(b);if(u===v)return;
    const k=kind+':'+Math.min(u,v)+','+Math.max(u,v);if(edgeKeys.has(k))return;edgeKeys.add(k);
    graph.edges.push({u,v,kind,privateA3,id:graph.edges.length,a:graph.nodes[u],b:graph.nodes[v],length:xyDist(graph.nodes[u],graph.nodes[v])});
  };
  for(const f of streetGeo?.features||[]){
    const g=f.geometry;
    const lines=g?.type==='LineString'?[g.coordinates]:g?.type==='MultiLineString'?g.coordinates:[];
    for(const line of lines){
      // Lối A3 là nhánh riêng, không tham gia phép nối giao điểm tự động.
      const ll=line.map(c=>[c[1],c[0]]);
      const near=(a,b)=>xyDist(toXY(a),toXY(b))<1;
      if(ll.length>=2 && ((near(ll[0],A3_GATE)&&near(ll.at(-1),BUILDING_APPROACHES.A3))||(near(ll.at(-1),A3_GATE)&&near(ll[0],BUILDING_APPROACHES.A3)))){
        a3Path=near(ll[0],A3_GATE)?ll:ll.reverse(); continue;
      }
      if(Number(f.properties?.id ?? f.properties?.OBJECTID)===184)continue;
      for(let i=1;i<line.length;i++){
        const p=line[i-1],q=line[i];
        if(!p||!q||!p.slice(0,2).every(Number.isFinite)||!q.slice(0,2).every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(q[0])>180||Math.abs(p[1])>90||Math.abs(q[1])>90)continue;
        const a=toXY([p[1],p[0]]),b=toXY([q[1],q[0]]);
        if(xyDist(a,b)<.03)continue;
        segments.push({a,b,privateA3:Number(f.properties?.id ?? f.properties?.OBJECTID)===184,cuts:[0,1],first:i===1,last:i===line.length-1,box:segmentBox(a,b,ROUTE_GAP)});
      }
    }
  }
  // Chia cả hai đoạn tại giao điểm thực; nối khe hở rất ngắn khi đầu đường gần đường khác.
  function endpointOn(src,other,p,flag){
    const z=projectXY(p,other.a,other.b);
    if(z.d<=.025){other.cuts.push(z.t);return;}
    if(flag && z.d<=ROUTE_GAP && connectorClear(p,z.point)){
      other.cuts.push(z.t);gaps.push([p,z.point]);
    }
  }
  for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
    const a=segments[i],b=segments[j];if(!overlaps(a.box,b.box))continue;
    const z=crossing(a.a,a.b,b.a,b.b);
    if(z){a.cuts.push(z.t);b.cuts.push(z.u);}
    endpointOn(a,b,a.a,a.first);endpointOn(a,b,a.b,a.last);
    endpointOn(b,a,b.a,b.first);endpointOn(b,a,b.b,b.last);
  }
  // Chỉ nối các đầu đã chọn, khi hai đầu thực sự khớp đường và không cắt qua nhà/cỏ.
  // Không tăng ngưỡng nối toàn mạng vì có thể sinh lối tắt giả.
  const findAnchor=ll=>{
    const p=toXY(ll);let best=null;
    for(const s of segments){
      const z=projectXY(p,s.a,s.b);
      if(!best||z.d<best.d)best={...z,s};
    }
    return best&&best.d<=1?best:null;
  };
  for(const [from,to] of WALK_CROSSINGS){
    const a=findAnchor(from),b=findAnchor(to);
    if(!a||!b||xyDist(a.point,b.point)>12||!connectorClear(a.point,b.point)||!connectorClear(a.point,b.point,greenery))continue;
    a.s.cuts.push(a.t);b.s.cuts.push(b.t);walkLinks.push([a.point,b.point]);
  }
  for(const s of segments){
    const ts=[...new Set(s.cuts.map(t=>Math.round(t*1e8)/1e8))].sort((a,b)=>a-b);
    for(let i=1;i<ts.length;i++)if(ts[i]-ts[i-1]>1e-8)addEdge(lerpXY(s.a,s.b,ts[i-1]),lerpXY(s.a,s.b,ts[i]),'street',s.privateA3);
  }
  for(const [a,b] of gaps)addEdge(a,b,'gap');
  for(const [a,b] of walkLinks)addEdge(a,b,'walk');
}
function segmentCandidates(a,b,c,d){
  const hit=crossing(a,b,c,d);
  if(hit){const p=lerpXY(a,b,hit.t);return [{access:p,road:p,t:hit.u,d:0}];}
  const q1=projectXY(a,c,d),q2=projectXY(b,c,d),q3=projectXY(c,a,b),q4=projectXY(d,a,b);
  return [{access:a,road:q1.point,t:q1.t,d:q1.d},{access:b,road:q2.point,t:q2.t,d:q2.d},
          {access:q3.point,road:c,t:0,d:q3.d},{access:q4.point,road:d,t:1,d:q4.d}];
}
function keepCandidates(all){
  all.sort((a,b)=>a.d-b.d);
  if(!all.length)return [];
  const near=all[0].d+22;
  // Giữ các lựa chọn tới nhiều đoạn đường, thay vì buộc dùng một nút gần nhất.
  return all.filter(c=>c.d<=Math.min(ROUTE_ACCESS_MAX,near)).slice(0,18);
}
function pointCandidates(p,verified=false){
  const all=[];
  for(const e of graph.edges){
    if(e.kind!=='street'||e.privateA3)continue;
    const z=projectXY(p,e.a,e.b);
    if(z.d>ROUTE_ACCESS_MAX||!connectorClear(p,z.point))continue;
    all.push({edge:e.id,t:z.t,access:p,road:z.point,d:z.d,verified});
  }
  return keepCandidates(all);
}
function buildingCandidates(id){
  if(graph.accessCache[id])return graph.accessCache[id];
  if(id==='A3'){
    if(!a3Path)return graph.accessCache[id]=[];
    const p=toXY(A3_GATE);let best=null;
    for(const e of graph.edges){
      if(e.kind!=='street')continue;
      const z=projectXY(p,e.a,e.b);
      if(z.d<=1&&(!best||z.d<best.d))best={edge:e.id,t:z.t,access:p,road:z.point,d:z.d,verified:false,a3:true};
    }
    return graph.accessCache[id]=best?[best]:[];
  }
  const explicit=BUILDING_ENTRANCES[id];
  if(Array.isArray(explicit)&&explicit.length){
    return graph.accessCache[id]=keepCandidates(explicit.flatMap(ll=>pointCandidates(toXY(ll),true)));
  }
  if(BUILDING_APPROACHES[id]){
    // Chỉ một điểm đến trên mạng đường, không tạo đoạn nối thẳng vào tòa nhà.
    const p=toXY(BUILDING_APPROACHES[id]);
    let nearest=null;
    for(const e of graph.edges){
      if(e.kind!=='street'||(id==='A3'&&!e.privateA3))continue;
      const z=projectXY(p,e.a,e.b);
      if(!nearest||z.d<nearest.snapDistance)nearest={edge:e.id,t:z.t,access:z.point,road:z.point,d:0,snapDistance:z.d,verified:false};
    }
    return graph.accessCache[id]=nearest&&nearest.snapDistance<=1?[nearest]:[];
  }
  const polys=graph.buildings[id]||[], all=[];
  for(const e of graph.edges){
    if(e.kind!=='street'||e.privateA3)continue;
    let best=null;
    for(const p of polys){
      if(!overlaps(segmentBox(e.a,e.b,ROUTE_ACCESS_MAX),p.box))continue;
      for(const [a,b] of p.edges){
        for(const c of segmentCandidates(a,b,e.a,e.b)){
          if(c.d>ROUTE_ACCESS_MAX||(best&&c.d>=best.d)||!connectorClear(c.access,c.road))continue;
          best={...c,edge:e.id,verified:false};
        }
      }
    }
    if(best)all.push(best);
  }
  return graph.accessCache[id]=keepCandidates(all);
}
function accessFor(spec){
  if(spec.kind==='building')return {candidates:buildingCandidates(spec.id),inside:spec.id,verified:!!BUILDING_ENTRANCES[spec.id]};
  const p=toXY([spec.latlng.lat,spec.latlng.lng]);
  const inside=graph.obstacles.find(b=>b.id&&inPolygon(p,b));
  if(inside)return {candidates:buildingCandidates(inside.id),inside:inside.id,verified:!!BUILDING_ENTRANCES[inside.id]};
  return {candidates:pointCandidates(p),inside:null,verified:true};
}
function solveRoute(start,end,penalized){
  const result=solvePublicRoute(start,end,penalized);
  if(!result)return null;
  const fromA3=start.some(c=>c.a3),toA3=end.some(c=>c.a3);
  if(!fromA3&&!toA3)return result;
  if(!a3Path)return null;
  const length=a3Path.slice(1).reduce((sum,p,i)=>sum+xyDist(toXY(p),toXY(a3Path[i])),0);
  if(fromA3){const leg=a3Path.slice().reverse();result.known.unshift(leg);result.pts=leg.concat(result.pts);}
  if(toA3){result.known.push(a3Path.slice());result.pts=result.pts.concat(a3Path);result.end=a3Path.at(-1);}
  result.meters=Math.round(result.meters+length*(Number(fromA3)+Number(toA3)));
  return result;
}
function solvePublicRoute(start,end,penalized){
  const n=graph.nodes.length,nodes=graph.nodes.slice(),adj=nodes.map(()=>[]);
  const source=nodes.length;nodes.push(null);adj.push([]);
  const target=nodes.length;nodes.push(null);adj.push([]);
  const byEdge=new Map();
  for(const [cs,terminal] of [[start,source],[end,target]])for(const c of cs){
    if(!byEdge.has(c.edge))byEdge.set(c.edge,[]);
    byEdge.get(c.edge).push({...c,terminal});
  }
  function link(u,v,a,b,kind,key,weight){
    const meters=xyDist(a,b),cost=meters*(weight||1)*(penalized&&key!=null&&penalized.has(key)?3:1);
    adj[u].push({to:v,a,b,kind,key,meters,cost});
    adj[v].push({to:u,a:b,b:a,kind,key,meters,cost});
  }
  for(const e of graph.edges){
    const cuts=[{t:0,node:e.u},{t:1,node:e.v}],cands=(byEdge.get(e.id)||[]).sort((a,b)=>a.t-b.t);
    for(const c of cands){
      let cut=cuts.find(x=>Math.abs(x.t-c.t)<1e-7);
      if(!cut){cut={t:c.t,node:nodes.length};nodes.push(c.road);adj.push([]);cuts.push(cut);}
      link(c.terminal,cut.node,c.access,nodes[cut.node],'access',null,2.2);
    }
    cuts.sort((a,b)=>a.t-b.t);
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1].node,b=cuts[i].node;if(a!==b)link(a,b,nodes[a],nodes[b],e.kind,e.id,e.kind==='gap'?2.2:e.kind==='walk'?1.25:1);
    }
  }
  // Hàng đợi ưu tiên (min-heap): O((V+E) log V), thay cho quét toàn bộ nút mỗi vòng.
  const dist=Array(nodes.length).fill(Infinity),prev=Array(nodes.length).fill(null);
  const heap=[];
  const before=(a,b)=>a.cost<b.cost||(a.cost===b.cost&&a.u<b.u);
  function push(entry){
    let i=heap.length;heap.push(entry);
    while(i>0){const p=(i-1)>>1;if(!before(entry,heap[p]))break;heap[i]=heap[p];i=p;}
    heap[i]=entry;
  }
  function pop(){
    const first=heap[0],last=heap.pop();
    if(heap.length){
      let i=0;
      while(true){
        let c=i*2+1;if(c>=heap.length)break;
        if(c+1<heap.length&&before(heap[c+1],heap[c]))c++;
        if(!before(heap[c],last))break;
        heap[i]=heap[c];i=c;
      }
      heap[i]=last;
    }
    return first;
  }
  dist[source]=0;push({u:source,cost:0});
  while(heap.length){
    const {u,cost}=pop();
    if(cost!==dist[u])continue;
    if(u===target)break;
    for(const e of adj[u]){
      const next=cost+e.cost;
      if(next<dist[e.to]-1e-9){
        dist[e.to]=next;prev[e.to]={u,e};push({u:e.to,cost:next});
      }
    }
  }
  if(!Number.isFinite(dist[target]))return null;
  const path=[];
  for(let u=target;u!==source;){const p=prev[u];if(!p)return null;path.push(p.e);u=p.u;}
  path.reverse();
  const known=[],estimated=[],keys=new Set(),pts=[],pathSegments=[];
  let total=0,approx=0,walk=0,active=null;
  for(const e of path){
    total+=e.meters;if(e.kind!=='street')approx+=e.meters;if(e.kind==='walk')walk+=e.meters;
    if(e.key!=null&&e.kind==='street')keys.add(e.key);
    if(e.meters<.03){if(!pts.length)pts.push(toLL(e.a));continue;}
    const group=e.kind==='street'?'street':'estimated';
    const a=toLL(e.a),b=toLL(e.b);
    if(!pts.length)pts.push(a);pts.push(b);
    if(!active||active.group!==group){active={group,pts:[a,b]};pathSegments.push(active);}
    else active.pts.push(b);
  }
  for(const seg of pathSegments)(seg.group==='street'?known:estimated).push(seg.pts);
  return {pts,known,estimated,keys,meters:Math.round(total),estimatedM:Math.round(approx),walkM:Math.round(walk),end:path.length?toLL(path[path.length-1].b):null};
}
