"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function Orb3D({ color = "#258cff", intensity = 0.8, animated = true }: { color?: string; intensity?: number; animated?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
    } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.z = 7;
    const group = new THREE.Group();
    scene.add(group);
    const tint = new THREE.Color(color);
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.72, 4),
      new THREE.MeshBasicMaterial({ color: tint, wireframe: true, transparent: true, opacity: 0.52 * intensity })
    );
    group.add(shell);
    const inner = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.08, 3),
      new THREE.MeshBasicMaterial({ color: tint.clone().lerp(new THREE.Color("#d9f5ff"), 0.42), wireframe: true, transparent: true, opacity: 0.35 * intensity })
    );
    group.add(inner);
    const particleGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(720 * 3);
    for (let i = 0; i < 720; i++) {
      const radius = 1.35 + Math.random() * 0.85;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({ color: tint, size: 0.018, transparent: true, opacity: 0.9 * intensity, sizeAttenuation: true }));
    group.add(particles);
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05 + i * 0.09, 0.006, 4, 180), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: (0.55 - i * 0.12) * intensity }));
      ring.rotation.set(0.45 + i * 0.8, 0.3 + i * 0.55, i * 0.7);
      group.add(ring); rings.push(ring);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 24), new THREE.MeshBasicMaterial({ color: "#eafaff" }));
    group.add(core);
    const glow = new THREE.PointLight(tint, 2.4, 5);
    group.add(glow);
    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    let frame = 0;
    let raf = 0;
    const render = () => {
      if (animated) {
        const t = performance.now() * 0.00022;
        group.rotation.y = t; group.rotation.x = Math.sin(t * 0.7) * 0.18;
        shell.rotation.y = -t * 1.7; shell.rotation.z = t * 0.55;
        inner.rotation.x = t * 0.9; inner.rotation.y = -t * 0.7;
        rings.forEach((ring, index) => { ring.rotation.z += 0.0015 * (index + 1); });
        const pulse = 1 + Math.sin(t * 4) * 0.035;
        core.scale.setScalar(pulse);
      }
      renderer.render(scene, camera);
      frame++; raf = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(raf); observer.disconnect();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach(item => item.dispose()); else material.dispose();
        }
      });
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [color, intensity, animated]);
  return <div className="jarvis-orb3d" ref={host} aria-hidden="true"><div className="orb3d-halo" /></div>;
}
