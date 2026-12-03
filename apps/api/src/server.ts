import Fastify from 'fastify';

// Placeholder: the endpoints of API.md are not built yet.
const app = Fastify({ logger: true });

// Docker stops containers with SIGTERM, which Node ignores when it is the first process.
process.on('SIGTERM', () => void app.close());

await app.listen({ host: '0.0.0.0', port: 3000 });
