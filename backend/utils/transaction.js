import mongoose from 'mongoose';

// A standalone MongoDB (e.g. a plain local install) has no transactions; replica
// sets and Atlas do. Only this exact error means "not supported": any other
// error, such as a conflict or a failed write, must still undo everything.
// For writes, the driver replaces the message and keeps the real one in originalError.
const notSupported = (error) =>
  [error?.message, error?.originalError?.message].some((message) =>
    /Transaction numbers are only allowed on a replica set/i.test(message ?? ''));

/**
 * Runs work(options) in a transaction: all of its writes are saved, or none are.
 * Pass `options` to every database call inside `work`, and don't change anything
 * outside the database there, because MongoDB may run it again after a conflict.
 * On a standalone MongoDB the writes run one by one without that protection.
 */
export async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work({ session }));
  } catch (error) {
    if (notSupported(error)) return await work({});
    throw error;
  } finally {
    await session.endSession();
  }
}
