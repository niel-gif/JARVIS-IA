"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { NeuralOrb } from "./ultron/neuralOrb";
import { OrbParams } from "./ultron/orbStates";

export default function Orb3D({ color = "#258cff", intensity = 0.9, animated = true, variant = "reactor" }: { color?: string; intensity?: number; animated?: boolean; variant?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // ULTRON uses the OpenUltron neural renderer (WebGL2 + additive glow).
    // The classic JARVIS Three.js reactor remains untouched.
    if (variant === "ultron") {
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      el.appendChild(canvas);
      // Match OpenUltron's particle density while keeping a conservative
      // GPU budget on mid-range Android phones (including 4 GB devices).
      // Mobile-first budget: keep the neural silhouette, but reduce fragment work
      // and vertex load on devices with limited memory / integrated GPUs.
      const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
      const mobile = window.matchMedia("(max-width: 700px)").matches;
      const maxDpr = memory <= 4 ? 0.62 : memory <= 6 ? 0.72 : mobile ? 0.8 : 0.9;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const side = Math.max(1, Math.floor(Math.min(el.clientWidth, el.clientHeight) * dpr));
      const grainBudget = memory <= 4 ? 9000 : memory <= 6 ? 12000 : mobile ? 18000 : 26000;
      const grains = Math.min(grainBudget, Math.max(7000, Math.round(side * side * 0.20)));
      const neural = NeuralOrb.create(canvas, grains);
      if (neural) {
        const params = new OrbParams();
        let raf = 0;
        let last = performance.now();
        let elapsed = 0;
        let lastRender = 0;
        const resize = () => {
          const currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
          const currentSide = Math.max(1, Math.floor(Math.min(el.clientWidth, el.clientHeight) * currentDpr));
          if (canvas.width !== currentSide || canvas.height !== currentSide) { canvas.width = currentSide; canvas.height = currentSide; }
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        const frame = (now: number) => {
          const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
          last = now;
          if (animated) elapsed += dt;
          // Cap GPU work to 24 FPS; avoid rendering while the tab is backgrounded.
          if (document.visibilityState === "visible" && now - lastRender >= 1000 / 24) {
            const liveDt = animated ? dt : 0;
            neural.render({
              t: animated ? elapsed : 0,
              dt: liveDt,
              params: params.step("idle", liveDt),
              stateAge: elapsed,
              amp: 0,
              listen: 0,
              sinceWake: Infinity,
              sinceDone: Infinity,
              accent: "#ff2a1f",
            });
            lastRender = now;
          }
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => {
          cancelAnimationFrame(raf);
          observer.disconnect();
          neural.dispose();
          canvas.remove();
        };
      }
      canvas.remove();
      // Unsupported WebGL2 devices use the existing lightweight fallback.
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.z = 5.8;
    const root = new THREE.Group();
    scene.add(root);
    const blue = new THREE.Color(color);

    // ULTRON-only reactor: an organic golden particle shell with a strong atmospheric glow.
    // The classic JARVIS path below remains unchanged.
    if (variant === "ultron") {
      const gold = new THREE.Color("#ffae18");
      const count = 14500;
      const positions = new Float32Array(count * 3);
      const seeds = new Float32Array(count * 2);
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < count; i++) {
        const y = 1 - (i / (count - 1)) * 2;
        const radius = Math.sqrt(1 - y * y);
        const angle = goldenAngle * i;
        positions.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i * 3);
        seeds.set([Math.random() * Math.PI * 2, Math.random()], i * 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 2));
      const material = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: gold }, uPower: { value: Math.max(0.8, intensity) } },
        vertexShader: `
          uniform float uTime;
          attribute vec2 aSeed;
          varying float vLight;
          void main() {
            vec3 n = normalize(position);
            float a = atan(n.z, n.x);
            float w1 = sin(a * 18.0 + n.y * 22.0 + uTime * 0.9 + aSeed.x);
            float w2 = cos(a * 29.0 - n.y * 17.0 - uTime * 0.68 + aSeed.y * 6.283);
            float w3 = sin(n.y * 39.0 + uTime * 0.52 + aSeed.x * 2.0);
            float ridge = pow(max(0.0, w1 * 0.52 + w2 * 0.32 + w3 * 0.16), 2.0);
            float breathing = 0.045 * sin(uTime * 1.15);
            vec3 p = n * (1.17 + 0.13*w1 + 0.075*w2 + 0.045*w3 + breathing);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (1.7 + ridge * 3.6) * (3.5 / max(1.0, -mv.z));
            vLight = 0.32 + ridge * 1.2;
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uPower;
          varying float vLight;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float glow = exp(-d * 8.0);
            vec3 hot = mix(uColor, vec3(1.0, 0.88, 0.48), clamp(vLight * 0.38, 0.0, 0.72));
            gl_FragColor = vec4(hot * vLight * uPower * 1.65, glow * 0.9);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const shell = new THREE.Points(geo, material);
      root.add(shell);

      const dustCount = 950;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const z = Math.random() * 2 - 1;
        const r = 1.42 + Math.random() * 0.72;
        const planar = Math.sqrt(1 - z*z);
        dustPos.set([Math.cos(a)*planar*r, z*r, Math.sin(a)*planar*r], i*3);
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
        color: gold, size: 0.018, transparent: true, opacity: 0.72,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      root.add(dust);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(1.22, 48, 48),
        new THREE.ShaderMaterial({
          uniforms: { uColor: { value: gold } },
          vertexShader: `varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `uniform vec3 uColor; varying vec3 vN; void main(){ float rim=pow(1.0-abs(dot(normalize(vN),vec3(0.0,0.0,1.0))),2.2); gl_FragColor=vec4(uColor, rim*0.22); }`,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide
        })
      );
      root.add(halo);

      const resize = () => {
        const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      };
      resize();
      const observer = new ResizeObserver(resize); observer.observe(el);
      let raf = 0;
      const frame = () => {
        const t = performance.now() * 0.001;
        material.uniforms.uTime.value = t;
        if (animated) {
          root.rotation.y = t * 0.13;
          root.rotation.x = Math.sin(t * 0.27) * 0.11;
          root.rotation.z = Math.sin(t * 0.19) * 0.06;
          dust.rotation.y = -t * 0.035;
          dust.rotation.x = Math.sin(t * 0.2) * 0.04;
        }
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      };
      frame();
      return () => {
        cancelAnimationFrame(raf); observer.disconnect();
        scene.traverse(o => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) {
            o.geometry.dispose();
            const m = o.material;
            if (Array.isArray(m)) m.forEach(x => x.dispose()); else m.dispose();
          }
        });
        renderer.dispose(); renderer.domElement.remove();
      };
    }

    // Smooth plasma heart with animated Fresnel-like illumination.
    const uniforms = { uTime: { value: 0 }, uColor: { value: blue }, uPower: { value: intensity } };
    const heart = new THREE.Mesh(
      (variant === "crystal" ? new THREE.IcosahedronGeometry(1.12, 4) : variant === "atom" ? new THREE.OctahedronGeometry(1.12, 3) : variant === "pulse" ? new THREE.DodecahedronGeometry(1.12, 5) : new THREE.SphereGeometry(1.12, 96, 96)),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vPosition;
          void main() {
            vec3 p = position;
            float a = sin(p.x*3.1 + p.z*2.4 + uTime*0.72);
            float b = cos(p.y*3.7 - p.x*1.8 - uTime*0.61);
            float c = sin(p.z*4.2 + p.y*2.1 + uTime*0.48);
            float d = cos(p.x*6.0 - p.y*3.0 + uTime*0.35);
            float displacement = (a*b*0.48 + b*c*0.32 + c*d*0.20) * 0.055;
            p += normal * displacement;
            vNormal = normalize(normalMatrix * normal);
            vPosition = p;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
          }`,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uPower;
          varying vec3 vNormal;
          varying vec3 vPosition;
          float hash31(vec3 p) {
            p = fract(p * 0.1031);
            p += dot(p, p.yzx + 33.33);
            return fract((p.x + p.y) * p.z);
          }
          float noise3(vec3 p) {
            vec3 i = floor(p), f = fract(p);
            f = f*f*(3.0-2.0*f);
            return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),
                           mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),
                           mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z);
          }
          void main() {
            vec3 n = normalize(vNormal);
            vec3 p = vPosition * 4.0;
            p += vec3(uTime*0.22, -uTime*0.17, uTime*0.13);
            float cloud = noise3(p) * 0.55 + noise3(p*1.9 + 4.7) * 0.30 + noise3(p*3.4 - 2.1) * 0.15;
            float filaments = pow(max(0.0, 1.0 - abs(cloud - 0.48) * 5.8), 3.0);
            float rim = pow(1.0 - abs(dot(n, vec3(0.0,0.0,1.0))), 2.0);
            float pulse = 0.88 + 0.12*sin(uTime*1.8);
            vec3 deepBlue = uColor * (0.10 + cloud*0.34);
            vec3 energy = uColor * filaments * 0.52;
            vec3 edge = mix(uColor, vec3(1.0), 0.42) * rim * 0.45;
            vec3 base = deepBlue + energy + edge;
            base += mix(uColor, vec3(1.0), 0.16) * cloud * cloud * 0.32;
            gl_FragColor = vec4(base * pulse * uPower, 0.58 + rim*0.22 + filaments*0.12);
          }`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    root.add(heart);

    // Fine luminous wire shell.
    const shell = new THREE.Mesh(
      (variant === "crystal" ? new THREE.OctahedronGeometry(1.34, 2) : variant === "atom" ? new THREE.SphereGeometry(1.32, 20, 12) : variant === "pulse" ? new THREE.DodecahedronGeometry(1.3, 1) : new THREE.IcosahedronGeometry(1.28, 3)),
      new THREE.MeshBasicMaterial({ color: blue, wireframe: true, transparent: true, opacity: 0.17 * intensity, blending: THREE.AdditiveBlending })
    );
    root.add(shell);

    // Fine particles suspended around the plasma core.
    const particleCount = 620;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleSeeds = new Float32Array(particleCount * 4);
    for (let i = 0; i < particleCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const z = Math.random() * 2 - 1;
      const r = 1.30 + Math.random() * 0.30;
      const planar = Math.sqrt(1 - z*z);
      particlePositions.set([Math.cos(a)*planar*r, z*r, Math.sin(a)*planar*r], i*3);
      particleSeeds.set([a, z, r, Math.random()*Math.PI*2], i*4);
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions,3));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
      color: blue.clone().lerp(new THREE.Color("#ffffff"),0.45),
      size: 0.012, transparent: true, opacity: 0.52*intensity,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    root.add(particles);

    // Multiple tilted holographic rings and segmented arcs.
    const rings: THREE.Mesh[] = [];
    const ringCount = variant === "atom" ? 4 : variant === "holo" ? 2 : 3;
    for (let i=0;i<ringCount;i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.48 + i*0.13, i===0?0.009:0.003, 6, 160),
        new THREE.MeshBasicMaterial({ color: i===0?"#9edfff":blue, transparent:true, opacity:(i===0?0.42:0.15-i*0.02)*intensity, blending:THREE.AdditiveBlending })
      );
      ring.rotation.set(0.5+i*0.43,0.2+i*0.61,i*0.37);
      root.add(ring); rings.push(ring);
    }
    const arcs: THREE.Line[] = [];
    const arcCount = variant === "holo" ? 6 : variant === "pulse" ? 3 : 4;
    for (let i=0;i<arcCount;i++) {
      const pts: THREE.Vector3[]=[];
      const start=i*Math.PI/4;
      for(let j=0;j<=48;j++) {
        const a=start+(j/48)*Math.PI*(0.24+(i%3)*0.06);
        pts.push(new THREE.Vector3(Math.cos(a)*1.78,Math.sin(a)*1.78,0));
      }
      const geo=new THREE.BufferGeometry().setFromPoints(pts);
      const arc=new THREE.Line(geo,new THREE.LineBasicMaterial({color:blue,transparent:true,opacity:0.20*intensity,blending:THREE.AdditiveBlending}));
      arc.rotation.set(i*0.29,i*0.41,i*0.17);
      root.add(arc); arcs.push(arc);
    }

    const center = new THREE.Mesh(new THREE.SphereGeometry(0.028,24,24),new THREE.MeshBasicMaterial({color:"#ffffff"}));
    root.add(center);
    const glow = new THREE.PointLight(blue,1.8,4);
    root.add(glow);

    const resize=()=>{
      const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
      renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
    };
    resize();
    const observer=new ResizeObserver(resize); observer.observe(el);
    let raf=0;
    const frame=()=>{
      const t=performance.now()*0.001;
      uniforms.uTime.value=t;
      if(animated) {
        root.rotation.y=t*0.17;
        root.rotation.x=Math.sin(t*0.31)*0.08;
        shell.rotation.y=-t*0.22;
        shell.rotation.z=t*0.09;
        heart.scale.setScalar(1+Math.sin(t*2.2)*0.018);
        rings.forEach((r,i)=>{r.rotation.z += 0.00022*(i+1)*(i%2?-1:1);});
        arcs.forEach((a,i)=>{a.rotation.z += 0.00035*(i%2?-1:1);});
        particles.rotation.y=-t*0.08;
        center.scale.setScalar(1+Math.sin(t*3.3)*0.22);
      }
      renderer.render(scene,camera);
      raf=requestAnimationFrame(frame);
    };
    frame();
    return ()=>{
      cancelAnimationFrame(raf); observer.disconnect();
      scene.traverse(o=>{
        if(o instanceof THREE.Mesh||o instanceof THREE.Points||o instanceof THREE.Line) {
          o.geometry.dispose();
          const m=o.material;
          if(Array.isArray(m)) m.forEach(x=>x.dispose()); else m.dispose();
        }
      });
      renderer.dispose(); renderer.domElement.remove();
    };
  },[color,intensity,animated,variant]);
  return <div className="jarvis-orb3d" ref={host} aria-hidden="true"><div className="orb3d-halo" /></div>;
}
