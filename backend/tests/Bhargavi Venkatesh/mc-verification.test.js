import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { signCloudinaryParams, cloudinaryPdfPageAsJpg } from '../../src/services/mediaService.js'
import { mapVerdict, verifyMedicalCertificate } from '../../src/services/mcVerificationService.js'

// ---------------------------------------------------------------------------
// Cloudinary signed-upload signature.
// Cloudinary itself verifies uploads by recomputing this SHA-1 server-side,
// so a mismatch here would mean every real upload gets rejected as an
// invalid signature — this pins the exact algorithm (sorted key=value pairs,
// joined with "&", secret appended, then SHA-1) against a known-good hash.
// ---------------------------------------------------------------------------

describe('signCloudinaryParams', () => {
  it('matches a known SHA-1 for a fixed set of params', () => {
    const signature = signCloudinaryParams({ folder: 'efar-mc-documents', timestamp: 1700000000 }, 'secret')
    assert.equal(signature, 'a8505420e10f0a9b4feb43a6823b735e59cd9ce6')
  })

  it('sorts params before signing regardless of insertion order', () => {
    const a = signCloudinaryParams({ timestamp: 1700000000, folder: 'efar-mc-documents' }, 'secret')
    const b = signCloudinaryParams({ folder: 'efar-mc-documents', timestamp: 1700000000 }, 'secret')
    assert.equal(a, b)
  })

  it('produces a different signature for a different secret', () => {
    const a = signCloudinaryParams({ folder: 'x', timestamp: 1 }, 'secret-one')
    const b = signCloudinaryParams({ folder: 'x', timestamp: 1 }, 'secret-two')
    assert.notEqual(a, b)
  })
})

// ---------------------------------------------------------------------------
// AI verdict -> stored status mapping.
// ---------------------------------------------------------------------------

describe('mapVerdict', () => {
  it('maps looksLikeMC: true to "verified"', () => {
    const result = mapVerdict({ looksLikeMC: true, reason: 'Has a clinic letterhead and a doctor signature.' })
    assert.equal(result.status, 'verified')
    assert.equal(result.reason, 'Has a clinic letterhead and a doctor signature.')
  })

  it('maps looksLikeMC: false to "flagged"', () => {
    const result = mapVerdict({ looksLikeMC: false, reason: 'No clinic markings visible.' })
    assert.equal(result.status, 'flagged')
    assert.equal(result.reason, 'No clinic markings visible.')
  })

  it('falls back to a default reason when the AI omits one', () => {
    assert.equal(mapVerdict({ looksLikeMC: true }).reason, 'Looks like a valid MC.')
    assert.equal(mapVerdict({ looksLikeMC: false }).reason, 'Does not look like a medical certificate.')
  })

  it('treats a missing/malformed verdict as not looking like an MC', () => {
    assert.equal(mapVerdict({}).status, 'flagged')
    assert.equal(mapVerdict(null).status, 'flagged')
  })
})

// ---------------------------------------------------------------------------
// cloudinaryPdfPageAsJpg — pure URL transform, no network needed.
// ---------------------------------------------------------------------------

describe('cloudinaryPdfPageAsJpg', () => {
  it('inserts the page + format transform right after /image/upload/', () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v123/efar-mc-documents/abc.pdf'
    assert.equal(
      cloudinaryPdfPageAsJpg(url),
      'https://res.cloudinary.com/demo/image/upload/pg_1,f_jpg/v123/efar-mc-documents/abc.jpg'
    )
  })

  it('supports a specific page number', () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v123/doc.pdf'
    assert.match(cloudinaryPdfPageAsJpg(url, 2), /\/upload\/pg_2,f_jpg\//)
  })
})

// ---------------------------------------------------------------------------
// verifyMedicalCertificate — early-exit branches that never touch the
// network, so they're safe to test without mocking fetch. A PDF with no key
// set still exits early (via the API-key check) — it no longer short-circuits
// on "PDF" specifically, since PDFs are now a supported input via the
// Cloudinary page-transform above.
// ---------------------------------------------------------------------------

describe('verifyMedicalCertificate — early exits', () => {
  it('rejects an unsupported mime type without calling the AI', async () => {
    const result = await verifyMedicalCertificate('https://example.com/mc.docx', 'application/msword')
    assert.equal(result.status, 'unverified')
    assert.match(result.reason, /image or PDF/)
  })

  it('returns "unverified" when OPENROUTER_API_KEY is not set (image)', async () => {
    const original = process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_API_KEY
    try {
      const result = await verifyMedicalCertificate('https://example.com/mc.jpg', 'image/jpeg')
      assert.equal(result.status, 'unverified')
      assert.match(result.reason, /OPENROUTER_API_KEY/)
    } finally {
      if (original !== undefined) process.env.OPENROUTER_API_KEY = original
    }
  })

  it('returns "unverified" when OPENROUTER_API_KEY is not set (PDF — no longer skipped outright)', async () => {
    const original = process.env.OPENROUTER_API_KEY
    delete process.env.OPENROUTER_API_KEY
    try {
      const result = await verifyMedicalCertificate('https://example.com/mc.pdf', 'application/pdf')
      assert.equal(result.status, 'unverified')
      assert.match(result.reason, /OPENROUTER_API_KEY/)
    } finally {
      if (original !== undefined) process.env.OPENROUTER_API_KEY = original
    }
  })
})
