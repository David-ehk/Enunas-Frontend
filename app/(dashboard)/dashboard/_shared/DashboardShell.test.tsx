import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Package, Store } from 'lucide-react'
import DashboardShell from './DashboardShell'

const NAV = [
  { group: '', items: [{ id: 'brands' as const, label: 'Marken', icon: Store, badge: 3 }] },
  { group: 'Verkauf', items: [{ id: 'products' as const, label: 'Produkte', icon: Package }] },
]

function setup() {
  const onSelect = vi.fn()
  render(
    <DashboardShell portal="Admin Portal" nav={NAV} active="brands" onSelect={onSelect} email="a@example.com" onLogout={() => {}}>
      <p>Inhalt</p>
    </DashboardShell>,
  )
  return onSelect
}

describe('DashboardShell', () => {
  it('marks the active page and announces open tasks', () => {
    setup()
    const item = screen.getByRole('button', { name: /Marken/ })
    expect(item).toHaveAttribute('aria-current', 'page')
    expect(within(item).getByText('3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Produkte' })).not.toHaveAttribute('aria-current')
  })

  it('opens the mobile menu and closes it again after choosing a page', async () => {
    const onSelect = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Menü öffnen' }))
    const menu = screen.getByRole('dialog')
    await userEvent.click(within(menu).getByRole('button', { name: 'Produkte' }))
    expect(onSelect).toHaveBeenCalledWith('products')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
