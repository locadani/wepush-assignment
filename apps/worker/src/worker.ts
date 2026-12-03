// Placeholder: the closing job is not built yet.
console.log('Worker started; the closing job is not built yet.');

const keepAlive = setInterval(() => {}, 60_000);

// Docker stops containers with SIGTERM, which Node ignores when it is the first process.
process.on('SIGTERM', () => clearInterval(keepAlive));
