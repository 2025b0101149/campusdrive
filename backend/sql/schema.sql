-- CampusDrive PostgreSQL Schema
-- ABES Engineering College Cloud Hackathon 2026 – Problem Statement 3
-- Normalized multi-tenant schema with strict foreign keys, constraints, and indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    roll_number VARCHAR(40),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));

-- 2. Tenants (ABES Clubs & Departments)
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL UNIQUE,
    description TEXT,
    department_or_club VARCHAR(120),
    storage_quota_bytes BIGINT NOT NULL DEFAULT 15728640 CHECK (storage_quota_bytes > 0),
    deduplication_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants (slug);

-- 3. Tenant Members (RBAC: owner | member)
CREATE TABLE IF NOT EXISTS tenant_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_members_user ON tenant_members (user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant ON tenant_members (tenant_id);

-- 4. Invitations (Unique Invite Codes)
CREATE TABLE IF NOT EXISTS invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL UNIQUE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
    use_count INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_tenant ON invitations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_invitations_code ON invitations (code);

-- 5. Files (Logical files scoped strictly by tenant_id)
CREATE TABLE IF NOT EXISTS files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    original_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(10) NOT NULL CHECK (file_type IN ('PDF', 'PNG', 'JPG', 'DOCX')),
    mime_type VARCHAR(150) NOT NULL,
    current_version_id UUID,
    current_version_number INTEGER NOT NULL DEFAULT 1 CHECK (current_version_number >= 1),
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    ai_summary TEXT,
    ai_tags TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, original_name)
);

CREATE INDEX IF NOT EXISTS idx_files_tenant_updated ON files (tenant_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_tenant_type ON files (tenant_id, file_type);
CREATE INDEX IF NOT EXISTS idx_files_tenant_name ON files (tenant_id, original_name);

-- 6. File Versions (Retains up to 3 latest versions per file)
CREATE TABLE IF NOT EXISTS file_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    sha256_hash CHAR(64) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_restored BOOLEAN NOT NULL DEFAULT FALSE,
    restored_from_version INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (file_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_file_versions_file ON file_versions (file_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_file_versions_tenant_hash ON file_versions (tenant_id, sha256_hash);
CREATE INDEX IF NOT EXISTS idx_file_versions_storage_path ON file_versions (tenant_id, storage_path);

-- Link files.current_version_id safely
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_files_current_version'
    ) THEN
        ALTER TABLE files
            ADD CONSTRAINT fk_files_current_version
            FOREIGN KEY (current_version_id)
            REFERENCES file_versions(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- 7. Share Links (10-minute expiring cryptographically random links)
CREATE TABLE IF NOT EXISTS share_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    token VARCHAR(128) NOT NULL UNIQUE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0),
    last_accessed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_links_token ON share_links (token);
CREATE INDEX IF NOT EXISTS idx_share_links_tenant ON share_links (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_share_links_file ON share_links (file_id);

-- 8. Activity Logs (Tenant-isolated audit trail)
CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(40) NOT NULL CHECK (
        action IN (
            'UPLOAD',
            'VERSION_UPLOAD',
            'DOWNLOAD',
            'SHARE_CREATE',
            'SHARE_DOWNLOAD',
            'SHARE_REVOKE',
            'RESTORE',
            'DELETE',
            'MEMBER_JOIN',
            'INVITE_CREATE',
            'SETTINGS_UPDATE'
        )
    ),
    file_id UUID REFERENCES files(id) ON DELETE SET NULL,
    file_name VARCHAR(255),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_tenant_time ON activity_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs (tenant_id, action);
