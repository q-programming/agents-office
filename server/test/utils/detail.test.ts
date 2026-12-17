import { describe, expect, it } from 'vitest';
import { redactSecrets, toDetail, toUrlDetail } from '../../src/utils/detail.js';

// Built at runtime so no token-shaped literal sits in the source file.
const GITHUB_TOKEN_SAMPLE = ['gh', 'p_', 'abcdefghijklmnopqrstuvwxyz', '0123456789'].join('');

describe('redactSecrets', () => {
  const cases: Array<[string, string, string]> = [
    [
      'bearer header',
      'curl -H "Authorization: Bearer abc123def456ghi789" https://x.io',
      'abc123def456ghi789',
    ],
    [
      'basic auth header',
      "curl -H 'Authorization: Basic dXNlcjpwYXNzd29yZA==' https://x.io",
      'dXNlcjpwYXNzd29yZA',
    ],
    ['credentials in a URL', 'git clone https://bob:s3cr3tpw@github.com/o/r.git', 's3cr3tpw'],
    ['long password flag', 'mysql --host db --password hunter2secret --user root', 'hunter2secret'],
    ['flag with equals', 'tool --token=abcdef123456 run', 'abcdef123456'],
    ['env assignment', 'DB_PASSWORD=p4ssw0rdvalue node app.js', 'p4ssw0rdvalue'],
    ['api key env', 'OPENAI_API_KEY=sk-live1234567890abcdef npm start', 'sk-live1234567890abcdef'],
    ['github token', `echo ${GITHUB_TOKEN_SAMPLE} | gh auth login`, GITHUB_TOKEN_SAMPLE],
    ['curl -u', 'curl -u admin:topsecret https://x.io', 'topsecret'],
    ['api key header', "curl -H 'X-Api-Key: 9f8e7d6c5b4a' https://x.io", '9f8e7d6c5b4a'],
    ['aws key id', 'aws s3 ls --access AKIAIOSFODNN7EXAMPLE', 'AKIAIOSFODNN7EXAMPLE'],
    [
      'jwt',
      'curl https://x.io -d eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N',
      'eyJhbGciOiJIUzI1NiJ9',
    ],
    [
      'json style secret',
      'curl -d \'{"client_secret": "zzTopSecretValue99"}\' https://x.io',
      'zzTopSecretValue99',
    ],
    ['factory key', 'export FACTORY_API_KEY=fk-0123456789abcdefghij', 'fk-0123456789abcdefghij'],
  ];

  it.each(cases)('masks %s', (_label, input, secret) => {
    const output = redactSecrets(input);
    expect(output).not.toContain(secret);
    expect(output).toContain('***');
  });

  it('keeps ordinary commands readable', () => {
    expect(redactSecrets('npm run build -w server && git status --short')).toBe(
      'npm run build -w server && git status --short',
    );
    expect(redactSecrets('rg "token" src/')).toBe('rg "token" src/');
  });
});

describe('toDetail', () => {
  it('collapses multi-line scripts into one line', () => {
    expect(toDetail('cd /app\n  npm test\n')).toBe('cd /app npm test');
  });

  it('clips long text after redacting, so a cut cannot leave half a secret', () => {
    const secretAtTheEdge = `${'x'.repeat(190)} --password supersecretvalue123`;
    const detail = toDetail(secretAtTheEdge) ?? '';
    expect(detail.length).toBeLessThanOrEqual(200);
    expect(detail).not.toContain('supersecret');
    expect(detail).not.toContain('supers');
  });

  it('returns nothing for empty or non-string input', () => {
    expect(toDetail('   ')).toBeUndefined();
    expect(toDetail(42)).toBeUndefined();
  });
});

describe('toUrlDetail', () => {
  it('drops the query string and credentials', () => {
    expect(toUrlDetail('https://user:pw@api.example.com/v1/items?token=abc&x=1')).toBe(
      'https://api.example.com/v1/items?…',
    );
  });

  it('keeps a plain URL', () => {
    expect(toUrlDetail('https://example.com/docs')).toBe('https://example.com/docs');
  });
});
