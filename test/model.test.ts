// @vitest-environment jsdom
import * as core from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { expect, it } from "vitest";
import { readModel } from "../lib/model-viewer";

const three = { ...core, OrbitControls, RoomEnvironment, GLTFLoader, STLLoader };

/** A glb with one triangle, 2 wide and 1 high. */
function triangle(): ArrayBuffer {
  const points = new Uint8Array(new Float32Array([0, 0, 0, 2, 0, 0, 0, 1, 0]).buffer);
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [2, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: points.length }],
    buffers: [{ byteLength: points.length }],
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const file = new Uint8Array(12 + 8 + text.length + 8 + points.length);
  const view = new DataView(file.buffer);
  [0x46546c67, 2, file.length, text.length, 0x4e4f534a].forEach((number, index) => view.setUint32(index * 4, number, true));
  file.set(text, 20);
  view.setUint32(20 + text.length, points.length, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  file.set(points, 28 + text.length);
  return file.buffer;
}

/** An stl of a box, 1 wide, 2 deep and 3 high. */
function box(): string {
  const corner = (bits: number) => `vertex ${bits & 1} ${(bits >> 1 & 1) * 2} ${(bits >> 2 & 1) * 3}`;
  const sides = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]] as const;
  const facets = sides.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]).map((points) => `facet normal 0 0 0\nouter loop\n${points.map(corner).join("\n")}\nendloop\nendfacet`);
  return `solid box\n${facets.join("\n")}\nendsolid box\n`;
}

const bytes = (text: string) => new TextEncoder().encode(text).buffer;
const size = async (file: ArrayBuffer) => new three.Box3().setFromObject(await readModel(three, file)).getSize(new three.Vector3()).toArray().map((side) => Math.round(side * 1000) / 1000);

it("reads a glb, and an stl with its z upwards", async () => {
  expect(await size(triangle())).toEqual([2, 1, 0]);
  expect(await size(bytes(box()))).toEqual([1, 3, 2]);
});

it("refuses what holds no model", async () => {
  for (const file of ["", "<!doctype html><p>Not found", "glTF and no more"]) await expect(readModel(three, bytes(file))).rejects.toThrow();
});
