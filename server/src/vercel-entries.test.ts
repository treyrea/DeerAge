/**
 * Vercel ships a Node function from the files @vercel/nft traces, with the
 * project root set to server/. The tracer drops every path that starts with
 * "../", so ../../shared is not in the bundle. Importing that missing module
 * crashes the function before the handler runs (FUNCTION_INVOCATION_FAILED).
 * This builds that traced set and loads every API entry from it.
 */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import ts from "typescript";
import { nodeFileTrace } from "@vercel/nft";

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function listApiEntries(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) listApiEntries(path, out);
    else if (name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".d.ts")) out.push(path);
  }
  return out;
}

function transpile(source: string, fileName: string): string {
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  }).outputText;
}

const SPEC = /from\s+["'](\.[^"']+)["']/g;

function outsideSpecs(js: string, file: string): string[] {
  const found: string[] = [];
  for (const match of js.matchAll(SPEC)) {
    const spec = match[1];
    if (!spec) continue;
    const target = resolve(dirname(file), spec);
    const rel = relative(SERVER, target);
    if (rel.startsWith("..")) found.push(`${relative(SERVER, file)} imports ${spec}`);
  }
  return found;
}

test("every API entry loads from the files Vercel ships", async () => {
  const entries = listApiEntries(join(SERVER, "api"));
  const transpiled = new Map<string, string>();
  const result = await nodeFileTrace(entries, {
    base: SERVER,
    ts: true,
    mixedModules: true,
    processCwd: SERVER,
    async readFile(fsPath: string) {
      const source = readFileSync(fsPath);
      if (/\.tsx?$/.test(fsPath) && !fsPath.endsWith(".d.ts") && !fsPath.includes("node_modules")) {
        const js = transpile(source.toString("utf8"), fsPath);
        transpiled.set(fsPath, js);
        return js;
      }
      return source;
    },
  });

  const outside: string[] = [];
  for (const [file, js] of transpiled) outside.push(...outsideSpecs(js, file));

  const root = join(tmpdir(), `deerage-vercel-entries-${process.pid}`);
  const task = join(root, "server");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(task, { recursive: true });
  const linked = join(task, "node_modules");
  try {
    for (const rel of result.fileList) {
      if (rel.includes("node_modules") || rel.startsWith("..") || rel === "package.json") continue;
      const abs = resolve(SERVER, rel);
      let outRel = rel;
      let body: string | Buffer;
      if (rel.endsWith(".ts") || rel.endsWith(".tsx")) {
        body = transpiled.get(abs) ?? transpile(readFileSync(abs, "utf8"), abs);
        outRel = rel.replace(/\.tsx?$/, ".js");
      } else {
        body = readFileSync(abs);
      }
      const out = join(task, outRel);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, body);
    }
    writeFileSync(join(task, "package.json"), JSON.stringify({ type: "module", private: true }));
    symlinkSync(join(SERVER, "node_modules"), linked, "dir");

    const failures: string[] = [];
    for (const entry of entries) {
      const rel = relative(SERVER, entry).replace(/\.tsx?$/, ".js");
      try {
        await import(pathToFileURL(join(task, rel)).href);
      } catch (error) {
        const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
        failures.push(`${rel}: ${message}`);
      }
    }
    if (failures.length > 0 || outside.length > 0) {
      const detail = [
        ...failures,
        ...(outside.length ? ["Not shipped, because it is outside server/:", ...outside] : []),
      ];
      assert.fail(detail.join("\n"));
    }
  } finally {
    try {
      unlinkSync(linked);
    } catch {
      // The symlink was not created.
    }
    rmSync(root, { recursive: true, force: true });
  }
});
