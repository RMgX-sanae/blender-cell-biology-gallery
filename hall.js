import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { architecture, makeCarriage, buildCase, makeCarrier, putSpecimen, railZ, railTop, stationX, trayDrop } from './hall-fixtures.js';
import motion from './examples/foundry-a6/calibration.json';

const damp = t => t*t*t*(10+t*(-15+6*t));
const lerp=T.MathUtils.lerp;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

export async function createHall(host, works, ui) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  let disposed=false,observer,env;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.12,100);
  function release() {
    if(disposed)return;
    disposed=true;observer?.disconnect();env?.dispose();
    const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [].concat(o.material||[])){materials.add(m);if(m.map)textures.add(m.map);}});
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
    renderer.dispose();renderer.domElement.remove();
  }
  try {
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,host.clientWidth<650?1.35:1.6));
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    scene.background=new T.Color('#e5e9f0');scene.fog=new T.FogExp2(0xe6eaf2,.014);
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), textures=new T.TextureLoader();
    const prefix='assets/hall/';
    const [gltf,exhibits]=await Promise.all([
      loader.loadAsync(prefix+'foundry-a6.glb'),
      Promise.all(works.map(w=>w.type==='film'?textures.loadAsync('assets/plates/'+w.cover+'.webp'):
        loader.loadAsync(prefix+w.id+'.glb').then(g=>g.scene).catch(()=>textures.loadAsync('assets/plates/'+w.cover+'.webp'))))
    ]);
    const pmrem=new T.PMREMGenerator(renderer), room=new RoomEnvironment();
    env=pmrem.fromScene(room,.035);room.dispose();pmrem.dispose();
    scene.environment=env.texture;scene.environmentIntensity=.46;
    scene.add(new T.HemisphereLight(0xeaf3ff,0x828794,.49));
    const key=new T.DirectionalLight(0xfff1da,2.35);key.position.set(-5,10,5);
    key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-11,right:11,top:8.1,bottom:-6.5,near:.4,far:32});
    key.shadow.bias=-.00025;key.shadow.normalBias=.014;
    scene.add(key,key.target);
    const fill=new T.DirectionalLight(0xc6dbff,.82);fill.position.set(4,5,-3);scene.add(fill);
    for(const x of [-5.5,5.5]){
      const spot=new T.SpotLight(0xfff7e9,20,10,.74,.78,2);
      spot.position.set(x,6.42,-1.80);spot.target.position.set(x,2.32,-3.22);scene.add(spot,spot.target);
    }
    const carriage=makeCarriage(), arm=gltf.scene;
    scene.add(carriage);carriage.position.z=railZ;carriage.add(arm);
    arm.position.y=railTop-motion.floor;
    arm.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    const socket=arm.getObjectByName('HallSocket');
    if(!socket||!gltf.animations[0])throw new Error('机械臂装配数据不完整');
    const mixer=new T.AnimationMixer(arm), action=mixer.clipAction(gltf.animations[0]);
    action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
    function pose(frame){
      action.time=(1+frame)/motion.fps;mixer.update(0);carriage.updateWorldMatrix(true,true);
    }
    pose(motion.grip);const shelf=socket.getWorldPosition(V()),shelfOrientation=socket.getWorldQuaternion(new T.Quaternion());
    pose(motion.standStart+motion.grip);const stand=socket.getWorldPosition(V());
    const displayOrientation=socket.getWorldQuaternion(new T.Quaternion()).multiply(shelfOrientation.clone().invert());
    pose(motion.openTurn+motion.turnFrames/2);architecture(scene,shelf.y-trayDrop);const plinth=buildCase(scene,null,stand,true);
    const entries=new Map();
    for(const [i,w] of works.entries()) {
      const dock=shelf.clone();dock.x+=stationX[i];const cabinet=buildCase(scene,w,dock);
      const tray=makeCarrier(motion.pinRadius);tray.position.set(0,dock.y,0);cabinet.drawer.add(tray);
      putSpecimen(tray,exhibits[i],w.id);
      entries.set(w.id,{...cabinet,work:w,rail:stationX[i],dock,tray});
    }
    const canvas=renderer.domElement;canvas.setAttribute('aria-hidden','true');host.prepend(canvas);
    let view=0,viewToken=0,hot=null,focus=null,current=null,desired=null,working=false,skip=false,facing=0,heading=0,detail=0;
    function render() {
      if(disposed||!host.clientWidth||!host.clientHeight)return;
      const small=host.clientWidth<650;
      const x=carriage.position.x;
      const rear=Math.max(0,heading),front=Math.max(0,-heading),side=rear+front;
      const base=V(x*.98+.28,3.01,-.12);
      base.lerp(V(x+.08,3.12,-.76*rear+.64*front),side);
      base.lerp(V(x,2.75,-1.76*rear+1.76*front),detail*.78);
      const target=base.lerp(V(0,2.44,-.12),view);
      const offset=V(small?4.04:4.42,3.56,small?11.84:12.14);
      offset.lerp(V(10.68,4.26,5.1),rear).lerp(V(7.64,4.22,8.48),front);
      offset.multiplyScalar(1-.17*detail);
      offset.lerp(V(small?4.5:5.0,small?13.1:6.3,small?22.7:14.8),view);
      camera.position.copy(target).add(offset);camera.lookAt(target);camera.updateMatrixWorld();
      renderer.render(scene,camera);
    }
    function resize(){
      const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render();
    }
    observer=new ResizeObserver(resize);observer.observe(host);resize();
    function status(stage,id,text,ratio=0) {
      ui.status({stage,id,text,ratio,displayed:current,busy:working,queued:desired});
      host.dataset.phase=stage;
    }
    function mark(){
      for(const [id,entry] of entries)entry.select(id===(hot||focus||desired||current));
      render();
    }
    function animate(seconds,draw,instant=()=>false) {
      return new Promise(resolve=>{
        let last=null,elapsed=0;
        function tick(now){
          if(disposed){resolve();return;}
          if(!ui.motion()||skip||instant()){draw(1);render();resolve();return;}
          if(document.hidden||!host.clientWidth||ui.covered()){
            last=null;requestAnimationFrame(tick);return;
          }
          if(last!==null)elapsed+=Math.min((now-last)/1000,.22);
          last=now;const t=Math.min(1,elapsed/seconds);draw(t);render();
          if(t<1)requestAnimationFrame(tick);else resolve();
        }
        tick(performance.now());
      });
    }
    async function travel(x,entry,carrying,returning=false) {
      const from=carriage.position.x,distance=Math.abs(x-from);if(distance<.001)return;
      status('rail',entry.work.id,returning?'滑台返回中央':carrying?'运送托架':'滑台前往'+entry.work.number+'号展柜');
      await animate(.45+distance*.15,t=>{
        carriage.position.x=lerp(from,x,damp(t));
        ui.progress(t);
      });
    }
    async function turn(side,loaded,entry){
      if(facing===side)return;
      const from=facing,start=loaded?motion.closedTurn:motion.openTurn;
      status('turn',entry.work.id,side===1?'回转至抽屉侧':side===-1?'回转至观看台':'回到待机姿态');
      await animate(.42+Math.abs(side-from)*.61,t=>{
        heading=lerp(from,side,damp(t));
        pose(start+(1-heading)*motion.turnFrames/2);ui.progress(t);
      });
      facing=side;
    }
    async function drawer(entry,open){
      status(open?'drawer-out':'drawer-in',entry.work.id,open?'展柜打开，抽屉伸出':'抽屉归位');
      await animate(.92,t=>{entry.slide(open?t:1-t);detail=open?damp(t):1-damp(t);ui.progress(t);});
    }
    function seat(entry,atStand){
      const parent=atStand?scene:entry.drawer;
      parent.attach(entry.tray);
      if(atStand){entry.tray.position.copy(stand);entry.tray.quaternion.copy(displayOrientation);}
      else{entry.tray.position.set(0,entry.dock.y,0);entry.tray.quaternion.identity();}
      entry.tray.scale.setScalar(1);
    }
    async function transfer(entry,atStand,picking) {
      const track=atStand?motion.standStart:0;
      const frames=[0,19,motion.closedStart,motion.grip,85,motion.frames];
      if(!picking)frames.reverse();
      const phases=picking?['align','lower','close','lift','clear']:['align','lower','open','lift','clear'];
      const labels=picking?['对准夹持柱','夹爪下探','夹紧托架','提起展品','收回机械臂']:
        ['对准承台','托架落位','松开夹爪','抬起夹具','收回机械臂'];
      for(let i=0;i<phases.length;i++){
        if(disposed)return;
        const a=frames[i],b=frames[i+1];
        status(phases[i],entry.work.id,labels[i],i/5);
        await animate(Math.abs(b-a)/37,t=>{pose(track+lerp(a,b,t));
          if(atStand)detail=i===0?damp(t):i===4?1-damp(t):1;
          ui.progress((i+t)/5);});
        if(picking && b===motion.grip){socket.attach(entry.tray);}
        if(!picking && b===motion.grip)seat(entry,atStand);
      }
    }
    async function serve() {
      if(working||disposed)return;
      working=true;
      try{
        while(current!==desired && !disposed) {
          if(current){
            const old=entries.get(current);
            await transfer(old,true,true);await turn(1,true,old);await travel(old.rail,old,true);
            await drawer(old,true);await transfer(old,false,false);await drawer(old,false);
            current=null;
            if(!desired){await travel(0,old,false,true);await turn(0,false,old);}
          }else if(desired){
            const next=entries.get(desired);
            await turn(1,false,next);await travel(next.rail,next,false);await drawer(next,true);
            await transfer(next,false,true);await drawer(next,false);await travel(0,next,true);
            await turn(-1,true,next);await transfer(next,true,false);
            current=next.work.id;
          }
        }
      } finally {
        working=false;skip=false;
        if(!disposed){
          status(current?'display':'ready',current,current?entries.get(current).work.title+'已就位':'请选择展柜');
          mark();if(current && current===desired)ui.inspect(current);
        }
      }
    }
    function request(id,immediate=false) {
      if(id!==null && !entries.has(id))return;
      desired=id;
      if(!working && current && id===current){ui.inspect(id);return;}
      skip=skip||immediate;
      if(working){ui.queued(id);mark();return;}
      mark();serve();
    }
    const hitObjects=Array.from(entries.values()).flatMap(e=>e.hits),ray=new T.Raycaster();
    ray.layers.set(1);
    function hitAt(e){
      const r=canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
      const hit=ray.intersectObjects(hitObjects,false)[0];if(!hit)return null;
      ray.layers.set(0);ray.far=hit.distance-.005;
      const blocked=ray.intersectObjects([carriage,plinth],true).length>0;
      ray.far=Infinity;ray.layers.set(1);
      return blocked?null:hit.object.userData.id;
    }
    const hover=id=>{if(hot!==id){hot=id;canvas.style.cursor=id?'pointer':'';mark();}};
    canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')hover(hitAt(e));});
    canvas.addEventListener('pointerleave',()=>hover(null));
    let down;
    canvas.addEventListener('pointerdown',e=>{if(e.isPrimary && e.button===0)down=[e.pointerId,e.clientX,e.clientY];});
    canvas.addEventListener('pointercancel',()=>{down=null;});
    canvas.addEventListener('pointerup',e=>{
      const start=down;down=null;
      if(!start||start[0]!==e.pointerId||Math.hypot(e.clientX-start[1],e.clientY-start[2])>8)return;
      const id=hitAt(e);if(id)request(id);
    });
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();release();ui.failed(desired||current);},{once:true});
    return {
      request, focus(id){focus=id;mark();}, finish(){if(working)skip=true;},
      async overview(value,instant=false){
        const from=view,to=value?1:0,token=++viewToken;
        await animate(.58,t=>{if(token===viewToken)view=lerp(from,to,damp(t));},()=>instant||token!==viewToken);
      },
      resize, destroy:release
    };
  }catch(error){release();throw error;}
}
