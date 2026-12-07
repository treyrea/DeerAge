import fs from "fs";
import path from "path";

const mobileRoot = path.resolve(__dirname, "../..");

function sourceFiles(dir: string, out: string[]) {
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name.endsWith(".test.ts") || name.endsWith(".test.tsx")) continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      sourceFiles(full, out);
      continue;
    }
    if (/\.(ts|tsx|js|jsx)$/.test(name)) out.push(full);
  }
}

describe("preview fixtures stay out of the app bundle", () => {
  it("keeps the app entry on the real root and does not import fixture photos", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(mobileRoot, "package.json"), "utf8")) as { main?: string };
    expect(pkg.main).toBe("index.ts");
    const files = [path.join(mobileRoot, "index.ts"), path.join(mobileRoot, "App.tsx")];
    sourceFiles(path.join(mobileRoot, "src"), files);
    const offenders = files.filter((file) => fs.readFileSync(file, "utf8").includes("preview/fixtures"));
    expect(offenders).toEqual([]);
  });
});
