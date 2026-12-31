-- Rodar UMA vez no Supabase (SQL Editor). No fim aparece o seu código de dono.
-- Antes ou depois: Authentication > Sign In / Providers > Email > desligar "Confirm email".

create table public.perfis (
  user_id uuid primary key references auth.users on delete cascade,
  nome text not null,
  papel text not null check (papel in ('dono', 'convidado')),
  criado_em timestamptz not null default now()
);
create unique index so_um_dono on public.perfis (papel) where papel = 'dono';

create table public.convites (
  codigo text primary key default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  papel text not null default 'convidado' check (papel in ('dono', 'convidado')),
  para text not null default '',
  usado boolean not null default false,
  criado_em timestamptz not null default now()
);

-- só cifras e fotos de autores: não existe tabela de aulas, de agenda nem de áudios
create table public.base (
  tipo text not null check (tipo in ('cifras', 'autores')),
  id text not null,
  dados jsonb not null,
  arquivo boolean not null default false,
  atualizado timestamptz not null default now(),
  primary key (tipo, id)
);

create function public.meu_papel() returns text
language sql stable security definer set search_path = '' as
$$ select papel from public.perfis where user_id = auth.uid() $$;

create function public.usar_convite(p_codigo text, p_nome text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_papel text;
begin
  if auth.uid() is null then raise exception 'entre na conta primeiro'; end if;
  update public.convites set usado = true
    where codigo = upper(trim(p_codigo)) and not usado returning papel into v_papel;
  if v_papel is null then raise exception 'convite inválido ou já usado'; end if;
  insert into public.perfis (user_id, nome, papel) values (auth.uid(), p_nome, v_papel);
end $$;

alter table public.perfis enable row level security;
alter table public.convites enable row level security;
alter table public.base enable row level security;

revoke all on public.perfis, public.convites, public.base from anon, authenticated;
grant select, delete on public.perfis to authenticated;
grant select, insert, delete on public.convites to authenticated;
grant select, insert, update, delete on public.base to authenticated;
revoke execute on function public.usar_convite(text, text) from public, anon;
grant execute on function public.usar_convite(text, text) to authenticated;

create policy "ver perfil" on public.perfis for select to authenticated
  using (user_id = auth.uid() or public.meu_papel() = 'dono');
create policy "dono tira acesso" on public.perfis for delete to authenticated
  using (public.meu_papel() = 'dono' and papel <> 'dono');

create policy "dono vê convites" on public.convites for select to authenticated
  using (public.meu_papel() = 'dono');
create policy "dono cria convites" on public.convites for insert to authenticated
  with check (public.meu_papel() = 'dono' and papel = 'convidado' and not usado);
create policy "dono apaga convites" on public.convites for delete to authenticated
  using (public.meu_papel() = 'dono');

create policy "membros leem" on public.base for select to authenticated
  using (public.meu_papel() is not null);
create policy "dono grava" on public.base for all to authenticated
  using (public.meu_papel() = 'dono') with check (public.meu_papel() = 'dono');

-- arquivos (PDF, foto da cifra): pasta privada
insert into storage.buckets (id, name, public) values ('base', 'base', false);
create policy "membros baixam" on storage.objects for select to authenticated
  using (bucket_id = 'base' and public.meu_papel() is not null);
create policy "dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'base' and public.meu_papel() = 'dono');
create policy "dono troca" on storage.objects for update to authenticated
  using (bucket_id = 'base' and public.meu_papel() = 'dono');
create policy "dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'base' and public.meu_papel() = 'dono');

insert into public.convites (papel, para) values ('dono', 'dono') returning codigo as seu_codigo_de_dono;
