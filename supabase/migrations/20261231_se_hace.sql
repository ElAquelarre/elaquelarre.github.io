-- El caldero: las publicaciones tienen dos días. «fecha» es cuándo sale; «se_hace» es cuándo la trabajan.
alter table public.tareas add column if not exists se_hace date;
