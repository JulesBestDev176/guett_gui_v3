import { registerBiz } from './routes-biz';
import { registerCore } from './routes-core';
import { registerOps } from './routes-ops';
import { MockServer } from './server';

export function bootMockServer(now: () => Date): MockServer {
  const s = new MockServer(now);
  registerCore(s);
  registerOps(s);
  registerBiz(s);
  return s;
}
