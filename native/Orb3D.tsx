"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function Orb3D({ color = "#258cff", intensity = 0.9, animated = true, variant = "reactor" }: { color?: string; intensity?: number; animated?: boolean; variant?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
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
            vec3 edge = vec3(0.42,0.76,1.0) * rim * 0.45;
            vec3 base = deepBlue + energy + edge;
            base += vec3(0.12,0.38,0.72) * cloud * cloud * 0.32;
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
    const particleCount = 1900;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleSeeds = new Float32Array(particleCount * 4);
    for (let i = 0; i < particleCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const z = Math.random() * 2 - 1;
      const r = 1.25 + Math.random() * 0.55;
      const planar = Math.sqrt(1 - z*z);
      particlePositions.set([Math.cos(a)*planar*r, z*r, Math.sin(a)*planar*r], i*3);
      particleSeeds.set([a, z, r, Math.random()*Math.PI*2], i*4);
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions,3));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
      color: blue.clone().lerp(new THREE.Color("#d9f5ff"),0.45),
      size: 0.018, transparent: true, opacity: 0.82*intensity,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    root.add(particles);

    // Multiple tilted holographic rings and segmented arcs.
    const rings: THREE.Mesh[] = [];
    const ringCount = variant === "atom" ? 7 : variant === "holo" ? 3 : variant === "crystal" ? 4 : 5;
    for (let i=0;i<ringCount;i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.62 + i*0.105, i===0?0.012:0.004, 8, 240),
        new THREE.MeshBasicMaterial({ color: i===0?"#9edfff":blue, transparent:true, opacity:(i===0?0.68:0.28-i*0.025)*intensity, blending:THREE.AdditiveBlending })
      );
      ring.rotation.set(0.5+i*0.43,0.2+i*0.61,i*0.37);
      root.add(ring); rings.push(ring);
    }
    const arcs: THREE.Line[] = [];
    const arcCount = variant === "holo" ? 14 : variant === "pulse" ? 5 : 8;
    for (let i=0;i<arcCount;i++) {
      const pts: THREE.Vector3[]=[];
      const start=i*Math.PI/4;
      for(let j=0;j<=48;j++) {
        const a=start+(j/48)*Math.PI*(0.24+(i%3)*0.06);
        pts.push(new THREE.Vector3(Math.cos(a)*2.0,Math.sin(a)*2.0,0));
      }
      const geo=new THREE.BufferGeometry().setFromPoints(pts);
      const arc=new THREE.Line(geo,new THREE.LineBasicMaterial({color:blue,transparent:true,opacity:0.38*intensity,blending:THREE.AdditiveBlending}));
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
        rings.forEach((r,i)=>{r.rotation.z += 0.0005*(i+1)*(i%2?-1:1);});
        arcs.forEach((a,i)=>{a.rotation.z += 0.0008*(i%2?-1:1);});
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
