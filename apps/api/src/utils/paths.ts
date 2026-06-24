import fs from 'node:fs';
import path from 'node:path';

export function resolveProjectPath(inputPath: string) {
  if (path.isAbsolute(inputPath)) return inputPath;
  return path.resolve(findProjectRoot(), inputPath);
}

function findProjectRoot() {
  let current = process.cwd();
  while (true) {
    const packagePath = path.join(current, 'package.json');
    if (fs.existsSync(packagePath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as { name?: string };
        if (pkg.name === 'sunaar-bot') return current;
      } catch {
        // Keep walking up if the package file is not readable.
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return process.cwd();
    current = parent;
  }
}
