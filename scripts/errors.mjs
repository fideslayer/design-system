// Shared CLI entry wrapper: a failure prints its message and cause, never a stack trace.
export async function runCli(callback) {
  try {
    await callback();
  } catch (error) {
    const cause = error.cause ? `\n  cause: ${error.cause.message ?? error.cause}` : '';
    console.error(`${error.message}${cause}`);
    process.exitCode = 1;
  }
}
