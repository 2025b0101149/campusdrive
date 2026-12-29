const { createClient } = require('@supabase/supabase-js');

let supabaseClient = null;

function getSupabaseClient() {
  if (!supabaseClient) {
    const url = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
    }

    supabaseClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

function getBucketName() {
  return process.env.SUPABASE_STORAGE_BUCKET || 'campusdrive-files';
}

/**
 * Uploads a buffer directly to Supabase Storage (never persists to local disk).
 */
async function uploadObject(storagePath, buffer, contentType) {
  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { data, error } = await client.storage.from(bucket).upload(storagePath, buffer, {
    contentType,
    upsert: false,
  });

  if (error) {
    throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }
  return data;
}

/**
 * Downloads a file object from Supabase Storage as a Buffer.
 */
async function downloadObject(storagePath) {
  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { data, error } = await client.storage.from(bucket).download(storagePath);

  if (error || !data) {
    throw new Error(`Supabase Storage download failed: ${error ? error.message : 'Empty response'}`);
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Deletes one or more file objects from Supabase Storage.
 */
async function deleteObjects(storagePaths) {
  const paths = (Array.isArray(storagePaths) ? storagePaths : [storagePaths]).filter(Boolean);
  if (paths.length === 0) return;

  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { error } = await client.storage.from(bucket).remove(paths);
  if (error) {
    throw new Error(`Supabase Storage delete failed: ${error.message}`);
  }
}

module.exports = {
  getSupabaseClient,
  getBucketName,
  uploadObject,
  downloadObject,
  deleteObjects,
};
