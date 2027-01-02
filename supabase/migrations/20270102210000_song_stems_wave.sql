-- La onda de la barra de avance: el volumen de cada segundo del video, de 0 a 100. Solo agrega una columna.

alter table public.song_stems
  add column if not exists wave jsonb check (jsonb_typeof(wave) = 'array');
