// Serialize submissions and deliveries per match within this Node process.
const pending = new Map();

const withMatchLock = async (id, action) => {
  const previous = pending.get(id) || Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  pending.set(id, current);
  try {
    await previous;
    return await action();
  } finally {
    release();
    if (pending.get(id) === current) pending.delete(id);
  }
};

module.exports = withMatchLock;
