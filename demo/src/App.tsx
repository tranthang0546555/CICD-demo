import { useState } from 'react'
import { getShippingFee, getSubtotal } from './cart'
import { products } from './products'
import './App.css'

const environment = import.meta.env.VITE_APP_ENV ?? 'local'
const version = import.meta.env.VITE_APP_VERSION?.slice(0, 7) ?? 'local'

const formatPrice = (value: number) => `${value.toLocaleString('en-US')} VND`

function App() {
  const [quantities, setQuantities] = useState<Record<string, number>>({})

  const items = products.map((product) => ({
    ...product,
    quantity: quantities[product.name] ?? 0,
  }))
  const subtotal = getSubtotal(items)
  const shippingFee = getShippingFee(subtotal)

  function changeQuantity(name: string, change: number) {
    setQuantities((current) => ({
      ...current,
      [name]: Math.max(0, (current[name] ?? 0) + change),
    }))
  }

  return (
    <main>
      <p className={`environment ${environment}`}>{environment}</p>
      <h1>Winn's Shop</h1>

      <ul className="products">
        {items.map((item) => (
          <li key={item.name}>
            <span className="name">{item.name}</span>
            <span>{formatPrice(item.price)}</span>
            <span className="quantity">
              <button
                type="button"
                aria-label={`Remove one ${item.name}`}
                onClick={() => changeQuantity(item.name, -1)}
              >
                −
              </button>
              <span>{item.quantity}</span>
              <button
                type="button"
                aria-label={`Add one ${item.name}`}
                onClick={() => changeQuantity(item.name, 1)}
              >
                +
              </button>
            </span>
          </li>
        ))}
      </ul>

      <dl className="summary">
        <dt>Subtotal</dt>
        <dd>{formatPrice(subtotal)}</dd>
        <dt>Shipping</dt>
        <dd>{subtotal > 0 && shippingFee === 0 ? 'Free' : formatPrice(shippingFee)}</dd>
        <dt>Total</dt>
        <dd className="total">{formatPrice(subtotal + shippingFee)}</dd>
      </dl>

      <footer>
        Version <code>{version}</code>
      </footer>
    </main>
  )
}

export default App
