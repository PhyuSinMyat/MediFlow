import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---------------------------------------------------------------------------
// Weekend rest-day policy — restPolicyService (DB-backed).
//
// Same isolation convention as conflict-detection.test.js: MONGODB_URI/MONGO_URI
// are cleared so connectDB() falls back to an ephemeral mongodb-memory-server
// instance — every fixture lives only in that throwaway DB.
// ---------------------------------------------------------------------------

delete process.env.MONGODB_URI
delete process.env.MONGO_URI

const { connectDB, disconnectDB } = await import('../../src/db.js')
const { default: Meta } = await import('../../src/models/Meta.js')
const {
  setPolicy, getApplicablePolicy, getPolicies, currentMonthKey,
} = await import('../../src/services/restPolicyService.js')

before(async () => {
  // Re-delete after imports: env.js's dotenv.config() can repopulate these.
  delete process.env.MONGODB_URI
  delete process.env.MONGO_URI
  await connectDB()
})
after(async () => { await disconnectDB() })
beforeEach(async () => { await Meta.deleteMany({}) })

describe('setPolicy — future-month lock', () => {
  it('rejects a change for a past/current month', async () => {
    await assert.rejects(
      () => setPolicy({ effectiveFrom: '2000-01', offsets: [2] }),
      /future month/i,
    )
    // Also reject the current month itself.
    await assert.rejects(
      () => setPolicy({ effectiveFrom: currentMonthKey(), offsets: [2] }),
      /future month/i,
    )
  })

  it('rejects an empty rest-day selection', async () => {
    await assert.rejects(
      () => setPolicy({ effectiveFrom: '2999-06', offsets: [] }),
      /at least one rest day/i,
    )
  })

  it('saves a policy for a future month, normalizing the offsets', async () => {
    await setPolicy({ effectiveFrom: '2999-06', offsets: [3, -2, 0, 1] }) // 0,1 = worked weekend, dropped
    const policies = await getPolicies()
    assert.equal(policies.length, 1)
    assert.deepEqual(policies[0].offsets, [-2, 3])
    assert.deepEqual(policies[0].labels, ['Thursday (before weekend)', 'Tuesday (after weekend)'])
  })
})

describe('getApplicablePolicy — history-aware lookup', () => {
  it('returns the built-in default when no policy has been set', async () => {
    const p = await getApplicablePolicy(2999, 6)
    assert.equal(p.isDefault, true)
    assert.deepEqual(p.offsets, [-2, -1]) // Thursday-before + Friday-before
  })

  it('applies the most recent policy effective on or before the month', async () => {
    await setPolicy({ effectiveFrom: '2999-06', offsets: [2] })       // Mon-after from Jun 2999
    await setPolicy({ effectiveFrom: '2999-09', offsets: [-1, 2, 3] }) // changed again from Sep 2999

    // A month before any policy → default.
    assert.equal((await getApplicablePolicy(2999, 5)).isDefault, true)

    // June/July/August → the June policy.
    const jul = await getApplicablePolicy(2999, 7)
    assert.equal(jul.isDefault, false)
    assert.deepEqual(jul.offsets, [2])

    // September onwards → the September policy.
    const oct = await getApplicablePolicy(2999, 10)
    assert.deepEqual(oct.offsets, [-1, 2, 3])
  })

  it('re-saving the same effective month replaces, not duplicates', async () => {
    await setPolicy({ effectiveFrom: '2999-06', offsets: [2] })
    await setPolicy({ effectiveFrom: '2999-06', offsets: [3, 4] })
    const policies = await getPolicies()
    assert.equal(policies.length, 1)
    assert.deepEqual(policies[0].offsets, [3, 4])
  })
})
