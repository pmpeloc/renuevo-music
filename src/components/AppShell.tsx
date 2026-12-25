'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import Avatar from './ui/Avatar';
import BrandLockup from './brand/BrandLockup';
import { Home, Music2, BarChart3, User } from 'lucide-react';

interface AppShellProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { label: 'Inicio', icon: Home, href: '/home', matchPrefixes: ['/home', '/service', '/cantar'] },
  { label: 'Canciones', icon: Music2, href: '/canciones', matchPrefixes: ['/canciones', '/acordes', '/completar', '/recibir', '/escuchar'] },
  { label: 'Métricas', icon: BarChart3, href: '/metricas', matchPrefixes: ['/metricas'] },
  { label: 'Perfil', icon: User, href: '/perfil', matchPrefixes: ['/perfil'] },
] as const;

// En desktop el perfil vive en la tarjeta del pie, no en la lista.
const SIDEBAR_ITEMS = NAV_ITEMS.filter((item) => item.href !== '/perfil');

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { profile } = useActiveProfile();

  function isActive(prefixes: readonly string[]) {
    return prefixes.some((p) => pathname.startsWith(p));
  }

  return (
    <div className='flex h-full bg-bg'>
      {/* Sidebar: desktop (lg+) */}
      <aside className='hidden w-[248px] shrink-0 flex-col border-r border-border bg-surface-2 px-4 py-6 lg:flex'>
        <div className='px-1.5 pb-7'>
          <BrandLockup size={36} />
        </div>

        <nav aria-label='Secciones' className='flex flex-1 flex-col gap-1'>
          {SIDEBAR_ITEMS.map(({ label, icon: Icon, href, matchPrefixes }) => {
            const active = isActive(matchPrefixes);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-11 items-center gap-3 rounded-xl px-3.5 text-[15px] transition-colors ${
                  active
                    ? 'bg-tint font-semibold text-accent-soft'
                    : 'font-medium text-muted hover:bg-surface hover:text-text'
                }`}>
                <Icon size={20} aria-hidden='true' />
                {label}
              </Link>
            );
          })}
        </nav>

        {profile && (
          <Link
            href='/perfil'
            aria-current={pathname.startsWith('/perfil') ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl border p-2.5 text-text transition-colors hover:bg-surface ${
              pathname.startsWith('/perfil') ? 'border-tint-border bg-tint' : 'border-border'
            }`}>
            <Avatar profile={profile} size='md' />
            <span className='flex min-w-0 flex-col gap-0.5'>
              <span className='truncate text-sm font-semibold'>{profile.name}</span>
              <span className='truncate text-[13px] text-muted'>{profile.instrument ?? 'Ver perfil'}</span>
            </span>
          </Link>
        )}
      </aside>

      {/* Contenido + bottom nav (mobile) */}
      <div className='flex min-w-0 flex-1 flex-col overflow-hidden'>
        <div className='min-h-0 flex-1 overflow-hidden'>{children}</div>

        <nav
          aria-label='Secciones'
          className='flex shrink-0 border-t border-border bg-surface-2 px-1 pt-1 lg:hidden'
          style={{ paddingBottom: 'calc(4px + env(safe-area-inset-bottom))' }}>
          {NAV_ITEMS.map(({ label, icon: Icon, href, matchPrefixes }) => {
            const active = isActive(matchPrefixes);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                  active ? 'text-accent-text' : 'text-muted'
                }`}>
                <Icon size={22} aria-hidden='true' />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
