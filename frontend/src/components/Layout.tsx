import { Outlet, Link, useLocation } from 'react-router-dom'
import { Button } from './ui/button'

const navLinks = [
  { to: '/', label: 'Gantt' },
  { to: '/kanban', label: 'Kanban' },
]

export default function Layout() {
  const { pathname } = useLocation()

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-semibold text-lg tracking-tight">
              Project Planner
            </Link>
            <nav className="flex items-center gap-1">
              {navLinks.map((link) => (
                <Button
                  key={link.to}
                  variant={pathname === link.to ? 'default' : 'ghost'}
                  size="sm"
                  asChild
                >
                  <Link to={link.to}>{link.label}</Link>
                </Button>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="container py-6">
        <Outlet />
      </main>
    </div>
  )
}
