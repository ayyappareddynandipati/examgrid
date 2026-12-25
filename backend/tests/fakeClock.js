// Loaded into the test server only (see helpers.js). A test sends the time it
// should be, so results do not depend on when the tests are run.
const RealDate = Date;
const realNow = Date.now.bind(Date);
let shift = 0;

RealDate.now = () => realNow() + shift;
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [RealDate.now()], newTarget),
});

process.on('message', ({ now }) => {
  shift = now - realNow();
  process.send('clock set');
});
