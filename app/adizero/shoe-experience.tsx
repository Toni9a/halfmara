"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import styles from "./shoe.module.css";

type Palette = {
  name: string;
  upper: string;
  detail: string;
  sole: string;
  plate: string;
};

const palettes: Palette[] = [
  { name: "Solar Red", upper: "#ff3b22", detail: "#f7f4ed", sole: "#f0eee7", plate: "#d5ff1f" },
  { name: "Volt Lime", upper: "#cfff25", detail: "#111111", sole: "#f4f2ea", plate: "#ff4c22" },
  { name: "Core Black", upper: "#171717", detail: "#f4f2ea", sole: "#dedbd1", plate: "#ff3b22" },
];

function loftGeometry(
  sections: Array<{ x: number; y: number; width: number; height: number }>,
  segments = 20,
) {
  const vertices: number[] = [];
  const indices: number[] = [];

  sections.forEach((section) => {
    for (let i = 0; i < segments; i += 1) {
      const angle = (i / segments) * Math.PI * 2;
      const vertical = Math.sin(angle);
      const widthBias = 0.82 + Math.max(0, vertical) * 0.18;
      vertices.push(
        section.x,
        section.y + vertical * section.height,
        Math.cos(angle) * section.width * widthBias,
      );
    }
  });

  for (let s = 0; s < sections.length - 1; s += 1) {
    for (let i = 0; i < segments; i += 1) {
      const next = (i + 1) % segments;
      const a = s * segments + i;
      const b = s * segments + next;
      const c = (s + 1) * segments + next;
      const d = (s + 1) * segments + i;
      indices.push(a, b, d, b, c, d);
    }
  }

  const firstCenter = vertices.length / 3;
  vertices.push(sections[0].x, sections[0].y, 0);
  const lastCenter = vertices.length / 3;
  const last = sections.at(-1)!;
  vertices.push(last.x, last.y, 0);
  for (let i = 0; i < segments; i += 1) {
    const next = (i + 1) % segments;
    indices.push(firstCenter, next, i);
    const offset = (sections.length - 1) * segments;
    indices.push(lastCenter, offset + i, offset + next);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function tube(points: THREE.Vector3[], radius: number, material: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 7, false), material);
}

function addLabel(group: THREE.Group, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, 512, 128);
  context.fillStyle = color;
  context.font = "900 54px Arial";
  context.letterSpacing = "5px";
  context.fillText("ADIZERO", 10, 64);
  context.font = "700 17px Arial";
  context.letterSpacing = "8px";
  context.fillText("RACE LAB / 01", 14, 101);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), material);
  label.position.set(0.22, 0.48, 0.728);
  label.rotation.set(0, 0, -0.07);
  group.add(label);
}

function makeShoe(palette: Palette) {
  const shoe = new THREE.Group();
  shoe.rotation.z = -0.035;

  const upperMaterial = new THREE.MeshStandardMaterial({
    color: palette.upper,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const detailMaterial = new THREE.MeshStandardMaterial({ color: palette.detail, roughness: 0.48 });
  const soleMaterial = new THREE.MeshStandardMaterial({ color: palette.sole, roughness: 0.8 });
  const outsoleMaterial = new THREE.MeshStandardMaterial({ color: "#181818", roughness: 0.68 });
  const plateMaterial = new THREE.MeshPhysicalMaterial({
    color: palette.plate,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.55,
  });

  const outsole = new THREE.Mesh(
    loftGeometry([
      { x: -3.0, y: -0.2, width: 0.68, height: 0.11 },
      { x: -2.5, y: -0.19, width: 0.83, height: 0.12 },
      { x: -1.0, y: -0.17, width: 0.72, height: 0.1 },
      { x: 0.7, y: -0.12, width: 0.72, height: 0.09 },
      { x: 2.25, y: -0.02, width: 0.82, height: 0.09 },
      { x: 3.0, y: 0.13, width: 0.52, height: 0.07 },
    ]),
    outsoleMaterial,
  );
  outsole.castShadow = true;
  shoe.add(outsole);

  const foam = new THREE.Mesh(
    loftGeometry([
      { x: -2.95, y: 0.03, width: 0.7, height: 0.23 },
      { x: -2.45, y: 0.04, width: 0.86, height: 0.29 },
      { x: -0.7, y: 0.04, width: 0.77, height: 0.28 },
      { x: 0.9, y: 0.08, width: 0.78, height: 0.3 },
      { x: 2.25, y: 0.17, width: 0.85, height: 0.29 },
      { x: 3.02, y: 0.28, width: 0.5, height: 0.14 },
    ]),
    soleMaterial,
  );
  foam.castShadow = true;
  shoe.add(foam);

  const plate = new THREE.Mesh(
    loftGeometry([
      { x: -2.7, y: 0.14, width: 0.56, height: 0.035 },
      { x: -1.2, y: 0.15, width: 0.58, height: 0.035 },
      { x: 0.6, y: 0.2, width: 0.63, height: 0.035 },
      { x: 2.55, y: 0.36, width: 0.55, height: 0.025 },
    ], 14),
    plateMaterial,
  );
  shoe.add(plate);

  const upper = new THREE.Mesh(
    loftGeometry([
      { x: -2.62, y: 0.74, width: 0.59, height: 0.55 },
      { x: -2.25, y: 0.82, width: 0.74, height: 0.69 },
      { x: -1.3, y: 0.78, width: 0.78, height: 0.7 },
      { x: -0.15, y: 0.67, width: 0.75, height: 0.61 },
      { x: 1.05, y: 0.56, width: 0.78, height: 0.47 },
      { x: 2.05, y: 0.48, width: 0.74, height: 0.34 },
      { x: 2.7, y: 0.45, width: 0.48, height: 0.18 },
      { x: 2.93, y: 0.43, width: 0.12, height: 0.06 },
    ]),
    upperMaterial,
  );
  upper.castShadow = true;
  shoe.add(upper);

  // Tongue and heel stabilizer
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.68), upperMaterial);
  tongue.position.set(-0.55, 1.42, 0);
  tongue.rotation.z = -0.2;
  tongue.castShadow = true;
  shoe.add(tongue);

  const heelClip = tube(
    [
      new THREE.Vector3(-2.63, 0.45, -0.62),
      new THREE.Vector3(-2.86, 0.72, -0.72),
      new THREE.Vector3(-2.78, 1.12, -0.63),
      new THREE.Vector3(-2.42, 1.38, -0.48),
    ],
    0.065,
    plateMaterial,
  );
  shoe.add(heelClip);
  const heelClipOuter = heelClip.clone();
  heelClipOuter.scale.z = -1;
  shoe.add(heelClipOuter);

  // Three stripes on the lateral side.
  for (let i = 0; i < 3; i += 1) {
    const stripeShape = new THREE.Shape();
    stripeShape.moveTo(-0.38, -0.32);
    stripeShape.lineTo(-0.12, -0.32);
    stripeShape.lineTo(0.42, 0.36);
    stripeShape.lineTo(0.12, 0.36);
    stripeShape.closePath();
    const stripe = new THREE.Mesh(
      new THREE.ExtrudeGeometry(stripeShape, { depth: 0.025, bevelEnabled: false }),
      detailMaterial,
    );
    stripe.scale.set(0.72, 0.72, 1);
    stripe.position.set(-0.72 + i * 0.42, 0.74, 0.72 + i * 0.005);
    stripe.rotation.z = -0.06;
    shoe.add(stripe);
  }

  // Laces and eyelets.
  for (let i = 0; i < 6; i += 1) {
    const x = -1.25 + i * 0.34;
    const y = 1.34 - i * 0.035;
    const lace = tube(
      [
        new THREE.Vector3(x - 0.08, y, -0.53),
        new THREE.Vector3(x + 0.03, y + 0.09, 0),
        new THREE.Vector3(x + 0.12, y, 0.53),
      ],
      0.027,
      detailMaterial,
    );
    lace.castShadow = true;
    shoe.add(lace);
  }

  // Mesh-like seam lines create a technical upper without image textures.
  const seamMaterial = new THREE.MeshStandardMaterial({
    color: palette.detail,
    roughness: 0.55,
    transparent: true,
    opacity: 0.55,
  });
  [
    [-2.3, 0.44, -1.05, 0.5],
    [-1.75, 0.5, -0.55, 0.64],
    [0.62, 0.42, 1.9, 0.47],
  ].forEach(([x1, y1, x2, y2]) => {
    const seam = tube(
      [
        new THREE.Vector3(x1, y1, -0.71),
        new THREE.Vector3((x1 + x2) / 2, Math.max(y1, y2) + 0.1, -0.75),
        new THREE.Vector3(x2, y2, -0.67),
      ],
      0.012,
      seamMaterial,
    );
    shoe.add(seam);
  });

  // Outsole traction pods.
  for (let i = 0; i < 10; i += 1) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 12), outsoleMaterial);
    const row = i % 2 === 0 ? -1 : 1;
    pod.position.set(-2.3 + Math.floor(i / 2) * 1.08, -0.31 + Math.abs(i - 5) * 0.005, row * 0.47);
    pod.rotation.x = Math.PI / 2;
    shoe.add(pod);
  }

  addLabel(shoe, palette.detail);
  shoe.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return shoe;
}

export default function ShoeExperience() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [rotating, setRotating] = useState(true);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xe7e5df, 0.055);

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    camera.position.set(7.6, 4.2, 9.7);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x63605a, 2.6);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 5.5);
    key.position.set(3, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    scene.add(key);
    const rim = new THREE.DirectionalLight(palettes[paletteIndex].plate, 4);
    rim.position.set(-6, 2, -4);
    scene.add(rim);

    const stage = new THREE.Group();
    stage.position.y = -0.25;
    scene.add(stage);
    const shoe = makeShoe(palettes[paletteIndex]);
    stage.add(shoe);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(8, 96),
      new THREE.MeshStandardMaterial({ color: 0xd9d7d1, roughness: 0.93 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.63;
    floor.receiveShadow = true;
    scene.add(floor);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.7, 0.018, 8, 160),
      new THREE.MeshBasicMaterial({ color: palettes[paletteIndex].plate, transparent: true, opacity: 0.8 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.59;
    scene.add(halo);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 7;
    controls.maxDistance = 16;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.58;
    controls.target.set(0, 0.45, 0);

    let frame = 0;
    const startedAt = performance.now();
    const animate = (now = performance.now()) => {
      frame = window.requestAnimationFrame(animate);
      const elapsed = (now - startedAt) / 1000;
      if (rotating) stage.rotation.y += 0.0045;
      shoe.position.y = Math.sin(elapsed * 1.35) * 0.035;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      const compact = width / height < 1;
      camera.position.set(compact ? 8.8 : 7.6, compact ? 4.8 : 4.2, compact ? 12.8 : 9.7);
      stage.scale.setScalar(compact ? 0.88 : 1);
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", resize);
    resize();

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      controls.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      mount.removeChild(renderer.domElement);
    };
  }, [paletteIndex, rotating]);

  const palette = palettes[paletteIndex];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="#top" className={styles.brand} aria-label="Adizero Race Lab home">
          <span className={styles.brandBars} aria-hidden="true"><i /><i /><i /></span>
          ADIZERO
        </a>
        <div className={styles.headerMeta}>RACE LAB / 01</div>
        <a className={styles.shopLink} href="#details">EXPLORE <span>↗</span></a>
      </header>

      <section className={styles.hero} id="top">
        <div className={styles.titleBlock}>
          <p className={styles.kicker}>ENGINEERED FOR THE UNREASONABLE</p>
          <h1>BREAK<br />THE AIR.</h1>
        </div>

        <div className={styles.viewer}>
          <div className={styles.canvas} ref={mountRef} aria-label="Interactive rotating 3D racing shoe" />
          <div className={styles.specTag}>
            <span>WEIGHT</span>
            <strong>188G</strong>
          </div>
          <div className={styles.dragHint}><span>↔</span> DRAG TO ROTATE</div>
          <button
            type="button"
            className={styles.rotateButton}
            onClick={() => setRotating((value) => !value)}
            aria-label={rotating ? "Pause shoe rotation" : "Play shoe rotation"}
          >
            {rotating ? "Ⅱ" : "▶"} <span>{rotating ? "PAUSE" : "ROTATE"}</span>
          </button>
        </div>

        <aside className={styles.controls} aria-label="Shoe customization">
          <p>COLOR / <strong>{palette.name.toUpperCase()}</strong></p>
          <div className={styles.swatches}>
            {palettes.map((option, index) => (
              <button
                type="button"
                key={option.name}
                className={index === paletteIndex ? styles.activeSwatch : undefined}
                style={{ "--swatch": option.upper } as React.CSSProperties}
                onClick={() => setPaletteIndex(index)}
                aria-label={`Show ${option.name}`}
                aria-pressed={index === paletteIndex}
              />
            ))}
          </div>
          <p className={styles.tech}>LIGHTSTRIKE PRO<br />CARBON ENERGYRODS 2.0</p>
        </aside>

        <div className={styles.index}>01 <span>/</span> 03</div>
      </section>

      <section className={styles.detailStrip} id="details">
        <p>ADIZERO / CONCEPT STUDY</p>
        <h2>FAST IS<br />A FEELING.</h2>
        <div className={styles.detailCopy}>
          <p>A procedural Three.js concept built from the sole up. No photography. No scans. Just geometry, light, and speed.</p>
          <div><span>DROP</span><strong>6.5 MM</strong></div>
          <div><span>STACK</span><strong>39 MM</strong></div>
        </div>
      </section>
    </main>
  );
}
