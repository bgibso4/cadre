declare namespace Cloudflare {
  interface Env extends Hub {
    TEST_MIGRATIONS: import('cloudflare:test').D1Migration[];
  }
  type Hub = import('../src/env').Env;
}
