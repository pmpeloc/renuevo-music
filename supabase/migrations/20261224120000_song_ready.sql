-- «Pista lista»: alguien cantó la canción con el piano y sus tiempos, partes y orden están bien.
-- Es aparte de `song_charts.reviewed`, que dice si alguien miró los acordes.
-- Solo agrega dos columnas vacías: no borra ni cambia nada de lo que ya existe.

alter table public.song_tempo
  add column if not exists ready_at timestamptz, -- vacío: todavía no
  add column if not exists ready_by uuid references public.profiles(id) on delete set null;
