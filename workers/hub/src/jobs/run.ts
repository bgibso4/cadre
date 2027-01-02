import { describeError, LoggableError } from '../errors';

/** Runs a job and logs one line: its counts, or why it failed. */
export async function runJob(job: string, work: () => Promise<Record<string, number>>): Promise<void> {
  const start = Date.now();
  try {
    const counts = await work();
    console.log(JSON.stringify({ job, ...counts, duration_ms: Date.now() - start }));
  } catch (error) {
    console.error(JSON.stringify({ job, duration_ms: Date.now() - start, error: describeError(error) }));
    // Marks the run as failed in Cloudflare, which logs what it is thrown. The original could quote a note.
    throw new LoggableError(`Job ${job} failed`);
  }
}
