import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [activeTenantId, setActiveTenantId] = useState(
    () => localStorage.getItem('campusdrive_tenant_id') || null
  );
  const [loading, setLoading] = useState(true);

  const selectTenant = useCallback((tenantId) => {
    setActiveTenantId(tenantId);
    if (tenantId) {
      localStorage.setItem('campusdrive_tenant_id', tenantId);
    } else {
      localStorage.removeItem('campusdrive_tenant_id');
    }
  }, []);

  const syncTenants = useCallback(
    (nextTenants) => {
      setTenants(nextTenants);
      const storedId = localStorage.getItem('campusdrive_tenant_id');
      const stillValid = nextTenants.some((t) => t.id === storedId);
      if (stillValid) {
        setActiveTenantId(storedId);
      } else if (nextTenants.length > 0) {
        selectTenant(nextTenants[0].id);
      } else {
        selectTenant(null);
      }
    },
    [selectTenant]
  );

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('campusdrive_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/api/auth/me');
      setUser(res.data.data.user);
      syncTenants(res.data.data.tenants || []);
    } catch {
      localStorage.removeItem('campusdrive_token');
      localStorage.removeItem('campusdrive_tenant_id');
      setUser(null);
      setTenants([]);
      setActiveTenantId(null);
    } finally {
      setLoading(false);
    }
  }, [syncTenants]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (credentials) => {
    const res = await api.post('/api/auth/login', credentials);
    const { token, user: loggedUser, tenants: userTenants } = res.data.data;
    localStorage.setItem('campusdrive_token', token);
    setUser(loggedUser);
    syncTenants(userTenants || []);
    return res.data.data;
  };

  const register = async (payload) => {
    const res = await api.post('/api/auth/register', payload);
    const { token, user: createdUser, tenants: userTenants } = res.data.data;
    localStorage.setItem('campusdrive_token', token);
    setUser(createdUser);
    syncTenants(userTenants || []);
    return res.data.data;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // Ignore network errors on stateless logout
    }
    localStorage.removeItem('campusdrive_token');
    localStorage.removeItem('campusdrive_tenant_id');
    setUser(null);
    setTenants([]);
    setActiveTenantId(null);
  };

  const activeTenant = tenants.find((t) => t.id === activeTenantId) || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        tenants,
        activeTenant,
        activeTenantId,
        loading,
        login,
        register,
        logout,
        selectTenant,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
