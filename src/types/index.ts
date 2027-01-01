import type { Timing } from '../lib/sing/arrange.ts';
import type { Hints, KeyOption } from '../lib/voice/key.ts';
import type { Take } from '../lib/voice/notes.ts';

// ============================================================
// TIPOS GLOBALES — Renuevo Music App
// ============================================================

export type ServiceType =
  | 'jueves'
  | 'sabado_adolescentes'
  | 'sabado_jovenes'
  | 'domingo_ninos'
  | 'domingo_general';

export type MemberRole =
  | 'director_alabanzas'
  | 'director_adoraciones'
  | 'coro';

/** Qué hace cada persona en el equipo. */
export const DUTIES = ['dirijo', 'coro', 'instrumento', 'otra'] as const;
export type Duty = typeof DUTIES[number];

export type AvatarColor =
  | 'purple' | 'teal' | 'coral' | 'blue' | 'pink' | 'amber';

export const INSTRUMENTS = [
  'Voz',
  'Piano / Teclado',
  'Guitarra',
  'Bajo',
  'Batería',
  'Violín',
  'Saxofón',
  'Trompeta',
  'Otro',
] as const;

export type Instrument = typeof INSTRUMENTS[number];

// Tonos musicales (mayores y menores)
export const MUSICAL_KEYS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Abm', 'Am', 'Bbm', 'Bm',
] as const;

export type MusicalKey = typeof MUSICAL_KEYS[number];

// ============================================================
// DB ROW TYPES
// ============================================================

export interface Profile {
  id: string;
  name: string;
  photo_url: string | null;
  initials: string;
  color: AvatarColor;
  instrument: string | null;
  created_at: string;
  /** «Registro vocal»: la nota más grave y la más aguda que canta cómoda, como «A2». `null`: no la midió. */
  voice_low: string | null;
  voice_high: string | null;
  voice_measured_at: string | null;
  duties: Duty[] | null;
  /** Cuándo dijo que le llegó el aviso de prueba. */
  push_confirmed_at: string | null;
  /** Encargado de todo el equipo, o de quienes cantan. */
  lead: 'general' | 'cantantes' | null;
  /** Hasta qué día puede armar su lista aunque le falte algo, y quién lo habilitó. */
  unlocked_until: string | null;
  unlocked_by: string | null;
  /** No participa por ahora. */
  paused_at: string | null;
  /** Su celular no puede recibir avisos. */
  no_push_at: string | null;
}

export interface Service {
  id: string;
  date: string;
  type: ServiceType;
  created_at: string;
}

export interface ServiceMember {
  id: string;
  service_id: string;
  profile_id: string;
  role: MemberRole;
  created_at: string;
  profile?: Profile;
}

export type SongCategory = 'adoracion' | 'alabanza';

export interface Song {
  id: string;
  title: string;
  artist: string | null;
  youtube_url: string | null;
  category: SongCategory | null;
  created_at: string;
}

export interface SongKeyHistory {
  id: string;
  profile_id: string;
  song_id: string;
  key: MusicalKey | null;
  starts_in: MusicalKey | null;
  notes: string | null;
  updated_at: string;
}

export interface ServiceSong {
  id: string;
  service_id: string;
  profile_id: string;
  song_id: string;
  order_index: number;
  key: MusicalKey | null;
  starts_in: MusicalKey | null;
  notes: string | null;
  created_at: string;
  key_changed_by: string | null;
  key_changed_at: string | null;
  previous_key: MusicalKey | null;
  /** Recorrido solo para este servicio (`V1 C V2 C`). Vacío: el habitual de la canción. */
  route: string | null;
  /** Sube con cada cambio de la fila; gana la más alta. */
  rev: number;
  song?: Song;
  profile?: Profile;
}

export interface SongChart {
  song_id: string;
  /** En el formato de `src/lib/chart.ts`. */
  body: string;
  /** Tono de los acordes escritos, no el que suena con capo. */
  original_key: MusicalKey;
  source: 'cifraclub' | 'lacuerda' | 'manual';
  source_url: string | null;
  reviewed: boolean;
  version: number;
  updated_by: string | null;
  updated_at: string;
}

/** Una versión anterior de `SongChart`; se guardan las últimas 10. */
export interface SongChartVersion {
  song_id: string;
  version: number;
  body: string;
  original_key: MusicalKey;
  source: SongChart['source'];
  source_url: string | null;
  reviewed: boolean;
  updated_by: string | null;
  updated_at: string;
}

/** Sin fila, o con un campo vacío, no se sabe: 72 BPM estimados y un compás por acorde. */
export interface SongTempo {
  song_id: string;
  /** El original de la canción, de 40 a 220. */
  bpm: number | null;
  timing: Timing | null;
  updated_by: string | null;
  updated_at: string;
  /** «Pista lista»: desde cuándo; `null` si nadie la probó. No dice nada de los acordes. */
  ready_at: string | null;
  ready_by: string | null;
}

/** Una vez que alguien buscó su tono cantando. Guarda las notas, nunca el audio. */
export interface KeyAttempt {
  id: string;
  profile_id: string;
  song_id: string;
  /** `listened`: salió un tono. `sung`: además lo probó con el piano. Los demás, por qué no salió. */
  status: 'listened' | 'sung' | 'quiet' | 'short' | 'drift';
  take: Take | null;
  hints: Hints;
  options: KeyOption[] | null;
  /** Con qué tono terminó cantando. */
  used: MusicalKey | null;
  /** El que dio un teclado de verdad. */
  real_key: MusicalKey | null;
  version: string;
  created_at: string;
  /** Si la app quedó segura del tono. `null`: un intento de antes. */
  clear: boolean | null;
}

/** La melodía de una canción, para recomendar un tono. Una para todos. Guarda las notas, nunca el audio. */
export interface SongMelody {
  song_id: string;
  /** En el que está escrita: el que se cantó, o el que se eligió al cargarla a mano. */
  key: MusicalKey;
  /** En midi. */
  low: number;
  high: number;
  /** Cuántos segundos dura en total cada nota. `null`: se cargó a mano. */
  notes: [midi: number, seconds: number][] | null;
  source: 'voice' | 'hand' | 'recording';
  updated_by: string | null;
  updated_at: string;
}

/** «¿Cómo cantó la gente?»: una canción en un servicio. */
export interface SongAnswer {
  service_song_id: string;
  song_id: string;
  /** El tono en que se cantó. */
  key: MusicalKey;
  answer: 'strong' | 'normal' | 'hard';
  /** Si costó: por alta o por baja. `null`: no se sabe. */
  side: 'high' | 'low' | null;
  answered_by: string | null;
  answered_at: string;
}

export interface ProfileSongCapo {
  profile_id: string;
  song_id: string;
  capo: number;
}

export interface PushSubscription {
  id: string;
  profile_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

// ============================================================
// HELPERS / DISPLAY
// ============================================================

export const SERVICE_LABELS: Record<ServiceType, string> = {
  jueves:               'Reunión general',
  sabado_adolescentes:  'Adolescentes',
  sabado_jovenes:       'Jóvenes y Adolescentes',
  domingo_ninos:        'Niños',
  domingo_general:      'Reunión general',
};

export const SERVICE_DAY: Record<ServiceType, string> = {
  jueves:               'Jueves',
  sabado_adolescentes:  'Sábado',
  sabado_jovenes:       'Sábado',
  domingo_ninos:        'Domingo',
  domingo_general:      'Domingo',
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  director_alabanzas:   'Alabanzas',
  director_adoraciones: 'Adoraciones',
  coro:                 'Coro',
};

// Pares oscuros del spec (fondo / texto). teal y coral se mapean a blue y pink
// para no introducir verde ni naranja; las claves se conservan por los perfiles guardados.
export const AVATAR_COLORS: Record<AvatarColor, { bg: string; text: string }> = {
  purple: { bg: '#2B2550', text: '#C9BEFF' },
  teal:   { bg: '#1E3340', text: '#9FD8F0' },
  coral:  { bg: '#3A2330', text: '#FFB8D2' },
  blue:   { bg: '#1E3340', text: '#9FD8F0' },
  pink:   { bg: '#3A2330', text: '#FFB8D2' },
  amber:  { bg: '#3A3020', text: '#F3D08A' },
};

export const AVATAR_COLOR_LIST: AvatarColor[] = ['purple', 'teal', 'coral', 'blue', 'pink', 'amber'];

