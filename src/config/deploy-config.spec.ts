import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getMetadataStorage, ValidationTypes } from 'class-validator';
import { EnvironmentVariables } from './env.validation';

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

describe('.github/workflows/deploy-dev.yml', () => {
  const workflow = read('.github/workflows/deploy-dev.yml');
  /** The `KEY=value` list after a gcloud flag such as `--set-env-vars=`. */
  const flagKeys = (flag: string): string[] =>
    (new RegExp(`${flag}="([^"]+)"`).exec(workflow)?.[1] ?? '')
      .split(',')
      .map((pair) => pair.split('=')[0] ?? '');
  const envVars = flagKeys('--set-env-vars');
  const secrets = flagKeys('--set-secrets');

  const metadata = getMetadataStorage().getTargetValidationMetadatas(
    EnvironmentVariables,
    '',
    true,
    false,
  );
  const validated = new Set(metadata.map((meta) => meta.propertyName));
  const conditional = new Set(
    metadata
      .filter((meta) => meta.type === ValidationTypes.CONDITIONAL_VALIDATION)
      .map((meta) => meta.propertyName),
  );
  const defaults = new EnvironmentVariables() as unknown as Record<string, unknown>;
  /** Variables the app can't start without: validated, not optional, and with no default. */
  const required = [...validated].filter(
    (name) => !conditional.has(name) && defaults[name] === undefined,
  );

  it('should only set variables the app validates', () => {
    expect(envVars.length).toBeGreaterThan(0);
    expect([...envVars, ...secrets].filter((name) => !validated.has(name))).toEqual([]);
  });

  it('should provide every variable the app requires', () => {
    expect(required.sort()).toEqual([
      'APP_LINK_BASE_URL',
      'DATABASE_URL',
      'JWT_ACCESS_SECRET',
      'JWT_EMAIL_SECRET',
    ]);
    expect(required.filter((name) => ![...envVars, ...secrets].includes(name))).toEqual([]);
  });

  it('should take secrets only from Secret Manager, never as plain values', () => {
    expect(secrets.sort()).toEqual([
      'DATABASE_URL',
      'JWT_ACCESS_SECRET',
      'JWT_EMAIL_SECRET',
      'SMTP_PASS',
    ]);
    expect(envVars.filter((name) => secrets.includes(name))).toEqual([]);
    expect(workflow.replaceAll('postgresql://build:build@localhost:5432/build', '')).not.toMatch(
      /postgres(ql)?:\/\//,
    );
  });

  it('should run as a non-production dev server with Swagger on', () => {
    expect(workflow).toContain('NODE_ENV=development,');
    expect(workflow).toContain('SWAGGER_ENABLED=true,');
    expect(workflow).not.toMatch(/NODE_ENV=production/);
  });

  it('should send real email through Gmail with every SMTP setting the app requires', () => {
    expect(workflow).toContain('MAIL_DRIVER=smtp,');
    expect(workflow).toContain('SMTP_HOST=smtp.gmail.com,SMTP_PORT=465,SMTP_SECURE=true,');
    const smtpSettings = [...conditional].filter((name) => name.startsWith('SMTP_'));
    expect(smtpSettings.sort()).toEqual([
      'SMTP_HOST',
      'SMTP_PASS',
      'SMTP_PORT',
      'SMTP_SECURE',
      'SMTP_USER',
    ]);
    expect(smtpSettings.filter((name) => ![...envVars, ...secrets].includes(name))).toEqual([]);
    expect(envVars).toContain('MAIL_FROM');
  });

  it('should trust exactly the one proxy measured on Cloud Run (research D8)', () => {
    expect(workflow).toContain('TRUST_PROXY_HOPS=1,');
  });

  it('should keep the cost limits: 0 to 1 instances, 1 vCPU, 512 MiB, request-based billing', () => {
    for (const flag of [
      '--min-instances=0',
      '--max-instances=1',
      '--cpu=1',
      '--memory=512Mi',
      '--cpu-throttling',
    ]) {
      expect(workflow).toContain(`${flag} `);
    }
  });

  it('should build the image, then migrate and seed, then deploy', () => {
    const steps = ['docker push', 'pnpm prisma:deploy', 'pnpm db:seed', 'gcloud run deploy'].map(
      (step) => workflow.indexOf(step),
    );

    expect(steps).not.toContain(-1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it('should give the setup action a DATABASE_URL for prisma generate', () => {
    // The setup action runs `prisma generate`, and prisma.config.ts refuses to load without one.
    expect(workflow).toMatch(
      /uses: \.\/\.github\/actions\/setup\n\s+env:\n(?:\s+#.*\n)*\s+DATABASE_URL: postgresql:\/\/build:build@localhost/,
    );
  });

  it('should run the service as the runtime account, not the deploy account', () => {
    expect(workflow).toContain('--service-account="$RUNTIME_SA"');
    expect(workflow).toMatch(/RUNTIME_SA: flash-trainer-run@/);
    expect(workflow).toMatch(/DEPLOY_SA: flash-trainer-deploy@/);
  });

  it('should deploy only after a successful CI push to release/1.0 in this repository', () => {
    expect(workflow).toContain('id-token: write');
    expect(workflow).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(workflow).toContain("github.event.workflow_run.event == 'push'");
    expect(workflow).toContain("github.event.workflow_run.head_branch == 'release/1.0'");
    expect(workflow).toContain(
      'github.event.workflow_run.head_repository.full_name == github.repository',
    );
  });
});
