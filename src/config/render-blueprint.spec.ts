import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getMetadataStorage } from 'class-validator';
import { EnvironmentVariables } from './env.validation';

/**
 * Keeps render.yaml (the dev server, 003 US2) in step with the code: the pinned pnpm and Node
 * versions, and env var names the app actually reads. A typo there would only show up as a
 * failed deploy.
 */
const root = join(__dirname, '..', '..');
const blueprint = readFileSync(join(root, 'render.yaml'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  packageManager: string;
};

/** Variables read outside the app: by Render (`NODE_VERSION`) or the seed CLI (`seed-guard.ts`). */
const NON_APP_VARS = ['NODE_VERSION', 'ALLOW_DEV_SEED'];

describe('render.yaml', () => {
  it('should install the pnpm version pinned in package.json', () => {
    expect(blueprint).toContain(`npm install -g ${pkg.packageManager} `);
  });

  it('should use the Node major version from .nvmrc', () => {
    const nvmrc = readFileSync(join(root, '.nvmrc'), 'utf8').trim();

    expect(blueprint).toMatch(new RegExp(`key: NODE_VERSION\\n\\s+value: '${nvmrc}'`));
  });

  it('should only set variables the app validates', () => {
    const known = new Set(
      getMetadataStorage()
        .getTargetValidationMetadatas(EnvironmentVariables, '', true, false)
        .map((meta) => meta.propertyName),
    );
    const keys = [...blueprint.matchAll(/- key: (\w+)/g)].map((match) => match[1] ?? '');

    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => !known.has(key) && !NON_APP_VARS.includes(key))).toEqual([]);
  });

  it('should migrate and seed in the build, never on start', () => {
    expect(blueprint).toMatch(/pnpm prisma:deploy &&\s+pnpm db:seed/);
    expect(blueprint).toContain('startCommand: node dist/main\n');
  });

  it('should keep secrets out of the file', () => {
    expect(blueprint).toMatch(/key: DATABASE_URL\n\s+sync: false/);
    expect(blueprint).toMatch(/key: JWT_ACCESS_SECRET\n\s+generateValue: true/);
    expect(blueprint).toMatch(/key: JWT_EMAIL_SECRET\n\s+generateValue: true/);
  });
});
