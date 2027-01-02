'use client';
import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, Circle, CircleCheck, Copy, RotateCw } from 'lucide-react';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import PageHeader from '@/components/ui/PageHeader';
import Sheet from '@/components/ui/Sheet';
import Skeleton from '@/components/ui/Skeleton';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { BLOCK_FROM, NEEDS, THEIRS, localDay, needsText, sundayOf, teamMessage } from '@/lib/teamStatus';
import { changeMember, loadTeam, type Member, type MemberPatch } from '@/lib/teamStore';

const pendingOf = ({ steps }: Member) => steps?.filter(({ done }) => !done) ?? [];
/** Primero a quien le falta algo; al final, quien no participa. */
const rank = (member: Member) => (member.profile.paused_at ? 2 : pendingOf(member).length || !member.steps ? 0 : 1);

export default function EquipoPage() {
  const { profile } = useActiveProfile();
  return (
    <AppShell>
      <div className='h-full overflow-y-auto'>
        <div className='mx-auto flex max-w-[760px] flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8'>
          {!profile ? <Skeleton className='h-64 rounded-[20px]' /> : <Team profile={profile} />}
        </div>
      </div>
    </AppShell>
  );
}

function Team({ profile }: { profile: Member['profile'] }) {
  const [day] = useState(() => localDay(new Date()));
  const [team, setTeam] = useState<Member[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState<'si' | 'no' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const allowed = Boolean(profile.lead);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    loadTeam(day).then(
      (members) => !cancelled && (setTeam(members), setFailed(false)),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [allowed, day, attempt]);

  const change = useCallback(async (id: string, patch: MemberPatch) => {
    const saved = await changeMember(id, patch);
    // «No puede recibir avisos» da por hecho un paso: se vuelve a leer.
    if (saved) {
      setTeam((members) => members?.map((member) => (member.profile.id === id ? { ...member, profile: { ...member.profile, ...patch } } : member)) ?? null);
      setAttempt((n) => n + 1);
    }
    return saved;
  }, []);

  if (!profile.lead) {
    return (
      <>
        <PageHeader title='Equipo' />
        <EmptyState title='Esta pantalla es para los encargados' description='Lo que te falta completar a vos está en Perfil.' />
      </>
    );
  }
  if (failed && !team) {
    return (
      <>
        <PageHeader title='Equipo' />
        <EmptyState
          title='No pudimos cargar el equipo'
          description='Revisá la conexión y probá de nuevo.'
          action={
            <Button variant='primary' icon={RotateCw} onClick={() => setAttempt((n) => n + 1)}>
              Reintentar
            </Button>
          }
        />
      </>
    );
  }
  if (!team) {
    return (
      <div role='status' aria-label='Cargando el equipo' className='flex flex-col gap-3'>
        <PageHeader title='Equipo' />
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className='h-16 rounded-2xl' />
        ))}
      </div>
    );
  }

  const active = team.filter((member) => !member.profile.paused_at);
  const complete = active.filter((member) => member.steps && !pendingOf(member).length).length;
  const sorted = [...team].sort((a, b) => rank(a) - rank(b) || a.profile.name.localeCompare(b.profile.name, 'es'));
  const open = team.find((member) => member.profile.id === openId);

  async function copyMessage() {
    const ok = await navigator.clipboard.writeText(teamMessage(day)).then(() => true, () => false);
    setCopied(ok ? 'si' : 'no');
  }

  return (
    <>
      <PageHeader title='Equipo' subtitle={`${complete} de ${active.length} completaron todo`} />

      <section className='flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-4'>
        <p className='text-[15px] text-muted'>
          {day < BLOCK_FROM
            ? 'Desde el lunes 11 de enero, a quien le falte algo no va a poder armar su lista. A quien no activó los avisos, la app no le puede avisar: mandale el mensaje por WhatsApp.'
            : 'A quien no activó los avisos, la app no le puede avisar: mandale el mensaje por WhatsApp.'}
        </p>
        <Button variant='secondary' icon={copied === 'si' ? Check : Copy} className='w-fit' onClick={copyMessage}>
          {copied === 'si' ? 'Copiado' : 'Copiar mensaje'}
        </Button>
        {copied === 'no' && (
          <p role='alert' className='text-sm text-danger'>
            No se pudo copiar. Probá de nuevo.
          </p>
        )}
      </section>

      <ul className='flex flex-col divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-surface'>
        {sorted.map((member) => (
          <li key={member.profile.id}>
            <button
              type='button'
              aria-haspopup='dialog'
              onClick={() => setOpenId(member.profile.id)}
              className='flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2'>
              <Avatar profile={member.profile} size='md' />
              <span className='min-w-0 flex-1'>
                <span className='block truncate text-[15px] font-semibold text-text'>{member.profile.name}</span>
                <Summary member={member} day={day} />
              </span>
              <ChevronRight size={18} aria-hidden='true' className='shrink-0 text-muted' />
            </button>
          </li>
        ))}
      </ul>

      {open && <MemberSheet member={open} day={day} leadId={profile.id} onChange={change} onClose={() => setOpenId(null)} />}
    </>
  );
}

const isUnlocked = ({ profile }: Member, day: string) => Boolean(profile.unlocked_until && profile.unlocked_until >= day);

function Summary({ member, day }: { member: Member; day: string }) {
  const pending = pendingOf(member);
  const [text, tone] = member.profile.paused_at
    ? ['No participa por ahora', 'text-muted']
    : !member.steps
      ? ['No pudimos leer qué le falta', 'text-muted']
      : pending.length
        ? [`Le falta: ${needsText(pending, NEEDS)}`, 'text-warning']
        : ['Completó todo', 'text-accent-text'];
  return (
    <span className={`block text-[13px] leading-snug ${tone}`}>
      {text}
      {isUnlocked(member, day) && !member.profile.paused_at && <span className='text-accent-text'> · Habilitado esta semana</span>}
    </span>
  );
}

type MemberSheetProps = { member: Member; day: string; leadId: string; onChange: (id: string, patch: MemberPatch) => Promise<boolean>; onClose: () => void };

function MemberSheet({ member, day, leadId, onChange, onClose }: MemberSheetProps) {
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { profile, steps } = member;
  const now = () => new Date().toISOString();

  const options: { label: string; help: string; on: boolean; patch: () => MemberPatch }[] = [
    {
      label: 'Habilitar esta semana',
      help: 'Puede armar su lista hasta el domingo, aunque le falte algo.',
      on: isUnlocked(member, day),
      patch: () => (isUnlocked(member, day) ? { unlocked_until: null, unlocked_by: null } : { unlocked_until: sundayOf(day), unlocked_by: leadId }),
    },
    {
      label: 'No puede recibir avisos',
      help: 'Su celular no los permite: ese paso queda hecho.',
      on: Boolean(profile.no_push_at),
      patch: () => ({ no_push_at: profile.no_push_at ? null : now() }),
    },
    {
      label: 'No participa por ahora',
      help: 'Sin recordatorios ni bloqueo. Se saca sola al entrar en el equipo de un servicio.',
      on: Boolean(profile.paused_at),
      patch: () => ({ paused_at: profile.paused_at ? null : now() }),
    },
  ];
  // Antes del bloqueo no hay nada que habilitar.
  const shown = day < BLOCK_FROM ? options.slice(1) : options;

  async function toggle(label: string, patch: MemberPatch) {
    setSaving(label);
    setFailed(false);
    const saved = await onChange(profile.id, patch);
    setSaving(null);
    setFailed(!saved);
  }

  return (
    <Sheet open onClose={onClose} title={profile.name}>
      <div className='flex flex-col gap-5 pt-1 pb-2'>
        {steps ? (
          <ul className='flex flex-col gap-2.5'>
            {steps.map((step) => (
              <li key={step.id} className={`flex items-center gap-3 text-[15px] ${step.done ? 'text-muted' : 'text-text'}`}>
                {step.done ? <CircleCheck size={20} aria-hidden='true' className='shrink-0 text-accent-text' /> : <Circle size={20} aria-hidden='true' className='shrink-0 text-muted' />}
                <span className='sr-only'>{step.done ? 'Hecho:' : 'Falta:'}</span>
                <span className='min-w-0 flex-1'>{step.lapsed ? 'Dejaron de llegarle los avisos' : THEIRS[step.id]}</span>
                {step.count && !step.done && (
                  <span className='shrink-0 text-[13px] text-muted'>
                    {step.count[0]} de {step.count[1]}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className='text-[15px] text-muted'>No pudimos leer qué le falta.</p>
        )}

        <div className='flex flex-col gap-2'>
          {shown.map(({ label, help, on, patch }) => (
            <button
              key={label}
              type='button'
              role='switch'
              aria-checked={on}
              disabled={saving !== null}
              onClick={() => toggle(label, patch())}
              className={`flex min-h-14 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60 ${on ? 'border-tint-border bg-tint' : 'border-border hover:bg-surface-2'}`}>
              <span className='min-w-0 flex-1'>
                <span className='block text-[15px] font-semibold text-text'>{label}</span>
                <span className='block text-[13px] leading-snug text-muted'>{help}</span>
              </span>
              <span className={`shrink-0 text-[13px] font-semibold ${on ? 'text-accent-soft' : 'text-muted'}`}>{saving === label ? 'Guardando…' : on ? 'Sí' : 'No'}</span>
            </button>
          ))}
        </div>
        {failed && (
          <p role='alert' className='text-sm text-danger'>
            No pudimos guardar el cambio. Probá de nuevo.
          </p>
        )}
      </div>
    </Sheet>
  );
}
