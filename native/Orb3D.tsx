"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function Orb3D({ color = "#258cff", intensity = 0.9, animated = true }: { color?: string; intensity?: number; animated?: boolean }) {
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
      new THREE.SphereGeometry(1.12, 96, 96),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vPosition;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec3 p = position;
            float n = sin(p.x*5.0 + uTime*1.3)*sin(p.y*4.0-uTime*1.1)*cos(p.z*4.5+uTime);
            p += normal * n * 0.035;
            vPosition = p;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
          }`,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uPower;
          varying vec3 vNormal;
          varying vec3 vPosition;
          void main() {
            vec3 n = normalize(vNormal);
            float rim = pow(1.0 - abs(dot(n, vec3(0.0,0.0,1.0))), 2.2);
            float bands = 0.5 + 0.5*sin(vPosition.y*23.0 + sin(vPosition.x*11.0+uTime*1.7)*2.0 - uTime*2.0);
            float veins = pow(max(0.0, bands), 7.0);
            float pulse = 0.82 + 0.18*sin(uTime*2.4);
            vec3 base = uColor * (0.16 + rim*0.95 + veins*0.52);
            base += vec3(0.12,0.42,0.9)*veins*0.7;
            base += vec3(0.55,0.82,1.0)*pow(rim,4.0)*0.65;
            gl_FragColor = vec4(base * pulse * uPower, 0.78 + rim*0.2);
          }`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    root.add(heart);

    // Fine luminous wire shell.
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.28, 4),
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
    for (let i=0;i<5;i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.62 + i*0.105, i===0?0.012:0.004, 8, 240),
        new THREE.MeshBasicMaterial({ color: i===0?"#9edfff":blue, transparent:true, opacity:(i===0?0.68:0.28-i*0.025)*intensity, blending:THREE.AdditiveBlending })
      );
      ring.rotation.set(0.5+i*0.43,0.2+i*0.61,i*0.37);
      root.add(ring); rings.push(ring);
    }
    const arcs: THREE.Line[] = [];
    for (let i=0;i<8;i++) {
      const pts: THREE.Vector3[]=[];
      const start=i*Math.PI/4;
      for(let j=0;j<=48;j++) {
        const a=start+(j/48)*Math.PI*(0.24+(i%3)*0.06);
        pts.push(new THREE.Vector3(Math.cos(a)*2.0,Math.sin(a)*2.0,0));
      }
      const geo=new THREE.BufferGeometry().setFromPoints(pts);
      const arc=new THREE.Line(geo,new THREE.LineBasicMaterial({color:blue,transparent:true,opacity:0.65*intensity,blending:THREE.AdditiveBlending}));
      arc.rotation.set(i*0.29,i*0.41,i*0.17);
      root.add(arc); arcs.push(arc);
    }

    const center = new THREE.Mesh(new THREE.SphereGeometry(0.045,24,24),new THREE.MeshBasicMaterial({color:"#ffffff"}));
    root.add(center);
    const glow = new THREE.PointLight(blue,3.2,5);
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
  },[color,intensity,animated]);
  return <div className="jarvis-orb3d" ref={host} aria-hidden="true"><div className="orb3d-halo" /></div>;
}
