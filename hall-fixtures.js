import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const railZ = 0;
export const wallFront = -3.16;
export const railTop = 1.60;
export const stationX = [-7.2, -4.8, -2.4, 2.4, 4.8, 7.2];
export const trayDrop = .84;
export const rimHeight = .43;
const metal = (color, roughness=.48, metalness=.0) => new T.MeshStandardMaterial({color,roughness,metalness});
const white=metal('#e7e9e9',.39,.12), plaster=metal('#dce3e9',.86);
const cabinetMetal=metal('#b4c1d0',.39,.32);
const porcelain=metal('#f5f6ee',.36,.14), silver=metal('#aab8c6',.32,.69), chrome=metal('#cad5df',.22,.87);
const graphite=metal('#233247',.51,.54), cobalt=metal('#10389b',.32,.34), darkBlue=metal('#122b5e',.39,.47);
const glass=new T.MeshPhysicalMaterial({color:0x9fd3f3,transparent:true,opacity:.14,roughness:.18,metalness:.04,depthWrite:false});
const lamp=new T.MeshBasicMaterial({color:0xf3f7ff,toneMapped:false});
const geo=new Map();
function geometry(key, make) {if(!geo.has(key))geo.set(key,make());return geo.get(key);}
function mesh(parent,g,m,x,y,z) {
  const o=new T.Mesh(g,m);o.position.set(x,y,z);
  o.castShadow=!m.transparent && !m.isMeshBasicMaterial;o.receiveShadow=!m.transparent;
  parent.add(o);return o;
}
function box(p,x,y,z,w,h,d,m,r=0) {
  const g=geometry([w,h,d,r].join('/'),()=>r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d));
  return mesh(p,g,m,x,y,z);
}
function cylinder(p,x,y,z,r,h,m,n=28) {
  return mesh(p,geometry('c'+[r,h,n].join('/'),()=>new T.CylinderGeometry(r,r,h,n)),m,x,y,z);
}
function ink(w,h,paint) {
  const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
}
function print(p,x,y,z,w,h,material) {
  return mesh(p,geometry('p'+w+'/'+h,()=>new T.PlaneGeometry(w,h)),material,x,y,z);
}
// A station, the moving carriage and each carrier can be rendered in a few material batches.
function batch(group) {
  const batches=new Map();
  for(const child of [...group.children]){
    if(!child.isMesh || child.material.transparent)continue;
    child.updateMatrix();
    const g=child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone();
    g.applyMatrix4(child.matrix);
    if(!batches.has(child.material))batches.set(child.material,[]);
    batches.get(child.material).push(g);group.remove(child);
  }
  for(const [material,geometries] of batches){
    const g=mergeGeometries(geometries);
    const merged=mesh(group,g,material,0,0,0);
    geometries.forEach(part=>part.dispose());
    if(material===plaster)merged.castShadow=false;
  }
}
function plaque(number,name,selected=false){
  return ink(640,112,(c,w,h)=>{
    c.fillStyle=selected?'#1235a4':'#e5e9ef';c.fillRect(0,0,w,h);
    c.fillStyle=selected?'#f2f5ff':'#143983';c.font='bold 76px "MF Mark", sans-serif';
    c.fillText(number,18,83);c.fillRect(101,21,2,69);
    c.font='bold 37px "Hiragino Sans GB", "PingFang SC", sans-serif';c.fillText(name,123,72);
  });
}
let softFootprint;
function contact(p,x,z,w,d,opacity=1){
  if(!softFootprint)softFootprint=ink(128,128,(c)=>{
    const shade=c.createRadialGradient(64,64,2,64,64,63);
    shade.addColorStop(0,'rgba(22,37,62,.41)');shade.addColorStop(.4,'rgba(25,43,66,.29)');
    shade.addColorStop(1,'rgba(35,55,75,0)');c.fillStyle=shade;c.fillRect(0,0,128,128);
  });
  const m=softFootprint.clone();m.opacity=opacity;m.polygonOffset=true;m.polygonOffsetFactor=-1;
  const patch=print(p,x,.004,z,w,d,m);patch.rotation.x=-Math.PI/2;patch.renderOrder=1;
}
export function architecture(scene,deck){
  const room=new T.Group();scene.add(room);
  const tile=document.createElement('canvas');tile.width=tile.height=128;
  const ctx=tile.getContext('2d'),pixels=ctx.createImageData(128,128);let seed=37;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const tone=232+(seed>>>28);
    pixels.data.set([tone,tone,tone,255],i);
  }
  const grain=new T.CanvasTexture(tile);ctx.putImageData(pixels,0,0);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(38,20);grain.colorSpace=T.SRGBColorSpace;grain.anisotropy=4;
  plaster.map=grain;plaster.color.set('#bcc8d4');plaster.needsUpdate=true;
  const sill=deck-.15,lintel=deck+1.16,wallBack=wallFront-1.76;
  box(room,0,-.16,0,80,.30,42,plaster);
  box(room,0,4.3,wallBack,62,8.6,.22,white);
  // The wall has six real apertures. The moving cassettes occupy the recess behind its face.
  box(room,0,sill/2,wallFront-.17,44,sill,.34,white,.018);
  box(room,0,(lintel+7.25)/2,wallFront-.015,44,7.25-lintel,.030,white);
  box(room,0,lintel+.43,wallFront-.25,44,.86,.15,white);
  box(room,0,(lintel+.91+7.25)/2,wallFront-.18,44,7.25-lintel-.91,.32,white);
  let left=-22;
  for(const x of stationX){
    const edge=x-1.05;
    box(room,(left+edge)/2,(lintel+sill)/2,wallFront-.17,edge-left,lintel-sill,.34,cabinetMetal);
    left=x+1.05;
  }
  box(room,(left+22)/2,(lintel+sill)/2,wallFront-.17,22-left,lintel-sill,.34,cabinetMetal);
  box(room,0,sill-.04,wallFront+.032,44,.045,.079,silver,.009);
  box(room,0,lintel+.10,wallFront+.026,44,.034,.059,silver);
  box(room,0,.107,wallFront+.032,44,.18,.085,graphite,.012);
  for(let x=-15.6;x<=16;x+=2.4){
    box(room,x,4.92,wallFront+.004,.009,4.48,.009,silver);
    box(room,x,-.008,0,.012,.004,15,silver);
  }
  for(const z of [-2.9,3.4,6.3])box(room,0,-.008,z,45,.004,.012,silver);
  const mural=ink(2048,384,(c,w,h)=>{
    c.fillStyle='#183bb1';c.fillRect(0,0,w,h);c.strokeStyle='#668bf5';c.lineWidth=3;
    for(let r=180;r<720;r+=33){c.beginPath();c.arc(1760,568,r,0,Math.PI*2);c.stroke();}
    c.fillStyle='#eff3ff';c.font='700 144px "MF Mark", sans-serif';c.fillText('MICROFORMA',78,215);
    c.font='38px "MF Mark",sans-serif';c.fillText('BLENDER CELL BIOLOGY',85,293);
  });
  box(room,-4.85,4.46,wallFront+.035,6.64,1.33,.06,cobalt,.03);
  print(room,-4.85,4.46,wallFront+.075,6.58,1.24,mural);
  for(const x of [-12.5,10.5]){
    box(room,x,3.53,wallFront+.12,.34,7.06,.32,porcelain,.03);
    box(room,x+.10,3.5,wallFront+.295,.035,6.6,.022,lamp);
  }
  for(const side of [-1,1]){
    box(room,side*21.7,3.65,3.1,.22,7.30,13,plaster);
    box(room,side*21.56,.20,3.1,.08,.28,13,silver);
    for(let i=0;i<6;i++)box(room,side*21.55,3.55,-2.5+i*2.15,.06,6.9,.04,white);
  }
  box(room,0,6.77,-1.80,42,.12,.12,chrome,.018);
  for(let x=-15;x<=15;x+=3){
    cylinder(room,x,6.57,-1.80,.117,.30,graphite,16);
    cylinder(room,x,6.41,-1.80,.093,.027,lamp,16);
  }
  box(room,0,6.62,wallFront+.15,45,.135,.42,porcelain,.025);
  box(room,0,6.54,wallFront+.32,45,.024,.056,lamp);
  // The rail bed is carried by anchored I-sections. The running surfaces stay on a single datum.
  const lift=railTop-.46;
  contact(room,0,railZ,19,3.55,.44);
  for(let x=-8.4;x<9;x+=2.8){
    contact(room,x,railZ,1.65,2.65,.82);
    box(room,x,.039,railZ,.73,.082,1.53,graphite,.023);
    for(const dz of [-.55,.55]){
      box(room,x,lift*.5,railZ+dz,.30,lift,.22,silver,.019);
      box(room,x,lift*.5,railZ+dz,.39,lift,.065,white,.012);
    }
    box(room,x,lift-.035,railZ,.61,.13,1.87,graphite,.02);
  }
  box(room,0,lift+.055,railZ,18.6,.17,1.99,graphite,.04);
  box(room,0,lift+.145,railZ,18.45,.09,1.88,silver,.018);
  for(const dz of [-.69,.69]){
    box(room,0,lift+.214,railZ+dz,18.07,.11,.20,darkBlue,.018);
    box(room,0,lift+.282,railZ+dz,18.10,.086,.128,chrome,.014);
    for(let x=-8.7;x<9;x+=.72)cylinder(room,x,lift+.196,railZ+dz+Math.sign(dz)*.15,.042,.025,graphite,12);
  }
  for(const x of [-9.06,9.06])box(room,x,lift+.31,railZ,.19,.41,1.86,cobalt,.025);
  for(let x=-14;x<15;x+=.58)box(room,x,.001,3.70,.30,.010,.03,cobalt);
  batch(room);
}
export function makeCarriage(){
  const c=new T.Group();
  const mount=.46,lidThickness=.03,bodyHeight=.098;
  for(const x of [-.79,.79])for(const z of [-.69,.69]){
    box(c,x,.33,z,.46,.17,.27,graphite,.026);
    box(c,x,.35,z,.32,.09,.30,silver,.015);
  }
  box(c,0,mount-lidThickness-bodyHeight/2,0,2.19,bodyHeight,2.28,darkBlue,.038);
  box(c,0,mount-lidThickness/2,0,2.13,lidThickness,2.22,silver,.012);
  for(const x of [-.96,.96])for(const z of [-1,1])cylinder(c,x,.467,z,.046,.025,chrome,12);
  batch(c);c.children.forEach(o=>o.position.y+=railTop-mount);return c;
}
export function buildCase(scene,info,tcp,onStand=false) {
  const x=tcp.x,z=tcp.z,deck=tcp.y-trayDrop;
  if(onStand){
    const group=new T.Group();group.position.set(x,0,z);scene.add(group);
    contact(group,0,0,2.69,2.65,.88);
    cylinder(group,0,.052,0,.99,.09,darkBlue,64);
    cylinder(group,0,deck*.48,0,.77,deck*.90,white,72);
    cylinder(group,0,deck-.075,0,.95,.12,cobalt,72);
    cylinder(group,0,deck-.021,0,.94,.042,porcelain,72);
    const band=new T.CylinderGeometry(.775,.775,.172,24,1,true,-.64,1.28);
    mesh(group,band,plaque('◎','观看台',true),0,deck*.54,0);
    batch(group);return group;
  }
  const depth=1.64,closedZ=wallFront-depth/2,travel=z-closedZ,slotTop=deck+1.16;
  const fixed=new T.Group();fixed.position.x=x;scene.add(fixed);
  box(fixed,0,deck+.48,wallFront-1.67,2.08,1.30,.08,graphite);
  box(fixed,0,deck-.14,closedZ,2.08,.085,depth,silver);
  box(fixed,0,slotTop-.017,closedZ-.085,2.08,.034,depth-.17,graphite);
  for(const side of [-1,1]){
    box(fixed,side*1.029,deck+.98,wallFront-.078,.022,1.91,.086,chrome);
    box(fixed,side*1.017,deck+.5,closedZ,.049,1.3,depth,graphite);
    box(fixed,side*.951,deck+.015,closedZ,.098,.15,depth-.022,chrome,.012);
  }
  box(fixed,0,slotTop-.035,wallFront-.14,1.87,.035,.048,lamp);
  batch(fixed);
  const mid=new T.Group(),drawer=new T.Group(),shutter=new T.Group();scene.add(mid,drawer,shutter);
  mid.position.x=drawer.position.x=shutter.position.x=x;
  for(const side of [-1,1]){
    box(mid,side*.908,deck+.021,0,.063,.096,depth-.07,silver,.007);
    box(drawer,side*.858,deck+.027,0,.046,.060,depth-.10,chrome,.007);
    box(drawer,side*.827,deck+rimHeight/2,0,.038,rimHeight,depth-.10,glass);
    box(drawer,side*.83,deck+rimHeight,0,.05,.025,depth-.08,silver,.008);
  }
  box(drawer,0,deck-.059,0,1.77,.08,depth-.065,silver,.02);
  box(drawer,0,deck-.009,0,1.63,.018,depth-.16,darkBlue,.006);
  box(drawer,0,deck+.145,-depth/2+.05,1.73,.29,.040,white,.008);
  box(drawer,0,deck+.141,depth/2,2.035,.55,.069,white,.025);
  box(drawer,0,deck+.39,depth/2+.032,1.96,.034,.041,chrome,.006);
  const face=print(drawer,-.13,deck+.145,depth/2+.038,1.44,.252,plaque(info.number,info.title));
  face.userData.activeMaterial=plaque(info.number,info.title,true);face.userData.idleMaterial=face.material;
  box(drawer,.765,deck+.15,depth/2+.046,.24,.06,.056,darkBlue,.009);
  const shade=slotTop-(deck+.43);
  box(shutter,0,shade/2,0,2.00,shade,.027,glass);
  for(const side of [-1,1])box(shutter,side*.993,shade/2,0,.032,shade,.046,silver,.005);
  box(shutter,0,.019,0,2.015,.035,.046,chrome,.006);
  shutter.position.z=wallFront-.076;
  batch(mid);batch(drawer);batch(shutter);
  const hit=new T.Mesh(new T.BoxGeometry(2.07,1.29,.18));hit.layers.set(1);hit.userData.id=info.id;
  hit.position.set(x,deck+.50,wallFront+.02);scene.add(hit);
  const pullHit=new T.Mesh(new T.BoxGeometry(1.79,.55,depth));pullHit.layers.set(1);pullHit.userData.id=info.id;scene.add(pullHit);
  function slide(t){
    const lift=Math.min(1,t/.28),pull=Math.max(0,(t-.28)/.72);
    const curve=v=>v*v*(3-2*v);
    shutter.position.y=deck+.425+.81*curve(lift);
    mid.position.z=closedZ+travel*.5*curve(pull);
    drawer.position.z=closedZ+travel*curve(pull);pullHit.position.set(x,deck+.17,drawer.position.z);
  }
  slide(0);
  return {hits:[hit,pullHit],drawer,slide,closedZ,select(active){face.material=active?face.userData.activeMaterial:face.userData.idleMaterial;}};
}
export function makeCarrier(pinRadius){
  const g=new T.Group();
  box(g,0,-trayDrop+.034,0,1.12,.068,.78,graphite,.024);
  box(g,0,-trayDrop+.073,0,1.05,.020,.72,porcelain,.009);
  // Rear spine and bridge rigidly join the tray to the flanged pickup stud.
  box(g,0,-.478,-.325,.083,.66,.081,silver,.011);
  box(g,0,-.172,-.157,.136,.058,.395,silver,.012);
  cylinder(g,0,-.131,0,pinRadius+.031,.039,graphite);
  cylinder(g,0,-.005,0,pinRadius,.22,chrome,40);
  cylinder(g,0,.110,0,pinRadius+.032,.026,darkBlue,40);
  batch(g);return g;
}
export function putSpecimen(carrier,source,id) {
  const trayTop=-trayDrop+.084;
  if(source.isTexture){
    source.colorSpace=T.SRGBColorSpace;source.anisotropy=4;
    const g=new T.Group();carrier.add(g);
    box(g,0,trayTop+.245,.052,.87,.48,.053,graphite,.02);
    const picture=new T.MeshBasicMaterial({map:source,toneMapped:false});
    print(g,0,trayTop+.245,.080,.829,.439,picture);
    print(g,0,trayTop+.245,.024,.829,.439,picture).rotation.y=Math.PI;
    box(g,0,trayTop+.036,.05,.55,.067,.20,silver,.015);return;
  }
  const display=new T.Group();display.add(source);
  if(id==='hemocyanin')source.rotation.x=.38;
  if(id==='axoneme')source.rotation.y=.85;
  if(id==='bench')source.rotation.y=-.24;
  const bounds=new T.Box3().setFromObject(display,true),size=bounds.getSize(new T.Vector3()),mid=bounds.getCenter(new T.Vector3());
  const scale=Math.min(.98/size.x,.57/size.y,.61/size.z);
  display.scale.setScalar(scale);display.position.set(-mid.x*scale,trayTop-bounds.min.y*scale,.049-mid.z*scale);
  display.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});carrier.add(display);
}
