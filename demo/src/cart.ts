export type CartItem = { name: string; price: number; quantity: number }

export const FREE_SHIPPING_FROM = 200_000
export const SHIPPING_FEE = 30_000

export function getSubtotal(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
}

export function getShippingFee(subtotal: number) {
  if (subtotal === 0) return 0
  return subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE
}
