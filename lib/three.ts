// three.js, which draws the models. It is not in the built page: bb loads every
// part of a plugin's page soon after the start, also one behind an `import()`.
// So the server gives out three's own files (lib/three-files.ts), and the page
// asks for them when a model comes into view.
import { dependencies } from "@/package.json";

export const THREE_PATH = `/three/${dependencies.three}`;
export const MODULES = {
  three: "build/three.module.js",
  controls: "examples/jsm/controls/OrbitControls.js",
  room: "examples/jsm/environments/RoomEnvironment.js",
  gltf: "examples/jsm/loaders/GLTFLoader.js",
  stl: "examples/jsm/loaders/STLLoader.js",
} as const;

export type Three = typeof import("three")
  & Pick<typeof import("three/examples/jsm/controls/OrbitControls.js"), "OrbitControls">
  & Pick<typeof import("three/examples/jsm/environments/RoomEnvironment.js"), "RoomEnvironment">
  & Pick<typeof import("three/examples/jsm/loaders/GLTFLoader.js"), "GLTFLoader">
  & Pick<typeof import("three/examples/jsm/loaders/STLLoader.js"), "STLLoader">;

let loading: Promise<Three> | null = null;
export function loadThree(): Promise<Three> {
  loading ??= Promise.all(Object.values(MODULES).map((file) => {
    const address = `${window.location.origin}/api/v1/plugins/a2ui/http${THREE_PATH}/${file}`;
    return import(/* @vite-ignore */ address) as Promise<object>;
  })).then((modules) => Object.assign({}, ...modules) as Three);
  loading.catch(() => { loading = null; });
  return loading;
}
