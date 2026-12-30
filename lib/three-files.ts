// Gives the page the files of three.js, as they are in node_modules.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { MODULES, THREE_PATH } from "./three";

/** The modules of the page, and what they import. */
const FILES = [...Object.values(MODULES), "build/three.core.js", "examples/jsm/utils/BufferGeometryUtils.js", "examples/jsm/utils/SkeletonUtils.js"];

export function serveThree(bb: BbPluginApi) {
  const root = () => join(dirname(createRequire(import.meta.url).resolve("three")), "..");
  for (const file of FILES) {
    let packed: Promise<Uint8Array<ArrayBuffer>> | null = null;
    const pack = async () => {
      const text = await readFile(join(root(), file), "utf8");
      // A page doesn't know the name `three`, only addresses.
      const three = posix.relative(posix.dirname(file), MODULES.three);
      return new Uint8Array(await promisify(gzip)(text.replace(/^\} from 'three';$/gm, `} from '${three}';`)));
    };
    bb.http.route("GET", `${THREE_PATH}/${file}`, async () => {
      packed ??= pack();
      packed.catch(() => { packed = null; });
      return new Response(await packed, {
        headers: { "content-type": "text/javascript; charset=utf-8", "content-encoding": "gzip", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
      });
    });
  }
}
