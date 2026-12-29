const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test_secret_key_for_campusdrive_testing_32chars';
process.env.ROLL_NO = '2500320100216';
process.env.FRONTEND_URL = 'http://localhost:5173';

const db = require('../src/config/db');
const supabase = require('../src/config/supabase');
const SYSTEM_CONFIG = require('../src/config/systemConfig');
const { createApp } = require('../src/app');

// In-memory stateful store mimicking PostgreSQL + Supabase Storage for isolated API tests
function createStatefulMockBackend() {
  const state = {
    users: new Map(),
    tenants: new Map(),
    members: [], // { id, tenant_id, user_id, role }
    files: new Map(),
    versions: new Map(),
    shareLinks: new Map(),
    activities: [],
    storageObjects: new Map(), // storagePath -> Buffer
  };

  let seq = 1;
  const nextUuid = () => {
    const hex = (seq++).toString(16).padStart(12, '0');
    return `00000000-0000-4000-8000-${hex}`;
  };

  // Seed 2 users and 2 isolated tenants
  const userA = {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Alice Owner',
    email: 'alice@abes.ac.in',
    roll_number: '2023B01010001',
    created_at: new Date(),
  };
  const userB = {
    id: '22222222-2222-4222-8222-222222222222',
    full_name: 'Bob Other',
    email: 'bob@abes.ac.in',
    roll_number: '2023B01010002',
    created_at: new Date(),
  };
  state.users.set(userA.id, userA);
  state.users.set(userB.id, userB);

  const tenantA = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'ABES Cloud Club',
    slug: 'abes-cloud-club',
    description: null,
    department_or_club: 'CSE',
    storage_quota_bytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
    deduplication_enabled: false,
    created_by: userA.id,
    created_at: new Date(),
  };
  const tenantB = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'ABES Robotics',
    slug: 'abes-robotics',
    description: null,
    department_or_club: 'ECE',
    storage_quota_bytes: SYSTEM_CONFIG.TENANT_QUOTA_BYTES,
    deduplication_enabled: false,
    created_by: userB.id,
    created_at: new Date(),
  };
  state.tenants.set(tenantA.id, tenantA);
  state.tenants.set(tenantB.id, tenantB);

  state.members.push({ id: nextUuid(), tenant_id: tenantA.id, user_id: userA.id, role: 'owner', joined_at: new Date() });
  state.members.push({ id: nextUuid(), tenant_id: tenantB.id, user_id: userB.id, role: 'owner', joined_at: new Date() });

  const execQuery = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT id, full_name, email, roll_number, created_at FROM users WHERE id = $1')) {
      const u = state.users.get(params[0]);
      return { rows: u ? [u] : [] };
    }

    if (q.includes('FROM tenant_members tm INNER JOIN tenants t ON t.id = tm.tenant_id WHERE tm.tenant_id = $1 AND tm.user_id = $2')) {
      const m = state.members.find((x) => x.tenant_id === params[0] && x.user_id === params[1]);
      if (!m) return { rows: [] };
      const t = state.tenants.get(m.tenant_id);
      return { rows: [{ ...t, role: m.role, joined_at: m.joined_at }] };
    }

    if (q.startsWith('SELECT id, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1')) {
      const t = state.tenants.get(params[0]);
      return { rows: t ? [t] : [] };
    }

    if (q.startsWith('SELECT id, name, storage_quota_bytes, deduplication_enabled FROM tenants WHERE id = $1')) {
      const t = state.tenants.get(params[0]);
      return { rows: t ? [t] : [] };
    }

    if (q.startsWith('SELECT id FROM tenants WHERE id = $1 FOR UPDATE')) {
      const t = state.tenants.get(params[0]);
      return { rows: t ? [{ id: t.id }] : [] };
    }

    if (q.includes('COALESCE(SUM(fv.size_bytes), 0)::bigint AS logical_bytes')) {
      const vs = [...state.versions.values()].filter((v) => v.tenant_id === params[0]);
      const logical = vs.reduce((acc, v) => acc + v.size_bytes, 0);
      const uniqueFiles = new Set(vs.map((v) => v.file_id)).size;
      return { rows: [{ logical_bytes: logical, total_versions: vs.length, total_files: uniqueFiles }] };
    }

    if (q.includes('AS deduplicated_bytes')) {
      const vs = [...state.versions.values()].filter((v) => v.tenant_id === params[0]);
      const map = new Map();
      for (const v of vs) {
        if (!map.has(v.sha256_hash)) map.set(v.sha256_hash, v.size_bytes);
      }
      const dedup = [...map.values()].reduce((a, b) => a + b, 0);
      return { rows: [{ deduplicated_bytes: dedup }] };
    }

    if (q.startsWith('SELECT f.file_type, COUNT(DISTINCT f.id)')) {
      return { rows: [] };
    }

    if (q.startsWith('SELECT id, sha256_hash, size_bytes FROM file_versions WHERE tenant_id = $1')) {
      const vs = [...state.versions.values()].filter((v) => v.tenant_id === params[0]);
      return { rows: vs };
    }

    if (q.startsWith('SELECT * FROM files WHERE tenant_id = $1 AND original_name = $2')) {
      const f = [...state.files.values()].find(
        (x) => x.tenant_id === params[0] && x.original_name === params[1]
      );
      return { rows: f ? [f] : [] };
    }

    if (q.startsWith('SELECT * FROM files WHERE id = $1 AND tenant_id = $2')) {
      const f = state.files.get(params[0]);
      return { rows: f && f.tenant_id === params[1] ? [f] : [] };
    }

    if (q.includes('SELECT f.*, cv.size_bytes, cv.sha256_hash, cv.storage_path')) {
      const f = state.files.get(params[0]);
      if (!f || f.tenant_id !== params[1]) return { rows: [] };
      const cv = state.versions.get(f.current_version_id);
      const u = state.users.get(cv?.uploaded_by || f.created_by);
      return {
        rows: [
          {
            ...f,
            size_bytes: cv?.size_bytes || 0,
            sha256_hash: cv?.sha256_hash || '',
            storage_path: cv?.storage_path || '',
            uploader_name: u?.full_name || '',
            uploader_email: u?.email || '',
          },
        ],
      };
    }

    if (q.startsWith('SELECT * FROM file_versions WHERE file_id = $1 ORDER BY version_number ASC')) {
      const vs = [...state.versions.values()]
        .filter((v) => v.file_id === params[0])
        .sort((a, b) => a.version_number - b.version_number);
      return { rows: vs };
    }

    if (q.includes('FROM file_versions fv LEFT JOIN users u ON u.id = fv.uploaded_by WHERE fv.file_id = $1 AND fv.tenant_id = $2')) {
      const vs = [...state.versions.values()]
        .filter((v) => v.file_id === params[0] && v.tenant_id === params[1])
        .sort((a, b) => b.version_number - a.version_number)
        .map((v) => {
          const u = state.users.get(v.uploaded_by);
          return { ...v, uploader_name: u?.full_name, uploader_email: u?.email };
        });
      return { rows: vs };
    }

    if (q.startsWith('SELECT id, original_name, file_type, current_version_id, current_version_number FROM files WHERE id = $1 AND tenant_id = $2')) {
      const f = state.files.get(params[0]);
      return { rows: f && f.tenant_id === params[1] ? [f] : [] };
    }

    if (q.startsWith('SELECT * FROM file_versions WHERE id = $1 AND file_id = $2 AND tenant_id = $3')) {
      const v = state.versions.get(params[0]);
      return { rows: v && v.file_id === params[1] && v.tenant_id === params[2] ? [v] : [] };
    }

    if (q.startsWith('SELECT storage_path FROM file_versions WHERE tenant_id = $1 AND sha256_hash = $2')) {
      const pruned = new Set(params[2] || []);
      const hit = [...state.versions.values()].find(
        (v) => v.tenant_id === params[0] && v.sha256_hash === params[1] && !pruned.has(v.id)
      );
      return { rows: hit ? [{ storage_path: hit.storage_path }] : [] };
    }

    if (q.startsWith('INSERT INTO files')) {
      const id = nextUuid();
      const row = {
        id,
        tenant_id: params[0],
        original_name: params[1],
        file_type: params[2],
        mime_type: params[3],
        current_version_id: null,
        current_version_number: 1,
        created_by: params[4],
        ai_summary: params[5],
        ai_tags: params[6],
        created_at: new Date(),
        updated_at: new Date(),
      };
      state.files.set(id, row);
      return { rows: [row] };
    }

    if (q.startsWith('INSERT INTO file_versions')) {
      const id = nextUuid();
      const isRestored = q.includes('TRUE, $8');
      const row = {
        id,
        file_id: params[0],
        tenant_id: params[1],
        version_number: params[2],
        size_bytes: Number(params[3]),
        sha256_hash: params[4],
        storage_path: params[5],
        uploaded_by: params[6],
        is_restored: isRestored,
        restored_from_version: isRestored ? params[7] : null,
        created_at: new Date(),
      };
      state.versions.set(id, row);
      return { rows: [row] };
    }

    if (q.startsWith('UPDATE files SET current_version_id = $1, current_version_number = $2, file_type = $3')) {
      const f = state.files.get(params[6]);
      f.current_version_id = params[0];
      f.current_version_number = params[1];
      f.file_type = params[2];
      f.mime_type = params[3];
      f.ai_summary = params[4];
      f.ai_tags = params[5];
      f.updated_at = new Date();
      return { rows: [f] };
    }

    if (q.startsWith('UPDATE files SET current_version_id = $1, current_version_number = $2, updated_at = NOW() WHERE id = $3')) {
      const f = state.files.get(params[2]);
      f.current_version_id = params[0];
      f.current_version_number = params[1];
      f.updated_at = new Date();
      return { rows: [f] };
    }

    if (q.startsWith('DELETE FROM file_versions WHERE id = ANY')) {
      for (const id of params[0]) {
        state.versions.delete(id);
      }
      return { rows: [] };
    }

    if (q.startsWith('SELECT storage_path, size_bytes FROM file_versions WHERE file_id = $1')) {
      const vs = [...state.versions.values()].filter((v) => v.file_id === params[0]);
      return { rows: vs };
    }

    if (q.startsWith('DELETE FROM files WHERE id = $1 AND tenant_id = $2')) {
      const f = state.files.get(params[0]);
      if (f && f.tenant_id === params[1]) {
        state.files.delete(params[0]);
        for (const [vid, v] of state.versions.entries()) {
          if (v.file_id === params[0]) state.versions.delete(vid);
        }
      }
      return { rows: [] };
    }

    if (q.startsWith('SELECT DISTINCT storage_path FROM file_versions WHERE tenant_id = $1')) {
      const set = new Set(params[1] || []);
      const found = new Set();
      for (const v of state.versions.values()) {
        if (v.tenant_id === params[0] && set.has(v.storage_path)) {
          found.add(v.storage_path);
        }
      }
      return { rows: [...found].map((storage_path) => ({ storage_path })) };
    }

    if (q.startsWith('INSERT INTO activity_logs')) {
      const row = {
        id: nextUuid(),
        tenant_id: params[0],
        user_id: params[1],
        action: params[2],
        file_id: params[3],
        file_name: params[4],
        details: JSON.parse(params[5] || '{}'),
        created_at: new Date(),
      };
      state.activities.unshift(row);
      return { rows: [row] };
    }

    if (q.includes('FROM activity_logs al LEFT JOIN users u')) {
      const filtered = state.activities.filter((a) => a.tenant_id === params[0]);
      if (q.startsWith('SELECT COUNT')) {
        return { rows: [{ total: filtered.length }] };
      }
      return {
        rows: filtered.map((a) => {
          const u = state.users.get(a.user_id);
          return {
            ...a,
            actor_name: u?.full_name || null,
            actor_email: u?.email || null,
            actor_roll_number: u?.roll_number || null,
          };
        }),
      };
    }

    if (q.startsWith('SELECT id, original_name, file_type, mime_type FROM files WHERE id = $1 AND tenant_id = $2')) {
      const f = state.files.get(params[0]);
      return { rows: f && f.tenant_id === params[1] ? [f] : [] };
    }

    if (q.startsWith('INSERT INTO share_links')) {
      const row = {
        id: nextUuid(),
        tenant_id: params[0],
        file_id: params[1],
        token: params[2],
        created_by: params[3],
        expires_at: params[4],
        revoked_at: null,
        download_count: 0,
        last_accessed_at: null,
        created_at: new Date(),
      };
      state.shareLinks.set(row.token, row);
      return { rows: [row] };
    }

    if (q.includes('FROM share_links sl INNER JOIN files f ON f.id = sl.file_id INNER JOIN file_versions fv')) {
      const link = state.shareLinks.get(params[0]);
      if (!link) return { rows: [] };
      const f = state.files.get(link.file_id);
      if (!f) return { rows: [] };
      const v = state.versions.get(f.current_version_id);
      if (!v) return { rows: [] };
      return {
        rows: [
          {
            ...link,
            original_name: f.original_name,
            mime_type: f.mime_type,
            file_type: f.file_type,
            storage_path: v.storage_path,
            size_bytes: v.size_bytes,
            version_number: v.version_number,
          },
        ],
      };
    }

    if (q.startsWith('UPDATE share_links SET download_count = download_count + 1')) {
      for (const link of state.shareLinks.values()) {
        if (link.id === params[0]) {
          link.download_count += 1;
          link.last_accessed_at = new Date();
        }
      }
      return { rows: [] };
    }

    throw new Error(`Unhandled mock query: ${q}`);
  };

  db.query = execQuery;
  db.withTransaction = async (cb) => cb({ query: execQuery });

  supabase.uploadObject = async (storagePath, buffer) => {
    state.storageObjects.set(storagePath, Buffer.from(buffer));
    return { path: storagePath };
  };
  supabase.downloadObject = async (storagePath) => {
    const buf = state.storageObjects.get(storagePath);
    if (!buf) throw new Error('Object not found');
    return buf;
  };
  supabase.deleteObjects = async (paths) => {
    for (const p of paths) state.storageObjects.delete(p);
  };

  return { state, userA, userB, tenantA, tenantB };
}

function makeJwt(user) {
  return jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

function makePdfBuffer(sizeBytes, label = 'v1') {
  const header = Buffer.from(`%PDF-1.4\n% ${label}\n`);
  if (sizeBytes <= header.length) return header;
  return Buffer.concat([header, Buffer.alloc(sizeBytes - header.length, 0x41)]);
}

async function uploadMultipart(baseUrl, token, tenantId, filename, buffer, mime = 'application/pdf') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), filename);
  return fetch(`${baseUrl}/api/files`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Tenant-ID': tenantId,
    },
    body: form,
  });
}

test('End-to-end API security, isolation, quota, versioning, restore, sharing, and deletion', async () => {
  const { state, userA, userB, tenantA, tenantB } = createStatefulMockBackend();
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const tokenA = makeJwt(userA);
  const tokenB = makeJwt(userB);

  try {
    // 1. Health endpoint returns problem 3, roll_no, and commit
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.problem, 3);
    assert.equal(healthJson.roll_no, '2500320100216');
    assert.ok(healthJson.commit);

    // 2. Unauthorized API call blocked
    const unauthRes = await fetch(`${baseUrl}/api/files`);
    assert.equal(unauthRes.status, 401);

    // 3. Cross-tenant IDOR attempt blocked (User A trying to access Tenant B)
    const idorUsageRes = await fetch(`${baseUrl}/api/tenants/${tenantB.id}/usage`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(idorUsageRes.status, 403);

    const idorActivityRes = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantB.id },
    });
    assert.equal(idorActivityRes.status, 403);

    // 4. Unsupported file format rejected
    const badRes = await uploadMultipart(
      baseUrl,
      tokenA,
      tenantA.id,
      'script.txt',
      Buffer.from('plain text'),
      'text/plain'
    );
    assert.equal(badRes.status, 400);
    const badJson = await badRes.json();
    assert.equal(badJson.error.code, 'UNSUPPORTED_FILE_FORMAT');

    // 5. Upload same filename 4 times (each 4 MB) -> keeps only latest 3 versions (12 MB <= 15 MB)
    const fourMb = 4 * 1024 * 1024;
    let uploadedFileId = null;
    for (let v = 1; v <= 4; v += 1) {
      const upRes = await uploadMultipart(
        baseUrl,
        tokenA,
        tenantA.id,
        'project-report.pdf',
        makePdfBuffer(fourMb, `version-${v}`)
      );
      assert.equal(upRes.status, 201);
      const upJson = await upRes.json();
      uploadedFileId = upJson.data.file.id;
      assert.equal(upJson.data.file.currentVersionNumber, v);
      if (v === 4) {
        assert.equal(upJson.data.prunedVersionsCount, 1);
      }
    }

    // Verify only 3 versions retained (v4, v3, v2) and v1 was pruned from Supabase Storage
    const verRes = await fetch(`${baseUrl}/api/files/${uploadedFileId}/versions`, {
      headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantA.id },
    });
    assert.equal(verRes.status, 200);
    const verJson = await verRes.json();
    assert.equal(verJson.data.versions.length, 3);
    assert.deepEqual(
      verJson.data.versions.map((v) => v.versionNumber),
      [4, 3, 2]
    );
    assert.equal(state.storageObjects.size, 3);

    // 6. Exceeding 15 MB tenant quota returns exact used, requested, remaining
    const fiveMb = 5 * 1024 * 1024;
    const overQuotaRes = await uploadMultipart(
      baseUrl,
      tokenA,
      tenantA.id,
      'extra-large.pdf',
      makePdfBuffer(fiveMb, 'overflow')
    );
    assert.equal(overQuotaRes.status, 413);
    const overJson = await overQuotaRes.json();
    assert.equal(overJson.error.code, 'STORAGE_QUOTA_EXCEEDED');
    assert.equal(overJson.error.usedBytes, 12 * 1024 * 1024);
    assert.equal(overJson.error.requestedBytes, fiveMb);
    assert.equal(overJson.error.remainingBytes, 3 * 1024 * 1024);

    // 7. Restore v2 -> creates v5 (current), prunes v2 row while keeping v5's blob intact
    const v2Id = verJson.data.versions.find((v) => v.versionNumber === 2).id;
    const restoreRes = await fetch(
      `${baseUrl}/api/files/${uploadedFileId}/versions/${v2Id}/restore`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantA.id },
      }
    );
    assert.equal(restoreRes.status, 200);
    const restoreJson = await restoreRes.json();
    assert.equal(restoreJson.data.restoredVersion.versionNumber, 5);
    assert.equal(restoreJson.data.restoredVersion.restoredFromVersion, 2);

    // 8. User B cannot access Tenant A's file by ID (IDOR prevention)
    const crossFileRes = await fetch(`${baseUrl}/api/files/${uploadedFileId}`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'X-Tenant-ID': tenantB.id },
    });
    assert.equal(crossFileRes.status, 404);

    // 9. Share link works while active and returns HTTP 410 once expired (10 minutes)
    const shareCreateRes = await fetch(`${baseUrl}/api/files/${uploadedFileId}/share`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantA.id },
    });
    assert.equal(shareCreateRes.status, 201);
    const shareJson = await shareCreateRes.json();
    const shareToken = shareJson.data.shareLink.token;
    assert.equal(shareJson.data.shareLink.expiryMinutes, 10);

    // Public download succeeds without Authorization header
    const publicDlRes = await fetch(`${baseUrl}/s/${shareToken}`);
    assert.equal(publicDlRes.status, 200);
    const dlBuf = Buffer.from(await publicDlRes.arrayBuffer());
    assert.equal(dlBuf.length, fourMb);

    // Simulate 10-minute expiration elapsed
    state.shareLinks.get(shareToken).expires_at = new Date(Date.now() - 1000);
    const expiredRes = await fetch(`${baseUrl}/s/${shareToken}`);
    assert.equal(expiredRes.status, 410);
    const expiredJson = await expiredRes.json();
    assert.equal(expiredJson.error.code, 'SHARE_LINK_EXPIRED');

    // 10. Deleting file releases all occupied storage and removes Supabase objects
    const delRes = await fetch(`${baseUrl}/api/files/${uploadedFileId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantA.id },
    });
    assert.equal(delRes.status, 200);
    assert.equal(state.storageObjects.size, 0);

    const usageAfterDel = await fetch(`${baseUrl}/api/tenants/${tenantA.id}/usage`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const usageJson = await usageAfterDel.json();
    assert.equal(usageJson.data.usedBytes, 0);
    assert.equal(usageJson.data.remainingBytes, SYSTEM_CONFIG.TENANT_QUOTA_BYTES);

    // 11. Tenant activity logs remain strictly isolated
    const actARes = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${tokenA}`, 'X-Tenant-ID': tenantA.id },
    });
    const actAJson = await actARes.json();
    assert.ok(actAJson.data.activities.length >= 6);

    const actBRes = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${tokenB}`, 'X-Tenant-ID': tenantB.id },
    });
    const actBJson = await actBRes.json();
    assert.equal(actBJson.data.activities.length, 0);
  } finally {
    server.close();
  }
});
