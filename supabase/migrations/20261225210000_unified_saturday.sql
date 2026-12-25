-- Jóvenes y adolescentes hacen un solo servicio los sábados. Los anteriores de adolescentes quedan como historial.
begin;

create or replace function public.generate_weekly_services(week_start date)
returns void as $$
declare
  thursday  date := week_start + interval '3 days';
  saturday  date := week_start + interval '5 days';
  sunday    date := week_start + interval '6 days';
begin
  insert into public.services (date, type) values
    (thursday, 'jueves'),
    (saturday, 'sabado_jovenes'),
    (sunday, 'domingo_ninos'),
    (sunday, 'domingo_general')
  on conflict (date, type) do nothing;
end;
$$ language plpgsql;

-- Solo los que nadie llegó a usar.
delete from public.services s
where s.type = 'sabado_adolescentes'
  and s.date in ('2026-12-26', '2027-01-02')
  and not exists (select 1 from public.service_members m where m.service_id = s.id)
  and not exists (select 1 from public.service_songs g where g.service_id = s.id);

commit;
