"use client";
// three.js scene with one container from the ladder (vessels.ts) and water in it.
//  - water: the body (a lathe of the inner wall, or a box) and the surface (a polar grid for round
//    vessels, a plane for boxes) whose vertices are moved every frame by a sum of sine waves;
//    a click adds a ring ripple, stir() makes it slosh; waves scale with the size of the surface;
//  - on a vessel change the model is swapped, the camera and the shadow are fitted to its size
//    and the water pours in from empty;
//  - light: RoomEnvironment for reflections, a directional light for the shadow on a transparent
//    floor, so the scene sits on the card in both themes.
import { useEffect, useRef, useState } from "react";
import { buildVessel, floorOf, levelFor, radiusAt, surfaceScale, type Built, type WaterShape } from "./vessels";

type Api = { setVessel: (id: string) => void; setLitres: (l: number) => void; stir: () => void };

export default function VesselScene({
  vesselId, litres, stirTick, label, failText, children,
}: {
  vesselId: string;
  litres: number;
  /** increases on every "Stir" click */
  stirTick: number;
  label: string;
  /** shown when the browser has no WebGL */
  failText: string;
  children?: React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const latest = useRef({ vesselId, litres });
  latest.current = { vesselId, litres };
  const [failed, setFailed] = useState(false);

  useEffect(() => apiRef.current?.setVessel(vesselId), [vesselId]);
  useEffect(() => apiRef.current?.setLitres(litres), [litres]);
  useEffect(() => {
    if (stirTick) apiRef.current?.stir();
  }, [stirTick]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const T = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        setFailed(true);
        return;
      }
      const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      host.prepend(renderer.domElement);
      renderer.domElement.setAttribute("role", "img");
      renderer.domElement.setAttribute("aria-label", label);

      const scene = new T.Scene();
      const pmrem = new T.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.9;

      const camera = new T.PerspectiveCamera(35, 1, 0.1, 100);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.enablePan = false;
      controls.maxPolarAngle = Math.PI * 0.48; // never below the floor
      controls.autoRotate = !reduceMotion;
      controls.autoRotateSpeed = 0.5;
      controls.addEventListener("start", () => (controls.autoRotate = false));

      scene.add(new T.HemisphereLight(0xdfeeff, 0x8a7f72, 0.6));
      const sun = new T.DirectionalLight(0xffffff, 2.2);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.radius = 4;
      scene.add(sun, sun.target);
      const floor = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.22 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // --- water: materials shared by every vessel ---
      const bodyMat = new T.MeshPhysicalMaterial({
        color: 0x1666b0, roughness: 0.2, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false,
      });
      const surfMat = new T.MeshPhysicalMaterial({
        color: 0x3d9be6, roughness: 0.06, transparent: true, opacity: 0.86,
        clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.33, specularIntensity: 1, side: T.DoubleSide,
      });
      const body = new T.Mesh(new T.BufferGeometry(), bodyMat);
      body.renderOrder = 1;
      body.castShadow = true; // grounds the clear vessels, whose glass casts no shadow
      const surface = new T.Mesh(new T.BufferGeometry(), surfMat);
      surface.renderOrder = 2;
      scene.add(body, surface);

      // state of the current vessel
      let vessel: Built | null = null;
      let shape: WaterShape | null = null;
      let scale = 1;
      let unit: Float32Array = new Float32Array(0); // surface grid in [-1, 1] (x, z pairs)
      let level = 0, target = 0, builtLevel = -1;
      let stir = 0;
      const ripples: { x: number; z: number; t0: number }[] = [];
      const clock = new T.Clock();

      function makeSurface(s: WaterShape) {
        const pts: number[] = [];
        const idx: number[] = [];
        if (s.kind === "round") {
          const RINGS = 28, SEGS = 112;
          pts.push(0, 0);
          for (let r = 1; r <= RINGS; r++)
            for (let k = 0; k < SEGS; k++) {
              const a = (k / SEGS) * Math.PI * 2;
              pts.push(Math.cos(a) * (r / RINGS), Math.sin(a) * (r / RINGS));
            }
          for (let k = 0; k < SEGS; k++) idx.push(0, 1 + ((k + 1) % SEGS), 1 + k);
          for (let r = 1; r < RINGS; r++) {
            const a0 = 1 + (r - 1) * SEGS, a1 = 1 + r * SEGS;
            for (let k = 0; k < SEGS; k++) {
              const k1 = (k + 1) % SEGS;
              idx.push(a0 + k, a0 + k1, a1 + k, a0 + k1, a1 + k1, a1 + k);
            }
          }
        } else {
          const NX = 96, NZ = Math.max(24, Math.round((96 * s.d) / s.w));
          for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) pts.push((i / NX) * 2 - 1, (j / NZ) * 2 - 1);
          for (let j = 0; j < NZ; j++)
            for (let i = 0; i < NX; i++) {
              const a = j * (NX + 1) + i, b = a + NX + 1;
              idx.push(a, b, a + 1, a + 1, b, b + 1);
            }
        }
        unit = new Float32Array(pts);
        const geo = new T.BufferGeometry();
        const pos = new T.BufferAttribute(new Float32Array((pts.length / 2) * 3), 3);
        pos.setUsage(T.DynamicDrawUsage);
        geo.setAttribute("position", pos);
        geo.setIndex(idx);
        surface.geometry.dispose();
        surface.geometry = geo;
      }

      function makeBody(y: number) {
        const s = shape!;
        let geo: import("three").BufferGeometry;
        const e = 0.004 * scale; // a hair inside the wall, so they do not flicker
        if (s.kind === "box") {
          const h = Math.max(1e-4, y - s.y0);
          geo = new T.BoxGeometry(s.w - 2 * e, h, s.d - 2 * e);
          geo.translate(0, s.y0 + h / 2, 0);
        } else {
          const p = [new T.Vector2(0, s.inner[0][1]), new T.Vector2(s.inner[0][0] - e, s.inner[0][1])];
          for (const [r, py] of s.inner) if (py > s.inner[0][1] && py < y) p.push(new T.Vector2(r - e, py));
          p.push(new T.Vector2(radiusAt(s.inner, y) - e, y));
          geo = new T.LatheGeometry(p, 96);
        }
        body.geometry.dispose();
        body.geometry = geo;
        builtLevel = y;
      }

      function waveAt(x: number, z: number, t: number, amp: number) {
        const k = 1 / scale;
        let y = amp * (0.55 * Math.sin(1.9 * k * x + 1.15 * t) + 0.35 * Math.sin(2.6 * k * z - 1.5 * t) + 0.22 * Math.sin(3.4 * k * (x + z) + 2.1 * t));
        for (const r of ripples) {
          const age = t - r.t0;
          const front = (Math.hypot(x - r.x, z - r.z) - 1.6 * scale * age) * k; // travels outwards
          y += 0.05 * Math.pow(scale, 0.6) * Math.exp(-1.3 * age) * Math.exp(-front * front * 6) * Math.cos(14 * front);
        }
        return y;
      }

      function updateSurface(t: number) {
        const s = shape!;
        const pos = surface.geometry.getAttribute("position") as import("three").BufferAttribute;
        const arr = pos.array as Float32Array;
        const amp = (0.008 + 0.06 * stir) * Math.pow(scale, 0.6);
        const e = 0.004 * scale;
        const R = s.kind === "round" ? radiusAt(s.inner, level) - e : 0;
        const hw = s.kind === "box" ? s.w / 2 - e : 0, hd = s.kind === "box" ? s.d / 2 - e : 0;
        for (let i = 0, n = unit.length / 2; i < n; i++) {
          const ux = unit[i * 2], uz = unit[i * 2 + 1];
          const x = s.kind === "round" ? ux * R : ux * hw;
          const z = s.kind === "round" ? uz * R : uz * hd;
          // the wall holds the water: waves fade out at the edge, so the surface meets the wall
          const edgeDist = s.kind === "round" ? Math.hypot(ux, uz) : Math.max(Math.abs(ux), Math.abs(uz));
          arr[i * 3] = x;
          arr[i * 3 + 1] = level + waveAt(x, z, t, amp) * (1 - Math.pow(edgeDist, 6) * 0.7);
          arr[i * 3 + 2] = z;
        }
        pos.needsUpdate = true;
        surface.geometry.computeVertexNormals();
        surface.geometry.computeBoundingSphere();
      }

      function setVessel(id: string) {
        if (vessel) {
          scene.remove(vessel.group);
          vessel.group.traverse(o => {
            const m = o as import("three").Mesh;
            if (m.isMesh) {
              m.geometry.dispose();
              (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose());
            }
          });
        }
        vessel = buildVessel(T, id);
        shape = vessel.water;
        const [bodyColor, surfColor] = vessel.waterColors ?? [0x1666b0, 0x3d9be6];
        bodyMat.color.setHex(bodyColor);
        surfMat.color.setHex(surfColor);
        scale = surfaceScale(shape);
        scene.add(vessel.group);
        makeSurface(shape);
        level = floorOf(shape); // pour in from empty
        builtLevel = -1;
        ripples.length = 0;
        setLitres(latest.current.litres);

        // fit the camera, the light and the floor to the size of the vessel
        const bb = new T.Box3().setFromObject(vessel.group);
        const sphere = bb.getBoundingSphere(new T.Sphere());
        const r = sphere.radius;
        const dist = (r / Math.sin((camera.fov * Math.PI) / 360)) * 1.08;
        const c = sphere.center.clone();
        c.y = Math.min(c.y, bb.max.y * 0.45);
        controls.target.copy(c);
        // seen from above at an angle (about 55°), so the water inside shows; wide, low vessels
        // (bathtub, pool) from a bit higher still
        const size = bb.getSize(new T.Vector3());
        const flat = Math.max(0, 1 - size.y / Math.max(size.x, size.z));
        camera.position.copy(c).add(new T.Vector3(0.6, 1.35 + 0.5 * flat, 0.74).normalize().multiplyScalar(dist));
        camera.near = r / 100;
        camera.far = r * 40;
        camera.updateProjectionMatrix();
        controls.minDistance = dist * 0.45;
        controls.maxDistance = dist * 2.2;
        controls.update();
        sun.position.copy(c).add(new T.Vector3(0.45, 1, 0.35).multiplyScalar(r * 3));
        sun.target.position.copy(c);
        Object.assign(sun.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: r * 0.5, far: r * 8 });
        sun.shadow.camera.updateProjectionMatrix();
        // offsets against self-shadowing stripes ("shadow acne"), scaled to the vessel
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = r * 0.004;
        floor.scale.set(r * 30, r * 30, 1);
      }

      function setLitres(l: number) {
        if (shape) target = levelFor(shape, Math.max(0, l));
      }

      // a click (not a drag) on the water starts a ripple
      const ray = new T.Raycaster();
      let down: { x: number; y: number } | null = null;
      const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
      const onUp = (e: PointerEvent) => {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
        const rc = renderer.domElement.getBoundingClientRect();
        ray.setFromCamera(new T.Vector2(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), camera);
        const hit = ray.intersectObject(surface)[0];
        if (hit) {
          ripples.push({ x: hit.point.x, z: hit.point.z, t0: clock.getElapsedTime() });
          if (ripples.length > 6) ripples.shift();
        }
      };
      renderer.domElement.addEventListener("pointerdown", onDown);
      renderer.domElement.addEventListener("pointerup", onUp);

      function resize() {
        const w = host!.clientWidth, h = host!.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();

      let last = 0;
      function frame() {
        const now = clock.getElapsedTime();
        const t = reduceMotion ? 0 : now;
        const dt = Math.min(0.05, now - last);
        last = now;
        if (!shape) return;
        level += (target - level) * Math.min(1, dt * 3);
        stir *= Math.exp(-dt * 0.9);
        while (ripples.length && now - ripples[0].t0 > 4) ripples.shift();
        const visible = level - floorOf(shape) > 0.002 * scale;
        body.visible = surface.visible = visible;
        if (vessel?.floaters) vessel.floaters.position.y = level;
        if (visible) {
          if (Math.abs(level - builtLevel) > 0.0005 * scale) makeBody(level);
          updateSurface(t);
        }
        controls.update();
        renderer.render(scene, camera);
      }
      // render only while the scene is on screen
      const io = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? frame : null));
      io.observe(host);

      apiRef.current = {
        setVessel,
        setLitres,
        stir: () => {
          stir = 1;
          ripples.push({ x: 0, z: 0, t0: clock.getElapsedTime() });
        },
      };
      setVessel(latest.current.vesselId);

      cleanup = () => {
        apiRef.current = null;
        io.disconnect();
        ro.disconnect();
        renderer.setAnimationLoop(null);
        renderer.domElement.removeEventListener("pointerdown", onDown);
        renderer.domElement.removeEventListener("pointerup", onUp);
        controls.dispose();
        scene.traverse(o => {
          const m = o as import("three").Mesh;
          if (m.geometry) m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
          mats.forEach(x => x.dispose());
        });
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
    // the scene is built once; vessel and litres reach it through apiRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="bucket-stage" ref={hostRef}>
      {failed && <p className="bucket-fail">{failText}</p>}
      {children}
    </div>
  );
}
