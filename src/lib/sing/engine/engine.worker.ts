import { createEngine } from './engine.ts';
import { createServer, type Order } from './feeder.ts';

// Un mensaje a sí mismo queda detrás de los que ya llegaron, y no espera como un `setTimeout`.
const turns = new MessageChannel();
let next = () => {};
turns.port1.onmessage = () => next();
const server = createServer({
  makeEngine: createEngine,
  now: () => performance.now(),
  later(run) {
    next = run;
    turns.port2.postMessage(null);
  },
});
const scope = self as unknown as { onmessage: (event: MessageEvent<Order | { type: 'health' }>) => void; postMessage(message: unknown): void };
scope.onmessage = ({ data }) => {
  if (data.type === 'health') scope.postMessage(server.health());
  else server.receive(data);
  if (data.type === 'port') scope.postMessage(null); // listo: ya se puede tocar
};
