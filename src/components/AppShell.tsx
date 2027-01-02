'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { useSings } from '@/hooks/useSings';
import Avatar from './ui/Avatar';
import Sheet from './ui/Sheet';
import BrandLockup from './brand/BrandLockup';
import { Home, Music2, Piano, Mic, AudioLines, BarChart3, User, Users, Ellipsis } from 'lucide-react';

interface AppShellProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { label: 'Inicio', icon: Home, href: '/home', matchPrefixes: ['/home', '/service'] },
  { label: 'Canciones', icon: Music2, href: '/canciones', matchPrefixes: ['/canciones', '/acordes', '/completar', '/recibir'] },
  { label: 'Modo ensayo', icon: Piano, href: '/cantar', matchPrefixes: ['/cantar'] },
  { label: 'Registro vocal', icon: Mic, href: '/registro-vocal', matchPrefixes: ['/registro-vocal'] },
  { label: 'Modo Escucha', icon: AudioLines, href: '/escuchar', matchPrefixes: ['/escuchar'] },
  { label: 'Métricas', icon: BarChart3, href: '/metricas', matchPrefixes: ['/metricas'] },
  { label: 'Equipo', icon: Users, href: '/equipo', matchPrefixes: ['/equipo'] },
  { label: 'Perfil', icon: User, href: '/perfil', matchPrefixes: ['/perfil'] },
] as const;

// En desktop el perfil vive en la tarjeta del pie, no en la lista.
const SIDEBAR_ITEMS = NAV_ITEMS.filter((item) => item.href !== '/perfil');

// En el celular entran cinco: lo de todos los días queda a la vista y el resto, en «Ver más».
const MORE = ['/escuchar', '/metricas', '/equipo', '/perfil'];
const BAR_ITEMS = NAV_ITEMS.filter((item) => !MORE.includes(item.href));
const MORE_ITEMS = NAV_ITEMS.filter((item) => MORE.includes(item.href));

// Los nombres largos van en dos renglones: los íconos se alinean arriba.
const tab = (active: boolean) =>
  `flex min-h-[60px] flex-1 flex-col items-center gap-1 rounded-xl pt-1.5 pb-1 text-center text-xs leading-[1.17] font-semibold transition-colors ${
    active ? 'text-accent-text' : 'text-muted'
  }`;

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { profile } = useActiveProfile();
  const [more, setMore] = useState(false);

  const sings = useSings(profile);

  // «Equipo» es para los encargados, y «Registro vocal», para quien dirige o está en el coro.
  function forMe({ href }: { href: string }) {
    if (href === '/registro-vocal') return sings;
    return href !== '/equipo' || profile?.lead;
  }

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
          {SIDEBAR_ITEMS.filter(forMe).map(({ label, icon: Icon, href, matchPrefixes }) => {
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
          {BAR_ITEMS.filter(forMe).map(({ label, icon: Icon, href, matchPrefixes }) => {
            const active = isActive(matchPrefixes);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={tab(active)}>
                <Icon size={22} aria-hidden='true' />
                {label}
              </Link>
            );
          })}
          <button
            type='button'
            aria-haspopup='dialog'
            aria-current={isActive(MORE) ? 'true' : undefined}
            onClick={() => setMore(true)}
            className={tab(isActive(MORE))}>
            <Ellipsis size={22} aria-hidden='true' />
            {/* `globals.css` hace que un botón herede la letra: el tamaño va en el texto. */}
            <span className='text-xs leading-[1.17] font-semibold'>Ver más</span>
          </button>
        </nav>
      </div>

      <Sheet open={more} onClose={() => setMore(false)} title='Ver más'>
        <nav aria-label='Más secciones' className='flex flex-col gap-1'>
          {MORE_ITEMS.filter(forMe).map(({ label, icon: Icon, href, matchPrefixes }) => {
            const active = isActive(matchPrefixes);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMore(false)}
                className={`flex h-13 items-center gap-3 rounded-xl px-3.5 text-base font-semibold ${
                  active ? 'bg-tint text-accent-soft' : 'text-text hover:bg-surface-2'
                }`}>
                <Icon size={22} aria-hidden='true' />
                {label}
              </Link>
            );
          })}
        </nav>
      </Sheet>
    </div>
  );
}
