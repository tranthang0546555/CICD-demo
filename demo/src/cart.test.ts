import { describe, expect, test } from 'vitest'
import { getShippingFee, getSubtotal } from './cart'

describe('getSubtotal', () => {
  test('multiplies price by quantity', () => {
    const items = [
      { name: 'Coffee', price: 50_000, quantity: 2 },
      { name: 'Tea', price: 40_000, quantity: 1 },
    ]
    expect(getSubtotal(items)).toBe(140_000)
  })
})

describe('getShippingFee', () => {
  test('is 0 for an empty cart', () => {
    expect(getShippingFee(0)).toBe(0)
  })

  test('is charged below the free shipping threshold', () => {
    expect(getShippingFee(199_999)).toBe(30_000)
  })

  test('is free at exactly 200,000', () => {
    expect(getShippingFee(200_000)).toBe(0)
  })
})
