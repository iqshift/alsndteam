type Actions = Record<string, boolean>;
type PermissionMap = Record<string, Actions>;

const managerResources = [
  'orders',
  'drivers',
  'restaurants',
  'zones',
  'settings',
  'support',
];
const managerActions = ['read', 'create', 'update', 'delete'];

/** Preserve access for governorate managers created before province-specific permissions existed. */
export function resolveGovernorateManagerPermissions(admin: {
  role: string;
  governorateId: string | null;
  permissions: unknown;
}): unknown {
  const permissions = admin.permissions;
  if (
    admin.role !== 'staff' ||
    !admin.governorateId ||
    !permissions ||
    typeof permissions !== 'object' ||
    Array.isArray(permissions)
  ) {
    return permissions;
  }

  const entries = permissions as PermissionMap;
  const isLegacyManager = managerResources.every((resource) =>
    managerActions.every((action) => entries[resource]?.[action] === true),
  );
  if (!isLegacyManager) return permissions;

  return {
    ...entries,
    reports: entries.reports ?? { read: true },
    subscriptions: entries.subscriptions ?? { read: true },
    notifications: entries.notifications ?? { read: true, create: true, update: false, delete: false },
    rechargeAgents: entries.rechargeAgents ?? { read: true, create: true, update: true, delete: false },
    wallet: entries.wallet ?? { read: false, create: false, update: true, delete: false },
  };
}
