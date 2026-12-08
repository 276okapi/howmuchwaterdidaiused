// The ladder of containers on /bucket: from a glass through an Olympic pool to the seas and oceans,
// by volume. A container unlocks when the water of the whole history would fill it.
// Units: 1 = 1 dm, so volumes are litres; seas and oceans are dioramas with a volume factor (k).
import type * as TH from "three";

export type Three = typeof TH;

/** The space the water fills: a round vessel (inner wall as [radius, y], bottom to top) or a box. */
export type WaterShape =
  | { kind: "round"; inner: [number, number][] }
  | { kind: "box"; w: number; d: number; y0: number; y1: number; /** litres per scene unit³ (dioramas) */ k?: number };

export type Group = "home" | "big" | "sea" | "ocean";

export const GROUPS: { id: Group; pl: string; en: string }[] = [
  { id: "home", pl: "W domu", en: "At home" },
  { id: "big", pl: "Duże zbiorniki", en: "Big tanks" },
  { id: "sea", pl: "Morza", en: "Seas" },
  { id: "ocean", pl: "Oceany", en: "Oceans" },
];

export type VesselDef = {
  id: string;
  group: Group;
  litres: number;
  pl: string;
  en: string;
  notePl: string;
  noteEn: string;
  /** ladder icon, 24x24: the outline (closed, also clips the water), details drawn on top,
   *  and the water range (y of the bottom and of a full vessel) */
  icon: { body: string; deco?: string; full: number; bottom: number };
};

export const VESSELS: VesselDef[] = [
  { id: "glass", group: "home", litres: 0.25, pl: "Szklanka", en: "Glass", notePl: "krótkie pytanie", noteEn: "a short question",
    icon: { body: "M6.5 4h11l-1.4 16.2H7.9z", full: 6.5, bottom: 20.2 } },
  { id: "bottle", group: "home", litres: 1.5, pl: "Butelka", en: "Bottle", notePl: "typowy prompt", noteEn: "a typical prompt",
    icon: { body: "M10 4.5h4v1.3l2.2 2.9v12.1a1 1 0 0 1-1 1H8.8a1 1 0 0 1-1-1V8.7L10 5.8z", deco: "M9.6 2h4.8v2.5H9.6zM7.8 12.5h8.4v3.5H7.8z", full: 7.5, bottom: 21.8 } },
  { id: "bucket", group: "home", litres: 10, pl: "Wiadro", en: "Bucket", notePl: "duży prompt", noteEn: "a big prompt",
    icon: { body: "M4.5 9.5h15l-1.6 10.7a1 1 0 0 1-1 .8H7.1a1 1 0 0 1-1-.8z", deco: "M6.3 10.5Q6.3 3.2 12 3.2t5.7 7.3M3.8 9.5h16.4", full: 10.5, bottom: 21 } },
  { id: "jug", group: "home", litres: 19, pl: "Baniak", en: "Water jug", notePl: "typowy dzień pracy", noteEn: "a typical working day",
    icon: { body: "M5.5 10c0-2.4 2.6-3.7 6.5-3.7s6.5 1.3 6.5 3.7v10a1.2 1.2 0 0 1-1.2 1.2H6.7A1.2 1.2 0 0 1 5.5 20z", deco: "M10.4 6.4V4.2h3.2v2.2M9.8 2h4.4v2.2H9.8zM5.5 13.5h13M5.5 17.2h13", full: 8.5, bottom: 21.2 } },
  { id: "bathtub", group: "home", litres: 150, pl: "Wanna", en: "Bathtub", notePl: "kąpiel, rekordowy dzień", noteEn: "a bath, a record day",
    icon: { body: "M2.5 11h19v2.5a5.5 5.5 0 0 1-5.5 5.5H8a5.5 5.5 0 0 1-5.5-5.5z", deco: "M6.5 19l-1.2 2.2M17.5 19l1.2 2.2M4.5 11V6.2a2.2 2.2 0 0 1 4.3-.6", full: 12, bottom: 19 } },
  { id: "ibc", group: "big", litres: 1000, pl: "Mauzer", en: "IBC tote", notePl: "metr sześcienny", noteEn: "one cubic metre",
    icon: { body: "M4.5 4.5h15v13h-15z", deco: "M3.5 4.5h17M3.5 9h17M3.5 13.3h17M3.5 17.5h17M3.5 4.5v13M9.5 4.5v13M14.5 4.5v13M20.5 4.5v13M3 18.2h18v2.3H3zM10.8 3h2.4v1.5h-2.4z", full: 6, bottom: 17.5 } },
  { id: "tank", group: "big", litres: 30000, pl: "Zbiornik", en: "Water tank", notePl: "cysterna, beczkowóz", noteEn: "a tanker truck",
    icon: { body: "M4 5.8v13.4a7 2.2 0 0 0 14 0V5.8a7 2.2 0 0 0-14 0z", deco: "M4 5.8a7 2.2 0 0 0 14 0M4 10.3a7 2.2 0 0 0 14 0M4 14.8a7 2.2 0 0 0 14 0M19.5 5v16.5M22 5v16.5M19.5 8h2.5M19.5 11.5h2.5M19.5 15h2.5M19.5 18.5h2.5", full: 6.5, bottom: 21.4 } },
  { id: "pool", group: "big", litres: 2_500_000, pl: "Basen olimpijski", en: "Olympic pool", notePl: "50 × 25 × 2 m", noteEn: "50 × 25 × 2 m",
    icon: { body: "M2.5 10h19v10h-19z", deco: "M2.5 13.4h19M2.5 16.7h19M15.5 4.5v7M19 4.5v7M15.5 7h3.5M15.5 4.5a1.7 1.7 0 0 1 3.5 0", full: 10.5, bottom: 20 } },
  // seas and oceans by volume (NOAA, Wikipedia); 1 km³ = 10¹² l
  { id: "azov", group: "sea", litres: 290e12, pl: "Morze Azowskie", en: "Sea of Azov", notePl: "najpłytsze morze świata", noteEn: "the shallowest sea in the world",
    icon: { body: "M2.5 8.5h19v12h-19z", deco: "M2.5 8.5q2.4-1.6 4.75 0t4.75 0 4.75 0 4.75 0M2.5 17.5q3 -2.2 6 -.6t6 .2 7-1.4", full: 9, bottom: 20.5 } },
  { id: "baltic", group: "sea", litres: 21_700e12, pl: "Morze Bałtyckie", en: "Baltic Sea", notePl: "średnio 55 m głębokości", noteEn: "55 m deep on average",
    icon: { body: "M2.5 8.5h19v12h-19z", deco: "M2.5 8.5q2.4-1.6 4.75 0t4.75 0 4.75 0 4.75 0M2.5 17.5q3 -2.2 6 -.6t6 .2 7-1.4", full: 9, bottom: 20.5 } },
  { id: "north", group: "sea", litres: 54_000e12, pl: "Morze Północne", en: "North Sea", notePl: "średnio 95 m głębokości", noteEn: "95 m deep on average",
    icon: { body: "M2.5 8.5h19v12h-19z", deco: "M2.5 8.5q2.4-1.6 4.75 0t4.75 0 4.75 0 4.75 0M2.5 17.5q3 -2.2 6 -.6t6 .2 7-1.4", full: 9, bottom: 20.5 } },
  { id: "black", group: "sea", litres: 547_000e12, pl: "Morze Czarne", en: "Black Sea", notePl: "do 2,2 km głębokości", noteEn: "up to 2.2 km deep",
    icon: { body: "M2.5 8.5h19v12h-19z", deco: "M2.5 8.5q2.4-1.6 4.75 0t4.75 0 4.75 0 4.75 0M2.5 17.5q3 -2.2 6 -.6t6 .2 7-1.4", full: 9, bottom: 20.5 } },
  { id: "med", group: "sea", litres: 3_750_000e12, pl: "Morze Śródziemne", en: "Mediterranean Sea", notePl: "średnio 1,5 km głębokości", noteEn: "1.5 km deep on average",
    icon: { body: "M2.5 8.5h19v12h-19z", deco: "M2.5 8.5q2.4-1.6 4.75 0t4.75 0 4.75 0 4.75 0M2.5 17.5q3 -2.2 6 -.6t6 .2 7-1.4", full: 9, bottom: 20.5 } },
  { id: "arctic", group: "ocean", litres: 18_750_000e12, pl: "Ocean Arktyczny", en: "Arctic Ocean", notePl: "najmniejszy ocean", noteEn: "the smallest ocean",
    icon: { body: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", deco: "M7.2 6.5c1.6.4 2 1.8 1.2 3.1s-.2 2.6 1.3 2.8M15.5 4.6c-.6 1.6.4 2.6 1.8 2.6s2.2 1 1.9 2.4M14 20.3c-.4-1.8.6-3 2-3.4s2-1.6 1.7-3", full: 3.5, bottom: 21 } },
  { id: "southern", group: "ocean", litres: 71_800_000e12, pl: "Ocean Południowy", en: "Southern Ocean", notePl: "wokół Antarktydy", noteEn: "around Antarctica",
    icon: { body: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", deco: "M7.2 6.5c1.6.4 2 1.8 1.2 3.1s-.2 2.6 1.3 2.8M15.5 4.6c-.6 1.6.4 2.6 1.8 2.6s2.2 1 1.9 2.4M14 20.3c-.4-1.8.6-3 2-3.4s2-1.6 1.7-3", full: 3.5, bottom: 21 } },
  { id: "indian", group: "ocean", litres: 264_000_000e12, pl: "Ocean Indyjski", en: "Indian Ocean", notePl: "trzeci co do wielkości", noteEn: "the third largest",
    icon: { body: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", deco: "M7.2 6.5c1.6.4 2 1.8 1.2 3.1s-.2 2.6 1.3 2.8M15.5 4.6c-.6 1.6.4 2.6 1.8 2.6s2.2 1 1.9 2.4M14 20.3c-.4-1.8.6-3 2-3.4s2-1.6 1.7-3", full: 3.5, bottom: 21 } },
  { id: "atlantic", group: "ocean", litres: 310_410_900e12, pl: "Ocean Atlantycki", en: "Atlantic Ocean", notePl: "drugi co do wielkości", noteEn: "the second largest",
    icon: { body: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", deco: "M7.2 6.5c1.6.4 2 1.8 1.2 3.1s-.2 2.6 1.3 2.8M15.5 4.6c-.6 1.6.4 2.6 1.8 2.6s2.2 1 1.9 2.4M14 20.3c-.4-1.8.6-3 2-3.4s2-1.6 1.7-3", full: 3.5, bottom: 21 } },
  { id: "pacific", group: "ocean", litres: 669_880_000e12, pl: "Ocean Spokojny", en: "Pacific Ocean", notePl: "połowa wody w oceanach świata", noteEn: "half of the world's ocean water",
    icon: { body: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", deco: "M7.2 6.5c1.6.4 2 1.8 1.2 3.1s-.2 2.6 1.3 2.8M15.5 4.6c-.6 1.6.4 2.6 1.8 2.6s2.2 1 1.9 2.4M14 20.3c-.4-1.8.6-3 2-3.4s2-1.6 1.7-3", full: 3.5, bottom: 21 } },
];

// ----- volume <-> level -----------------------------------------------------------------------
export function radiusAt(inner: [number, number][], y: number) {
  if (y <= inner[0][1]) return inner[0][0];
  for (let i = 1; i < inner.length; i++) {
    const [r1, y1] = inner[i - 1], [r2, y2] = inner[i];
    if (y <= y2) return y2 === y1 ? r2 : r1 + ((r2 - r1) * (y - y1)) / (y2 - y1);
  }
  return inner[inner.length - 1][0];
}

/** Litres below the level y. */
export function volumeTo(shape: WaterShape, y: number) {
  if (shape.kind === "box") return (shape.k ?? 1) * shape.w * shape.d * Math.max(0, Math.min(y, shape.y1) - shape.y0);
  let v = 0;
  const pts = shape.inner;
  for (let i = 1; i < pts.length; i++) {
    const [r1, y1] = pts[i - 1], [, y2] = pts[i];
    if (y <= y1) break;
    const yt = Math.min(y, y2);
    const rt = radiusAt(pts, yt);
    v += (Math.PI * (yt - y1) / 3) * (r1 * r1 + r1 * rt + rt * rt);
  }
  return v;
}

export const floorOf = (s: WaterShape) => (s.kind === "box" ? s.y0 : s.inner[0][1]);
export const topOf = (s: WaterShape) => (s.kind === "box" ? s.y1 : s.inner[s.inner.length - 1][1]);

/** Water level (y) for a volume in litres (bisection). */
export function levelFor(shape: WaterShape, litres: number) {
  let lo = floorOf(shape), hi = topOf(shape);
  if (litres <= 0) return lo;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (volumeTo(shape, mid) < litres) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Size of the water surface (dm), used to scale waves and ripples. */
export function surfaceScale(shape: WaterShape) {
  if (shape.kind === "box") return Math.sqrt(shape.w * shape.d) / 2.3;
  const r = Math.max(...shape.inner.map(p => p[0]));
  return (r * Math.sqrt(Math.PI)) / 2.3;
}

// ----- geometry ----------------------------------------------------------------------------------
export type Built = {
  group: TH.Group;
  water: WaterShape;
  /** things floating on the water (pool lane ropes): moved to the water level every frame */
  floaters?: TH.Object3D;
  /** water colours (body, surface) when not the default fresh water */
  waterColors?: [number, number];
};

type Mats = ReturnType<typeof materials>;

function materials(T: Three) {
  const clear = (color: number, opacity: number, roughness = 0.05) =>
    new T.MeshPhysicalMaterial({
      color, roughness, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.05,
      specularIntensity: 1, depthWrite: false,
    });
  return {
    galvanized: new T.MeshStandardMaterial({ color: 0xc5ccd3, metalness: 0.85, roughness: 0.32 }),
    steel: new T.MeshStandardMaterial({ color: 0x9eabb6, metalness: 0.7, roughness: 0.45 }),
    chrome: new T.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.08 }),
    dark: new T.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.55 }),
    ceramic: new T.MeshPhysicalMaterial({ color: 0xf6f6f2, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 }),
    glass: clear(0xffffff, 0.2),
    pet: clear(0xdcefff, 0.24),
    polycarbonate: clear(0x8cc6ff, 0.32),
    hdpe: clear(0xf3f3ec, 0.5, 0.45),
    cap: new T.MeshStandardMaterial({ color: 0x1d6fd1, roughness: 0.4 }),
    label: new T.MeshStandardMaterial({ color: 0x1f9e78, roughness: 0.5, side: T.DoubleSide }),
    tiles: new T.MeshStandardMaterial({ color: 0x86cfe4, roughness: 0.35 }),
    deck: new T.MeshStandardMaterial({ color: 0xd9d3c5, roughness: 0.85 }),
  };
}

/** A closed lathe profile: outside of the wall (inner + wall), the lip, then down the inside. */
function shell(T: Three, inner: [number, number][], wall: number, bottom: number) {
  const v = (r: number, y: number) => new T.Vector2(r, y);
  const y0 = inner[0][1];
  const top = inner[inner.length - 1];
  const pts = [v(0, y0 - bottom), v(inner[0][0] + wall - 0.02 * wall, y0 - bottom)];
  for (const [r, y] of inner) pts.push(v(r + wall, y));
  pts.push(v(top[0] + wall * 0.5, top[1] + wall * 0.3));
  for (let i = inner.length - 1; i >= 0; i--) pts.push(v(inner[i][0], inner[i][1]));
  pts.push(v(0, y0));
  return new T.LatheGeometry(pts, 96);
}

function mesh(T: Three, geo: TH.BufferGeometry, mat: TH.Material, glassy = false) {
  const m = new T.Mesh(geo, mat);
  if (glassy) m.renderOrder = 3; // drawn after the water, so the water shows through
  else {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  return m;
}

function ring(T: Three, r: number, tube: number, y: number, mat: TH.Material) {
  const m = mesh(T, new T.TorusGeometry(r, tube, 12, 96), mat);
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
}

/** A cylinder between two points (bars of a cage, ladder rails). */
function bar(T: Three, a: TH.Vector3, b: TH.Vector3, r: number, mat: TH.Material) {
  const len = a.distanceTo(b);
  const m = mesh(T, new T.CylinderGeometry(r, r, len, 16), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

function box(T: Three, w: number, h: number, d: number, x: number, y: number, z: number, mat: TH.Material) {
  const m = mesh(T, new T.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Diorama settings of a sea or an ocean: a cut-out of the sea floor with the depth exaggerated. */
const DIORAMAS: Record<string, { seed: number; depth: number; shelf: number; land: number; islands: number; trench?: boolean; ridge?: boolean; ocean?: boolean }> = {
  azov: { seed: 1, depth: 3, shelf: 0.75, land: 2, islands: 0 },
  baltic: { seed: 2, depth: 5, shelf: 0.7, land: 2, islands: 3 },
  north: { seed: 3, depth: 6, shelf: 0.75, land: 1, islands: 2 },
  black: { seed: 4, depth: 11, shelf: 0.55, land: 2, islands: 0 },
  med: { seed: 5, depth: 13, shelf: 0.5, land: 2, islands: 4 },
  arctic: { seed: 6, depth: 14, shelf: 0.45, land: 1, islands: 2, ocean: true },
  southern: { seed: 7, depth: 18, shelf: 0.35, land: 1, islands: 1, ocean: true, ridge: true },
  indian: { seed: 8, depth: 19, shelf: 0.3, land: 1, islands: 2, ocean: true, trench: true },
  atlantic: { seed: 9, depth: 20, shelf: 0.3, land: 1, islands: 2, ocean: true, ridge: true },
  pacific: { seed: 10, depth: 22, shelf: 0.25, land: 0, islands: 3, ocean: true, trench: true },
};

function diorama(T: Three, id: string, litres: number): Built {
  const o = DIORAMAS[id];
  const g = new T.Group();
  const W = 60, N = 110, y0 = 2, y1 = y0 + o.depth;
  let seed = o.seed * 9301 + 49297;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  const islands = Array.from({ length: o.islands }, () => ({ u: rnd() * 1.2 - 0.6, v: rnd() * 1.2 - 0.6, r: 0.09 + rnd() * 0.08 }));
  const landSides = [rnd() < 0.5 ? 1 : -1, rnd() < 0.5 ? 1 : -1];
  const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // height of the sea floor / land at u, v in [-1, 1]
  const height = (u: number, v: number) => {
    const edge = Math.max(Math.abs(u), Math.abs(v));
    let h = y0 + o.depth * (0.05 + 0.72 * smooth(o.shelf, 1, edge)); // deep middle, shelf at the edges
    h += o.depth * 0.08 * (Math.sin(u * 6.3 + ph[0]) * Math.cos(v * 5.1 + ph[1]) + 0.5 * Math.sin(u * 13 + v * 11 + ph[2]));
    if (o.ridge) h += o.depth * 0.35 * Math.exp(-((u - 0.15 * Math.sin(v * 3 + ph[3])) ** 2) / 0.012);
    if (o.trench) h -= o.depth * 0.4 * Math.exp(-((u + v * 0.3 - 0.45) ** 2) / 0.004);
    // land along one or two edges, rising above the water
    if (o.land >= 1) h = Math.max(h, y1 + 1.5 - 14 * Math.max(0, (1 - u * landSides[0]) - 0.12) * o.depth / 6);
    if (o.land >= 2) h = Math.max(h, y1 + 1.2 - 14 * Math.max(0, (1 - v * landSides[1]) - 0.1) * o.depth / 6);
    // islands: bell-shaped seamounts from the floor, their tops above the water
    for (const i of islands) h = Math.max(h, y0 + (y1 + 1.2 - y0) * Math.exp(-((Math.hypot(u - i.u, v - i.v) / i.r) ** 2)));
    return Math.max(y0, h);
  };
  const deep = new T.Color(o.ocean ? 0x1d2a35 : 0x34433f), sand = new T.Color(0xc4a873);
  const green = new T.Color(0x5f8a3e), rock = new T.Color(0x8a7d6c);
  const colorAt = (h: number, c: TH.Color) => {
    if (h <= y1) c.copy(deep).lerp(sand, smooth(y0, y1, h) ** 1.5);
    else c.copy(green).lerp(rock, smooth(y1, y1 + 2.5, h));
    return c;
  };

  // top: a height map
  const top = new T.PlaneGeometry(W, W, N, N);
  top.rotateX(-Math.PI / 2);
  const pos = top.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = height((pos.getX(i) / W) * 2, (pos.getZ(i) / W) * 2);
    pos.setY(i, h);
    colorAt(h, c).toArray(colors, i * 3);
  }
  top.setAttribute("color", new T.BufferAttribute(colors, 3));
  top.computeVertexNormals();
  const ground = new T.Mesh(top, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = ground.castShadow = true;
  g.add(ground);

  // sides: the ground cut open, from the bottom (y = 0) up to the height map
  const side: number[] = [], sideCol: number[] = [], idx: number[] = [];
  const strata = [new T.Color(0x6e5640), new T.Color(0x8b6d4f), new T.Color(0xa88a63)];
  const edges: [number, number, number, number][] = [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]];
  for (const [ua, va, ub, vb] of edges) {
    const base = side.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = ua + (ub - ua) * t, v = va + (vb - va) * t;
      const x = (u * W) / 2, z = (v * W) / 2, h = height(u, v);
      side.push(x, h, z, x, 0, z);
      const band = strata[Math.floor((x + z) * 0.07 + 30) % 3];
      sideCol.push(...band.clone().multiplyScalar(1.05).toArray(), ...band.clone().multiplyScalar(0.7).toArray());
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const sideGeo = new T.BufferGeometry();
  sideGeo.setAttribute("position", new T.Float32BufferAttribute(side, 3));
  sideGeo.setAttribute("color", new T.Float32BufferAttribute(sideCol, 3));
  sideGeo.setIndex(idx);
  sideGeo.computeVertexNormals();
  const sides = new T.Mesh(sideGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }));
  sides.castShadow = sides.receiveShadow = true;
  g.add(sides);

  // the water: a box over the whole diorama; k maps its scene volume to the real one
  const k = litres / (W * W * (y1 - y0));
  return {
    group: g,
    water: { kind: "box", w: W, d: W, y0, y1, k },
    waterColors: o.ocean ? [0x0b3f7a, 0x1f6fc0] : [0x17788f, 0x3fb0c9],
  };
}

export function buildVessel(T: Three, id: string): Built {
  // seas and oceans are dioramas (before the shared materials, which they do not use)
  const sea = VESSELS.find(x => x.id === id);
  if (sea && DIORAMAS[id]) return diorama(T, id, sea.litres);
  const M: Mats = materials(T);
  const g = new T.Group();
  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

  switch (id) {
    case "glass": {
      const inner: [number, number][] = [[0.3, 0.1], [0.355, 1.0]];
      g.add(mesh(T, shell(T, inner, 0.025, 0.1), M.glass, true));
      return { group: g, water: { kind: "round", inner } };
    }
    case "bottle": {
      const inner: [number, number][] = [
        [0.4, 0.05], [0.44, 0.12], [0.44, 2.3], [0.4, 2.45], [0.2, 2.75], [0.12, 2.95], [0.12, 3.15],
      ];
      g.add(mesh(T, shell(T, inner, 0.012, 0.03), M.pet, true));
      const cap = mesh(T, new T.CylinderGeometry(0.155, 0.155, 0.24, 24), M.cap);
      cap.position.y = 3.25;
      const label = mesh(T, new T.CylinderGeometry(0.458, 0.458, 0.75, 64, 1, true), M.label);
      label.position.y = 1.35;
      label.castShadow = cap.castShadow = false; // the water casts the shadow of a clear bottle
      g.add(cap, label);
      return { group: g, water: { kind: "round", inner } };
    }
    case "bucket": {
      const inner: [number, number][] = [[1.02, 0.05], [1.32, 2.6]];
      g.add(mesh(T, shell(T, inner, 0.03, 0.05), M.galvanized));
      const outerR = (y: number) => 1.05 + 0.3 * (y / 2.6);
      g.add(ring(T, outerR(0.42) + 0.008, 0.022, 0.42, M.galvanized), ring(T, outerR(1.25) + 0.008, 0.022, 1.25, M.galvanized));
      g.add(ring(T, 1.335, 0.045, 2.6, M.galvanized));
      const earY = 2.38, hr = outerR(earY) + 0.05;
      for (const s of [-1, 1]) {
        const ear = mesh(T, new T.CylinderGeometry(0.09, 0.09, 0.05, 24), M.galvanized);
        ear.rotation.z = Math.PI / 2;
        ear.position.set(s * (outerR(earY) + 0.02), earY, 0);
        g.add(ear);
      }
      const arc: TH.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI;
        arc.push(V(Math.cos(a) * hr, Math.sin(a) * hr * 0.95, 0));
      }
      const handle = new T.Group();
      const grip = mesh(T, new T.CylinderGeometry(0.065, 0.065, 0.75, 20), M.dark);
      grip.rotation.z = Math.PI / 2;
      grip.position.y = hr * 0.95;
      handle.add(mesh(T, new T.TubeGeometry(new T.CatmullRomCurve3(arc), 96, 0.022, 10), M.galvanized), grip);
      handle.position.y = earY;
      handle.rotation.x = -1.05;
      g.add(handle);
      return { group: g, water: { kind: "round", inner } };
    }
    case "jug": {
      const inner: [number, number][] = [
        [1.28, 0.06], [1.33, 0.2], [1.33, 3.3], [1.1, 3.55], [0.5, 3.85], [0.27, 3.95], [0.27, 4.4],
      ];
      g.add(mesh(T, shell(T, inner, 0.03, 0.05), M.polycarbonate, true));
      for (const y of [1.1, 2.2]) {
        const r = mesh(T, new T.TorusGeometry(1.37, 0.04, 10, 96), M.polycarbonate, true);
        r.rotation.x = Math.PI / 2;
        r.position.y = y;
        g.add(r);
      }
      const cap = mesh(T, new T.CylinderGeometry(0.33, 0.33, 0.3, 32), M.cap);
      cap.position.y = 4.5;
      g.add(cap);
      return { group: g, water: { kind: "round", inner } };
    }
    case "bathtub": {
      const W = 15, D = 7.4, H = 4.8, t = 0.8, feet = 0.6;
      g.add(box(T, W, t, D, 0, feet + t / 2, 0, M.ceramic));
      for (const s of [-1, 1]) {
        g.add(box(T, W, H, t, 0, feet + H / 2, s * (D / 2 - t / 2), M.ceramic));
        g.add(box(T, t, H, D - 2 * t, s * (W / 2 - t / 2), feet + H / 2, 0, M.ceramic));
      }
      // rounded rim
      for (const s of [-1, 1]) {
        // a hair thicker than the wall, so the rim does not flicker against the wall faces
        g.add(bar(T, V(-W / 2, feet + H, s * (D / 2 - t / 2)), V(W / 2, feet + H, s * (D / 2 - t / 2)), t / 2 + 0.05, M.ceramic));
        g.add(bar(T, V(s * (W / 2 - t / 2), feet + H, -D / 2), V(s * (W / 2 - t / 2), feet + H, D / 2), t / 2 + 0.05, M.ceramic));
      }
      for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const f = mesh(T, new T.SphereGeometry(0.45, 20, 12), M.chrome);
        f.position.set(x * (W / 2 - 1.2), 0.45, z * (D / 2 - 1));
        g.add(f);
      }
      const post = mesh(T, new T.CylinderGeometry(0.22, 0.22, 1.6, 16), M.chrome);
      post.position.set(W / 2 - t / 2, feet + H + 0.8, 0);
      const spout = mesh(T, new T.TorusGeometry(0.7, 0.16, 12, 24, Math.PI), M.chrome);
      spout.position.set(W / 2 - t / 2 - 0.7, feet + H + 1.6, 0);
      g.add(post, spout);
      return { group: g, water: { kind: "box", w: W - 2 * t, d: D - 2 * t, y0: feet + t, y1: feet + H } };
    }
    case "ibc": {
      const w = 11.2, d = 9.7, h = 10.3, pallet = 1.3;
      g.add(box(T, 12, pallet, 10, 0, pallet / 2, 0, M.dark));
      const tank = mesh(T, new T.BoxGeometry(w, h, d), M.hdpe, true);
      tank.position.y = pallet + h / 2;
      g.add(tank);
      // galvanized cage: vertical and horizontal bars on every side
      const y0 = pallet, y1 = pallet + h + 0.2, hx = w / 2 + 0.2, hz = d / 2 + 0.2, r = 0.09;
      for (const s of [-1, 1]) {
        for (let i = 0; i <= 5; i++) {
          const x = -hx + (2 * hx * i) / 5, z = -hz + (2 * hz * i) / 5;
          g.add(bar(T, V(x, y0, s * hz), V(x, y1, s * hz), r, M.galvanized));
          g.add(bar(T, V(s * hx, y0, z), V(s * hx, y1, z), r, M.galvanized));
        }
        for (let j = 0; j <= 3; j++) {
          const y = y0 + ((y1 - y0) * j) / 3;
          g.add(bar(T, V(-hx, y, s * hz), V(hx, y, s * hz), r, M.galvanized));
          g.add(bar(T, V(s * hx, y, -hz), V(s * hx, y, hz), r, M.galvanized));
        }
      }
      const cap = mesh(T, new T.CylinderGeometry(1.5, 1.5, 0.5, 32), M.dark);
      cap.position.y = pallet + h + 0.25;
      const tap = mesh(T, new T.CylinderGeometry(0.6, 0.6, 1, 20), M.dark);
      tap.rotation.x = Math.PI / 2;
      tap.position.set(0, pallet + 0.8, d / 2 + 0.5);
      g.add(cap, tap);
      return { group: g, water: { kind: "box", w: w - 0.3, d: d - 0.3, y0: pallet + 0.15, y1: pallet + h - 0.15 } };
    }
    case "tank": {
      const inner: [number, number][] = [[15, 0.6], [15, 46]];
      g.add(mesh(T, shell(T, inner, 0.25, 0.6), M.steel));
      for (let y = 9; y < 46; y += 9) g.add(ring(T, 15.3, 0.18, y, M.steel));
      g.add(ring(T, 15.2, 0.35, 46, M.steel));
      // a ladder up the side
      const lx = 15.9;
      for (const z of [-1.3, 1.3]) g.add(bar(T, V(lx, 0, z), V(lx, 48, z), 0.15, M.galvanized));
      for (let y = 1.5; y < 48; y += 2.5) g.add(bar(T, V(lx, y, -1.3), V(lx, y, 1.3), 0.1, M.galvanized));
      const base = mesh(T, new T.CylinderGeometry(16.5, 16.5, 0.5, 96), M.deck);
      base.position.y = 0.25;
      g.add(base);
      return { group: g, water: { kind: "round", inner } };
    }
    case "pool": {
      const L = 500, Wd = 250, depth = 20, floor = 2, wall = 8, deckW = 40, top = floor + depth + 2;
      g.add(box(T, L + 2 * wall, floor, Wd + 2 * wall, 0, floor / 2, 0, M.tiles));
      for (const s of [-1, 1]) {
        g.add(box(T, L + 2 * wall, top, wall, 0, top / 2, s * (Wd / 2 + wall / 2), M.tiles));
        g.add(box(T, wall, top, Wd, s * (L / 2 + wall / 2), top / 2, 0, M.tiles));
        // deck around the pool
        g.add(box(T, L + 2 * wall + 2 * deckW, top, deckW, 0, top / 2, s * (Wd / 2 + wall + deckW / 2), M.deck));
        g.add(box(T, deckW, top, Wd + 2 * wall, s * (L / 2 + wall + deckW / 2), top / 2, 0, M.deck));
      }
      // starting blocks on one end
      for (let i = 0; i < 10; i++) g.add(box(T, 6, 7, 5, -L / 2 - wall - 3, top + 3.5, -Wd / 2 + 12.5 + i * 25, M.ceramic));
      // lane ropes: float on the water
      const ropes = new T.Group();
      const colors = [0xd8423a, 0xf5f5f0, 0x2f6fd0, 0xf2c230];
      for (let i = 1; i < 10; i++) {
        const mat = new T.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.5 });
        const rope = mesh(T, new T.CylinderGeometry(0.8, 0.8, L, 10), mat);
        rope.rotation.z = Math.PI / 2;
        rope.position.z = -Wd / 2 + i * 25;
        ropes.add(rope);
      }
      g.add(ropes);
      return { group: g, water: { kind: "box", w: L, d: Wd, y0: floor, y1: floor + depth }, floaters: ropes };
    }
  }
  throw new Error("unknown vessel " + id);
}
