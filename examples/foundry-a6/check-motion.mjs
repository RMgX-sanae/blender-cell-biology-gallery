import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AnimationMixer,Box3,LoopOnce,Quaternion,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {makeCarriage,railTop,railZ,rimHeight,trayDrop,wallFront} from '../../hall-fixtures.js';

// The visible lid must be the only top face, including at the exposed edges around the arm.
const carriage=makeCarriage(),ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
carriage.updateMatrixWorld(true);
for(const x of [-.98,-.36,.71,.98])for(const z of [-.93,.17,.86]){
  ray.ray.origin.set(x,railTop+.1,z);
  const hits=ray.intersectObject(carriage,true);
  assert.ok(Math.abs(hits[0].point.y-railTop)<1e-5,'carriage lid is off the mounting plane');
  const topFaces=hits.filter(h=>railTop-h.point.y<1e-4);
  assert.equal(new Set(topFaces.map(h=>h.object.material)).size,1,'carriage lid and base have coincident visible faces');
}

const data=await readFile(new URL('../../docs/assets/hall/foundry-a6.glb',import.meta.url));
const spec=JSON.parse(await readFile(new URL('./calibration.json',import.meta.url)));
const asset=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
const arm=asset.scene;arm.position.set(0,railTop-spec.floor,railZ);
const mixer=new AnimationMixer(arm),action=mixer.clipAction(asset.animations[0]);
action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
const pad=['HallPadL','HallPadR'].map(n=>arm.getObjectByName(n)),socket=arm.getObjectByName('HallSocket');assert.ok(socket&&pad.every(Boolean));
const pos=n=>n.getWorldPosition(new Vector3());
function at(frame){
  action.time=(frame+1)/spec.fps;mixer.update(0);arm.updateMatrixWorld(true);
  return {p:pos(socket),q:socket.getWorldQuaternion(new Quaternion()),gap:pos(pad[0]).distanceTo(pos(pad[1]))};
}
const home=at(spec.openTurn+spec.turnFrames/2);
const shelf=at(spec.grip),stand=at(spec.standStart+spec.grip);
assert.ok(shelf.p.z<railZ-2 && stand.p.z>railZ+2);
const tolerance=.002;
for(const [start,dock] of [[0,shelf],[spec.standStart,stand]]){
  const open=at(start+spec.closedStart),close=at(start+spec.grip);
  assert.ok(Math.abs(close.gap-2*spec.pinRadius)<tolerance);
  assert.ok(open.gap>close.gap+.30);
  let last=open.gap;
  for(let t=spec.closedStart;t<=spec.grip;t+=.25){
    const s=at(start+t);
    assert.ok(s.p.distanceTo(dock.p)<tolerance && s.gap<=last+.00015,'clamp must close at rest');
    last=s.gap;
  }
  for(let t=19;t<=85;t+=.5){
    const s=at(start+t);
    assert.ok(Math.hypot(s.p.x-dock.p.x,s.p.z-dock.p.z)<tolerance,'tool departed vertical approach');
  }
}
for(const [start,endSide,turn] of [[0,0,spec.openTurn],[spec.standStart,spec.turnFrames,spec.openTurn],
                                    [0,0,spec.closedTurn],[spec.standStart,spec.turnFrames,spec.closedTurn]]){
  const f=turn===spec.closedTurn?spec.frames:0;
  const end=at(start+f),next=at(turn+endSide);
  assert.ok(end.p.distanceTo(next.p)<tolerance && end.q.angleTo(next.q)<.002 && Math.abs(end.gap-next.gap)<tolerance,'unmatched motion clips');
}
for(let t=0;t<=spec.turnFrames;t+=.25){
  const s=at(spec.closedTurn+t);
  assert.ok(Math.abs(s.gap-2*spec.pinRadius)<tolerance,'lost grip on turn');
  assert.ok(s.p.y-trayDrop>stand.p.y-trayDrop+.23,'loaded tray intersects front plinth');
  assert.ok(new Vector3(0,1,0).applyQuaternion(s.q).y>.99999,'tray tips during turn');
}
const high=at(85);
const drawerClearance=high.p.y-shelf.p.y-rimHeight;
assert.ok(drawerClearance>.20,'drawer lip would catch cargo on retraction');
const movingMeshes=[];arm.traverse(n=>{if(n.isMesh)movingMeshes.push(n);});
let wallGap=Infinity,boxTests=0;
// Check the actual web geometry against the wall plane and metal of the extended drawer.
const pt=new Vector3(),bounds=new Box3();
for(const [start,count,docked] of [[0,spec.frames,true],[spec.standStart,spec.frames,false],[spec.closedTurn,spec.turnFrames,false]]){
  for(let tick=0;tick<=count;tick++){
    at(start+tick);
    for(const m of movingMeshes){
      if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
      if(m.isSkinnedMesh){m.computeBoundingBox();bounds.copy(m.boundingBox);}else bounds.copy(m.geometry.boundingBox);
      bounds.applyMatrix4(m.matrixWorld);
      const deck=shelf.p.y-trayDrop;
      boxTests++;
      const nearCase=docked && bounds.min.y<deck+rimHeight+.04 && bounds.min.z<shelf.p.z+1 && bounds.max.z>shelf.p.z-1;
      if(!nearCase && bounds.min.z-wallFront>=wallGap)continue;
      const count=m.geometry.attributes.position.count;
      for(let i=0;i<count;i++){
        m.getVertexPosition(i,pt).applyMatrix4(m.matrixWorld);
        wallGap=Math.min(wallGap,pt.z-wallFront);
        if(!nearCase||pt.y<deck-.16||pt.y>deck+rimHeight+.02)continue;
        const x=Math.abs(pt.x-shelf.p.x),z=pt.z-shelf.p.z;
        const side=x>.802 && x<.855 && Math.abs(z)<.80;
        const front=x<1.02 && Math.abs(z-.82)<.035;
        const back=x<.87 && Math.abs(z+.77)<.023;
        assert.ok(!(side||front||back),'arm enters drawer wall at frame '+tick);
      }
    }
  }
}
assert.ok(Number.isFinite(wallGap) && wallGap>0,'arm intersects rear wall');
console.log(JSON.stringify({home:home.p.toArray(),shelf:shelf.p.toArray(),stand:stand.p.toArray(),pinDiameter:2*spec.pinRadius,
  clearanceAboveDrawerLip:drawerClearance,minimumWallClearance:wallGap,meshBoundsChecked:boxTests}));
