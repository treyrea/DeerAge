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

  it("keeps the hand-on-the-antlers harvest photo out of the rack fixture", () => {
    const repo = path.resolve(mobileRoot, "..");
    const fixture = fs.readFileSync(path.join(repo, "preview/fixtures/rack.json"), "utf8");
    const readme = fs.readFileSync(path.join(repo, "preview/fixtures/README.md"), "utf8");
    const labels = fs.readFileSync(path.join(repo, "eval/labels.csv"), "utf8");
    expect(fixture).toMatch(/Brent Cox/);
    expect(fixture).toMatch(/CC BY/);
    expect(fixture).toMatch(/inaturalist\.org\/photos\/338063014/);
    expect(fixture).not.toMatch(/Lefty_16766|forearm|TBGA-37538/);
    expect(readme).not.toMatch(/Lefty_16766|TBGA-37538/);
    expect(labels).not.toMatch(/Lefty_16766/);
  });
});
