'use client';
import { useState } from 'react';
import type { VoiceRange } from '@/lib/voice/advice';
import { rangeOf } from '@/lib/voiceStore';
import type { Profile } from '@/types';
import { PROFILE_UPDATED_EVENT } from './useActiveProfile';

/** Hasta dónde canta cómoda esa persona. Al cambiarlo se ve en el momento, y las demás pantallas se enteran. */
export function useVoiceRange(profile: Profile) {
  const [changed, setChanged] = useState<{ range: VoiceRange | null } | null>(null);
  return {
    range: changed ? changed.range : rangeOf(profile),
    changeRange(range: VoiceRange | null) {
      setChanged({ range });
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    },
  };
}
