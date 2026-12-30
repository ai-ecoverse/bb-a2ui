// Files that bb's build takes in as they are.
declare module "@/spec/run.js.txt" {
  const text: string;
  export default text;
}
declare module "quickjs-wasi/quickjs.wasm" {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}
