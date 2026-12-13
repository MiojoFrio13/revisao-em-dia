import { readFile, writeFile, mkdir } from "node:fs/promises";

const paths = { "/": "index.html", "/style.css": "style.css", "/app.js": "app.js" };
const assets = Object.fromEntries(await Promise.all(Object.entries(paths).map(
  async ([url, filename]) => [url, await readFile(new URL("../web/" + filename, import.meta.url), "utf8")]
)));
const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");
const notebookOptions = await readFile(new URL("../shared/notebook.js", import.meta.url), "utf8");
const notebook = await readFile(new URL("../web/notebook.js", import.meta.url), "utf8");
assets["/app.js"] = '"use strict";\n' + notebookOptions + notebook + assets["/app.js"];
const server = new URL("../dist/server/", import.meta.url);
await mkdir(server, { recursive: true });
await writeFile(new URL("index.js", server), notebookOptions + worker + "\nconst assets = " + JSON.stringify(assets) + ";\n");
