const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test_secret_key_for_campusdrive_testing_32chars';

const db = require('../src/config/db');
const supabase = require('../src/config/supabase');
const SYSTEM_CONFIG = require('../src/config/systemConfig');
const { createApp } = require('../src/app');

test('SHA-256 deduplication counts identical content once per tenant while preserving tenant isolation', async () => {
  const userA = { id: '11111111-1111-4111-8111-111111111111', email: 'a@abes.ac.in', full_name: 'A' };
  const userB = { id: '22222222-2222-4222-8222-222222222222', email: 'b@abes.ac.in', full_name: 'B' };
  const tenantA = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Club A',
    slug: 'club-a',
    storage_quota_bytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
    deduplication_enabled: true,
    created_by: userA.id,
    created_at: new Date(),
  };
  const tenantB = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Club B',
    slug: 'club-b',
    storage_quota_bytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
    deduplication_enabled: true,
    created_by: userB.id,
    created_at: new Date(),
  };

  const state = {
    users: new Map([[userA.id, userA], [userB.id, userB]]),
    tenants: new Map([[tenantA.id, tenantA], [tenantB.id, tenantB]]),
    members: [
      { tenant_id: tenantA.id, user_id: userA.id, role: 'owner', joined_at: new Date() },
      { tenant_id: tenantB.id, user_id: userB.id, role: 'owner', joined_at: new Date() },
    ],
    files: new Map(),
    versions: new Map(),
    storageObjects: new Map(),
  };

  let seq = 1;
  const nextUuid = () => `00000000-0000-4000-9000-${(seq++).toString(16).padStart(12, '0')}`;

  const query = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('SELECT id, full_name, email, roll_number, created_at FROM users WHERE id = $1')) {
      const u = state.users.get(params[0]);
      return { rows: u ? [u] : [] };
    }
    if (q.includes('FROM tenant_members tm INNER JOIN tenants t')) {
      const m = state.members.find((x) => x.tenant_id === params[0] && x.user_id === params[1]);
      return { rows: m ? [{ ...state.tenants.get(m.tenant_id), role: m.role, joined_at: m.joined_at }] : [] };
    }
    if (q.startsWith('SELECT id, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1')) {
      return { rows: [state.tenants.get(params[0])] };
    }
    if (q.startsWith('SELECT id, name, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1')) {
      return { rows: [state.tenants.get(params[0])] };
    }
    if (q.includes('COALESCE(SUM(fv.size_bytes), 0)::bigint AS logical_bytes')) {
      const vs = [...state.versions.values()].filter((v) => v.tenant_id === params[0]);
      return {
        rows: [
          {
            logical_bytes: vs.reduce((a, v) => a + v.size_bytes, 0),
            total_versions: vs.length,
            total_files: new Set(vs.map((v) => v.file_id)).size,
          },
        ],
      };
    }
    if (q.includes('AS deduplicated_bytes')) {
      const vs = [...state.versions.values()].filter((v) => v.tenant_id === params[0]);
      const seen = new Map();
      for (const v of vs) if (!seen.has(v.sha256_hash)) seen.set(v.sha256_hash, v.size_bytes);
      return { rows: [{ deduplicated_bytes: [...seen.values()].reduce((a, b) => a + b, 0) }] };
    }
    if (q.startsWith('SELECT f.file_type, COUNT(DISTINCT f.id)')) return { rows: [] };
    if (q.startsWith('SELECT id, sha256_hash, size_bytes FROM file_versions WHERE tenant_id = $1')) {
      return { rows: [...state.versions.values()].filter((v) => v.tenant_id === params[0]) };
    }
    if (q.startsWith('SELECT * FROM files WHERE tenant_id = $1 AND original_name = $2')) {
      const f = [...state.files.values()].find((x) => x.tenant_id === params[0] && x.original_name === params[1]);
      return { rows: f ? [f] : [] };
    }
    if (q.startsWith('SELECT storage_path FROM file_versions WHERE tenant_id = $1 AND sha256_hash = $2')) {
      const hit = [...state.versions.values()].find(
        (v) => v.tenant_id === params[0] && v.sha256_hash === params[1]
      );
      return { rows: hit ? [{ storage_path: hit.storage_path }] : [] };
    }
    if (q.startsWith('INSERT INTO files')) {
      const id = nextUuid();
      const row = { id, tenant_id: params[0], original_name: params[1], file_type: params[2], mime_type: params[3], current_version_number: 1, created_at: new Date(), updated_at: new Date() };
      state.files.set(id, row);
      return { rows: [row] };
    }
    if (q.startsWith('INSERT INTO file_versions')) {
      const id = nextUuid();
      const row = { id, file_id: params[0], tenant_id: params[1], version_number: params[2], size_bytes: Number(params[3]), sha256_hash: params[4], storage_path: params[5], uploaded_by: params[6], created_at: new Date() };
      state.versions.set(id, row);
      return { rows: [row] };
    }
    if (q.startsWith('UPDATE files SET current_version_id')) {
      const f = state.files.get(params[6]);
      f.current_version_id = params[0];
      return { rows: [f] };
    }
    if (q.startsWith('INSERT INTO activity_logs')) return { rows: [{}] };
    throw new Error(`Unhandled query: ${q}`);
  };

  db.query = query;
  db.withTransaction = async (cb) => cb({ query });
  supabase.uploadObject = async (p, buf) => {
    state.storageObjects.set(p, buf);
    return { path: p };
  };
  supabase.deleteObjects = async () => {};

  const app = createApp();
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const tokA = jwt.sign({ sub: userA.id }, process.env.JWT_SECRET);
  const tokB = jwt.sign({ sub: userB.id }, process.env.JWT_SECRET);
  const identicalBytes = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1024 * 1024, 0x42)]);

  try {
    const upload = (tok, tid, name) => {
      const form = new FormData();
      form.append('file', new Blob([identicalBytes], { type: 'application/pdf' }), name);
      return fetch(`${baseUrl}/api/files`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}`, 'X-Tenant-ID': tid },
        body: form,
      });
    };

    const r1 = await (await upload(tokA, tenantA.id, 'copy1.pdf')).json();
    assert.equal(r1.data.deduplicated, false);

    // Same content in Tenant A -> deduplicated, quota stays 1x
    const r2 = await (await upload(tokA, tenantA.id, 'copy2.pdf')).json();
    assert.equal(r2.data.deduplicated, true);
    assert.equal(r2.data.usage.usedBytes, identicalBytes.length);

    // Same content in Tenant B -> NOT deduplicated across tenants (strict isolation)
    const r3 = await (await upload(tokB, tenantB.id, 'clubB.pdf')).json();
    assert.equal(r3.data.deduplicated, false);
    assert.equal(r3.data.usage.usedBytes, identicalBytes.length);

    // Only 2 objects in storage (1 for Tenant A, 1 for Tenant B)
    assert.equal(state.storageObjects.size, 2);
  } finally {
    server.close();
  }
});
