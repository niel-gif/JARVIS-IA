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
    camera.position.z = 6.1;
    const assembly = new THREE.Group();
    scene.add(assembly);
    const cyan = new THREE.Color(color);
    const violet = new THREE.Color("#c044ff");

    // Outer angular cage: a sharp, rotating polyhedral energy frame.
    const cageGeometry = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.95, 1));
    const cage = new THREE.LineSegments(cageGeometry, new THREE.LineBasicMaterial({
      color: violet, transparent: true, opacity: 0.88 * intensity,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    assembly.add(cage);
    const cageInner = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.48, 1)),
      new THREE.LineBasicMaterial({ color: violet, transparent: true, opacity: 0.28 * intensity, blending: THREE.AdditiveBlending })
    );
    cageInner.rotation.set(0.5, 0.8, 0.2);
    assembly.add(cageInner);

    // Dense cyan particle nucleus with a living, uneven surface.
    const count = 4800;
    const directions = new Float32Array(count * 3);
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const baseRadii = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const y = 1 - 2 * (i + 0.5) / count;
      const radial = Math.sqrt(1 - y * y);
      const angle = Math.PI * (3 - Math.sqrt(5)) * i;
      directions.set([Math.cos(angle) * radial, y, Math.sin(angle) * radial], i * 3);
      phases[i] = Math.random() * Math.PI * 2;
      baseRadii[i] = 0.72 + Math.random() * 0.3;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
      color: cyan.clone().lerp(new THREE.Color("#b8fff4"), 0.58), size: 0.018,
      transparent: true, opacity: 0.95 * intensity, blending: THREE.AdditiveBlending,
      depthWrite: false, sizeAttenuation: true
    }));
    assembly.add(particles);

    const innerShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.91, 3),
      new THREE.MeshBasicMaterial({ color: cyan.clone().lerp(new THREE.Color("#d8ffff"), 0.5), wireframe: true, transparent: true, opacity: 0.48 * intensity, blending: THREE.AdditiveBlending })
    );
    assembly.add(innerShell);
    const innerShell2 = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.66, 2),
      new THREE.MeshBasicMaterial({ color: "#7efff0", wireframe: true, transparent: true, opacity: 0.25 * intensity, blending: THREE.AdditiveBlending })
    );
    innerShell2.rotation.set(0.8, 0.3, 0.5);
    assembly.add(innerShell2);

    const coreGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 32, 32),
      new THREE.MeshBasicMaterial({ color: "#dfffff", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending })
    );
    assembly.add(coreGlow);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 24, 24),
      new THREE.MeshBasicMaterial({ color: "#ffffff" })
    );
    assembly.add(core);
    const light = new THREE.PointLight(cyan, 3.8, 5);
    assembly.add(light);

    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    let raf = 0;
    const render = () => {
      const t = performance.now() * 0.00045;
      const attr = particleGeometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const k = i * 3, x = directions[k], y = directions[k + 1], z = directions[k + 2];
        const turbulence = Math.sin(x * 8 + t * 2.4 + phases[i]) * Math.cos(y * 7 - t * 1.8)
          + Math.sin(z * 9 + t * 1.6 + phases[i] * 0.7);
        const r = baseRadii[i] + turbulence * 0.045 + Math.sin(t * 1.8 + phases[i]) * 0.025;
        attr.setXYZ(i, x * r, y * r * (1 + Math.sin(t * 1.2) * 0.06), z * r);
      }
      attr.needsUpdate = true;
      particleGeometry.computeBoundingSphere();
      if (animated) {
        assembly.rotation.y = t * 0.34;
        assembly.rotation.x = Math.sin(t * 0.55) * 0.11;
        cage.rotation.set(t * 0.18, -t * 0.32, t * 0.12);
        cageInner.rotation.y += 0.0022;
        particles.rotation.y = -t * 0.24;
        innerShell.rotation.set(t * 0.31, -t * 0.47, t * 0.2);
        innerShell2.rotation.y = t * 0.64;
        const pulse = 1 + Math.sin(t * 3.2) * 0.055;
        particles.scale.setScalar(pulse);
        coreGlow.scale.setScalar(1 + Math.sin(t * 3.8) * 0.14);
        core.scale.setScalar(1 + Math.sin(t * 4.2) * 0.18);
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) material.forEach(item => item.dispose()); else material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [color, intensity, animated]);
  return <div className="jarvis-orb3d" ref={host} aria-hidden="true"><div className="orb3d-halo" /></div>;
}
