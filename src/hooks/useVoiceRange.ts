'use client';
import { useState } from 'react';
import type { VoiceRange } from '@/lib/voice/advice';
import { rangeOf } from '@/lib/voiceStore';
import type { Profile } from '@/types';
import { PROFILE_UPDATED_EVENT } from './useActiveProfile';

/** Hasta dónde canta cómoda esa persona. Al cambiarlo se ve en el momento, y las demás pantallas se enteran. */
export function useVoiceRange(profile: Profile) {
  const [changed, setChanged] = useState<{ of: Profile; range: VoiceRange | null } | null>(null);
  return {
    // Lo que se cambió acá vale hasta que llega el perfil de nuevo.
    range: changed?.of === profile ? changed.range : rangeOf(profile),
    changeRange(range: VoiceRange | null) {
      setChanged({ of: profile, range });
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    },
  };
}
