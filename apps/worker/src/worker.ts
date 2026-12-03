// The worker process: runs the closing job at start (decision 38) and then on a timer (decision 31).
import { createDb } from '@wepush/db';
import { closeOverdueCampaigns } from './closing.ts';

const { DATABASE_URL, CLOSING_INTERVAL_SECONDS = '60' } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
const intervalSeconds = Number(CLOSING_INTERVAL_SECONDS);
if (!Number.isInteger(intervalSeconds) || intervalSeconds < 1) {
  throw new Error(`CLOSING_INTERVAL_SECONDS must be a whole number of at least 1, not "${CLOSING_INTERVAL_SECONDS}"`);
}

const db = createDb(DATABASE_URL);
let timer: NodeJS.Timeout | undefined;
let currentRun: Promise<void> | undefined;
let stopping = false;

async function run() {
  try {
    await closeOverdueCampaigns(db);
  } catch (error) {
    // For example, the database cannot be reached; the next run tries again.
    console.error('Closing run failed.', error);
  }
}

// The next run starts one interval after the previous one ends, so runs never overlap.
function schedule() {
  currentRun = run().then(() => {
    if (!stopping) timer = setTimeout(schedule, intervalSeconds * 1000);
  });
}

// Docker stops containers with SIGTERM, which Node ignores when it is the first process.
process.on('SIGTERM', async () => {
  stopping = true;
  clearTimeout(timer);
  await currentRun;
  await db.$client.end();
});

console.log(`Worker started; closing overdue campaigns every ${intervalSeconds} seconds.`);
schedule();
