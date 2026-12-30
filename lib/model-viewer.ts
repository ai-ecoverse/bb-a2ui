// Draws a 3D model that the reader turns. This is all that uses three.js, and
// is loaded only when a model comes into view: import it with `import()` alone.
import {
  Box3, type BufferGeometry, DirectionalLight, DoubleSide, Group, LoadingManager, MathUtils, type Material, Mesh, MeshStandardMaterial, type Object3D, PerspectiveCamera, PMREMGenerator, Scene, Sphere, Spherical, Texture, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

const FIELD = 35;
const STEP = Math.PI / 12;

/** The model in a glb or stl file, told apart by how the file begins. */
export async function readModel(bytes: ArrayBuffer): Promise<Object3D> {
  let model: Object3D;
  if (new TextDecoder().decode(bytes.slice(0, 4)) === "glTF") {
    // A glb has all it needs inside. It doesn't get to load anything else.
    const manager = new LoadingManager();
    manager.setURLModifier((url) => (/^(blob|data):/i.test(url) ? url : "data:,"));
    model = (await new GLTFLoader(manager).parseAsync(bytes, "")).scene;
  } else {
    const geometry = new STLLoader().parse(bytes);
    geometry.computeVertexNormals();
    model = new Mesh(geometry, new MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.6, side: DoubleSide, vertexColors: geometry.hasAttribute("color") }));
    // In an stl, up is z.
    model.rotation.x = -Math.PI / 2;
  }
  const { radius } = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  if (!(radius > 0 && radius < Infinity)) throw new Error("There is nothing in this model.");
  return model;
}

// A page may have only a few WebGL contexts, a thread many models. So one
// renderer draws them all, and each keeps its picture in a canvas of its own.
let shared: { renderer: WebGLRenderer; surroundings: Texture } | null = null;
function getRenderer() {
  if (shared === null) {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    const surroundings = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    shared = { renderer, surroundings };
  }
  return shared;
}

function free(model: Object3D) {
  model.traverse((part) => {
    const { geometry, material } = part as { geometry?: BufferGeometry; material?: Material | Material[] };
    geometry?.dispose();
    for (const one of material === undefined ? [] : [material].flat()) {
      for (const value of Object.values(one)) if (value instanceof Texture) value.dispose();
      one.dispose();
    }
  });
}

/** Shows the model in the canvas until it is told to stop. It is drawn again only when it is turned or resized. */
export function showModel(canvas: HTMLCanvasElement, model: Object3D): () => void {
  const { renderer, surroundings } = getRenderer();
  const paper = canvas.getContext("2d")!;
  const { center, radius } = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  const middle = new Group().add(model);
  middle.position.copy(center).negate();
  const camera = new PerspectiveCamera(FIELD, 1, radius / 100, radius * 30);
  const light = new DirectionalLight(0xffffff, 1.2);
  light.position.set(1, 2, 1);
  camera.add(light);
  const scene = new Scene().add(middle, camera);
  scene.environment = surroundings;
  scene.environmentIntensity = 0.6;
  camera.position.copy(new Vector3(0.6, 0.45, 1).setLength((radius * 1.05) / Math.sin(MathUtils.degToRad(FIELD / 2))));

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = radius * 0.5;
  controls.maxDistance = radius * 12;
  controls.update();
  // A finger that moves up or down scrolls the thread.
  canvas.style.touchAction = "pan-y";

  let frame = 0;
  const draw = () => {
    frame = 0;
    const { width, height } = canvas;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    paper.clearRect(0, 0, width, height);
    paper.drawImage(renderer.domElement, 0, 0);
  };
  const later = () => { if (frame === 0) frame = requestAnimationFrame(draw); };
  controls.addEventListener("change", later);

  const fit = () => {
    const scale = Math.min(window.devicePixelRatio, 2);
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    canvas.width = Math.round(clientWidth * scale);
    canvas.height = Math.round(clientHeight * scale);
    camera.aspect = clientWidth / clientHeight;
    const half = Math.tan(MathUtils.degToRad(FIELD / 2));
    camera.fov = 2 * MathUtils.radToDeg(Math.atan(half / Math.min(1, camera.aspect)));
    camera.updateProjectionMatrix();
    draw();
  };
  const size = new ResizeObserver(fit);
  size.observe(canvas);
  fit();

  const turn = (event: KeyboardEvent) => {
    const by = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[event.key];
    if (by === undefined || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const place = new Spherical().setFromVector3(camera.position);
    place.theta += by[0]!;
    place.phi += by[1]!;
    camera.position.setFromSpherical(place.makeSafe());
    controls.update();
  };
  canvas.addEventListener("keydown", turn);
  // The wheel scrolls the thread. With Ctrl or ⌘, or two fingers on a trackpad, it comes closer.
  const box = canvas.parentElement!;
  const pass = (event: WheelEvent) => { if (!event.ctrlKey && !event.metaKey) event.stopPropagation(); };
  box.addEventListener("wheel", pass, { capture: true, passive: true });

  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    canvas.removeEventListener("keydown", turn);
    box.removeEventListener("wheel", pass, { capture: true });
    controls.dispose();
    free(model);
  };
}
