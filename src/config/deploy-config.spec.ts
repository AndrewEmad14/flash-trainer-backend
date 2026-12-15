import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Keeps the dev-server deploy files (003 US2, Cloud Run) in step with the code, so a version bump
 * or an edit can't silently break or weaken the deploy.
 */
const root = join(__dirname, '..', '..');
const read = (file: string): string => readFileSync(join(root, file), 'utf8');
const dockerfile = read('Dockerfile');
const dockerignore = read('.dockerignore')
  .split('\n')
  .map((line) => line.trim());
const pkg = JSON.parse(read('package.json')) as { packageManager: string };

/** The part of the Dockerfile after the last `FROM`: what actually ships. */
const runtimeStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));

describe('Dockerfile', () => {
  it('should install the pnpm version pinned in package.json', () => {
    expect(pkg.packageManager).toBe(`pnpm@${/ARG PNPM_VERSION=(\S+)/.exec(dockerfile)?.[1]}`);
  });

  it('should use the Node major version from .nvmrc', () => {
    expect(dockerfile).toContain(`ARG NODE_VERSION=${read('.nvmrc').trim()}\n`);
  });

  it('should install production dependencies only for the runtime', () => {
    expect(dockerfile).toContain('pnpm install --frozen-lockfile --prod');
  });

  it('should run the app as the unprivileged node user', () => {
    expect(runtimeStage).toContain('\nUSER node\n');
    expect(runtimeStage).toContain('CMD ["node", "dist/main"]');
  });

  it('should never migrate or seed when the container starts', () => {
    expect(runtimeStage).not.toMatch(/prisma|db:seed|migrate/);
  });
});

describe('.dockerignore', () => {
  it.each(['.env', '.env.*', 'node_modules', '.git', 'dist'])(
    'should keep %s out of the image',
    (entry) => {
      expect(dockerignore).toContain(entry);
    },
  );
});
