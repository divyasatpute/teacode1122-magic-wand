import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import {
  Activity, Camera, CameraOff, CheckCircle2, Cloud, Code2, Database,
  Hand, Layers3, Maximize2, Pause, Play, RotateCcw, Server, Shield,
  Sparkles, Terminal, WandSparkles, X, Zap
} from "lucide-react";
import "./styles.css";

const RESOURCES = {
  vpc: { label: "VPC", icon: "☁️", color: 0x79d9a9, description: "Isolated cloud network" },
  subnet: { label: "Subnet", icon: "▦", color: 0x77bce8, description: "Network segment" },
  ec2: { label: "EC2", icon: "🖥️", color: 0xe4c47a, description: "Compute instance" },
  rds: { label: "Database", icon: "🗄️", color: 0xb79be8, description: "Managed database" },
  lb: { label: "Load balancer", icon: "⚖️", color: 0xe89a76, description: "Traffic distribution" },
  pod: { label: "Kubernetes pod", icon: "📦", color: 0x75d9d1, description: "Container workload" }
};

const COMMANDS = {
  vpc: { title: "Create a VPC", intro: "A private network for your AWS resources.", commands: ["aws ec2 create-vpc --cidr-block 10.0.0.0/16", "aws ec2 describe-vpcs"] },
  subnet: { title: "Create a subnet", intro: "A smaller network inside your VPC.", commands: ["aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.1.0/24", "aws ec2 describe-subnets"] },
  ec2: { title: "Launch an EC2 instance", intro: "A virtual server in the cloud.", commands: ["aws ec2 run-instances --image-id <ami-id> --instance-type t2.micro --key-name <key-name>", "aws ec2 describe-instances"] },
  rds: { title: "Explore RDS databases", intro: "A managed relational database service.", commands: ["aws rds describe-db-instances", "aws rds create-db-instance --db-instance-identifier my-db --engine mysql --db-instance-class db.t3.micro --allocated-storage 20"] },
  lb: { title: "Explore a load balancer", intro: "Distribute incoming traffic across targets.", commands: ["aws elbv2 describe-load-balancers", "aws elbv2 describe-target-groups"] },
  pod: { title: "Run a Kubernetes pod", intro: "A pod is the smallest deployable unit in Kubernetes.", commands: ["kubectl get pods -A", "kubectl run nginx --image=nginx", "kubectl describe pod nginx"] }
};

const INITIAL_LOGS = [
  "DevOps Magic Lab initialized.",
  "Simulation engine ready. No cloud resources will be created.",
  "Choose a resource and summon your first cloud component."
];

function ThreeWorld({ resources, selectedId, cursor, onSelect, onStagePlace, monitoring }) {
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const callbacksRef = useRef({ onSelect, onStagePlace });
  callbacksRef.current = { onSelect, onStagePlace };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#091611");
    scene.fog = new THREE.Fog("#091611", 12, 30);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 7.5, 12);
    camera.lookAt(0, 0.5, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x9ccdb1, 1.2));
    const key = new THREE.DirectionalLight(0xffdf9c, 2.1);
    key.position.set(5, 10, 7);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.PointLight(0x3bd69a, 18, 18);
    rim.position.set(-5, 4, -3);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0x0b1d15, roughness: 0.82, metalness: 0.12 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.18;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, 0x315c45, 0x1a3829);
    grid.position.y = -0.16;
    scene.add(grid);

    const starGeometry = new THREE.BufferGeometry();
    const starPositions = [];
    for (let i = 0; i < 180; i++) {
      starPositions.push((Math.random() - 0.5) * 24, Math.random() * 9 + 1, (Math.random() - 0.5) * 24);
    }
    starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xd8bd79, size: 0.035, transparent: true, opacity: 0.75 }));
    scene.add(stars);

    const world = new THREE.Group();
    scene.add(world);
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const objects = [];
    const lines = [];
    let animationId;
    const resize = () => {
      const w = mount.clientWidth || 1, h = mount.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const onPointerDown = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(objects.map(o => o.mesh), true);
      if (hits.length) {
        let obj = hits[0].object;
        while (obj && !obj.userData.resourceId) obj = obj.parent;
        if (obj?.userData.resourceId) callbacksRef.current.onSelect(obj.userData.resourceId);
      } else {
        const point = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(floorPlane, point)) {
          callbacksRef.current.onStagePlace(point.x, point.z);
        }
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);

    const rebuild = (items, activeId) => {
      while (world.children.length) {
        const child = world.children.pop();
        child.traverse?.(o => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose?.()); });
      }
      objects.length = 0;
      lines.length = 0;
      const positions = [];
      items.forEach((item, index) => {
        const x = item.x * 9 - 4.5;
        const z = item.z * 7 - 3.5;
        positions.push({ x, z });
        const def = RESOURCES[item.kind];
        const group = new THREE.Group();
        group.position.set(x, 0.55, z);
        group.userData.resourceId = item.id;
        const geometry = item.kind === "vpc" ? new THREE.IcosahedronGeometry(0.62, 1) :
          item.kind === "pod" ? new THREE.OctahedronGeometry(0.58, 0) :
          item.kind === "rds" ? new THREE.CylinderGeometry(0.48, 0.48, 0.72, 32) :
          new THREE.BoxGeometry(0.9, 0.75, 0.75);
        const material = new THREE.MeshStandardMaterial({
          color: def.color, emissive: def.color, emissiveIntensity: item.id === activeId ? 0.45 : 0.13,
          metalness: 0.38, roughness: 0.32
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.userData.resourceId = item.id;
        group.add(mesh);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: item.id === activeId ? 0xffd98c : def.color, transparent: true, opacity: 0.75 }));
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
        const labelCanvas = document.createElement("canvas");
        labelCanvas.width = 256; labelCanvas.height = 64;
        const ctx = labelCanvas.getContext("2d");
        ctx.fillStyle = "#e8f3eb"; ctx.font = "bold 28px Inter, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(def.label.toUpperCase(), 128, 42);
        const texture = new THREE.CanvasTexture(labelCanvas);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
        label.position.y = 1.25; label.scale.set(2.15, 0.54, 1);
        group.add(label);
        world.add(group);
        objects.push({ id: item.id, mesh: group });
      });
      for (let i = 1; i < positions.length; i++) {
        const a = positions[i - 1], b = positions[i];
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(a.x, 0.48, a.z),
          new THREE.Vector3((a.x + b.x) / 2, 1.3, (a.z + b.z) / 2),
          new THREE.Vector3(b.x, 0.48, b.z)
        );
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 8, false), new THREE.MeshBasicMaterial({ color: 0xd8bd79, transparent: true, opacity: 0.8 }));
        world.add(tube);
      }
    };

    engineRef.current = { rebuild };
    let t = 0;
    const animate = () => {
      animationId = requestAnimationFrame(animate);
      t += 0.01;
      stars.rotation.y += 0.0003;
      world.children.forEach((child) => {
        if (child.userData.resourceId) {
          child.rotation.y += 0.004;
          child.position.y = 0.55 + Math.sin(t * 1.4 + child.position.x) * 0.045;
        }
      });
      renderer.render(scene, camera);
    };
    animate();
    return () => {
      cancelAnimationFrame(animationId);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose?.()); });
    };
  }, []);

  useEffect(() => { engineRef.current?.rebuild(resources, selectedId); }, [resources, selectedId]);

  return <div className="world-wrap">
    <div className="world-grid-label">3D CLOUD UNIVERSE <span>SIMULATION ONLY</span></div>
    <div ref={mountRef} className="three-mount" />
    {cursor?.visible && <div className="wand-cursor" style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}>✦</div>}
    {monitoring && <div className="monitor-overlay">
      <div><small>CPU UTILIZATION</small><b>34%</b><i><em style={{width:"34%"}} /></i></div>
      <div><small>MEMORY</small><b>62%</b><i><em style={{width:"62%"}} /></i></div>
      <div><small>HEALTHY RESOURCES</small><b>{resources.length}/{resources.length}</b></div>
    </div>}
    {resources.length === 0 && <div className="world-empty"><Sparkles size={24}/><b>Your cloud kingdom is waiting</b><span>Choose a resource, then pinch or click the floor to summon it.</span></div>}
  </div>;
}

function App() {
  const [resources, setResources] = useState([]);
  const [selectedKind, setSelectedKind] = useState("vpc");
  const [selectedId, setSelectedId] = useState(null);
  const [logs, setLogs] = useState(INITIAL_LOGS);
  const [deployed, setDeployed] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("Camera is off. Start it when you're ready.");
  const [gesture, setGesture] = useState("Waiting for your wand");
  const [gestureHelp, setGestureHelp] = useState("Point, pinch, open your palm, swipe or make a fist.");
  const [cursor, setCursor] = useState({ visible: false, x: .5, y: .5 });
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const lastGestureRef = useRef("");
  const lastActionRef = useRef(0);
  const lastWristXRef = useRef(null);
  const lastSwipeRef = useRef(0);
  const nextIdRef = useRef(1);
  const resourcesRef = useRef(resources);
  resourcesRef.current = resources;

  const addLog = useCallback((message) => {
    const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setLogs(prev => [`[${stamp}] ${message}`, ...prev].slice(0, 28));
  }, []);

  const summon = useCallback((kind = selectedKind, x = .5, z = .5) => {
    const id = nextIdRef.current++;
    const item = { id, kind, x: Math.max(.06, Math.min(.94, x)), z: Math.max(.06, Math.min(.94, z)) };
    setResources(prev => [...prev, item]);
    setSelectedId(id);
    setDeployed(false);
    addLog(`${RESOURCES[kind].label} summoned in the local simulation.`);
  }, [selectedKind, addLog]);

  const deploy = useCallback(() => {
    if (!resourcesRef.current.length) { addLog("Nothing to deploy. Summon a resource first."); return; }
    setDeployed(true); setMonitoring(false);
    addLog("Deployment simulation started.");
    addLog("Validating resource graph and dependencies…");
    window.setTimeout(() => addLog("Health checks passed. Simulated deployment is READY."), 700);
  }, [addLog]);

  const rollback = useCallback(() => {
    if (!resourcesRef.current.length) { addLog("Nothing to roll back."); return; }
    setDeployed(false); setMonitoring(false);
    addLog("Rollback simulation completed. Resources retained for editing.");
  }, [addLog]);

  const pause = useCallback(() => {
    setMonitoring(false);
    addLog("Gesture actions paused.");
  }, [addLog]);

  const handleGesture = useCallback((name, landmarks) => {
    const now = performance.now();
    const wristX = landmarks[0].x;
    setCursor({ visible: true, x: 1 - landmarks[8].x, y: landmarks[8].y });
    if (lastWristXRef.current !== null && now - lastSwipeRef.current > 1300) {
      const dx = wristX - lastWristXRef.current;
      if (Math.abs(dx) > .19) {
        lastSwipeRef.current = now;
        if (dx < 0) { rollback(); setGesture("SWIPE LEFT"); setGestureHelp("Rollback simulation triggered."); }
        else { deploy(); setGesture("SWIPE RIGHT"); setGestureHelp("Deployment simulation triggered."); }
      }
    }
    lastWristXRef.current = wristX;
    if (name !== lastGestureRef.current) {
      lastGestureRef.current = name;
      setGesture(name);
      const descriptions = {
        POINT: "Point to guide the wand cursor. Pinch to summon your selected resource.",
        PINCH: "Pinch detected. Summoning your selected cloud resource.",
        "OPEN PALM": "Monitoring vision revealed. Your simulated metrics are visible.",
        FIST: "Simulation paused. Open your hand to continue.",
        TRACKING: "Hand detected. Try a point, pinch, open palm or fist."
      };
      setGestureHelp(descriptions[name] || "Move your hand in view of the camera.");
    }
    if (now - lastActionRef.current < 950) return;
    if (name === "PINCH") {
      lastActionRef.current = now;
      summon(selectedKind, 1 - landmarks[8].x, landmarks[8].y);
    } else if (name === "OPEN PALM") {
      lastActionRef.current = now; setMonitoring(true);
      addLog(`Monitoring vision revealed: ${resourcesRef.current.length} resource(s) in simulation.`);
    } else if (name === "FIST") {
      lastActionRef.current = now; pause();
    }
  }, [addLog, deploy, pause, rollback, selectedKind, summon]);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("Camera API unavailable. Open this site over HTTPS in a supported browser."); return;
    }
    setBusy(true); setCameraStatus("Requesting camera permission…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
      const handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task", delegate: "GPU" },
        runningMode: "VIDEO", numHands: 1
      });
      landmarkerRef.current = handLandmarker;
      setCameraOn(true);
      setCameraStatus("Camera active. Keep your hand visible and well lit. Video is processed locally in your browser.");
      addLog("Camera and MediaPipe hand tracking are ready.");
      lastVideoTimeRef.current = -1;
      const loop = () => {
        if (!landmarkerRef.current || !videoRef.current) return;
        const video = videoRef.current;
        if (video.readyState >= 2 && video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          const result = landmarkerRef.current.detectForVideo(video, performance.now());
          if (result.landmarks?.length) {
            const lm = result.landmarks[0];
            const up = (tip, pip) => lm[tip].y < lm[pip].y;
            const pinch = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) < .055;
            const index = up(8, 6), middle = up(12, 10), ring = up(16, 14), pinky = up(20, 18);
            const name = pinch ? "PINCH" : index && middle && ring && pinky ? "OPEN PALM" :
              !index && !middle && !ring && !pinky ? "FIST" : index && !middle && !ring && !pinky ? "POINT" : "TRACKING";
            handleGesture(name, lm);
          } else {
            setCursor(c => ({ ...c, visible: false }));
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (error) {
      setCameraStatus(`Could not start camera: ${error.message}. Check browser permissions and try HTTPS.`);
      addLog(`Camera error: ${error.message}`);
      stopCamera(false);
    } finally { setBusy(false); }
  };

  const stopCamera = (stopTracks = true) => {
    cancelAnimationFrame(rafRef.current);
    if (stopTracks) streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    landmarkerRef.current?.close();
    landmarkerRef.current = null;
    setCameraOn(false); setCursor({ visible: false, x: .5, y: .5 });
    setGesture("Waiting for your wand");
    setGestureHelp("Point, pinch, open your palm, swipe or make a fist.");
    setCameraStatus("Camera stopped. Your simulated architecture remains on screen.");
  };

  useEffect(() => () => stopCamera(), []);

  const reset = () => {
    setResources([]); setSelectedId(null); setDeployed(false); setMonitoring(false);
    nextIdRef.current = 1; addLog("Lab reset. A fresh cloud canvas is ready.");
  };

  const placeFromStage = (x, z) => summon(selectedKind, (x + 4.5) / 9, (z + 3.5) / 7);
  const activeResource = resources.find(item => item.id === selectedId);
  const activeCommands = activeResource ? COMMANDS[activeResource.kind] : null;
  const copyCommand = async (command) => {
    try { await navigator.clipboard.writeText(command); addLog("Command copied to clipboard."); }
    catch { addLog("Clipboard unavailable. Select and copy the command manually."); }
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><WandSparkles size={19}/></div><div>TEACODE1122<span>DEVOPS MAGIC LAB</span></div></div>
      <div className="top-status"><span className="live-dot"/>{cameraOn ? "CAMERA CONNECTED" : "SIMULATION READY"}</div>
    </header>

    <main className="main">
      <section className="hero">
        <div className="eyebrow"><Sparkles size={13}/> YOUR HAND. YOUR WAND. YOUR INFRASTRUCTURE.</div>
        <h1>DevOps <span>Magic Wand</span></h1>
        <p>Build a cloud kingdom with gestures. Learn infrastructure by interacting with it.</p>
      </section>

      <div className="dashboard">
        <section className="panel universe-panel">
          <div className="panel-heading">
            <div><span className="section-kicker">01 / INTERACTIVE WORLD</span><h2><Cloud size={17}/> Cloud Architecture Universe</h2></div>
            <span className={`state-chip ${deployed ? "ready" : ""}`}><i/>{deployed ? "DEPLOYED · SIMULATED" : "SIMULATION IDLE"}</span>
          </div>
          <ThreeWorld resources={resources} selectedId={selectedId} cursor={cursor} onSelect={setSelectedId} onStagePlace={placeFromStage} monitoring={monitoring}/>
          {activeCommands && <div className="command-card">
            <div className="command-card-head"><div><span className="section-kicker">✨ YOU SELECTED {RESOURCES[activeResource.kind].label.toUpperCase()}</span><h3>{activeCommands.title}</h3><p>{activeCommands.intro}</p></div><button className="close-command" onClick={() => setSelectedId(null)} aria-label="Close commands">×</button></div>
            <div className="command-list">{activeCommands.commands.map((command, index) => <div className="command-row" key={command}><code>{command}</code><button onClick={() => copyCommand(command)}>Copy</button></div>)}</div>
            <small className="command-note">Practice commands only. Replace placeholders and review costs/permissions before running in your AWS account.</small>
          </div>}
          <div className="resource-picker">
            <div className="picker-title"><span>SUMMON A RESOURCE</span><small>Choose a service, then pinch or tap the 3D floor to reveal its commands</small></div>
            <div className="resource-grid">
              {Object.entries(RESOURCES).map(([key, item]) => <button key={key} className={`resource-choice ${selectedKind === key ? "active" : ""}`} onClick={() => { setSelectedKind(key); addLog(`${item.label} selected in the spell palette.`); }}>
                <span className="resource-emoji">{item.icon}</span><b>{item.label}</b><small>{item.description}</small>
              </button>)}
            </div>
          </div>
        </section>

        <aside className="right-column">
          <section className="panel camera-panel">
            <div className="panel-heading compact"><div><span className="section-kicker">02 / GESTURE CONTROL</span><h2><Camera size={17}/> Wand Camera</h2></div><span className={`camera-state ${cameraOn ? "on" : ""}`}>{cameraOn ? "ACTIVE" : "OFF"}</span></div>
            <div className="video-frame">
              <video ref={videoRef} autoPlay playsInline muted className={cameraOn ? "visible" : ""}/>
              {!cameraOn && <div className="camera-placeholder"><div className="camera-orb"><Hand size={29}/></div><b>Bring your wand to life</b><span>Enable your camera to control the lab with hand gestures.</span></div>}
              <div className="video-tag"><span/> MEDIAPIPE HAND TRACKING</div>
            </div>
            <div className="camera-actions">
              {!cameraOn ? <button className="btn-primary" onClick={startCamera} disabled={busy}><Camera size={15}/>{busy ? "Starting…" : "Start camera"}</button> : <button className="btn-secondary" onClick={() => stopCamera()}><CameraOff size={15}/> Stop camera</button>}
              <span className="privacy-note"><Shield size={12}/> Local processing</span>
            </div>
            <div className="gesture-readout"><div className="gesture-symbol"><WandSparkles size={22}/></div><div><small>DETECTED GESTURE</small><b>{gesture}</b><p>{gestureHelp}</p></div></div>
            <p className="camera-help">{cameraStatus}</p>
          </section>

          <section className="panel mission-panel">
            <div className="panel-heading compact"><div><span className="section-kicker">03 / MISSION CONTROL</span><h2><Zap size={17}/> First cloud mission</h2></div><span className="level">LEVEL 01</span></div>
            <div className="mission-copy"><b>Build your first cloud</b><p>Summon a VPC, subnet and EC2. Add a database if you like. Then deploy your architecture.</p></div>
            <div className="mission-actions">
              <button className="btn-primary" onClick={deploy}><Play size={14}/> Deploy</button>
              <button className="btn-secondary" onClick={rollback}><RotateCcw size={14}/> Rollback</button>
              <button className="btn-ghost" onClick={reset}>Reset</button>
            </div>
            <div className="metrics-row">
              <div><small>RESOURCES</small><b>{resources.length}</b></div>
              <div><small>STATUS</small><b className={deployed ? "mint-text" : ""}>{deployed ? "READY" : "IDLE"}</b></div>
              <div><small>MODE</small><b>LOCAL</b></div>
            </div>
          </section>

          <section className="panel terminal-panel">
            <div className="panel-heading compact"><div><span className="section-kicker">04 / EVENT STREAM</span><h2><Terminal size={17}/> Magic terminal</h2></div><span className="sim-label">SIMULATED</span></div>
            <div className="terminal-output">{logs.map((line, index) => <div key={`${line}-${index}`}><span>›</span>{line}</div>)}</div>
          </section>
        </aside>
      </div>
      <footer>TEACODE1122 <span>✦</span> LEARN · EXPERIMENT · BUILD · DEPLOY <span className="footer-note">No real cloud resources are created.</span></footer>
    </main>
  </div>;
}

createRoot(document.getElementById("root")).render(<App />);
