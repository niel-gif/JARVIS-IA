"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";

export default function Orb3D({ color = "#258cff", intensity = 0.95, animated = true }: { color?: string; intensity?: number; animated?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.z = 6.4;
    const group = new THREE.Group();
    scene.add(group);
    const tint = new THREE.Color(color);

    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.58, 5),
      new THREE.MeshBasicMaterial({ color: tint, wireframe: true, transparent: true, opacity: 0.19 * intensity, blending: THREE.AdditiveBlending })
    );
    group.add(shell);

    const count = 3200;
    const directions = new Float32Array(count * 3);
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const radius = Math.sqrt(1 - y * y);
      const angle = Math.PI * (3 - Math.sqrt(5)) * i;
      directions.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i * 3);
      phases[i] = Math.random() * Math.PI * 2;
    }
    const cloudGeometry = new THREE.BufferGeometry();
    cloudGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const cloud = new THREE.Points(cloudGeometry, new THREE.PointsMaterial({
      color: tint.clone().lerp(new THREE.Color("#d8f7ff"), 0.38),
      size: 0.026, transparent: true, opacity: intensity, blending: THREE.AdditiveBlending,
      depthWrite: false, sizeAttenuation: true
    }));
    group.add(cloud);

    const strands: THREE.Line[] = [];
    for (let strand = 0; strand < 34; strand++) {
      const points: THREE.Vector3[] = [];
      const seed = strand * 0.71;
      for (let j = 0; j < 72; j++) {
        const t = j / 71;
        const a = seed + t * Math.PI * (2.5 + (strand % 5) * 0.42);
        const r = 0.35 + 1.12 * Math.sin(Math.PI * t);
        points.push(new THREE.Vector3(Math.cos(a) * r, (t - 0.5) * 2.35, Math.sin(a) * r));
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
        color: strand % 4 === 0 ? "#e5faff" : tint, transparent: true,
        opacity: (strand % 4 === 0 ? 0.72 : 0.34) * intensity,
        blending: THREE.AdditiveBlending
      }));
      line.rotation.set(seed * 0.31, seed * 0.17, seed * 0.11);
      group.add(line); strands.push(line);
    }

    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.92 + i * 0.12, 0.004 + (i % 2) * 0.002, 5, 220),
        new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: (0.32 - i * 0.045) * intensity, blending: THREE.AdditiveBlending })
      );
      ring.rotation.set(0.5 + i * 0.61, 0.25 + i * 0.42, i * 0.7);
      group.add(ring); rings.push(ring);
    }

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.105, 32, 32), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    group.add(core);
    const glow = new THREE.PointLight(tint, 3.5, 6);
    group.add(glow);

    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    let raf = 0;
    const render = () => {
      const t = performance.now() * 0.00042;
      const attribute = cloudGeometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const k = i * 3, x = directions[k], y = directions[k + 1], z = directions[k + 2];
        const wave = Math.sin(x * 5.7 + t * 2.0 + phases[i]) * Math.cos(y * 4.9 - t * 1.5)
          + Math.sin(z * 6.3 + t * 1.3 + phases[i] * 0.4);
        const lobe = Math.sin(t * 1.4 + x * 2.7 - z * 2.1) * 0.15;
        const radius = 1.32 + wave * 0.105 + lobe;
        attribute.setXYZ(i, x * radius, y * radius * (1 + Math.sin(t * 0.7) * 0.055), z * radius);
      }
      attribute.needsUpdate = true;
      cloudGeometry.computeBoundingSphere();
      if (animated) {
        group.rotation.y = t * 0.47;
        group.rotation.x = Math.sin(t * 0.43) * 0.19;
        shell.rotation.y = -t * 0.8;
        cloud.scale.setScalar(1 + Math.sin(t * 2.8) * 0.045);
        core.scale.setScalar(1 + Math.sin(t * 4.1) * 0.2);
        strands.forEach((line, i) => {
          line.rotation.y += 0.0007 * (i % 3 + 1);
          line.rotation.x = Math.sin(t + i) * 0.12;
        });
        rings.forEach((ring, i) => { ring.rotation.z += 0.0012 * (i + 1); });
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(raf); observer.disconnect();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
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
