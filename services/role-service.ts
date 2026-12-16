import { apiClient } from './http-client';

export interface RoleDto {
  id: string;
  name: string;
  isBuiltIn: boolean;
  permissions: string[];
  assigneeCount: number;
}

export interface PermissionInfoDto {
  key: string;
  label: string;
  description: string;
  group: string;
}

/** Anything beyond the self-service set marks the user as staff for UI gating. */
export function isStaffSet(perms: string[]): boolean {
  return perms.some((p) => !SELF_SERVICE_PERMISSIONS.includes(p));
}

/** Staff check for screens: false when permissions cannot load (server still enforces). */
export async function getIsStaff(): Promise<boolean> {
  try {
    return isStaffSet(await RoleService.getMyPermissions());
  } catch {
    return false;
  }
}

/** Self-service permissions every member holds; anything beyond these marks staff. */
export const SELF_SERVICE_PERMISSIONS = [
  'loan.request',
  'loan.edit',
  'loan.repay',
  'payreq.raise',
  'ticket.raise',
  'receipt.view',
];

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error((await response.text()) || 'Request failed');
  }
  return response.json() as Promise<T>;
}

async function readText(response: Response, fallback: string): Promise<string> {
  if (!response.ok) {
    throw new Error((await response.text()) || fallback);
  }
  return response.text();
}

export const RoleService = {
  async getMyPermissions(): Promise<string[]> {
    const data = await readJson<string[]>(await apiClient.get('/permissions/me'));
    return Array.isArray(data) ? data : [];
  },
  async getRoles(): Promise<RoleDto[]> {
    const data = await readJson<RoleDto[]>(await apiClient.get('/roles'));
    return Array.isArray(data) ? data : [];
  },
  async getPermissionCatalog(): Promise<PermissionInfoDto[]> {
    const data = await readJson<PermissionInfoDto[]>(await apiClient.get('/permissions/catalog'));
    return Array.isArray(data) ? data : [];
  },
  async createRole(name: string): Promise<string> {
    return readText(
      await apiClient.post('/roles', { body: JSON.stringify({ name }) }),
      'Unable to create role',
    );
  },
  async updatePermissions(roleId: string, permissions: string[]): Promise<string> {
    return readText(
      await apiClient.put(`/roles/${roleId}/permissions`, { body: JSON.stringify({ permissions }) }),
      'Unable to update role',
    );
  },
  async deleteRole(roleId: string): Promise<string> {
    return readText(
      await apiClient.delete(`/roles/${roleId}`),
      'Unable to delete role',
    );
  },
  async assignRole(userId: string, roleId: string): Promise<string> {
    return readText(
      await apiClient.post('/roles/assignments', { body: JSON.stringify({ userId, roleId }) }),
      'Unable to assign role',
    );
  },
  async revokeRole(userId: string, roleId: string): Promise<string> {
    return readText(
      await apiClient.delete(`/roles/assignments?userId=${userId}&roleId=${roleId}`),
      'Unable to revoke role',
    );
  },
  async getUserRoles(userId: string): Promise<RoleDto[]> {
    const data = await readJson<RoleDto[]>(await apiClient.get(`/roles/users/${userId}`));
    return Array.isArray(data) ? data : [];
  },
};
