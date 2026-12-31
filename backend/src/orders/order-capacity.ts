export const ACTIVE_DRIVER_ORDER_STATUSES = [
  'assigned',
  'arrived_at_restaurant',
  'heading_to_customer',
];

export const MAX_AUTOMATIC_DRIVER_ORDERS = 2;
export const MAX_MANUAL_DRIVER_ORDERS = 3;

export function committedDriverBalance(
  orders: Array<{ driverDeduction: unknown; restaurantCommission: unknown }>,
): number {
  return orders.reduce(
    (total, order) => total + Number(order.driverDeduction) + Number(order.restaurantCommission),
    0,
  );
}
