import { SetMetadata } from '@nestjs/common';

export const ADMIN_SCOPE_KEY = 'admin_resource_scope';
export interface AdminScopeResource {
  model: 'driver' | 'restaurant' | 'order' | 'zone' | 'restaurantZone';
  source: 'params' | 'body';
  key: string;
  optional?: boolean;
}
export const AdminScope = (...resources: AdminScopeResource[]) => SetMetadata(ADMIN_SCOPE_KEY, resources);
